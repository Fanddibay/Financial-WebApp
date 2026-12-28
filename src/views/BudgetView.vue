<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronRight, Copy, Pencil, Plus, ChartPie, ArrowUpRight } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { usePlanner } from '@/composables/usePlanner'
import { useTransactionStore } from '@/stores/transaction'
import { daysInMonth, expenseTotals, shiftMonth, type Budget } from '@/services/planner'
import { newId } from '@/services/storage'
import { categoryLabel } from '@/utils/categories'
import { categoryGlyph } from '@/components/transactions/categoryGlyph'
import PlannerHeader from '@/components/planner/PlannerHeader.vue'
import MonthSwitch from '@/components/planner/MonthSwitch.vue'
import PlanButtons from '@/components/planner/PlanButtons.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import CurrencyInput from '@/components/ui/CurrencyInput.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
const { planner, t, visible, money, locale } = usePlanner()
const ledger = useTransactionStore()
const router = useRouter()
const month = ref(planner.month)
const past = computed(() => month.value < planner.month)
const previous = computed(() => shiftMonth(month.value, -1))
const budgets = computed(() => planner.budgets.filter((b) => b.month === month.value))
const general = computed(() => budgets.value.find((b) => b.category === '*'))
const totals = computed(() => expenseTotals(ledger.transactions, month.value))
const lastMonth = computed(() => expenseTotals(ledger.transactions, previous.value))
const toCopy = computed(() =>
  planner.budgets.filter(
    (b) => b.month === previous.value && !budgets.value.some((c) => c.category === b.category),
  ),
)
const spent = (category: string) => totals.value.get(category) ?? 0
const percent = (b: Budget) => Math.round((spent(b.category) * 100) / b.amount)
const left = computed(() => (general.value?.amount ?? 0) - spent('*'))
const daily = computed(() => {
  const start = month.value === planner.month ? Number(planner.today.slice(-2)) : 1
  return Math.floor(Math.max(0, left.value) / (daysInMonth(month.value) - start + 1))
})
const limits = computed(() =>
  budgets.value.filter((b) => b.category !== '*').sort((a, b) => percent(b) - percent(a)),
)
const options = computed(() =>
  [
    ...new Set([
      'food',
      'transport',
      'shopping',
      'coffee',
      'bills',
      'health',
      'entertainment',
      'other',
      ...totals.value.keys(),
      ...lastMonth.value.keys(),
      ...limits.value.map((b) => b.category),
    ]),
  ].filter((k) => k !== '*' && k.length <= 256),
)
const label = (k: string) => (k === '*' ? t('plan.allExpenses') : categoryLabel(k, locale.value))
const open = ref(false)
const removing = ref(false)
const original = ref<Budget | null>(null)
const category = ref('*')
const amount = ref(0)
const free = computed(() =>
  options.value.filter((k) => !limits.value.some((b) => b.category === k)),
)
const taken = computed(() =>
  budgets.value.some((b) => b.category === category.value && b.id !== original.value?.id),
)
const last = computed(() => lastMonth.value.get(category.value) ?? 0)
watch(
  () => planner.month,
  (current, old) => {
    if (!open.value && month.value === old) month.value = current
  },
)
function edit(b?: Budget, byCategory = false) {
  original.value = b ?? null
  category.value = b?.category ?? (byCategory ? (free.value[0] ?? '*') : '*')
  amount.value = b?.amount ?? 0
  open.value = true
}
function add() {
  if (!general.value) edit()
  else if (free.value.length) edit(undefined, true)
  else edit(general.value)
}
async function save() {
  if (amount.value <= 0 || taken.value) return
  const row: Budget = {
    id: original.value?.id ?? newId(),
    kind: 'budget',
    month: month.value,
    amount: amount.value,
    category: category.value,
  }
  if (await planner.save(original.value, [row])) open.value = false
}
async function remove() {
  if (original.value && (await planner.save(original.value, [], 'plan.removed'))) open.value = false
}
function copyPrevious() {
  if (toCopy.value.length)
    void planner.save(
      null,
      toCopy.value.map((b) => ({ ...b, month: month.value, id: newId() })),
      'plan.copied',
    )
}
function viewExpenses() {
  const lastDay = month.value + '-' + daysInMonth(month.value)
  router.push({
    path: '/transactions',
    query: { type: 'expense', period: 'custom' },
    state: {
      start: month.value + '-01',
      end: lastDay,
      category: category.value === '*' ? '' : label(category.value),
    },
  })
}
</script>
<template>
  <div class="fp-page planner budgets">
    <PlannerHeader :title="t('plan.budget')" :action="t('plan.newBudget')" @add="add" />
    <div class="plan-layout">
      <div>
        <MonthSwitch v-model="month" />
        <section class="plan-hero engraved plan-pop" :key="month" :aria-label="t('plan.monthly')">
          <div class="plan-line">
            <div class="plan-detail">
              <small>{{
                t(
                  !general
                    ? 'plan.spent'
                    : left < 0
                      ? 'plan.over'
                      : past
                        ? 'plan.past'
                        : 'plan.left',
                )
              }}</small>
              <p
                class="plan-number"
                :class="{ long: visible && Math.abs(general ? left : spent('*')) >= 1e9 }"
              >
                {{ money(general ? Math.abs(left) : spent('*')) }}
              </p>
              <p v-if="general && !past && left >= 0" class="per-day">
                {{ t('plan.daily') }}<strong>{{ money(daily) }}</strong>
              </p>
              <p v-else-if="!general" class="per-day">{{ t('plan.budgetHint') }}</p>
            </div>
            <div class="dial" :class="{ over: visible && general && left < 0 }" aria-hidden="true">
              <svg viewBox="0 0 104 104" fill="none" stroke-width="11">
                <circle cx="52" cy="52" r="44" stroke="currentColor" opacity=".13" />
                <circle
                  v-if="visible && general"
                  class="dial-fill"
                  cx="52"
                  cy="52"
                  r="44"
                  transform="rotate(-90 52 52)"
                  pathLength="100"
                  stroke="currentColor"
                  stroke-linecap="round"
                  :stroke-dasharray="Math.min(100, percent(general)) + ' 100'"
                />
              </svg>
              <strong v-if="visible && general"
                >{{ percent(general) > 999 ? '999+' : percent(general) }}%</strong
              >
              <ChartPie v-else :size="30" />
            </div>
          </div>
          <div v-if="general" class="plan-pair">
            <div>
              <small>{{ t('plan.used') }}</small
              ><strong>{{ money(spent('*')) }}</strong>
            </div>
            <div>
              <small>{{ t('plan.monthly') }}</small
              ><strong>{{ money(general.amount) }}</strong>
            </div>
          </div>
          <button class="budget-edit" type="button" @click="edit(general)">
            <component :is="general ? Pencil : Plus" :size="16" />{{
              t(general ? 'plan.editBudget' : 'plan.setLimit')
            }}
          </button>
        </section>
        <button
          v-if="toCopy.length"
          type="button"
          class="plan-link w-full"
          :disabled="planner.busy"
          @click="copyPrevious"
        >
          <Copy :size="16" />{{ t('plan.copy') }}
        </button>
      </div>
      <div>
        <div class="plan-title">
          <h2>{{ t('plan.categories') }}</h2>
          <button
            v-if="limits.length && free.length"
            class="plan-link"
            type="button"
            @click="edit(undefined, true)"
          >
            <Plus :size="16" />{{ t('plan.add') }}
          </button>
        </div>
        <div v-if="limits.length" class="plan-paper plan-pop" :key="month">
          <button
            v-for="(b, i) in limits"
            :key="b.id"
            type="button"
            class="plan-row limit-row"
            @click="edit(b)"
          >
            <span class="plan-badge" :class="['mint', 'pink', 'sky', ''][i % 4]"
              ><component :is="categoryGlyph(label(b.category), 'expense')" :size="21"
            /></span>
            <span class="plan-detail">
              <span class="plan-line justify-between flex-wrap"
                ><strong>{{ label(b.category) }}</strong
                ><small v-if="visible" :class="{ 'plan-danger': spent(b.category) > b.amount }">{{
                  t(spent(b.category) > b.amount ? 'plan.over' : 'plan.budgetStatus', {
                    n: percent(b),
                  })
                }}</small></span
              >
              <span
                v-if="visible"
                class="plan-meter"
                :class="{ exceeded: spent(b.category) > b.amount }"
                ><i :style="{ width: Math.min(100, percent(b)) + '%' }"
              /></span>
              <small class="mt-1.5"
                >{{ money(spent(b.category)) }} / {{ money(b.amount) }}</small
              > </span
            ><ChevronRight :size="16" />
          </button>
        </div>
        <div v-else class="plan-paper plan-empty">
          <span class="plan-badge mint"><ChartPie :size="26" /></span>
          <h3>{{ t('plan.noCategory') }}</h3>
          <p class="plan-caption">{{ t('plan.categoryHint') }}</p>
          <BaseButton variant="secondary" class="add-category" @click="edit(undefined, true)"
            ><Plus :size="17" />{{ t('plan.addCategory') }}</BaseButton
          >
        </div>
        <p class="plan-caption mt-4">{{ t('plan.budgetHelp') }}</p>
      </div>
    </div>
    <BottomSheet
      :is-open="open"
      :title="t(original ? 'plan.editBudget' : 'plan.newBudget')"
      @close="open = false"
    >
      <div class="plan-form">
        <label
          >{{ t('plan.budgetType') }}
          <select v-model="category" :disabled="!!original">
            <option value="*" :disabled="!!general && !original">{{ label('*') }}</option>
            <option
              v-for="key in options"
              :value="key"
              :key="key"
              :disabled="!free.includes(key) && original?.category !== key"
            >
              {{ label(key) }}
            </option>
          </select>
        </label>
        <CurrencyInput
          v-model="amount"
          :label="t('plan.limit')"
          :error="taken ? t('plan.already') : undefined"
        />
        <div class="plan-info">
          <div class="plan-line justify-between">
            {{ t('plan.used') }} <strong>{{ money(spent(category)) }}</strong>
          </div>
          <div v-if="last" class="plan-line justify-between mt-2">
            {{ t('plan.lastSpent') }} <strong>{{ money(last) }}</strong>
          </div>
          <button
            v-if="last && visible && last !== amount"
            type="button"
            class="plan-link"
            @click="amount = last"
          >
            {{ t('plan.fillLast') }}
          </button>
        </div>
        <button v-if="spent(category)" class="plan-link" type="button" @click="viewExpenses">
          {{ t('pocket.seeAllTransactions') }} <ArrowUpRight :size="16" />
        </button>
      </div>
      <template #footer
        ><PlanButtons
          :edit="!!original"
          :disabled="!amount || taken"
          @cancel="open = false"
          @remove="removing = true"
          @save="save"
      /></template>
    </BottomSheet>
    <ConfirmModal
      :is-open="removing"
      :title="t('plan.deleteBudget')"
      :message="t('plan.keepTx')"
      :confirm-text="t('common.delete')"
      @confirm="remove"
      @close="removing = false"
    />
  </div>
</template>
<style scoped>
.per-day {
  font-size: 13px;
  margin-top: 12px;
  line-height: 1.5;
}
.per-day strong {
  display: block;
  font-size: 16px;
}
.dial {
  width: clamp(78px, 30cqi, 115px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  position: relative;
}
.dial svg:first-child {
  position: absolute;
  inset: 0;
  width: 100%;
}
.dial strong {
  font-size: clamp(15px, 5.6cqi, 23px);
}
.dial.over {
  color: #932d1d;
}
.dark .dial.over {
  color: #ffb7a5;
}
.dial-fill {
  transition: stroke-dasharray 0.32s var(--ease-out);
}
.plan-pair {
  border-top: 1px solid #99704c50;
  margin-top: 18px;
  padding-top: 14px;
}
.budget-edit {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: center;
  margin-top: 17px;
  background: #ffffff9c;
  border-radius: 24px;
  font-size: 14px;
  font-weight: 650;
  width: 100%;
}
.dark .budget-edit {
  background: #ffffff14;
}
</style>
