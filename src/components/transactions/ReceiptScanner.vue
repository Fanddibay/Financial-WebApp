<script setup lang="ts">
import { useDialogFocus } from '@/composables/useDialogFocus'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Camera,
  ImageUp,
  Info,
  ChevronDown,
  Check,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  X,
  TriangleAlert,
} from '@lucide/vue'
import { recognizeReceipt } from '@/services/receiptOcrService'
import { isBookDate, localDate } from '@/utils/localDate'
import { entryErrors } from '@/utils/transactionEntry'
import { categoryLabel } from '@/utils/categories'
import { computed, nextTick, ref, watch, onUnmounted } from 'vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import ReceiptCheck from './ReceiptCheck.vue'
import ReceiptGuide from './ReceiptGuide.vue'
import TransactionForm from '@/components/transactions/TransactionForm.vue'
import type { TransactionFormData } from '@/types/transaction'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import { receiptTransactions, type ReceiptParseResult } from '@/utils/receiptParser'
import { checkImageSize } from '@/utils/imageValidation'
import { lineAmount } from '@/utils/receiptAmounts'
import { formatIDR } from '@/utils/currency'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { useTokenStore } from '@/stores/token'

import { useI18n } from 'vue-i18n'
import { isHeicFile } from '@/utils/heicConverter'

const { t, locale } = useI18n()

interface Props {
  isOpen: boolean
  categories?: string[]
  saving?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  categories: () => [],
})

const emit = defineEmits<{
  close: []
  scanComplete: [data: TransactionFormData]
  scanCompleteMultiple: [data: TransactionFormData[]]
  'navigate-away': []
}>()

const paymentModalStore = usePaymentModalStore()
const tokenStore = useTokenStore()

const processing = ref(false)
const processingProgress = ref(0)
const checkingTotal = ref(false)
const confirmed = ref(false)
const previewImage = ref<string | null>(null)
const error = ref<string | null>(null)
const errorType = ref<string | null>(null)
const detailedResult = ref<ReceiptParseResult | null>(null)
const isEngineDownloading = ref(false) // Track if engine files are being downloaded
const showPreview = ref(false)
const hasMultipleTransactions = ref(false)
const showFullscreenImage = ref(false)
const fullscreen = useDialogFocus(() => showFullscreenImage.value, closeFullscreenImage)
const upload = ref<HTMLInputElement>()
const showLimitInfo = ref(false)

const receiptUsageRemaining = computed(() => tokenStore.getRemainingUsage('receipt'))
const receiptUsageMax = computed(() => tokenStore.MAX_BASIC_USAGE)

const defaultFormData: TransactionFormData = {
  type: 'expense',
  amount: 0,
  description: '',
  category: '',
  date: localDate() || '',
  pocketId: MAIN_POCKET_ID,
}

const formData = ref<TransactionFormData>({ ...defaultFormData })
const multipleFormData = ref<TransactionFormData[]>([])
const dateError = ref<string | null>(null)

let scanId = 0
const incomplete = ref(false)
const reviewRows = computed(() =>
  hasMultipleTransactions.value ? multipleFormData.value : [formData.value],
)
const reviewTotal = computed(() => reviewRows.value.reduce((sum, row) => sum + row.amount, 0))
const isValid = computed(
  () =>
    reviewRows.value.length > 0 &&
    reviewRows.value.every((row) => !Object.keys(entryErrors(row)).length),
)
watch(isValid, (valid) => {
  if (valid) incomplete.value = false
})

function receiptEntry(item: Partial<TransactionFormData>): TransactionFormData {
  const validDate = isBookDate(item.date) && item.date <= localDate()
  if (item.date && !validDate) dateError.value = t('access.invalidDate')
  return {
    ...defaultFormData,
    ...item,
    date: validDate ? item.date! : localDate(),
    category: categoryLabel(item.category?.trim() || t('transaction.categoryOther'), locale.value),
  }
}

function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    input.value = ''
    void processImage(file)
  }
}

const camera = ref<HTMLInputElement>()

// Check if Tesseract engine is likely in cache
async function checkEngineCached(): Promise<boolean> {
  if (!('caches' in window)) return false
  try {
    const cache = await caches.open('tesseract-engine-cache')
    // Check for a few key files
    const core = await cache.match('/tesseract/tesseract-core.wasm.js')
    const worker = await cache.match('/tesseract/worker.min.js')
    return !!(core && worker)
  } catch {
    return false
  }
}

function clearPreviewImage() {
  if (previewImage.value) URL.revokeObjectURL(previewImage.value)
  previewImage.value = null
}

async function processImage(file: File) {
  // Check license/usage limit
  if (!tokenStore.canUseReceiptScan()) {
    error.value = t('scanner.limitReached', { max: tokenStore.MAX_BASIC_USAGE })
    errorType.value = 'limit-reached'
    return
  }

  if (processing.value || !props.isOpen) return
  const run = ++scanId
  dateError.value = null
  incomplete.value = false
  processing.value = true
  processingProgress.value = 0
  error.value = null
  errorType.value = null
  clearPreviewImage()
  detailedResult.value = null
  showPreview.value = false
  showFullscreenImage.value = false
  hasMultipleTransactions.value = false

  try {
    // Check and reject HEIC files early (before any processing)
    // Browser tidak mendukung format HEIC secara native
    if (isHeicFile(file)) {
      error.value = t('scanner.heicNotSupportedDesc')
      errorType.value = 'unknown'
      processing.value = false
      return
    }

    // A blob URL avoids a second base64 copy of a full-resolution camera image.
    previewImage.value = URL.createObjectURL(file)
    processingProgress.value = 20
    const { isTooSmall } = await checkImageSize(previewImage.value)
    if (run !== scanId) return
    if (isTooSmall) {
      error.value = t('scanner.imageTooSmall')
      errorType.value = 'too-small'
      clearPreviewImage()
      return
    }

    // Load Tesseract if not already loaded
    processingProgress.value = 30

    // Check if offline and not cached
    const isCached = await checkEngineCached()
    if (run !== scanId) return
    const isOffline = !navigator.onLine

    if (isOffline && !isCached) {
      error.value = t('scanner.offlineNoEngine')
      errorType.value = 'offline-no-cache'
      processing.value = false
      return
    }

    if (!isCached) {
      isEngineDownloading.value = true
    }

    processingProgress.value = 35
    const logger = (m: { status: string; progress: number }) => {
      if (run !== scanId) return
      if (m.status === 'checking total') checkingTotal.value = true
      if (m.status === 'recognizing text') isEngineDownloading.value = false
      const fraction = Math.min(1, Math.max(0, m.progress || 0))
      const progress =
        m.status === 'recognizing text'
          ? 45 + fraction * 45
          : m.status === 'loading language traineddata'
            ? 38 + fraction * 7
            : 36
      processingProgress.value = Math.max(processingProgress.value, Math.round(progress))
    }

    const {
      text,
      confidence,
      parseResult: detailed,
    } = await recognizeReceipt(file, logger, () => run !== scanId)
    if (run !== scanId) return
    isEngineDownloading.value = false
    processingProgress.value = 95

    if (!detailed.detectedAmount && text.trim().length < 10) {
      error.value = t('scanner.cannotReadText')
      errorType.value = 'no-text'
      return
    }

    // Lower confidence threshold - allow lower confidence to proceed
    // Many receipts have mixed quality text, so we'll let the parser handle it
    if (confidence < 5 && text.trim().length < 20) {
      error.value = t('scanner.textNotClear')
      errorType.value = 'no-text'
      // Don't return - still show form for manual input
    }

    processingProgress.value = 100
    checkingTotal.value = false

    // Parse the extracted text with detailed result
    detailedResult.value = detailed

    const parsed = receiptTransactions(detailed)
    // Keep the full bill in view for large baskets and vouchers. Individual
    // transactions remain available when every rupiah has been accounted for.
    hasMultipleTransactions.value =
      Array.isArray(parsed) &&
      detailed.confidenceLevel === 'high' &&
      !detailed.discount &&
      parsed.length <= 3
    if (Array.isArray(parsed)) {
      multipleFormData.value = parsed.map(receiptEntry)
      formData.value = receiptEntry({
        type: 'expense',
        description: detailed.merchant || t('scanCheck.shopping'),
        amount: detailed.detectedAmount || 0,
        date: parsed[0]?.date,
        category: hasMultipleTransactions.value ? parsed[0]?.category : 'Belanja',
      })
    } else {
      multipleFormData.value = []
      formData.value = receiptEntry(parsed)
    }
    if (!detailed.detectedAmount) {
      error.value = t('scanner.totalNotDetectedManual')
      errorType.value = 'not-receipt'
    }
    showPreview.value = true
    await nextTick()
    if (run === scanId) review.value?.focus()
  } catch (err) {
    if (run !== scanId) return
    error.value =
      err instanceof Error && err.message === 'OCR timeout'
        ? t('scanner.workerTimeout')
        : t('access.processingError')
    errorType.value = 'unknown'
  } finally {
    if (run === scanId) {
      checkingTotal.value = false
      isEngineDownloading.value = false
      processing.value = false
      processingProgress.value = 0
      if (!showPreview.value) nextTick(() => takeButton.value?.focus())
    }
  }
}

function handleSubmit() {
  if (props.saving || !showPreview.value || !props.isOpen) return
  if (!tokenStore.canUseReceiptScan()) {
    showLimitInfo.value = true
    return
  }
  if (!isValid.value) {
    incomplete.value = true
    const index = reviewRows.value.findIndex((row) => Object.keys(entryErrors(row)).length)
    const line = review.value?.querySelectorAll<HTMLDetailsElement>('details.scan-line')[index]
    if (line) line.open = true
    forms[index]?.validate()
    return
  }
  if (requiresCheck.value && !confirmed.value) return
  if (hasMultipleTransactions.value) emit('scanCompleteMultiple', multipleFormData.value)
  else emit('scanComplete', formData.value)
}

function updateMultipleFormData(index: number, data: TransactionFormData) {
  multipleFormData.value[index] = data
}

// Leave the draft visible if the parent cannot save it.
watch(
  () => props.isOpen,
  (open) => {
    if (!open) resetScanner()
  },
)
function handleClose() {
  if (!props.saving) emit('close')
}

function resetScanner() {
  scanId++
  checkingTotal.value = false
  confirmed.value = false
  showLimitInfo.value = false
  isEngineDownloading.value = false
  hasMultipleTransactions.value = false
  incomplete.value = false
  processing.value = false
  processingProgress.value = 0
  clearPreviewImage()
  detailedResult.value = null
  showPreview.value = false
  showFullscreenImage.value = false
  error.value = null
  errorType.value = null
  dateError.value = null
  formData.value = { ...defaultFormData }
  multipleFormData.value = []
}

function onActivateLicense() {
  showLimitInfo.value = false
  paymentModalStore.openPaymentModal()
}

function handleRescan() {
  if (props.saving) return
  resetScanner()
  nextTick(() => takeButton.value?.focus())
}

function formatDisplayDate(isoDate: string | undefined): string {
  if (!isoDate) return '—'
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

onUnmounted(() => {
  clearPreviewImage()
  scanId++
})
const takeButton = ref<HTMLButtonElement>()
const review = ref<HTMLElement>()
const forms: (InstanceType<typeof TransactionForm> | null)[] = []
const recordAs = computed({
  get: () => (hasMultipleTransactions.value ? 'items' : 'one'),
  set: (choice: string) => {
    if (props.saving) return
    hasMultipleTransactions.value = choice === 'items'
    incomplete.value = false
  },
})
const difference = computed(() =>
  Math.abs((detailedResult.value?.detectedAmount || 0) - reviewTotal.value),
)

const requiresCheck = computed(
  () =>
    !!detailedResult.value?.detectedAmount &&
    (difference.value > 0 || detailedResult.value.confidenceLevel !== 'high'),
)
watch([reviewTotal, hasMultipleTransactions, detailedResult], () => {
  confirmed.value = false
})
// Native touch scrolling, plus discrete pan controls for pointer and keyboard.
const viewer = ref<HTMLElement>()
const imageScale = ref(1)
const directions = [
  { label: 'access.moveLeft', icon: ArrowLeft, dx: -1, dy: 0, key: 'ArrowLeft' },
  { label: 'access.moveUp', icon: ArrowUp, dx: 0, dy: -1, key: 'ArrowUp' },
  { label: 'access.moveDown', icon: ArrowDown, dx: 0, dy: 1, key: 'ArrowDown' },
  { label: 'access.moveRight', icon: ArrowRight, dx: 1, dy: 0, key: 'ArrowRight' },
]
function openFullscreenImage() {
  imageScale.value = 1
  showFullscreenImage.value = true
}
function closeFullscreenImage() {
  showFullscreenImage.value = false
}
async function zoom(scale: number) {
  const el = viewer.value
  if (!el) return
  const centerX = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth
  const centerY = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight
  imageScale.value = Math.max(1, Math.min(5, scale))
  await nextTick()
  el.scrollTo(
    centerX * el.scrollWidth - el.clientWidth / 2,
    centerY * el.scrollHeight - el.clientHeight / 2,
  )
}
function pan(move: (typeof directions)[number]) {
  const el = viewer.value
  if (el) el.scrollBy(move.dx * el.clientWidth * 0.4, move.dy * el.clientHeight * 0.4)
}
function onKey(event: KeyboardEvent) {
  const move = directions.find((dir) => dir.key === event.key)
  if (move) {
    event.preventDefault()
    pan(move)
  }
}
function wheel(event: WheelEvent) {
  if (event.ctrlKey || event.metaKey || !event.deltaY) return
  event.preventDefault()
  zoom(imageScale.value + (event.deltaY < 0 ? 0.5 : -0.5))
}
let drag = { x: 0, y: 0 }
function startDrag(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || e.button !== 0 || !viewer.value) return
  viewer.value.setPointerCapture(e.pointerId)
  drag = { x: e.clientX + viewer.value.scrollLeft, y: e.clientY + viewer.value.scrollTop }
}
function moveDrag(e: PointerEvent) {
  if (viewer.value?.hasPointerCapture(e.pointerId) && e.pointerType === 'mouse')
    viewer.value.scrollTo(drag.x - e.clientX, drag.y - e.clientY)
}
</script>

<template>
  <BottomSheet
    :is-open="isOpen"
    :title="t(showPreview ? 'access.reviewReceipt' : 'scanner.title')"
    max-height="90"
    @close="handleClose"
  >
    <template #header-actions>
      <button
        v-if="!tokenStore.isLicenseActive"
        type="button"
        @click="showLimitInfo = true"
        class="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-[var(--subtle)] px-3 text-[13px] font-semibold text-[var(--coffee)]"
      >
        <Info :size="16" />{{ receiptUsageRemaining }}/{{ receiptUsageMax }}
        <span class="sr-only">{{ t('scanner.usageLabelTap') }}</span>
      </button>
    </template>
    <div
      v-if="error || dateError"
      role="alert"
      class="mb-4 space-y-1 rounded-2xl bg-[var(--subtle)] p-4 text-sm"
    >
      <p v-if="error">{{ error }}</p>
      <p v-if="dateError">{{ dateError }}</p>
      <BaseButton v-if="errorType === 'limit-reached'" class="mt-2" @click="onActivateLicense">{{
        t('scanner.activateLicense')
      }}</BaseButton>
    </div>
    <div v-if="!showPreview" class="space-y-5">
      <ReceiptGuide
        :image="processing ? previewImage : null"
        :progress="processing ? processingProgress : undefined"
        :loading="isEngineDownloading"
      />
      <p v-if="checkingTotal" role="status" class="text-center text-sm text-[var(--coffee)]">
        {{ t('scanCheck.again') }}
      </p>
      <input
        ref="camera"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        hidden
        @change="handleFileSelect"
      />
      <input
        id="file-upload"
        ref="upload"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        @change="handleFileSelect"
      />
      <div v-if="!processing" class="space-y-2">
        <button type="button" ref="takeButton" class="pick" @click="camera?.click()">
          <Camera :size="20" />{{ t('scanner.takePhoto') }}
        </button>
        <button type="button" class="pick secondary" @click="upload?.click()">
          <ImageUp :size="20" />{{ t('scanner.uploadImage') }}
        </button>
        <details class="scan-tips">
          <summary>{{ t('scanner.heicNotSupported') }} <ChevronDown :size="16" /></summary>
          <p>{{ t('scanner.heicNotSupportedDesc') }}</p>
        </details>
      </div>
      <BaseButton v-else variant="secondary" class="w-full" @click="handleRescan">{{
        t('scanner.cancel')
      }}</BaseButton>
    </div>

    <section
      v-else-if="detailedResult && previewImage"
      ref="review"
      tabindex="-1"
      :aria-label="t('scanner.scanResultTitle')"
      class="space-y-4"
    >
      <div class="scan-result">
        <button
          type="button"
          class="receipt-thumb"
          @click="openFullscreenImage"
          :aria-label="t('access.openPhoto')"
        >
          <img :src="previewImage" alt="" /><ZoomIn :size="20" />
        </button>
        <div class="min-w-0">
          <p class="font-bold [overflow-wrap:anywhere]">
            {{ detailedResult.merchant || t('scanner.scanResultTitle') }}
          </p>
          <p class="text-[13px] text-[var(--muted)]">
            {{ formatDisplayDate(detailedResult.date) }}
          </p>
        </div>
        <button
          type="button"
          :disabled="saving"
          class="scan-retry"
          :aria-label="t('scanner.rescanReceipt')"
          @click="handleRescan"
        >
          <RotateCcw :size="18" />
        </button>
        <div class="scan-tools">
          <ReceiptCheck :result="detailedResult" class="pb-3" />
          <details v-if="detailedResult.items?.length">
            <summary>{{ t('scanner.viewItemBreakdown') }} <ChevronDown :size="16" /></summary>
            <div
              v-for="(item, index) in detailedResult.items"
              :key="index"
              class="flex justify-between gap-3 py-1 text-sm"
            >
              <span class="min-w-0 [overflow-wrap:anywhere]">
                {{ item.quantity || 1 }} × {{ item.name }}
                <span v-if="item.discount" class="block text-xs text-[var(--muted)]">
                  {{ formatIDR(item.price * (item.quantity || 1)) }} −
                  {{ formatIDR(item.discount) }}
                </span>
              </span>
              <b class="shrink-0">{{ formatIDR(lineAmount(item)) }}</b>
            </div>
          </details>
          <details>
            <summary>{{ t('scanner.viewOcrText') }} <ChevronDown :size="16" /></summary>
            <pre
              tabindex="0"
              class="max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--paper)] p-3 text-xs"
              >{{ detailedResult.rawOcrText }}</pre
            >
          </details>
        </div>
      </div>
      <SegmentControl
        v-if="multipleFormData.length > 1"
        v-model="recordAs"
        :label="t('access.recordAs')"
        :options="[
          { value: 'items', label: t('access.entryMany') + ' (' + multipleFormData.length + ')' },
          { value: 'one', label: t('access.entryOne') },
        ]"
      />
      <div v-if="hasMultipleTransactions">
        <details class="scan-line" v-for="(transaction, index) in multipleFormData" :key="index">
          <summary>
            <span class="ordinal">{{ index + 1 }}</span>
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]"
              >{{ transaction.description || t('scanner.item')
              }}<span class="block text-xs font-normal text-[var(--muted)]">{{
                transaction.category
              }}</span></span
            >
            <b class="max-w-[48%] [overflow-wrap:anywhere]">{{ formatIDR(transaction.amount) }}</b>
            <ChevronDown :size="17" />
          </summary>
          <TransactionForm
            :ref="(el) => (forms[index] = el as InstanceType<typeof TransactionForm> | null)"
            :model-value="transaction"
            :categories="categories"
            hide-actions
            :loading="saving"
            @update:model-value="updateMultipleFormData(index, $event)"
          />
        </details>
      </div>
      <TransactionForm
        v-else
        :ref="(el) => (forms[0] = el as InstanceType<typeof TransactionForm> | null)"
        v-model="formData"
        :categories="categories"
        hide-actions
        :loading="saving"
      />
    </section>
    <template v-if="showPreview" #footer>
      <div class="totals" role="status">
        <p v-if="incomplete" class="text-red-700 dark:text-red-300">
          {{ t('entry.scanIncomplete') }}
        </p>
        <p v-else-if="detailedResult?.detectedAmount">
          <template v-if="difference"
            ><TriangleAlert :size="18" />{{
              t('access.receiptDiff', { amount: formatIDR(difference) })
            }}</template
          >
          <template v-else-if="detailedResult.confidenceLevel !== 'high'"
            ><TriangleAlert :size="17" />{{ t('scanCheck.verify') }}</template
          >
          <template v-else><Check :size="17" />{{ t('access.matched') }}</template>
        </p>
        <p v-else>{{ t('transaction.total') }}</p>
        <strong>{{ formatIDR(reviewTotal) }}</strong>
      </div>
      <label v-if="requiresCheck && isValid" class="mb-2 flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          v-model="confirmed"
          class="size-5 shrink-0 rounded-md border-[var(--muted)] text-[#79553c]"
        />
        {{ t('scanCheck.manual', { amount: formatIDR(reviewTotal) }) }}
      </label>
      <div class="flex gap-2">
        <BaseButton variant="secondary" :disabled="saving" @click="handleClose" class="flex-1">{{
          t('scanner.cancel')
        }}</BaseButton>
        <BaseButton
          :loading="saving"
          :disabled="isValid && requiresCheck && !confirmed"
          @click="handleSubmit"
          class="min-w-0 flex-[1.6] !px-2"
        >
          {{
            hasMultipleTransactions
              ? t('entry.save', { count: multipleFormData.length })
              : t('transaction.save')
          }}
        </BaseButton>
      </div>
    </template>
  </BottomSheet>

  <Teleport to="body">
    <div
      v-if="showFullscreenImage && previewImage"
      ref="fullscreen"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      :aria-label="t('access.photo')"
      class="photo-viewer"
      @keydown="onKey"
    >
      <h2 class="sr-only">{{ t('access.photo') }}</h2>
      <div class="controls">
        <button
          :aria-label="t('access.minus')"
          :disabled="imageScale <= 1"
          @click="zoom(imageScale - 0.5)"
        >
          <ZoomOut />
        </button>
        <button
          :aria-label="Math.round(imageScale * 100) + '% · ' + t('access.resetZoom')"
          @click="zoom(1)"
        >
          {{ Math.round(imageScale * 100) }}%
        </button>
        <button
          :aria-label="t('access.plus')"
          :disabled="imageScale >= 5"
          @click="zoom(imageScale + 0.5)"
        >
          <ZoomIn />
        </button>
        <button :aria-label="t('common.close')" class="ml-auto" @click="closeFullscreenImage">
          <X />
        </button>
      </div>
      <div
        ref="viewer"
        class="viewer"
        role="region"
        :tabindex="imageScale > 1 ? 0 : -1"
        :aria-label="t('access.pan')"
        @pointerdown="startDrag"
        @pointermove="moveDrag"
        @wheel="wheel"
      >
        <img
          draggable="false"
          :src="previewImage"
          :alt="t('access.photo')"
          :style="{ width: imageScale * 100 + '%', height: imageScale * 100 + '%' }"
        />
      </div>
      <div
        v-if="imageScale > 1"
        class="controls justify-center"
        role="group"
        :aria-label="t('access.pan')"
      >
        <button
          v-for="dir in directions"
          :key="dir.key"
          :aria-label="t(dir.label)"
          @click="pan(dir)"
        >
          <component :is="dir.icon" :size="20" />
        </button>
      </div>
    </div>
  </Teleport>
  <BottomSheet
    :is-open="showLimitInfo"
    :title="t('scanner.basicAccountLimit')"
    @close="showLimitInfo = false"
    :overlay-z-index="200"
  >
    <p class="mb-4 text-sm">
      {{
        t('scanner.basicAccountLimitDesc', {
          remaining: receiptUsageRemaining,
          max: receiptUsageMax,
        })
      }}
    </p>
    <BaseButton class="w-full" @click="onActivateLicense">{{
      t('scanner.activateLicense')
    }}</BaseButton>
  </BottomSheet>
</template>

<style scoped>
.pick {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: var(--ink);
  color: var(--paper);
  font-weight: 650;
  border-radius: 32px;
  min-height: 50px;
  padding: 10px 16px;
  width: 100%;
}
.pick.secondary {
  background: var(--subtle);
  color: var(--ink);
}
summary {
  list-style: none;
  display: flex;
  gap: 8px;
  align-items: center;
  min-height: 44px;
  font-size: 14px;
  cursor: pointer;
  font-weight: 600;
}
summary::-webkit-details-marker {
  display: none;
}
summary svg {
  flex: none;
  transition: transform 180ms var(--ease-out);
}
details[open] > summary svg {
  transform: rotate(180deg);
}
.scan-tips {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.5;
}
.scan-tips summary {
  justify-content: center;
  font-size: 13px;
}
.scan-result {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  border-radius: 20px;
  background: var(--subtle);
  padding: 14px 12px 4px;
}
.receipt-thumb {
  width: 54px;
  height: 68px;
  border-radius: 10px;
  position: relative;
  overflow: hidden;
}
.receipt-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.receipt-thumb svg {
  position: absolute;
  bottom: 3px;
  right: 3px;
  background: #261f1a;
  color: white;
  padding: 2px;
  border-radius: 6px;
}
.scan-retry,
.ordinal {
  display: grid;
  place-items: center;
  border-radius: 50%;
  width: 44px;
  height: 44px;
  background: var(--paper);
  color: var(--coffee);
}
.scan-tools {
  grid-column: 1/-1;
  min-width: 0;
}
.scan-tools details,
.scan-line {
  border-top: 1px solid var(--line);
}
.scan-tools summary {
  font-size: 13px;
  justify-content: space-between;
  color: var(--coffee);
}
.scan-line:first-child {
  border: 0;
}
.scan-line summary {
  padding: 11px 0;
  min-height: 62px;
}
.scan-line[open] {
  padding-bottom: 14px;
}
.ordinal {
  width: 28px;
  height: 28px;
  flex: none;
  background: var(--subtle);
  font-size: 12px;
}
.totals,
.totals p {
  display: flex;
  align-items: center;
  gap: 6px;
}
.totals {
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: 12px;
  line-height: 1.4;
  font-size: 13px;
  color: var(--coffee);
}
.totals p {
  flex: 1 0 min(100%, 8rem);
}
.totals svg {
  flex: none;
}
.totals strong {
  color: var(--ink);
  font-size: 16px;
  overflow-wrap: anywhere;
}
.photo-viewer {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  flex-direction: column;
  background: #161412;
  color: #faf8f4;
  padding: var(--safe-top) var(--safe-side) var(--safe-bottom);
}
.controls {
  display: flex;
  gap: 6px;
  padding: 12px;
  background: linear-gradient(115deg, #34271f, #211b17);
  border-bottom: 1px solid #ffffff24;
}
.controls button:last-child {
  background: var(--latte);
  color: #33251d;
}
.controls button {
  display: grid;
  place-items: center;
  min-width: 46px;
  height: 46px;
  padding: 0 9px;
  border-radius: 27px;
  background: #ffffff12;
  border: 1px solid #ffffff26;
  color: #fff;
}
.controls button:focus-visible {
  outline-color: #fff !important;
}
.controls button:disabled {
  opacity: 0.45;
}
.viewer {
  min-height: 0;
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  cursor: grab;
}
.viewer:focus-visible {
  outline-color: #fff !important;
  outline-offset: -4px;
  box-shadow: inset 0 0 0 6px #261b11;
}
.viewer:active {
  cursor: grabbing;
}
.viewer img {
  max-width: none;
  object-fit: contain;
  user-select: none;
}
</style>
