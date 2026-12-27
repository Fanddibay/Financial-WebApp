<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  ArrowRight,
  Check,
  Info,
  Pencil,
  Undo2,
  ChevronDown,
  Coffee,
  ShoppingBag,
  Wallet,
  PenLine,
  ArrowUpRight,
  ArrowDownLeft,
  BriefcaseBusiness,
  Gift,
  CalendarDays,
} from '@lucide/vue'
import AlertModal from '@/components/ui/AlertModal.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { localDate } from '@/utils/localDate'
import { parseTextInput } from '@/utils/textParser'
import { categoryLabel } from '@/utils/categories'
import { entryErrors } from '@/utils/transactionEntry'
import { formatIDR } from '@/utils/currency'
import { useEntrySave } from '@/composables/useEntrySave'
import type { TransactionFormData } from '@/types/transaction'
import type { AddTransactionPayload } from '@/composables/useAddTransactionFlow'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { useTokenStore } from '@/stores/token'

const { t, locale } = useI18n()
const props = defineProps<{
  isOpen: boolean
  lockedPocketId?: string
  lockedGoalId?: string
  originRoute?: string
}>()
const emit = defineEmits<{
  close: []
  'edit-navigate': []
  'submit-complete': [payload?: AddTransactionPayload]
}>()
const router = useRouter()
const tokenStore = useTokenStore()
const payment = usePaymentModalStore()
const { saving, duplicateDialog, saveEntries, saveError } = useEntrySave()
const inputText = ref('')
const preview = ref<TransactionFormData>()
const failed = ref(false)
const amountUncertain = ref(false)
const showLimit = ref(false)
const failure = ref('')
const textarea = ref<HTMLTextAreaElement>()
const remaining = computed(() => tokenStore.getRemainingUsage('text'))
const examples = computed(() => {
  if (locale.value === 'en')
    return props.lockedGoalId
      ? ['Salary Rp 5,000,000', 'Bonus 500k', 'Freelance 350k yesterday']
      : ['Buy coffee 25k yesterday', 'Salary Rp 5,000,000', 'Pay internet 350k']
  return props.lockedGoalId
    ? ['Gaji masuk 5 juta', 'Bonus 1,5jt', 'Freelance 350rb kemarin']
    : ['Beli kopi 25rb kemarin', 'Gaji masuk 5 juta', 'Belanja 1 juta 200 ribu']
})

const reviewPanel = ref<HTMLElement>()
const detected = computed(() =>
  parseTextInput(inputText.value.trim(), props.lockedGoalId ? 'income' : undefined),
)
const detectedDate = computed(() => detected.value.data.date)
const examplesIcons = computed(() =>
  props.lockedGoalId ? [Wallet, Gift, BriefcaseBusiness] : [Coffee, Wallet, ShoppingBag],
)
function dateLabel(value: string) {
  return value === localDate()
    ? t('access.today')
    : new Date(value + 'T00:00:00').toLocaleDateString(locale.value === 'id' ? 'id-ID' : 'en-GB', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
}
function review() {
  if (!inputText.value.trim() || saving.value) return
  if (!tokenStore.canUseTextInput()) {
    showLimit.value = true
    return
  }
  const parsed = parseTextInput(inputText.value.trim(), props.lockedGoalId ? 'income' : undefined)
  const row: TransactionFormData = {
    type: parsed.data.type === 'income' ? 'income' : 'expense',
    amount: parsed.data.amount ?? 0,
    description: parsed.data.description?.trim() ?? '',
    category: categoryLabel(parsed.data.category ?? '', locale.value),
    date: parsed.data.date ?? '',
    pocketId: props.lockedPocketId || MAIN_POCKET_ID,
    goalId: props.lockedGoalId,
  }
  failed.value = !parsed.success || !!Object.keys(entryErrors(row)).length
  if (failed.value) {
    textarea.value?.focus()
    return
  }
  amountUncertain.value = parsed.confidence.amount === 'low'
  preview.value = row
  nextTick(() => {
    const body = reviewPanel.value?.closest('.sheet-body')
    if (body) body.scrollTop = 0
    reviewPanel.value?.focus({ preventScroll: true })
  })
}

function changeText() {
  preview.value = undefined
  failed.value = false
  nextTick(() => textarea.value?.focus())
}
function edit() {
  if (!preview.value || saving.value) return
  const { amount, date, type, description, category } = preview.value
  // The route only needs the destination. Consume the private prefill once on mount.
  const query = {
    from: 'text-input',
    returnTo: props.originRoute,
    pocketId: props.lockedPocketId,
    goalId: props.lockedGoalId,
  }
  emit('edit-navigate')
  void router.push({
    path: '/transactions/new',
    query,
    state: { prefill: { amount, date, type, description, category } },
  })
}
async function submit() {
  const row = preview.value
  if (!row || saving.value || !props.isOpen) return
  if (!tokenStore.canUseTextInput()) {
    showLimit.value = true
    return
  }
  try {
    if (!(await saveEntries([row]))) return
    tokenStore.recordTextInput()
    preview.value = undefined
    const type = row.type === 'income' ? 'income' : 'expense'
    emit(
      'submit-complete',
      row.goalId
        ? { goalId: row.goalId, amount: row.amount, type }
        : { pocketId: row.pocketId, amount: row.amount, type },
    )
    emit('close')
  } catch (error) {
    failure.value = saveError(error)
  }
}
watch(
  () => props.isOpen,
  (open) => {
    if (!open) return
    showLimit.value = false
    failure.value = ''
    inputText.value = ''
    failed.value = false
    preview.value = undefined
    // Leave the examples visible above the on-screen keyboard until the user taps.
    if (window.matchMedia('(pointer: fine)').matches) nextTick(() => textarea.value?.focus())
  },
  { immediate: true },
)

function useExample(example: string) {
  inputText.value = example
  review()
}

function openUpgrade() {
  showLimit.value = false
  payment.openPaymentModal()
}
</script>

<template>
  <BottomSheet
    :is-open="isOpen"
    :title="t(preview ? 'textInput.previewTitle' : 'textInput.title')"
    @close="!saving && emit('close')"
  >
    <template #header-actions>
      <button
        v-if="!tokenStore.isLicenseActive"
        type="button"
        class="usage"
        :aria-label="
          remaining + '/' + tokenStore.MAX_BASIC_USAGE + ' · ' + t('textInput.usageLabelTap')
        "
        aria-haspopup="dialog"
        @click="showLimit = true"
      >
        <Info :size="15" /> {{ remaining }}/{{ tokenStore.MAX_BASIC_USAGE }}
      </button>
    </template>

    <div v-if="!preview" class="text-entry reveal-section">
      <div class="notebook">
        <label for="entry-text" class="flex items-center gap-2 text-sm font-bold">
          <PenLine :size="18" />
          {{ t(lockedGoalId ? 'access.inputGoal' : 'access.input') }}
        </label>
        <textarea
          id="entry-text"
          ref="textarea"
          v-model="inputText"
          rows="2"
          maxlength="500"
          autocomplete="off"
          enterkeyhint="enter"
          :placeholder="t(lockedGoalId ? 'entry.exampleGoal' : 'access.inputExample')"
          :aria-invalid="failed"
          :aria-describedby="failed ? 'entry-failure' : 'entry-hint'"
          @input="failed = false"
          @keydown.ctrl.enter.exact.prevent="review"
          @keydown.meta.enter.exact.prevent="review"
        />
        <div class="detected" id="entry-hint" aria-live="polite" aria-atomic="true">
          <template v-if="detected.success && detected.data.amount && detectedDate">
            <span class="inline-flex items-center gap-1">
              <component
                :is="detected.data.type === 'income' ? ArrowDownLeft : ArrowUpRight"
                :size="17"
              />
              {{
                t(
                  detected.data.type === 'income'
                    ? 'transaction.incomeLabel'
                    : 'transaction.expenseLabel',
                )
              }}
            </span>
            <strong>{{ formatIDR(detected.data.amount) }}</strong>
          </template>
          <span v-else>{{ t('access.hint') }}</span>
        </div>
      </div>
      <p
        v-if="failed"
        id="entry-failure"
        role="alert"
        class="mt-3 text-sm text-red-700 dark:text-red-300"
      >
        {{
          t(
            detected.confidence.date === 'none' && detected.data.amount
              ? 'access.dateError'
              : 'entry.textError',
          )
        }}
      </p>
      <div class="example-head">
        <h3 class="font-bold">{{ t('access.sample') }}</h3>
        <span>{{ inputText.length }} / 500</span>
      </div>
      <div class="examples">
        <button
          v-for="(example, i) in examples"
          :key="example"
          type="button"
          @click="useExample(example)"
        >
          <span class="example-icon"><component :is="examplesIcons[i]" :size="17" /></span
          ><span class="grow">{{ example }}</span
          ><ArrowRight :size="16" />
        </button>
      </div>
      <details class="mt-2">
        <summary class="flex items-center justify-between gap-2">
          {{ t('textInput.howToUse') }}<ChevronDown :size="16" />
        </summary>
        <p class="text-sm leading-relaxed text-[var(--muted)]">
          {{ t(lockedGoalId ? 'textInput.howToUseDescGoal' : 'access.singleHint') }}
        </p>
      </details>
    </div>

    <div
      v-else
      ref="reviewPanel"
      class="text-review reveal-section"
      role="group"
      tabindex="-1"
      :aria-label="t('textInput.previewTitle')"
    >
      <div class="total engraved">
        <div class="flex items-center gap-1.5 text-sm font-semibold">
          <component :is="preview.type === 'income' ? ArrowDownLeft : ArrowUpRight" :size="19" />
          {{
            t(preview.type === 'income' ? 'transaction.incomeLabel' : 'transaction.expenseLabel')
          }}
        </div>
        <strong class="money-figure"
          >{{ preview.type === 'income' ? '+' : '−' }}{{ formatIDR(preview.amount) }}</strong
        >
        <span class="mt-3 flex items-center gap-2 text-sm font-medium"
          ><CalendarDays :size="17" />{{ dateLabel(preview.date) }}</span
        >
      </div>
      <dl>
        <dt>{{ t('transaction.description') }}</dt>
        <dd>{{ preview.description }}</dd>
        <dt>{{ t('transaction.categoryLabel') }}</dt>
        <dd>{{ preview.category }}</dd>
      </dl>
      <p v-if="amountUncertain" role="status" class="text-sm text-[var(--coffee)]">
        {{ t('entry.checkAmount') }}
      </p>
      <div class="original">
        <q>{{ inputText }}</q>
        <button class="change-text" type="button" :disabled="saving" @click="changeText">
          <Undo2 :size="16" />{{ t('entry.changeText') }}
        </button>
      </div>
    </div>
    <template #footer>
      <div class="text-actions">
        <template v-if="!preview">
          <BaseButton variant="secondary" @click="emit('close')">{{
            t('common.cancel')
          }}</BaseButton>
          <BaseButton :disabled="!inputText.trim()" @click="review"
            >{{ t('access.preview') }} <ArrowRight :size="17"
          /></BaseButton>
        </template>
        <template v-else>
          <BaseButton variant="secondary" :disabled="saving" @click="edit"
            ><Pencil :size="16" /> {{ t('textInput.edit') }}</BaseButton
          >
          <BaseButton :loading="saving" @click="submit"
            ><Check :size="18" /> {{ t('transaction.save') }}</BaseButton
          >
        </template>
      </div>
    </template>
  </BottomSheet>
  <BottomSheet
    :is-open="showLimit"
    :title="t('textInput.basicAccountLimit')"
    @close="showLimit = false"
  >
    <p class="mb-5 text-sm">
      {{ t('textInput.basicAccountLimitDesc', { remaining, max: tokenStore.MAX_BASIC_USAGE }) }}
    </p>
    <BaseButton class="w-full" @click="openUpgrade">{{
      t('textInput.activateLicense')
    }}</BaseButton>
  </BottomSheet>
  <ConfirmModal v-bind="duplicateDialog" />
  <AlertModal
    :is-open="!!failure"
    :title="t('transaction.saveFailed')"
    :message="failure"
    variant="warning"
    @close="failure = ''"
  />
</template>

<style scoped>
.usage,
.change-text,
summary {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  font-size: 13px;
  font-weight: 650;
  color: var(--coffee);
}
.usage {
  border-radius: 24px;
  padding-inline: 12px;
  background: var(--subtle);
}
.notebook,
.total {
  color: #382516;
  background: #f2e3d3;
  border-radius: 21px;
  padding: 17px 18px 12px;
  overflow-wrap: anywhere;
}
.notebook {
  background: linear-gradient(100deg, #ebd5bd 7px, #f6eadd 7px);
}
.notebook textarea {
  display: block;
  color: #281a10;
  min-height: 86px;
  width: 100%;
  margin: 10px 0 10px;
  padding: 4px 1px;
  resize: none;
  line-height: max(1.5em, 36px);
  font-size: max(1rem, 19px) !important;
  font-weight: 560;
  letter-spacing: -0.02em;
  border: none;
  border-radius: 4px;
  box-shadow: none;
  background: linear-gradient(transparent calc(100% - 1px), #aa896d99 0) 0 4px / 100% 1lh repeat-y
    local;
}
.notebook textarea::placeholder {
  color: #755e4e;
  opacity: 1;
}
.notebook #entry-text:focus-visible {
  outline-color: #794a2c !important;
  outline-offset: 3px !important;
}
.detected,
.example-head,
.examples button,
.text-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.detected {
  flex-wrap: wrap;
  min-height: 32px;
  font-size: 13px;
  color: #60432c;
  font-weight: 560;
}
.detected strong {
  color: #281a10;
  font:
    740 17px 'Plus Jakarta Sans Variable',
    sans-serif;
}
.example-head {
  margin: 18px 0 7px;
  font-size: 15px;
}
.example-head span {
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.examples button {
  width: 100%;
  text-align: start;
  font-size: 14px;
  font-weight: 550;
  border-bottom: 1px solid var(--line);
  min-height: 53px;
  padding: 6px 2px;
  gap: 11px;
}
.example-icon {
  display: grid;
  place-items: center;
  background: #f4e2d1;
  color: #633e27;
  border-radius: 12px;
  width: 34px;
  height: 34px;
  flex: none;
}
.examples button:nth-child(2) .example-icon {
  background: #dbeae0;
  color: #355641;
}
.examples button:nth-child(3) .example-icon {
  background: #e9e4f2;
  color: #57476e;
}
.examples button > svg,
summary svg {
  color: var(--muted);
  transition: transform 0.18s var(--ease-out);
}
.examples button:hover > svg {
  transform: translateX(2px);
}
details[open] summary svg {
  transform: rotate(180deg);
}
summary::-webkit-details-marker {
  display: none;
}
.text-actions button:disabled {
  opacity: 1;
  background: var(--subtle);
  color: var(--muted);
}
.text-review {
  overflow-wrap: anywhere;
}
.total {
  padding: 19px;
  background: var(--latte);
}
.total strong {
  display: block;
  margin-top: 5px;
  font-size: clamp(24px, 7.5vw, 34px);
}
.text-review dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 16px;
  margin: 20px 0;
  font-size: 14px;
}
.text-review dt {
  color: var(--muted);
}
.text-review dd {
  text-align: end;
  font-weight: 600;
}
.original {
  background: var(--subtle);
  padding: 14px 15px 3px;
  font-size: 14px;
  border-radius: 17px;
  color: var(--muted);
}
.text-actions button {
  flex: 1;
  min-width: 0;
  padding-inline: 8px;
  gap: 6px;
}
.text-actions button:last-child {
  flex: 1.45;
}
@media (max-height: 550px) {
  .notebook textarea {
    min-height: 62px;
    height: 78px;
  }
  .notebook {
    padding-block: 12px 6px;
  }
}
</style>
