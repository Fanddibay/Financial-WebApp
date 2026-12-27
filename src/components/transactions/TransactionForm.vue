<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BriefcaseBusiness,
  CarFront,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  Coffee,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  HeartPulse,
  History,
  LayoutGrid,
  Package,
  PencilLine,
  ReceiptText,
  ShoppingBag,
  Target,
  Utensils,
  Wallet,
} from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useGoalStore } from '@/stores/goal'
import { useProfileStore } from '@/stores/profile'
import { localDate } from '@/utils/localDate'
import { categoryId, categoryLabel } from '@/utils/categories'
import { formatIDR } from '@/utils/currency'
import { entryErrors } from '@/utils/transactionEntry'
import type { Transaction, TransactionFormData } from '@/types/transaction'
import BaseDatePicker from '@/components/ui/BaseDatePicker.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import EntryAmount from './EntryAmount.vue'
import EntryKeypad from './EntryKeypad.vue'

const { t, locale } = useI18n()
const goals = useGoalStore()
const profile = useProfileStore()
const uid = useId()
const props = defineProps<{
  categories?: string[]
  loading?: boolean
  hideActions?: boolean
  pocketOptions?: Array<{ value: string; label: string }>
  lockedPocketId?: string
  balance?: number
  projected?: number
  recent?: Transaction[]
  split?: boolean
}>()
const data = defineModel<TransactionFormData>({ required: true })
const emit = defineEmits<{ submit: [] }>()
const form = ref<HTMLFormElement>()
const amountField = ref<InstanceType<typeof EntryAmount>>()
const attempted = ref(false)
const showCategories = ref(false)
const showRecent = ref(false)
const custom = ref('')
const reveal = ref(profile.profile.showBalance)
watch(
  () => profile.profile.showBalance,
  (visible) => {
    reveal.value = visible
  },
)
const income = computed(() => data.value.type === 'income')
const goal = computed(() => goals.getGoalById(data.value.goalId ?? ''))
const pocket = computed(() => props.pocketOptions?.find((p) => p.value === data.value.pocketId))
const insufficient = computed(
  () => props.projected != null && props.projected < Math.min(0, props.balance ?? 0),
)
const balanceLabel = computed(() => {
  if (insufficient.value) return 'entry.lowBalance'
  if (props.balance === props.projected) return 'entry.available'
  const balance = props.balance ?? 0
  const projected = props.projected ?? balance
  if (income.value && reveal.value && balance < 0 && projected > balance) {
    return projected < 0 ? 'entry.remainingDeficit' : 'entry.afterDeficit'
  }
  return 'entry.after'
})
const errors = computed(() => (attempted.value ? entryErrors(data.value) : {}))
const icons = new Map([
  ['food', Utensils],
  ['coffee', Coffee],
  ['transport', CarFront],
  ['shopping', ShoppingBag],
  ['entertainment', Gamepad2],
  ['health', HeartPulse],
  ['bills', ReceiptText],
  ['salary', Banknote],
  ['freelance', BriefcaseBusiness],
  ['investment', ChartNoAxesCombined],
  ['gift', Gift],
])
function icon(name: string) {
  return icons.get(categoryId(name) ?? '') ?? Package
}
function shortLabel(name: string) {
  const id = categoryId(name)
  return id === 'coffee' || id === 'transport' ? t('entry.' + id) : name
}

const categories = computed(() => {
  const defaults = income.value
    ? ['Salary', 'Freelance', 'Investment', 'Gift', 'Other']
    : ['Food', 'Transport', 'Shopping', 'Coffee', 'Bills', 'Health', 'Entertainment', 'Other']
  const labels = defaults.map((name) => t('transaction.category' + name))
  const extras = (props.categories ?? []).filter((name) => name.trim() && !categoryId(name))
  const current = categoryLabel(data.value.category, locale.value)
  return [...new Set([...labels, ...extras, current].filter(Boolean))]
})
const active = computed(() => categoryLabel(data.value.category, locale.value))
const showCategoryName = computed(
  () =>
    active.value.length > 11 && !['transport', 'coffee'].includes(categoryId(active.value) || ''),
)
const suggestedNote = computed(() => {
  if (!reveal.value || !data.value.amount || data.value.description.trim()) return
  return props.recent?.find((row) => categoryLabel(row.category, locale.value) === active.value)
    ?.description
})
const shortcuts = computed(() => {
  const list = categories.value.slice(0, 4)
  if (active.value && !list.includes(active.value)) list[3] = active.value
  return list
})

function change(patch: Partial<TransactionFormData>) {
  data.value = { ...data.value, ...patch }
}
function selectType(type: 'expense' | 'income') {
  if (data.value.goalId || props.split || data.value.type === type) return
  change({
    type,
    category: t(type === 'income' ? 'transaction.categorySalary' : 'transaction.categoryFood'),
  })
}
function selectCategory(name: string) {
  const label = name.trim()
  if (!label) return
  change({
    category: categories.value.find((c) => c.toLowerCase() === label.toLowerCase()) ?? label,
  })
  custom.value = ''
  showCategories.value = false
}
function repeat(row: Transaction) {
  change({ amount: row.amount, description: row.description, category: row.category })
  showRecent.value = false
}
function finishDescription(event: KeyboardEvent) {
  if (event.isComposing || props.hideActions || !window.matchMedia('(max-width: 639px)').matches)
    return
  event.preventDefault()
  if (event.target instanceof HTMLInputElement) event.target.blur()
}
function calendarDay(offset = 0) {
  const now = new Date()
  now.setDate(now.getDate() + offset)
  return localDate(now)
}
function validate() {
  attempted.value = true
  if (!Object.keys(errors.value).length) return true
  nextTick(() => form.value?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
  return false
}
defineExpose({ validate, invalidAmount: () => amountField.value?.invalid })

function openCategories() {
  custom.value = ''
  showCategories.value = true
}
</script>

<template>
  <form
    ref="form"
    class="transaction-form"
    :class="{ compact: hideActions, handheld: !hideActions && !split }"
    :aria-busy="loading"
    @submit.prevent="!hideActions && !loading && emit('submit')"
  >
    <fieldset :disabled="loading" class="entry-card">
      <div class="ticket">
        <div
          v-if="!data.goalId && !split"
          class="switch"
          :class="{ income }"
          role="group"
          :aria-label="t('transaction.type')"
        >
          <button type="button" :aria-pressed="!income" @click="selectType('expense')">
            <ArrowUpRight :size="17" /> {{ t('transaction.expenseLabel') }}
          </button>
          <button type="button" :aria-pressed="income" @click="selectType('income')">
            <ArrowDownLeft :size="17" /> {{ t('transaction.incomeLabel') }}
          </button>
        </div>
        <p v-else class="text-center text-sm font-semibold">
          {{ t(income ? 'transaction.incomeLabel' : 'transaction.expenseLabel') }}
        </p>

        <svg
          v-if="!hideActions && !split"
          aria-hidden="true"
          class="engraving"
          viewBox="0 0 400 200"
          preserveAspectRatio="none"
          fill="none"
        >
          <g v-for="n in 16" :key="n" :transform="'translate(0 ' + n * 4 + ')'">
            <path d="M-4 26 C45 15 54 103 117 105 S201 90 247 135 S365 143 412 66" />
            <path d="M-4 69 C35 115 45 128 90 115 S169 97 221 155 S351 194 414 102" />
          </g>
        </svg>
        <EntryAmount
          ref="amountField"
          :model-value="data.amount"
          :income="income"
          :locked="split"
          :compact="hideActions"
          :error="errors.amount && t(errors.amount)"
          @update:model-value="change({ amount: $event })"
        />
        <p v-if="split" class="mt-1 text-center text-xs">{{ t('entry.split') }}</p>
      </div>

      <div class="details">
        <div v-if="data.goalId" class="destination">
          <Target :size="19" />
          <div class="min-w-0 flex-1">
            <span class="block text-xs text-[var(--muted)]">{{ t('goal.allocationTo') }}</span>
            <strong class="break-words">{{ goal?.icon }} {{ goal?.name }}</strong>
            <p class="mt-1 text-xs text-[var(--muted)]">{{ t('goal.addTransactionToGoalInfo') }}</p>
          </div>
        </div>
        <div v-else-if="pocketOptions?.length" class="destination">
          <Wallet :size="18" />
          <div class="pocket">
            <strong class="truncate">{{ pocket?.label || t('pocket.selectPocket') }}</strong>
            <template v-if="!lockedPocketId && !split && pocketOptions.length > 1">
              <ChevronDown :size="15" />
              <select
                :aria-label="t('pocket.selectPocket')"
                :value="data.pocketId"
                :aria-invalid="!!errors.pocketId"
                @change="change({ pocketId: ($event.target as HTMLSelectElement).value })"
              >
                <option v-for="p in pocketOptions" :key="p.value" :value="p.value">
                  {{ p.label }}
                </option>
              </select>
            </template>
          </div>
          <button
            v-if="projected != null"
            type="button"
            class="balance"
            @click="reveal = !reveal"
          >
            <span :class="{ deficit: insufficient }">
              <small>{{ t(balanceLabel) }}</small>
              {{ reveal ? formatIDR(projected) : '••••••' }}
            </span>
            <span class="sr-only">{{ t(reveal ? 'home.hideBalance' : 'home.showBalance') }}</span>
            <component :is="reveal ? Eye : EyeOff" :size="16" />
          </button>
        </div>
        <p
          v-if="insufficient || errors.pocketId"
          class="issue"
          :class="{ 'balance-hint': !errors.pocketId }"
          role="status"
        >
          {{ t(errors.pocketId || 'entry.short') }}
        </p>

        <div class="note">
          <div class="field-head">
            <PencilLine class="note-icon" :size="18" />
            <label :for="uid">{{ t('transaction.description') }}</label>
            <button
              v-if="recent?.length && !data.amount && !data.description.trim()"
              type="button"
              class="repeat"
              @click="showRecent = true"
            >
              <History :size="17" /> {{ t('entry.repeat') }}
            </button>
            <button
              v-else-if="suggestedNote"
              type="button"
              class="repeat suggestion"
              :aria-label="t('entry.suggestNote', { note: suggestedNote })"
              @click="change({ description: suggestedNote })"
            >
              <History :size="16" />
              <span class="truncate">{{ suggestedNote }}</span>
            </button>
          </div>
          <input
            :id="uid"
            class="description-input"
            type="text"
            autocomplete="off"
            enterkeyhint="done"
            :value="data.description"
            :placeholder="
              t(
                data.goalId
                  ? 'goal.descriptionPlaceholder'
                  : hideActions || split
                    ? 'transaction.descriptionPlaceholder'
                    : 'entry.note',
              )
            "
            :aria-invalid="!!errors.description"
            :aria-describedby="errors.description ? uid + '-error' : undefined"
            @input="change({ description: ($event.target as HTMLInputElement).value })"
            @keydown.enter="finishDescription"
          />
          <p v-if="errors.description" :id="uid + '-error'" role="alert" class="issue">
            {{ t(errors.description) }}
          </p>
        </div>

        <div>
          <div class="field-head" :class="{ 'compact-label': !showCategoryName }">
            <span>{{ t('transaction.categoryLabel') }}</span>
            <span v-if="showCategoryName" class="selected-name">{{ active }}</span>
          </div>
          <div class="categories" role="group" :aria-label="t('transaction.categoryLabel')">
            <button
              v-for="cat in shortcuts"
              :key="cat"
              type="button"
              :aria-label="shortLabel(cat)===cat ? cat : shortLabel(cat)+' · '+cat"
              :data-category="categoryId(cat)"
              :title="cat"
              :aria-pressed="active === cat"
              @click="selectCategory(cat)"
            >
              <i>
                <component :is="icon(cat)" :size="19" />
                <Check v-if="active === cat" class="selected-check" :size="15" />
              </i>
              <span>{{ shortLabel(cat) }}</span>
            </button>
            <button
              type="button"
              :aria-label="t('entry.all')+' · '+t('entry.pickCategory')"
              :aria-invalid="!!errors.category"
              @click="openCategories"
            >
              <i><LayoutGrid :size="18" /></i><span>{{ t('entry.all') }}</span>
            </button>
          </div>
          <p v-if="errors.category" role="alert" class="issue">{{ t(errors.category) }}</p>
        </div>

        <div>
          <div class="field-head compact-label">{{ t('transaction.date') }}</div>
          <div class="date-row" role="group" :aria-label="t('transaction.date')">
            <button
              v-for="offset in [0, -1]"
              :key="offset"
              type="button"
              :aria-pressed="data.date === calendarDay(offset)"
              @click="change({ date: calendarDay(offset) })"
            >
              {{ t(offset ? 'entry.yesterday' : 'entry.today') }}
            </button>
            <BaseDatePicker
              @keydown.enter.prevent
              :model-value="data.date"
              :max-date="calendarDay()"
              :label="t('transaction.date')"
              :class="{ custom: data.date !== calendarDay() && data.date !== calendarDay(-1) }"
              @update:model-value="change({ date: $event })"
            />
          </div>
          <p v-if="errors.date" role="alert" class="issue">{{ t(errors.date) }}</p>
        </div>
      </div>
      <EntryKeypad
        v-if="!hideActions && !split"
        :model-value="data.amount"
        @update:model-value="change({ amount: $event })"
      />
    </fieldset>

    <slot v-if="!hideActions" name="actions">
      <BaseButton type="submit" :loading="loading">{{ t('common.save') }}</BaseButton>
    </slot>
  </form>

  <BottomSheet
    :is-open="showCategories"
    :title="t('entry.pickCategory')"
    :overlay-z-index="210"
    @close="showCategories = false"
  >
    <div class="category-list">
      <button
        v-for="cat in categories"
        :key="cat"
        type="button"
        :aria-pressed="active === cat"
        @click="selectCategory(cat)"
      >
        <component :is="icon(cat)" :size="18" /> <span>{{ cat }}</span
        ><Check v-if="active === cat" :size="16" />
      </button>
    </div>
    <template #footer>
      <form class="flex gap-2" @submit.prevent="selectCategory(custom)">
        <input
          v-model="custom"
          class="description-input min-w-0"
          :aria-label="t('entry.newCategory')"
          :placeholder="t('entry.newCategory')"
          maxlength="48"
        />
        <BaseButton type="submit" :disabled="!custom.trim()">{{ t('entry.use') }}</BaseButton>
      </form>
    </template>
  </BottomSheet>

  <BottomSheet
    :is-open="showRecent"
    :title="t('entry.recent')"
    :subtitle="t('entry.repeatHint')"
    @close="showRecent = false"
  >
    <button
      v-for="row in recent"
      :key="row.id"
      type="button"
      class="recent-row"
      @click="repeat(row)"
    >
      <component :is="icon(row.category)" :size="20" />
      <span class="min-w-0 flex-1">
        <strong class="block truncate">{{ row.description }}</strong>
        <small class="block truncate">{{ row.category }}</small>
      </span>
      <span>{{ reveal ? formatIDR(row.amount) : '••••••' }}</span>
    </button>
  </BottomSheet>
</template>

<style scoped>
.engraving,
.note-icon,
.selected-check {
  display: none;
}
.transaction-form {
  --gutter: clamp(15px, 4vw, 24px);
  min-width: 0;
}
.entry-card :is(input, button, select) {
  scroll-margin-bottom: 90px;
}
.entry-card {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 26px;
  min-width: 0;
  box-shadow: 0 5px 14px #31190404;
}
.ticket {
  padding: 15px var(--gutter) 18px;
  background: color-mix(in srgb, var(--latte) 75%, var(--paper));
  border-radius: 25px 25px 0 0;
  mask: radial-gradient(circle 4px at 50% 100%, transparent 90%, #000) bottom / 14px 100% repeat-x;
}
:global(.dark .transaction-form .ticket) {
  background: #3b3027;
}
.switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 3px;
  position: relative;
  border-radius: 24px;
  background: color-mix(in srgb, var(--paper) 63%, transparent);
}
.switch::before {
  content: '';
  position: absolute;
  inset: 3px auto 3px 3px;
  width: calc(50% - 3px);
  background: var(--ink);
  border-radius: 22px;
  transition: transform 0.28s var(--ease-out);
}
.switch.income::before {
  transform: translateX(100%);
}
.switch button,
.repeat,
.destination,
.pocket,
.balance,
.category-list button,
.recent-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.switch button {
  position: relative;
  min-height: 44px;
  justify-content: center;
  border-radius: 22px;
  font-weight: 650;
  font-size: 14px;
  transition: color 0.16s;
}
.switch button[aria-pressed='true'] {
  color: var(--paper);
}
.details {
  padding: 4px var(--gutter) 20px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}
.destination {
  min-height: 65px;
  padding-block: 7px;
  border-bottom: 1px dashed var(--line);
  font-size: 14px;
}
.destination > svg {
  color: var(--coffee);
}
.pocket {
  gap: 3px;
  flex: 1;
  min-width: 0;
  position: relative;
  min-height: 44px;
}
.pocket:focus-within {
  outline: 2px solid var(--coffee);
  border-radius: 8px;
}
.pocket select {
  opacity: 0;
  position: absolute;
  inset: 0;
  height: 100%;
  width: 100%;
  cursor: pointer;
}
.balance {
  font-size: 13px;
  font-weight: 650;
  text-align: end;
  font-variant-numeric: tabular-nums;
  min-height: 44px;
  max-width: 58%;
  overflow-wrap: anywhere;
}
.balance svg,
small {
  color: var(--muted);
}
.balance small {
  display: block;
  font-size: 11px;
  font-weight: 500;
}
.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 44px;
  font-size: 13px;
  font-weight: 650;
}
.repeat {
  max-width: 58%;
  color: var(--coffee);
  gap: 5px;
  font-size: 13px;
  min-height: 44px;
}
.description-input {
  width: 100%;
  min-height: 48px;
  font-size: 16px;
  border-radius: 13px;
  border: 1px solid var(--line);
  background: var(--subtle);
  padding-inline: 14px;
  box-shadow: none;
  color: var(--ink);
}
.description-input::placeholder {
  color: var(--muted);
}
.description-input[aria-invalid='true'] {
  border-color: #c54740;
}
.issue,
.deficit {
  color: #ac342d;
}
:global(.dark .transaction-form .issue),
:global(.dark .transaction-form .deficit) {
  color: #ffaba4;
}
.issue {
  margin-top: 6px;
  font-size: 13px;
}
.categories {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  margin-inline: -6px;
}
.categories button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 550;
  color: var(--muted);
}
.categories i {
  display: grid;
  place-items: center;
  background: var(--subtle);
  color: var(--ink);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  transition:
    background-color 0.18s,
    transform 0.2s var(--ease-out);
}
.categories [aria-pressed='true'] {
  color: var(--coffee);
  font-weight: 700;
}
.categories [aria-pressed='true'] i {
  background: var(--latte);
  color: #482d1a;
  box-shadow: inset 0 0 0 1.5px #956e4d;
  transform: translateY(-2px);
}
.categories span,
.selected-name {
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.selected-name {
  color: var(--coffee);
}
.date-row {
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(132px, 1.6fr);
}
.date-row > button,
.date-row :deep(input[readonly]) {
  min-height: 46px;
  border-radius: 13px;
  background: var(--subtle);
  font-size: 13px !important;
  padding: 0;
  font-weight: 550;
  border: 1px solid transparent;
  color: var(--ink);
  width: 100%;
}
.date-row > button[aria-pressed='true'],
.custom :deep(input[readonly]),
.category-list button[aria-pressed='true'] {
  color: var(--coffee);
  background: color-mix(in srgb, var(--latte) 22%, var(--paper));
  border-color: var(--coffee);
}
.date-row :deep(label) {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
}
.date-row :deep(.datepicker-container > div) {
  margin: 0;
}
.date-row :deep(input[readonly]) {
  text-align: center;
  padding-right: 25px;
}
.date-row :deep(.datepicker-container button) {
  right: 0;
  color: var(--coffee);
  font-size: 13px;
  min-height: 44px;
  width: 44px;
  padding-left: 8px;
}
.category-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.category-list button,
.recent-row {
  min-height: 54px;
  padding: 10px 12px;
  background: var(--subtle);
  border: 1px solid transparent;
  border-radius: 14px;
  text-align: left;
  font-weight: 550;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.category-list span {
  flex: 1;
}
.recent-row {
  width: 100%;
  background: none;
  border-radius: 0;
  border-bottom: 1px solid var(--line);
  padding: 14px 2px;
  gap: 14px;
}
.recent-row:hover {
  background: var(--subtle);
}
.compact {
  --gutter: 12px;
}
.compact .details {
  padding-top: 0;
}
.compact .ticket {
  padding-top: 12px;
}
@media (max-width: 430px) {
  .categories button {
    font-size: 11px;
  }
  .switch button {
    font-size: 13px;
    gap: 4px;
  }
  .category-list button {
    font-size: 13px;
    padding-inline: 8px;
  }
  .date-row {
    gap: 4px;
    grid-template-columns: 1fr 1fr minmax(122px, 1.6fr);
  }
  .date-row > button,
  .date-row :deep(input[readonly]) {
    font-size: 12px !important;
  }
}
@media (max-width: 360px) {
  .details {
    gap: 1px;
  }
  .switch button {
    font-size: 12px;
  }
  .categories button {
    font-size: 10px;
  }
  .date-row {
    grid-template-columns: 1fr 1fr;
  }
  .date-row .datepicker-container {
    grid-column: 1/-1;
  }
  .category-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 639px) {
  .handheld .entry-card {
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
  .handheld .ticket {
    position: relative;
    background: transparent;
    mask: none;
    padding: 0 var(--page-edge) calc(10px + var(--air));
  }
  .engraving {
    display: block;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    stroke: var(--coffee);
    stroke-width: 0.85;
    opacity: 0.24;
    mask-image: linear-gradient(90deg, black, transparent 32%, transparent 68%, black);
  }
  .handheld .switch {
    z-index: 1;
    background: color-mix(in srgb, var(--paper) 58%, transparent);
    border-radius: 32px;
  }
  .handheld .switch button {
    font-size: clamp(12px, 3.6vw, 15px);
    letter-spacing: -0.02em;
  }
  .handheld .details {
    border-radius: 26px 26px 0 0;
    background: var(--paper);
    box-shadow: 0 -5px 18px #482d1a06;
    padding: 3px var(--page-edge) calc(4px + var(--air));
    gap: 0;
  }
  .handheld .destination {
    min-height: 48px;
    border-bottom-style: solid;
    padding-block: calc(var(--air) * 0.5);
    gap: 10px;
  }
  .handheld .balance span.deficit small {
    color: inherit;
  }
  .handheld .balance-hint,
  .handheld .field-head > label,
  .handheld .compact-label {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    min-height: 0;
    overflow: hidden;
  }
  .handheld .note {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0 10px;
    min-height: 48px;
    border-bottom: 1px solid var(--line);
    transition: border-color 160ms;
  }
  .handheld .note:focus-within {
    border-color: var(--coffee);
  }
  .handheld .note .field-head {
    display: contents;
  }
  .handheld .note-icon {
    display: block;
    color: var(--coffee);
  }
  .handheld .repeat {
    grid-area: 1/3;
    max-width: min(36vw, 176px);
  }
  .suggestion {
    animation: hint-in 180ms var(--ease-out);
  }
  @keyframes hint-in {
    from {
      opacity: 0.4;
      transform: translateX(5px);
    }
  }
  .handheld .note .description-input {
    grid-area: 1/2;
    padding: 0;
    width: 100%;
    min-height: 44px;
    min-width: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  .handheld .issue {
    grid-column: 1/-1;
    margin: 2px 0 6px;
  }
  .handheld .categories {
    padding-block: calc(5px + var(--air)) calc(3px + var(--air) * 0.6);
    margin-inline: -8px;
  }
  .handheld .categories button {
    font-size: clamp(10px, 3vw, 12px);
    gap: 4px;
  }
  .handheld .categories i {
    position: relative;
    height: 40px;
    width: 40px;
    color: var(--coffee);
    background: color-mix(in srgb, var(--latte) 33%, var(--paper));
  }
  .handheld :is([data-category='transport'], [data-category='freelance']) i {
    color: #385969;
    background: #e2edf0;
  }
  .handheld :is([data-category='shopping'], [data-category='investment']) i {
    color: #37594b;
    background: #e1ede3;
  }
  .handheld :is([data-category='coffee'], [data-category='gift']) i {
    color: #824f4c;
    background: #f5e3df;
  }
  :global(.dark .handheld .categories button:not([aria-pressed='true']) i) {
    background: color-mix(in srgb, currentColor 22%, var(--paper));
  }
  :global(.dark .handheld :is([data-category='transport'], [data-category='freelance']) i) {
    color: #b8dbe9;
  }
  :global(.dark .handheld :is([data-category='shopping'], [data-category='investment']) i) {
    color: #c2e4cc;
  }
  :global(.dark .handheld :is([data-category='coffee'], [data-category='gift']) i) {
    color: #f0c5be;
  }
  .handheld .categories button:last-child i {
    color: var(--ink);
    background: var(--subtle);
  }
  .handheld .categories [aria-pressed='true'] i {
    background: var(--ink);
    color: var(--paper);
    box-shadow: none;
    transform: translateY(-1px);
  }
  .handheld .categories [aria-pressed='true'] {
    color: var(--ink);
  }
  .handheld .selected-check {
    display: block;
    position: absolute;
    right: -3px;
    bottom: -2px;
    width: 18px;
    height: 18px;
    padding: 2px;
    border-radius: 50%;
    background: var(--latte);
    color: #482d1a;
    border: 2px solid var(--paper);
    stroke-width: 3;
    animation: mark 220ms var(--ease-out);
  }
  @keyframes mark {
    from {
      transform: scale(0.6);
      opacity: 0;
    }
    65% {
      transform: scale(1.1);
    }
  }
  .handheld .date-row {
    grid-template-columns: 1fr 1fr minmax(122px, 1.6fr);
    gap: 4px;
  }
  .handheld .date-row .datepicker-container {
    grid-column: auto;
  }
  .handheld .date-row > button,
  .handheld .date-row :deep(input[readonly]) {
    border-radius: 24px;
    min-height: 44px;
    font-size: clamp(12px, 3.4vw, 14px) !important;
    background: transparent;
    color: var(--muted);
  }
  .handheld .date-row button[aria-pressed='true'],
  .handheld .date-row .custom :deep(input[readonly]) {
    color: var(--coffee);
    background: color-mix(in srgb, var(--latte) 28%, var(--paper));
    border-color: transparent;
    font-weight: 650;
  }
}
@media (max-width: 639px) and (max-height: 700px) {
  .handheld .ticket {
    padding-bottom: 6px;
  }
  .handheld .details {
    padding-block: 0 2px;
  }
  .handheld .destination,
  .handheld .note {
    min-height: 45px;
  }
  .handheld .categories {
    padding-block: 4px 2px;
  }
  .handheld .categories i {
    width: 36px;
    height: 36px;
  }
}
</style>
