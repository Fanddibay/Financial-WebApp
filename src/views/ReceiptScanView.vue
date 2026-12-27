<script setup lang="ts">
import SplitProgress from '@/components/split/SplitProgress.vue'
import BillPosting from '@/components/split/BillPosting.vue'
import { useTransactionStore } from '@/stores/transaction'
import BillFees from '@/components/split/BillFees.vue'
import BillAvatar from '@/components/split/BillAvatar.vue'
import BillReview from '@/components/split/BillReview.vue'
import SplitShare from '@/components/split/SplitShare.vue'
import SplitBillSheet from '@/components/split/SplitBillSheet.vue'
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import PageHeader from '@/components/layout/PageHeader.vue'
import ReceiptGuide from '@/components/transactions/ReceiptGuide.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import CurrencyInput from '@/components/ui/CurrencyInput.vue'
import { formatIDR } from '@/utils/currency'
import ReceiptCheck from '@/components/transactions/ReceiptCheck.vue'
import type { ReceiptParseResult } from '@/utils/receiptParser'
import { extractReceiptItems } from '@/services/receiptOcrService'
import { useSplitStore } from '@/stores/split'
import { usePocketStore } from '@/stores/pocket'
import { useTokenStore } from '@/stores/token'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { computeItemizedParticipantShares, getMyPortion } from '@/services/splitService'

import { MAIN_POCKET_ID } from '@/services/pocketService'
import type { Split, SplitItem } from '@/types/split'
import { useToastStore } from '@/stores/toast'
import { isHeicFile } from '@/utils/heicConverter'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const splitStore = useSplitStore()
const pocketStore = usePocketStore()
const transactions = useTransactionStore()
const tokenStore = useTokenStore()
const { getActivePockets } = usePocketLimits()
const toast = useToastStore()

type Step = 'capture' | 'review' | 'people' | 'assign' | 'summary' | 'success'

interface ReviewRow {
  id: string
  name: string
  qty: number
  unit_price: number
  shared?: boolean
  divided?: boolean
}

interface ParticipantRow {
  id: string
  name: string
  isMe: boolean
}

function genId() {
  return `r-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

const step = ref<Step>('capture')
const mode = computed(() => (route.query.mode === 'upload' ? 'upload' : 'camera'))

const previewUrl = ref<string | null>(null)
const selectedFile = ref<File | null>(null)
const processing = ref(false)
const ocrError = ref<string | null>(null)
const showBlurWarning = ref(false)

const scanResult = ref<ReceiptParseResult>()
const detectedTotal = computed(() => scanResult.value?.detectedAmount ?? 0)
const confirmed = ref(false)
const reviewItems = ref<ReviewRow[]>([])
const participants = ref<ParticipantRow[]>([
  { id: genId(), name: t('split.you'), isMe: true },
  { id: genId(), name: '', isMe: false },
])
/** itemId -> participant id -> qty assigned (allows splitting one item across people when qty > 1) */
const allocation = ref<Record<string, Record<string, number>>>({})

const placeName = ref('')
const taxPercent = ref(0)
const servicePercent = ref(0)
const excludeServiceForMe = ref(false)
const splitTaxAndServiceEqually = ref(false)
const pocketId = ref(MAIN_POCKET_ID)
const createdSplit = ref<Split | null>(null)
const manual = ref(false)
const discount = ref(0)
onUnmounted(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

function effectiveQty(row: ReviewRow): number {
  return row.qty < 1 ? 1 : row.qty
}

const activePockets = computed(() =>
  getActivePockets(pocketStore.pockets, tokenStore.isLicenseActive),
)
const pocket = computed(() => activePockets.value.find((p) => p.id === pocketId.value))
const reviewValid = computed(() => {
  if (reviewItems.value.length === 0) return false
  return (
    Number.isSafeInteger(subtotal.value) &&
    reviewItems.value.every(
      (i) => i.name.trim() !== '' && Number.isSafeInteger(i.qty) && i.qty >= 1 && i.unit_price > 0,
    )
  )
})

function assignedTotalForItem(itemId: string): number {
  const row = reviewItems.value.find((r) => r.id === itemId)
  if (!row) return 0
  if (row.shared) return effectiveQty(row)
  const perPerson = allocation.value[itemId]
  if (!perPerson) return 0
  return participants.value.reduce((s, p) => s + (perPerson[p.id] ?? 0), 0)
}

function remainingForItem(itemId: string): number {
  const row = reviewItems.value.find((r) => r.id === itemId)
  if (!row) return 0
  return Math.max(0, effectiveQty(row) - assignedTotalForItem(itemId))
}

function allocationForPersonItem(itemId: string, personId: string): number {
  return allocation.value[itemId]?.[personId] ?? 0
}

const totalUnitsToAssign = computed(() =>
  reviewItems.value.reduce((s, r) => s + effectiveQty(r), 0),
)
const totalUnitsAssigned = computed(() =>
  reviewItems.value.reduce((s, row) => s + assignedTotalForItem(row.id), 0),
)
const allFullyAssigned = computed(
  () =>
    reviewItems.value.length > 0 &&
    reviewItems.value.every((row) => assignedTotalForItem(row.id) === effectiveQty(row)),
)

const itemsForSplit = computed<SplitItem[]>(() => {
  const out: SplitItem[] = []
  for (const row of reviewItems.value) {
    if (row.shared && participants.value[0]) {
      out.push({
        name: row.name.trim(),
        qty: row.qty,
        unit_price: row.unit_price,
        price: row.qty * row.unit_price,
        shared: true,
        participant_name: participants.value[0].name,
      })
      continue
    }
    const perPerson = allocation.value[row.id]
    if (!perPerson) continue
    for (const p of participants.value) {
      const q = perPerson[p.id] ?? 0
      if (q > 0) {
        out.push({
          name: row.name.trim(),
          qty: q,
          unit_price: row.unit_price,
          price: q * row.unit_price,
          participant_name: p.name,
        })
      }
    }
  }
  return out
})

const participantNames = computed(() =>
  participants.value.map((p) => ({ name: p.name, isMe: p.isMe })),
)

const computedParticipants = computed(() =>
  computeItemizedParticipantShares(
    itemsForSplit.value,
    participantNames.value,
    taxPercent.value,
    servicePercent.value,
    excludeServiceForMe.value,
    splitTaxAndServiceEqually.value,
    discount.value,
  ),
)

const duplicateName = computed(() => {
  const names = participants.value.map((p) => p.name.trim().toLowerCase()).filter(Boolean)
  return new Set(names).size !== names.length
})
const validRates = computed(
  () =>
    [taxPercent.value, servicePercent.value].every(
      (value) => Number.isFinite(value) && value >= 0 && value <= 100,
    ) &&
    Number.isSafeInteger(finalTotal.value) &&
    finalTotal.value > 0,
)
const subtotal = computed(() =>
  reviewItems.value.reduce((s, i) => s + effectiveQty(i) * i.unit_price, 0),
)
const taxAmount = computed(() => Math.round((subtotal.value * taxPercent.value) / 100))
const serviceAmount = computed(() => Math.round((subtotal.value * servicePercent.value) / 100))
const finalTotal = computed(
  () => subtotal.value + taxAmount.value + serviceAmount.value - discount.value,
)
const requiresCheck = computed(
  () =>
    !!detectedTotal.value &&
    (finalTotal.value !== detectedTotal.value || scanResult.value?.confidenceLevel !== 'high'),
)
watch([finalTotal, scanResult, step], () => {
  confirmed.value = false
})
function assignedTo(row: ReviewRow) {
  if (row.shared) return 'shared'
  if (row.divided) return 'portions'
  return Object.keys(allocation.value[row.id] ?? {})[0] ?? ''
}
function assignOrder(row: ReviewRow, value: string) {
  row.shared = value === 'shared'
  row.divided = value === 'portions'
  if (row.shared || row.divided) return
  allocation.value[row.id] = value ? { [value]: row.qty } : {}
}

function setAllocationQty(itemId: string, personId: string, qty: number) {
  const row = reviewItems.value.find((r) => r.id === itemId)
  if (!row) return
  const maxQty = effectiveQty(row)
  const currentTotal = assignedTotalForItem(itemId)
  const currentForPerson = allocationForPersonItem(itemId, personId)
  const otherTotal = currentTotal - currentForPerson
  const clamped = Math.max(0, Math.min(qty, maxQty - otherTotal))
  const next = { ...allocation.value }
  if (!next[itemId]) next[itemId] = {}
  if (clamped === 0) {
    const rest = { ...next[itemId] }
    delete rest[personId]
    next[itemId] = Object.keys(rest).length ? rest : {}
  } else {
    next[itemId] = { ...next[itemId], [personId]: clamped }
  }
  if (Object.keys(next[itemId]).length === 0) delete next[itemId]
  allocation.value = next
}

function incrementAllocation(itemId: string, personId: string) {
  const current = allocationForPersonItem(itemId, personId)
  const remaining = remainingForItem(itemId)
  if (remaining <= 0) return
  setAllocationQty(itemId, personId, current + 1)
}

function decrementAllocation(itemId: string, personId: string) {
  const current = allocationForPersonItem(itemId, personId)
  if (current <= 0) return
  setAllocationQty(itemId, personId, current - 1)
}

const fileInput = ref<HTMLInputElement | null>(null)

function triggerFileInput() {
  fileInput.value?.click()
}

function retakeOrReupload() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
  }
  selectedFile.value = null
  ocrError.value = null
  showBlurWarning.value = false
  if (fileInput.value) fileInput.value.value = ''
  nextTick(() => triggerFileInput())
}

function onFileSelected(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || processing.value) return
  if (isHeicFile(file)) {
    ocrError.value = t('bill.heic')
    return
  }
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
  step.value = 'capture'
  ocrError.value = null
  runOcr()
}

function runOcr() {
  if (!selectedFile.value || processing.value) return
  processing.value = true
  ocrError.value = null
  showBlurWarning.value = false
  extractReceiptItems(selectedFile.value, previewUrl.value ?? undefined)
    .then((res) => {
      const rows: ReviewRow[] = res.items.map((i) => ({
        id: genId(),
        name: res.parseResult.items?.length ? i.name : t('bill.receiptItem'),
        qty: i.qty,
        unit_price: i.unit_price,
      }))
      if (rows.length === 0) {
        rows.push({
          id: genId(),
          name: t('bill.receiptItem'),
          qty: 1,
          unit_price: res.parseResult.detectedAmount || 0,
        })
      }
      scanResult.value = res.parseResult
      discount.value = res.parseResult.billDiscount ?? 0
      taxPercent.value = 0
      servicePercent.value = 0
      splitTaxAndServiceEqually.value = false
      excludeServiceForMe.value = false
      allocation.value = {}
      reviewItems.value = rows
      if (res.confidence < 50 && res.text.trim().length > 20) {
        showBlurWarning.value = true
      }
      step.value = 'review'
    })
    .catch((err) => {
      ocrError.value =
        err?.message === 'Image too small'
          ? t('scanner.imageTooSmall')
          : err?.message === 'OCR timeout'
            ? t('scanner.workerTimeout')
            : t('receiptScan.ocrFailedMessage')
    })
    .finally(() => {
      processing.value = false
    })
}

function addReviewRow() {
  reviewItems.value = [...reviewItems.value, { id: genId(), name: '', qty: 1, unit_price: 0 }]
}

function removeReviewRow(id: string) {
  reviewItems.value = reviewItems.value.filter((r) => r.id !== id)
  const next = { ...allocation.value }
  delete next[id]
  allocation.value = next
}

function updateReviewRow(id: string, updates: Partial<ReviewRow>) {
  const old = reviewItems.value.find((row) => row.id === id)
  if (updates.qty !== undefined && old?.qty !== updates.qty) {
    delete allocation.value[id]
    updates.divided = false
  }
  reviewItems.value = reviewItems.value.map((r) => (r.id === id ? { ...r, ...updates } : r))
}

function onQtyBlur(row: ReviewRow) {
  if (row.qty < 1) {
    updateReviewRow(row.id, { qty: 1 })
  }
}

function addParticipant() {
  let person = participants.value.find((p) => !p.name.trim())
  if (!person) {
    person = { id: genId(), name: '', isMe: false }
    participants.value.push(person)
  }
  const id = person.id
  nextTick(() => document.getElementById(id)?.focus())
}

function removeParticipant(index: number) {
  const p = participants.value[index]
  if (p?.isMe || participants.value.length <= 1) return
  const name = p?.id
  participants.value = participants.value.filter((_, i) => i !== index)
  if (name) {
    const next: Record<string, Record<string, number>> = {}
    for (const [itemId, perPerson] of Object.entries(allocation.value)) {
      const rest = { ...perPerson }
      delete rest[name]
      if (Object.keys(rest).length > 0) next[itemId] = rest
    }
    allocation.value = next
  }
}

const peopleValid = computed(
  () =>
    participants.value.length >= 2 &&
    !duplicateName.value &&
    participants.value.every((person) => person.name.trim()),
)

const stepBody = ref<HTMLElement>()
watch(step, async () => {
  await nextTick()
  document.querySelector('.app-shell > main')?.scrollTo({ top: 0 })
  stepBody.value?.focus({ preventScroll: true })
})

function goBack() {
  if (splitStore.loading || step.value === 'capture') return
  if (step.value === 'review') step.value = 'capture'
  else if (step.value === 'people') step.value = 'review'
  else if (step.value === 'assign') step.value = 'people'
  else if (step.value === 'summary') step.value = 'assign'
}

function nextStep() {
  if (step.value === 'review' && reviewValid.value) step.value = 'people'
  else if (step.value === 'people' && peopleValid.value) {
    for (const person of participants.value) person.name = person.name.trim()
    step.value = 'assign'
  } else if (step.value === 'assign' && allFullyAssigned.value && validRates.value)
    step.value = 'summary'
}

async function submitSplit() {
  if (
    splitStore.loading ||
    step.value !== 'summary' ||
    (requiresCheck.value && !confirmed.value) ||
    !reviewValid.value ||
    !peopleValid.value ||
    !allFullyAssigned.value ||
    !validRates.value ||
    !pocket.value
  )
    return
  if (!tokenStore.canUseSplitBill()) {
    const info = tokenStore.getSplitBillUsageInfo()
    toast.error(t('split.basicLimitWait', { days: info.daysRemaining }))
    return
  }
  const validItems = itemsForSplit.value.filter(
    (i) => i.name.trim() && i.price > 0 && i.participant_name,
  )
  if (validItems.length === 0 || participantNames.value.length < 2) return
  try {
    const split = await splitStore.createSplitItemized(
      placeName.value.trim(),
      validItems,
      participantNames.value,
      taxPercent.value,
      servicePercent.value,
      excludeServiceForMe.value,
      pocket.value.id,
      splitTaxAndServiceEqually.value,
      discount.value,
    )
    createdSplit.value = split
    step.value = 'success'
    tokenStore.recordSplitBillUse()
  } catch {
    toast.error(t('transaction.saveFailed'))
  }
}

function handleDone() {
  router.push('/')
}

const stepTitles: Record<Step, string> = {
  capture: t('mobile.capture'),
  review: t('receiptScan.reviewTitle'),
  people: t('easySplit.people'),
  assign: t('easySplit.assign'),
  summary: t('bill.review'),
  success: t('bill.saved'),
}

const stepOrder: Step[] = ['review', 'people', 'assign', 'summary']
const currentStepIndex = computed(() => stepOrder.indexOf(step.value))

onMounted(() => {
  pocketStore.fetchPockets()
  void transactions.fetchTransactions()
  if (step.value === 'capture' && route.query.mode) {
    nextTick(() => triggerFileInput())
  }
})
</script>

<template>
  <div class="fp-page">
    <PageHeader
      :title="stepTitles[step]"
      :show-back="step !== 'success' && step !== 'capture'"
      :on-back="goBack"
    />

    <SplitProgress
      v-if="currentStepIndex >= 0"
      class="mx-auto max-w-lg"
      :now="currentStepIndex + 1"
      :total="stepOrder.length"
    />
    <div
      ref="stepBody"
      :key="step"
      tabindex="-1"
      role="group"
      :aria-label="stepTitles[step]"
      class="mx-auto max-w-lg pb-12 pt-4 reveal-section"
    >
      <!-- Step: Capture (no back; file picker opens automatically) -->
      <div
        v-if="step === 'capture'"
        class="card space-y-4"
        :class="{ 'camera-guide': !previewUrl }"
      >
        <input
          ref="fileInput"
          type="file"
          accept="image/jpeg,image/png,image/jpg,image/webp"
          :capture="mode === 'camera' ? 'environment' : undefined"
          class="hidden"
          @change="onFileSelected"
        />

        <ReceiptGuide v-if="!previewUrl" />

        <div v-if="!previewUrl" class="flex flex-col gap-3">
          <p v-if="ocrError" role="alert">{{ ocrError }}</p>
          <BaseButton variant="primary" class="w-full" @click="triggerFileInput">
            <font-awesome-icon
              :icon="['fas', mode === 'camera' ? 'camera' : 'upload']"
              class="mr-2 h-5 w-5"
            />
            {{ mode === 'camera' ? t('split.takePhotoOption') : t('split.uploadOption') }}
          </BaseButton>
          <button
            type="button"
            class="text-sm text-slate-500 underline hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
            @click="router.push('/')"
          >
            {{ t('receiptScan.cancel') }}
          </button>
        </div>

        <div v-else class="space-y-4">
          <div
            class="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
          >
            <img
              :src="previewUrl"
              :alt="t('access.photo')"
              class="h-auto w-full object-contain max-h-72"
            />
          </div>

          <div class="flex flex-wrap gap-2">
            <BaseButton
              variant="secondary"
              size="sm"
              :disabled="processing"
              @click="retakeOrReupload"
            >
              <font-awesome-icon
                :icon="['fas', mode === 'camera' ? 'camera' : 'upload']"
                class="mr-2 h-4 w-4"
              />
              {{ t('receiptScan.retakeUploadAgain') }}
            </BaseButton>
            <button
              type="button"
              class="text-sm text-slate-500 underline hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
              @click="router.push('/')"
            >
              {{ t('receiptScan.cancel') }}
            </button>
          </div>

          <div
            v-if="processing"
            class="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-12 dark:border-slate-700 dark:bg-slate-800"
          >
            <div
              class="h-10 w-10 animate-spin rounded-full border-2 border-brand border-t-transparent"
            />
            <p class="text-sm font-medium text-slate-700 dark:text-slate-300">
              {{ t('receiptScan.readingReceipt') }}
            </p>
          </div>

          <div
            v-else-if="ocrError"
            class="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20"
          >
            <p class="text-sm font-medium text-red-800 dark:text-red-200">
              {{ t('receiptScan.ocrFailedTitle') }}
            </p>
            <p class="mt-1 text-sm text-red-700 dark:text-red-300">
              {{ ocrError }}
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <BaseButton variant="secondary" size="sm" @click="runOcr">
                {{ t('receiptScan.tryAgain') }}
              </BaseButton>
              <BaseButton variant="ghost" size="sm" @click="retakeOrReupload">
                {{ t('receiptScan.retakeUploadAgain') }}
              </BaseButton>
              <BaseButton variant="ghost" size="sm" @click="manual = true">
                {{ t('receiptScan.switchToManual') }}
              </BaseButton>
            </div>
          </div>
        </div>
      </div>

      <!-- Step: Review -->
      <div v-else-if="step === 'review'" class="space-y-4">
        <p
          v-if="showBlurWarning"
          class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200"
        >
          {{ t('receiptScan.blurWarning') }}
        </p>
        <p class="text-sm text-slate-600 dark:text-slate-400">
          {{ t('receiptScan.reviewSubtitle') }}
        </p>

        <div class="rounded-[20px] bg-[var(--subtle)] p-4 text-sm">
          <ReceiptCheck v-if="scanResult" :result="scanResult" />
          <div v-if="!detectedTotal || finalTotal !== detectedTotal" role="status">
            <p class="mt-2 flex flex-wrap justify-between gap-2">
              {{ t('split.finalTotal')
              }}<strong class="tabular-nums">{{ formatIDR(finalTotal) }}</strong>
            </p>
            <p v-if="detectedTotal" class="mt-2 text-[var(--coffee)]">
              {{ t('mobile.checkReceipt') }}
            </p>
          </div>
        </div>
        <div class="space-y-2">
          <div v-for="row in reviewItems" :key="row.id" class="card space-y-3">
            <div class="flex items-center gap-2">
              <input
                v-model="row.name"
                type="text"
                :aria-label="t('receiptScan.itemName')"
                :placeholder="t('receiptScan.itemName')"
                class="min-w-0 flex-1 rounded-xl border-[var(--line)] bg-[var(--subtle)] px-3"
                @input="
                  updateReviewRow(row.id, { name: ($event.target as HTMLInputElement).value })
                "
              />
              <button
                type="button"
                class="size-11 shrink-0 rounded-full bg-[var(--subtle)] text-red-700 dark:text-red-300"
                :aria-label="t('common.delete')"
                @click="removeReviewRow(row.id)"
              >
                <font-awesome-icon :icon="['fas', 'trash']" class="size-4" />
              </button>
            </div>
            <div class="grid grid-cols-[minmax(0,1fr)_4.5rem] items-end gap-2">
              <CurrencyInput
                :model-value="row.unit_price"
                :label="t('mobile.unitPrice')"
                @update:model-value="(v: number) => updateReviewRow(row.id, { unit_price: v })"
              />
              <label class="text-sm font-semibold"
                >{{ t('mobile.qty') }}
                <input
                  :value="row.qty"
                  type="number"
                  inputmode="numeric"
                  min="1"
                  class="mt-1.5 h-[52px] w-full rounded-2xl border-[var(--line)] bg-[var(--subtle)] px-2 text-center"
                  @input="
                    updateReviewRow(row.id, {
                      qty: Number(($event.target as HTMLInputElement).value),
                    })
                  "
                  @blur="onQtyBlur(row)"
                />
              </label>
            </div>
            <p class="flex flex-wrap justify-between gap-2 text-sm text-[var(--muted)]">
              {{ t('split.subtotal') }}
              <strong class="tabular-nums">{{
                formatIDR(effectiveQty(row) * row.unit_price)
              }}</strong>
            </p>
          </div>
          <BaseButton variant="ghost" class="w-full border border-dashed" @click="addReviewRow">
            <font-awesome-icon :icon="['fas', 'plus']" class="mr-2 h-4 w-4" />
            {{ t('receiptScan.addRow') }}
          </BaseButton>
        </div>

        <div class="flex flex-wrap gap-2 justify-end">
          <BaseButton variant="ghost" @click="goBack">
            {{ t('receiptScan.back') }}
          </BaseButton>
          <BaseButton variant="primary" :disabled="!reviewValid" @click="nextStep">
            {{ t('receiptScan.continueAddPeople') }}
          </BaseButton>
        </div>
      </div>

      <!-- Step: People -->
      <div v-else-if="step === 'people'" class="space-y-4">
        <p v-if="duplicateName" role="alert" class="text-sm text-red-700 dark:text-red-300">
          {{ t('mobile.uniqueNames') }}
        </p>

        <div class="space-y-2">
          <div
            v-for="(p, idx) in participants"
            :key="p.id"
            class="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"
          >
            <BillAvatar :name="p.name" :index="idx" />
            <strong v-if="p.isMe" class="text-sm">{{ t('split.you') }}</strong>
            <input
              v-else
              v-model="p.name"
              :id="p.id"
              :aria-label="t('split.participantName') + ' ' + (idx + 1)"
              type="text"
              maxlength="60"
              autocomplete="off"
              :placeholder="t('bill.friend')"
              class="min-h-11 min-w-0 flex-1 rounded-xl border-0 bg-[var(--subtle)] px-3"
            />
            <button
              v-if="!p.isMe"
              type="button"
              class="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-slate-700 dark:hover:text-red-400"
              :aria-label="t('common.delete') + ' ' + (p.name || t('bill.friend'))"
              @click="removeParticipant(idx)"
            >
              <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4" />
            </button>
          </div>
          <BaseButton variant="ghost" class="w-full border border-dashed" @click="addParticipant">
            <font-awesome-icon :icon="['fas', 'user-plus']" class="mr-2 h-4 w-4" />
            {{ t('receiptScan.addPerson') }}
          </BaseButton>
        </div>

        <div class="flex flex-wrap gap-2 justify-end">
          <BaseButton variant="ghost" @click="goBack">
            {{ t('receiptScan.back') }}
          </BaseButton>
          <BaseButton variant="primary" :disabled="!peopleValid" @click="nextStep">
            {{ t('receiptScan.continueToAssign') }}
          </BaseButton>
        </div>
      </div>

      <div v-else-if="step === 'assign'" class="space-y-4">
        <p class="text-sm text-[var(--muted)]">{{ t('easySplit.assignment') }}</p>
        <article v-for="row in reviewItems" :key="row.id" class="order card space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            <strong class="min-w-0 flex-1">{{ row.name }}</strong>
            <strong class="tabular-nums">{{ formatIDR(row.qty * row.unit_price) }}</strong>
          </div>
          <div class="flex items-center justify-between gap-3 text-[13px] text-[var(--muted)]">
            <span>{{ row.qty }} × {{ formatIDR(row.unit_price) }}</span>
            <span class="font-semibold text-[var(--coffee)]">{{
              remainingForItem(row.id)
                ? t('easySplit.remaining', { count: remainingForItem(row.id) })
                : '✓ ' + t('easySplit.assigned')
            }}</span>
          </div>
          <select
            :value="assignedTo(row)"
            :aria-label="t('easySplit.itemFor', { name: row.name })"
            class="min-h-12 w-full rounded-2xl border-[var(--line)] bg-[var(--subtle)]"
            @change="assignOrder(row, ($event.target as HTMLSelectElement).value)"
          >
            <option value="">{{ t('easySplit.unassigned') }}</option>
            <option v-for="p in participants" :key="p.id" :value="p.id">{{ p.name }}</option>
            <option value="shared">{{ t('bill.allShare') }}</option>
            <option v-if="row.qty > 1" value="portions">{{ t('easySplit.byUnit') }}</option>
          </select>
          <div v-if="row.divided" class="reveal-section space-y-2">
            <div v-for="(p, i) in participants" :key="p.id" class="flex items-center gap-2 text-sm">
              <BillAvatar :index="i" :name="p.name" />
              <strong class="min-w-0 flex-1">{{ p.name }}</strong>
              <div class="order-stepper">
                <button
                  type="button"
                  :aria-label="t('mobile.reduce') + ' · ' + row.name + ' · ' + p.name"
                  :disabled="!allocationForPersonItem(row.id, p.id)"
                  @click="decrementAllocation(row.id, p.id)"
                >
                  −
                </button>
                <span>{{ allocationForPersonItem(row.id, p.id) }}</span>
                <button
                  type="button"
                  :aria-label="t('mobile.add') + ' · ' + row.name + ' · ' + p.name"
                  :disabled="!remainingForItem(row.id)"
                  @click="incrementAllocation(row.id, p.id)"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </article>
        <p class="text-sm font-semibold" role="status">
          {{
            t('receiptScan.itemsAssigned', {
              assigned: totalUnitsAssigned,
              total: totalUnitsToAssign,
            })
          }}
        </p>
        <div v-if="totalUnitsAssigned" class="space-y-2 rounded-2xl bg-[var(--paper)] p-4 text-sm">
          <div
            v-for="person in computedParticipants"
            :key="person.name"
            class="flex flex-wrap justify-between gap-2 [overflow-wrap:anywhere]"
          >
            <span>{{ person.name }}</span
            ><strong class="tabular-nums">{{ formatIDR(person.subtotal ?? 0) }}</strong>
          </div>
        </div>
        <BillFees
          v-model:tax="taxPercent"
          v-model:service="servicePercent"
          v-model:equal="splitTaxAndServiceEqually"
          v-model:exempt="excludeServiceForMe"
          v-model:discount="discount"
          :subtotal="subtotal"
        />
        <p
          v-if="detectedTotal && detectedTotal !== finalTotal"
          role="status"
          class="text-sm text-[var(--coffee)]"
        >
          {{ t('mobile.receiptTotal') }} · {{ formatIDR(detectedTotal) }}.
          {{ t('mobile.checkReceipt') }}
        </p>
        <div class="flex flex-wrap justify-end gap-2">
          <BaseButton variant="ghost" @click="goBack">{{ t('nav.back') }}</BaseButton>
          <BaseButton :disabled="!validRates || !allFullyAssigned" @click="nextStep">{{
            t('bill.review')
          }}</BaseButton>
        </div>
      </div>

      <!-- Step: Summary -->
      <div v-else-if="step === 'summary'" class="space-y-4">
        <BillReview
          :people="computedParticipants"
          :items="itemsForSplit"
          :place="placeName"
          :total="finalTotal"
        />
        <BillPosting
          v-model:place="placeName"
          v-model:pocket-id="pocketId"
          :pockets="activePockets"
          :share="getMyPortion(computedParticipants)"
        />
        <div v-if="requiresCheck" class="rounded-2xl bg-[var(--subtle)] p-4 text-sm">
          <p v-if="finalTotal !== detectedTotal">
            {{ t('mobile.receiptTotal') }} · {{ formatIDR(detectedTotal) }}
          </p>
          <p v-else>{{ t('scanCheck.uncertain') }}</p>
          <label class="mt-1 flex min-h-11 items-center gap-2">
            <input
              v-model="confirmed"
              type="checkbox"
              class="size-5 shrink-0 rounded-md border-[var(--muted)] text-[#79553c]"
            />
            {{ t('scanCheck.manual', { amount: formatIDR(finalTotal) }) }}
          </label>
        </div>
        <div class="flex flex-wrap gap-2 justify-end">
          <BaseButton variant="ghost" @click="goBack">
            {{ t('receiptScan.back') }}
          </BaseButton>
          <BaseButton
            variant="primary"
            class="font-semibold"
            :loading="splitStore.loading"
            :disabled="!pocket || (requiresCheck && !confirmed)"
            @click="submitSplit"
          >
            {{ t('bill.save') }}
          </BaseButton>
        </div>
      </div>

      <!-- Step: Success -->
      <div v-else-if="step === 'success' && createdSplit" class="space-y-4">
        <BillReview
          :people="createdSplit.participants"
          :items="createdSplit.items"
          :place="createdSplit.place_name"
          :total="finalTotal"
        />
        <SplitShare :split="createdSplit" />
        <BaseButton
          class="w-full"
          @click="router.replace({ name: 'split-history-detail', params: { id: createdSplit.id } })"
          >{{ t('bill.track') }}</BaseButton
        >
        <BaseButton variant="secondary" class="w-full" @click="handleDone">{{
          t('receiptScan.done')
        }}</BaseButton>
      </div>
    </div>
    <SplitBillSheet :is-open="manual" @close="manual = false" />
  </div>
</template>

<style scoped>
.order {
  overflow-wrap: anywhere;
}
.order-stepper {
  display: flex;
  align-items: center;
  border-radius: 16px;
  background: var(--subtle);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.order-stepper button {
  min-width: 44px;
  min-height: 44px;
  font-size: 19px;
  color: var(--coffee);
}
.order-stepper span {
  min-width: 22px;
  text-align: center;
}
.order-stepper button:disabled {
  opacity: 0.4;
}
.camera-guide {
  text-align: center;
  padding: clamp(18px, 5vw, 32px);
}
</style>
