<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  HandCoins,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from '@lucide/vue'
import { usePlanner } from '@/composables/usePlanner'
import { newId } from '@/services/storage'
import { remaining, type Debt, type Direction, type Payment } from '@/services/planner'
import { useToastStore } from '@/stores/toast'
import { isBookDate } from '@/utils/localDate'
import PlannerHeader from '@/components/planner/PlannerHeader.vue'
import PlanButtons from '@/components/planner/PlanButtons.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDatePicker from '@/components/ui/BaseDatePicker.vue'
import CurrencyInput from '@/components/ui/CurrencyInput.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
const { planner, money, t, visible, dateLabel } = usePlanner()
const toast = useToastStore()
const filter = ref<'all' | 'expense' | 'income' | 'settled'>('all')
const search = ref('')
const kind = (d: Direction) => t(d === 'income' ? 'plan.loan' : 'plan.debt')
const total = (direction: Direction) =>
  planner.debts.filter((d) => d.direction === direction).reduce((n, d) => n + remaining(d), 0)
const shown = computed(() =>
  planner.debts
    .filter((d) => {
      const status = remaining(d) ? d.direction : 'settled'
      return (
        (filter.value === 'all' || filter.value === status) &&
        (d.name + ' ' + d.note).toLowerCase().includes(search.value.trim().toLowerCase())
      )
    })
    .sort((a, b) => Number(!remaining(a)) - Number(!remaining(b)) || a.date.localeCompare(b.date)),
)
const selected = ref<Debt>()
const panel = ref<'detail' | 'edit' | 'pay'>()
const confirmation = ref<Payment | 'delete'>()
const name = ref('')
const note = ref('')
const due = ref('')
const amount = ref(0)
const payDate = ref('')
const direction = ref<Direction>('expense')
const outstanding = computed(() => (selected.value ? remaining(selected.value) : 0))
const paid = computed(() => (selected.value ? selected.value.amount - outstanding.value : 0))
const valid = computed(
  () =>
    name.value.trim() && isBookDate(due.value) && amount.value > 0 && amount.value >= paid.value,
)
function status(d: Debt) {
  if (!remaining(d)) return t('plan.settled')
  return (
    (d.date < planner.today ? t('plan.late') : t('plan.due')) +
    ' · ' +
    (d.date === planner.today ? t('plan.today') : dateLabel(d.date, true))
  )
}
function open(d: Debt) {
  selected.value = d
  panel.value = 'detail'
}
function edit(d?: Debt) {
  selected.value = d
  name.value = d?.name ?? ''
  note.value = d?.note ?? ''
  direction.value = d?.direction ?? (filter.value === 'income' ? 'income' : 'expense')
  amount.value = d?.amount ?? 0
  due.value = d?.date ?? planner.today
  panel.value = 'edit'
}
function pay() {
  amount.value = 0
  payDate.value = planner.today
  panel.value = 'pay'
}
function close() {
  if (planner.busy) return
  if (selected.value && panel.value !== 'detail') panel.value = 'detail'
  else panel.value = undefined
}
async function save() {
  if (!valid.value) return
  const row: Debt = {
    id: selected.value?.id ?? newId(),
    kind: 'debt',
    name: name.value.trim(),
    direction: direction.value,
    date: due.value,
    note: note.value.trim(),
    amount: amount.value,
    payments: selected.value?.payments ?? [],
  }
  if (await planner.save(selected.value ?? null, [row])) {
    search.value = ''
    filter.value = 'all'
    panel.value = undefined
  }
}
async function updatePayments(payments: Payment[]) {
  const d = selected.value
  if (!d) return
  const next = { ...d, payments }
  if (await planner.save(d, [next])) {
    selected.value = next
    panel.value = 'detail'
  }
}
function record() {
  if (
    !selected.value ||
    !amount.value ||
    amount.value > outstanding.value ||
    payDate.value > planner.today ||
    !isBookDate(payDate.value)
  )
    return
  void updatePayments([
    ...selected.value.payments,
    { id: newId(), date: payDate.value, amount: amount.value },
  ])
}
async function confirm() {
  const d = selected.value
  const action = confirmation.value
  if (!d || !action) return
  if (action === 'delete') {
    if (await planner.save(d, [], 'plan.removed')) panel.value = undefined
  } else await updatePayments(d.payments.filter((p) => p.id !== action.id))
}
async function copy() {
  const d = selected.value
  if (!d || !visible.value) return
  try {
    await navigator.clipboard.writeText(
      t('plan.reminder', {
        name: d.name,
        amount: money(outstanding.value),
        date: dateLabel(d.date),
      }),
    )
    toast.success(t('plan.clipboard'))
  } catch {
    toast.error(t('plan.copyFailed'))
  }
}
const fromCalendar = planner.debts.find((d) => d.id === window.history.state?.debtId)
if (fromCalendar) open(fromCalendar)
</script>
<template>
  <div class="fp-page planner debts">
    <PlannerHeader :title="t('plan.debtTitle')" :action="t('plan.newDebt')" @add="edit()" />
    <div class="plan-layout">
      <div>
        <div class="plan-hero engraved">
          <div class="debt-sums">
            <div v-for="key in ['expense', 'income'] as const" :key="key">
              <span class="plan-badge" :class="key === 'expense' ? 'pink' : 'mint'"
                ><component :is="key === 'expense' ? ArrowUpRight : ArrowDownLeft" :size="22"
              /></span>
              <small>{{ t(key === 'expense' ? 'plan.owe' : 'plan.owed') }}</small>
              <strong>{{ money(total(key)) }}</strong>
            </div>
          </div>
          <button type="button" class="add-debt" @click="edit()">
            <Plus :size="18" />{{ t('plan.newDebt') }}
          </button>
        </div>
        <p class="plan-caption mt-3">{{ t('plan.trackerOnly') }}</p>
      </div>
      <div>
        <SegmentControl
          v-model="filter"
          :label="t('plan.debtTitle')"
          :options="[
            { value: 'all', label: t('plan.all') },
            { value: 'expense', label: t('plan.debt') },
            { value: 'income', label: t('plan.loan') },
            { value: 'settled', label: t('plan.settled') },
          ]"
        />
        <label v-if="planner.debts.length > 3 || search" class="search-plan"
          ><Search :size="17" /><input
            v-model="search"
            type="search"
            :aria-label="t('plan.find')"
            :placeholder="t('plan.find')"
        /></label>
        <div v-if="shown.length" class="plan-paper plan-pop mt-3" :key="filter">
          <button type="button" class="plan-row" v-for="d in shown" :key="d.id" @click="open(d)">
            <span class="plan-badge" :class="d.direction === 'income' ? 'mint' : 'pink'"
              ><Check v-if="!remaining(d)" :size="20" /><template v-else>{{
                d.name.slice(0, 1).toUpperCase()
              }}</template></span
            >
            <span class="plan-detail">
              <span class="plan-line justify-between flex-wrap"
                ><strong>{{ d.name }}</strong
                ><strong>{{ money(remaining(d) || d.amount) }}</strong></span
              >
              <small
                >{{ kind(d.direction) }} ·
                <span :class="{ 'plan-danger': remaining(d) && d.date < planner.today }">{{
                  status(d)
                }}</span></small
              >
              <span v-if="d.payments.length && visible" class="plan-meter"
                ><i :style="{ width: (1 - remaining(d) / d.amount) * 100 + '%' }"
              /></span> </span
            ><ChevronRight :size="16" />
          </button>
        </div>
        <div v-else class="plan-empty plan-paper mt-3">
          <span class="plan-badge mint"><HandCoins :size="26" /></span>
          <h3>{{ t(planner.debts.length ? 'book.noResults' : 'plan.noDebts') }}</h3>
          <p class="plan-caption" v-if="!planner.debts.length">{{ t('plan.debtHint') }}</p>
        </div>
      </div>
    </div>
    <BottomSheet
      :is-open="panel === 'edit'"
      :title="t(selected ? 'plan.editDebt' : 'plan.newDebt')"
      @close="close"
    >
      <div class="plan-form debt-form">
        <SegmentControl
          v-if="!paid"
          v-model="direction"
          :label="t('plan.debtTitle')"
          :options="[
            { value: 'expense', label: t('plan.owe') },
            { value: 'income', label: t('plan.owed') },
          ]"
        />
        <p class="plan-caption">
          {{ t(direction === 'expense' ? 'plan.debtExample' : 'plan.loanExample') }}
        </p>
        <label
          >{{ t('plan.person')
          }}<input
            v-model="name"
            maxlength="80"
            :placeholder="t('plan.nameHint')"
            autocomplete="off"
        /></label>
        <CurrencyInput
          v-model="amount"
          :label="t('plan.principal')"
          :error="amount < paid ? t('plan.tooSmall') : undefined"
        />
        <BaseDatePicker v-model="due" :label="t('plan.due')" max-date="9999-12-31" />
        <label>{{ t('plan.detail') }}<input v-model="note" maxlength="240" /></label>
        <p class="plan-info">{{ t('plan.trackerOnly') }}</p>
      </div>
      <template #footer
        ><PlanButtons
          :edit="!!selected"
          :disabled="!valid"
          @cancel="close"
          @remove="confirmation = 'delete'"
          @save="save"
      /></template>
    </BottomSheet>
    <BottomSheet :is-open="panel === 'detail'" :title="selected?.name" @close="close">
      <template #header-actions
        ><button class="plan-icon" :aria-label="t('common.edit')" @click="edit(selected)">
          <Pencil :size="17" /></button
      ></template>
      <div v-if="selected" class="plan-form debt-detail">
        <div class="plan-hero engraved">
          <small
            >{{ kind(selected.direction) }} ·
            {{ t(outstanding ? 'plan.outstanding' : 'plan.settled') }}</small
          >
          <p class="plan-number">{{ money(outstanding) }}</p>
          <div v-if="visible" class="plan-meter">
            <i :style="{ width: (paid / selected.amount) * 100 + '%' }" />
          </div>
          <div class="plan-line mt-3 text-sm">
            {{ t(selected.direction === 'expense' ? 'plan.paid' : 'plan.received') }}
            <strong>{{ money(paid) }} / {{ money(selected.amount) }}</strong>
          </div>
        </div>
        <div class="plan-line justify-between text-sm">
          {{ t('plan.due') }}<strong>{{ dateLabel(selected.date) }}</strong>
        </div>
        <p v-if="selected.note" class="plan-info">{{ selected.note }}</p>
        <button
          v-if="visible && outstanding && selected.direction === 'income'"
          type="button"
          class="plan-link"
          @click="copy"
        >
          <Copy :size="16" />{{ t('plan.remind') }}
        </button>
        <div v-if="selected.payments.length">
          <h3>{{ t('plan.history') }}</h3>
          <div class="plan-row" v-for="p in [...selected.payments].reverse()" :key="p.id">
            <small class="plan-detail">{{ dateLabel(p.date) }}</small
            ><strong>{{ money(p.amount) }}</strong>
            <button
              class="plan-icon"
              :aria-label="t('plan.undo') + ' ' + dateLabel(p.date)"
              @click="confirmation = p"
            >
              <RotateCcw :size="16" />
            </button>
          </div>
        </div>
      </div>
      <template #footer
        ><BaseButton class="w-full pay-button" @click="outstanding ? pay() : close()">{{
          t(
            !outstanding
              ? 'common.close'
              : selected?.direction === 'expense'
                ? 'plan.pay'
                : 'plan.receive',
          )
        }}</BaseButton></template
      >
    </BottomSheet>
    <BottomSheet
      :is-open="panel === 'pay'"
      :title="t(selected?.direction === 'expense' ? 'plan.pay' : 'plan.receive')"
      @close="close"
    >
      <div class="plan-form payment-form">
        <div class="plan-line justify-between">
          <strong>{{ selected?.name }}</strong
          ><span>{{ money(outstanding) }}</span>
        </div>
        <CurrencyInput
          v-model="amount"
          :label="t('plan.part')"
          :error="amount > outstanding ? t('plan.exceeds') : undefined"
        />
        <button
          v-if="visible"
          type="button"
          class="plan-link pay-all"
          @click="amount = outstanding"
        >
          {{ t('plan.full') }} · {{ money(outstanding) }}
        </button>
        <BaseDatePicker v-model="payDate" :label="t('plan.paymentDate')" />
        <p class="plan-info">{{ t('plan.trackerOnly') }}</p>
      </div>
      <template #footer
        ><PlanButtons
          :edit="false"
          :disabled="!amount || amount > outstanding"
          @cancel="close"
          @save="record"
      /></template>
    </BottomSheet>
    <ConfirmModal
      :is-open="!!confirmation"
      :title="t(confirmation === 'delete' ? 'plan.removeDebt' : 'plan.undo')"
      :message="
        confirmation && confirmation !== 'delete'
          ? t('plan.undoHint', { amount: money(confirmation.amount) })
          : t('plan.removeHistory')
      "
      :confirm-text="t(confirmation === 'delete' ? 'common.delete' : 'common.confirm')"
      @confirm="confirm"
      @close="confirmation = undefined"
    />
  </div>
</template>
<style scoped>
.debt-sums {
  display: flex;
  flex-wrap: wrap;
  gap: 18px 12px;
}
.debt-sums > div {
  flex: 1 1 min-content;
  min-width: min(112px, 100%);
}
.debt-sums small {
  margin: 10px 0 3px;
}
.debt-sums strong {
  display: block;
  font-size: clamp(16px, 5.6cqi, 23px);
  letter-spacing: -0.035em;
}
.add-debt {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  margin-top: 19px;
  background: var(--ink);
  color: var(--paper);
  border-radius: 24px;
  font-weight: 650;
  font-size: 14px;
}
.search-plan {
  display: flex;
  background: var(--paper);
  border-radius: 16px;
  align-items: center;
  gap: 8px;
  padding-inline: 12px;
  margin-top: 12px;
  border: 1px solid var(--line);
  color: var(--muted);
}
.search-plan input {
  flex: 1;
  border: 0;
  background: none;
  min-width: 0;
  font-size: 16px;
  color: var(--ink);
}
.debt-detail .plan-row {
  padding: 6px 0;
}
.debt-detail .plan-meter {
  background: #fff8;
}
.dark .debt-detail .plan-meter {
  background: #ffffff22;
}
@media (max-width: 480px) {
  .plan-empty {
    padding: 15px;
    text-align: left;
  }
  .plan-empty .plan-badge {
    display: inline-grid;
    width: 32px;
    height: 32px;
    border-radius: 12px;
    vertical-align: middle;
    margin: 0 9px 0 0;
  }
  .plan-empty .plan-badge svg {
    width: 20px;
  }
  .plan-empty h3 {
    display: inline;
    vertical-align: middle;
  }
  .plan-empty p {
    margin: 9px 0 0;
    max-width: none;
  }
}
@media (max-width: 480px) and (max-height: 760px) {
  .debts.fp-page {
    padding-block: 12px;
  }
  .debts :deep(.page-heading) {
    margin-bottom: 10px;
  }
  .plan-layout {
    gap: 12px;
  }
  .debt-sums .plan-badge {
    display: inline-grid;
    width: 32px;
    height: 32px;
    border-radius: 12px;
    vertical-align: middle;
    margin-right: 6px;
  }
  .debt-sums small {
    display: inline;
    vertical-align: middle;
  }
  .debt-sums strong {
    margin-top: 5px;
  }
  .add-debt {
    margin-top: 14px;
  }
}
</style>
