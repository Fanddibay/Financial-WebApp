<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  CalendarPlus,
  Plus,
  HandCoins,
  Repeat2,
} from '@lucide/vue'
import { useRouter } from 'vue-router'
import { usePlanner } from '@/composables/usePlanner'
import { useTransactionStore } from '@/stores/transaction'
import { useRecurringStore } from '@/stores/recurring'
import { isBookDate } from '@/utils/localDate'
import { newId } from '@/services/storage'
import {
  calendarItems,
  daysInMonth,
  shiftMonth,
  type Reminder,
  type Direction,
  type CalendarItem,
} from '@/services/planner'
import PlannerHeader from '@/components/planner/PlannerHeader.vue'
import CalendarMonth from '@/components/planner/CalendarMonth.vue'
import PlanButtons from '@/components/planner/PlanButtons.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import CurrencyInput from '@/components/ui/CurrencyInput.vue'
import BaseDatePicker from '@/components/ui/BaseDatePicker.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
const { planner, t, language, visible, money, dateLabel } = usePlanner()
const router = useRouter()
const ledger = useTransactionStore()
const routines = useRecurringStore()
const month = ref(planner.month)
const day = ref(planner.today)
const view = ref<'day' | 'agenda'>('day')
const entries = computed(() =>
  calendarItems(month.value, planner.today, ledger.transactions, planner.items, routines.items),
)
const days = computed(() => {
  const grouped = new Map<string, CalendarItem[]>()
  for (const e of entries.value) {
    if (!grouped.has(e.date)) grouped.set(e.date, [])
    grouped.get(e.date)!.push(e)
  }
  return Array.from({ length: daysInMonth(month.value) }, (_, index) => {
    const date = month.value + '-' + String(index + 1).padStart(2, '0')
    const items = grouped.get(date) ?? []
    const markers = new Set(
      items.map((e) => (e.kind === 'actual' ? e.direction : e.done ? 'done' : 'planned')),
    )
    return { date, items, markers: [...markers] }
  })
})
const offset = computed(() => (new Date(month.value + '-01T12:00:00').getDay() + 6) % 7)
const week = computed(() =>
  Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, i + 1).toLocaleDateString(language.value, { weekday: 'short' }),
  ),
)
const displayed = computed(() =>
  entries.value.filter((e) => (view.value === 'day' ? e.date === day.value : e.kind !== 'actual')),
)
function net(actual: boolean) {
  const total = entries.value.reduce((n, e) => {
    if (actual ? e.kind !== 'actual' : e.done) return n
    return n + (e.direction === 'expense' ? -e.amount : e.amount)
  }, 0)
  return (visible.value && total !== 0 ? (total > 0 ? '+' : '−') : '') + money(Math.abs(total))
}
const open = ref(false)
const original = ref<Reminder | null>(null)
const name = ref('')
const amount = ref(0)
const date = ref('')
const direction = ref<Direction>('expense')
const removing = ref(false)
const details = ref<HTMLElement>()
async function selectDay(value: string) {
  pick(value)
  await nextTick()
  const target = details.value
  const main = target?.closest('main')
  if (!target || !main || !window.matchMedia('(max-width:799px)').matches) return
  const bounds = target.getBoundingClientRect()
  const distance = bounds.top + Math.min(bounds.height, 230) - main.getBoundingClientRect().bottom
  if (distance > 0)
    main.scrollBy({
      top: distance + 16,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
}
function pick(value: string) {
  day.value = value
  view.value = 'day'
}
function today() {
  month.value = planner.month
  pick(planner.today)
}
const grid = ref<HTMLElement>()
function stepMonth(step: number, keyboard = false) {
  const next = shiftMonth(month.value, step)
  if (!isBookDate(next + '-01')) return
  month.value = next
  if (keyboard) {
    nextTick(() => {
      const target =
        grid.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
        grid.value?.querySelector('button')
      target?.focus()
    })
  }
}
let start: Touch | undefined
function startSwipe(event: TouchEvent) {
  start = event.touches.length === 1 ? event.touches[0] : undefined
}
function endSwipe(event: TouchEvent) {
  const from = start
  start = undefined
  const to = event.changedTouches[0]
  if (!from || !to || from.identifier !== to.identifier || event.touches.length) return
  const dx = to.clientX - from.clientX
  if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(to.clientY - from.clientY) * 2) return
  if (event.cancelable) event.preventDefault()
  stepMonth(dx < 0 ? 1 : -1)
}
watch(month, (m) => {
  if (day.value.slice(0, 7) !== m) day.value = m === planner.month ? planner.today : m + '-01'
})
watch(
  () => planner.today,
  (now, old) => {
    if (!open.value && day.value === old) {
      month.value = planner.month
      day.value = now
    }
  },
)
function edit(p?: Reminder) {
  original.value = p ?? null
  date.value = p?.date ?? day.value
  name.value = p?.name ?? ''
  amount.value = p?.amount ?? 0
  direction.value = p?.direction ?? 'expense'
  open.value = true
}
function history(date: string) {
  router.push({
    path: '/transactions',
    query: { period: 'custom', type: 'flow' },
    state: { start: date, end: date },
  })
}
function select(e: CalendarItem) {
  if (e.kind === 'actual') return history(e.date)
  if (e.kind === 'routine') return router.push('/recurring')
  if (e.kind === 'debt') return router.push({ path: '/debts', state: { debtId: e.id } })
  const row = planner.items.find((p) => p.id === e.id)
  if (row?.kind === 'event') edit(row)
}
async function save(toggleDone = false) {
  if (!name.value.trim() || !amount.value || !isBookDate(date.value)) return
  const row: Reminder = {
    kind: 'event',
    id: original.value?.id ?? newId(),
    name: name.value.trim(),
    date: date.value,
    direction: direction.value,
    amount: amount.value,
    done: toggleDone ? !original.value?.done : (original.value?.done ?? false),
  }
  if (await planner.save(original.value, [row])) {
    open.value = false
    month.value = row.date.slice(0, 7)
    if (view.value === 'day') await selectDay(row.date)
    else day.value = row.date
  }
}
async function remove() {
  if (original.value && (await planner.save(original.value, [], 'plan.removed'))) open.value = false
}
function itemType(e: CalendarItem) {
  if (e.kind === 'actual') return t('plan.actual')
  if (e.kind === 'routine') return t('plan.routine')
  if (e.kind === 'debt') return t(e.direction === 'income' ? 'plan.loan' : 'plan.debt')
  return t(e.done ? 'plan.done' : 'plan.planned')
}
</script>
<template>
  <div class="fp-page planner money-calendar">
    <PlannerHeader :title="t('plan.calendarTitle')" :action="t('plan.newEvent')" @add="edit()" />
    <div class="plan-layout">
      <div>
        <div class="calendar-paper">
          <div class="calendar-sums engraved">
            <CalendarMonth v-model="month" @today="today" />
            <div class="plan-pair">
              <div>
                <small>{{ t('plan.cashflow') }}</small
                ><strong>{{ net(true) }}</strong>
              </div>
              <div>
                <small>{{ t('plan.expected') }}</small
                ><strong>{{ net(false) }}</strong>
              </div>
            </div>
          </div>
          <div
            :key="month"
            ref="grid"
            class="day-grid"
            @touchstart.passive="startSwipe"
            @touchcancel="start = undefined"
            @touchend="endSwipe"
            @keydown.page-up.prevent="stepMonth(-1, true)"
            @keydown.page-down.prevent="stepMonth(1, true)"
          >
            <span v-for="d in week" :key="d">{{ d }}</span>
            <button
              type="button"
              v-for="(cell, i) in days"
              :key="cell.date"
              :style="{ gridColumnStart: i === 0 ? offset + 1 : undefined }"
              :aria-label="dateLabel(cell.date) + ' · ' + t('plan.items', { n: cell.items.length })"
              :aria-pressed="day === cell.date && view === 'day'"
              :aria-current="cell.date === planner.today ? 'date' : undefined"
              @click="selectDay(cell.date)"
            >
              {{ i + 1
              }}<span class="dots" aria-hidden="true"
                ><i v-for="marker in cell.markers" :key="marker" :class="marker"
              /></span>
            </button>
          </div>
          <div class="legend">
            <span v-for="key in ['income', 'expense', 'planned']" :key="key"
              ><i :class="key" />{{
                t(
                  key === 'planned'
                    ? 'plan.planned'
                    : key === 'income'
                      ? 'plan.incoming'
                      : 'plan.outgoing',
                )
              }}</span
            >
          </div>
        </div>
      </div>
      <div ref="details">
        <SegmentControl
          v-model="view"
          :label="t('plan.calendar')"
          :options="[
            { value: 'day', label: t('plan.day') },
            { value: 'agenda', label: t('plan.agenda') },
          ]"
        />
        <div class="plan-title mt-3">
          <h2 aria-live="polite">{{ view === 'day' ? dateLabel(day) : t('plan.upcoming') }}</h2>
          <button type="button" class="plan-link" @click="edit()">
            <Plus :size="16" />{{ t('plan.planned') }}
          </button>
        </div>
        <div class="plan-paper plan-pop" :key="view + day">
          <p v-if="!displayed.length" class="plan-empty plan-caption">
            {{ t(view === 'day' ? 'plan.emptyDay' : 'plan.emptyMonth') }}
          </p>
          <button
            v-for="e in displayed"
            :key="e.kind + e.id + e.date"
            type="button"
            class="plan-row calendar-row"
            @click="select(e)"
          >
            <span class="plan-badge" :class="e.direction === 'income' ? 'mint' : 'pink'"
              ><component
                :is="
                  e.kind === 'routine'
                    ? Repeat2
                    : e.kind === 'debt'
                      ? HandCoins
                      : e.kind === 'event'
                        ? e.done
                          ? Check
                          : CalendarPlus
                        : e.direction === 'income'
                          ? ArrowDownLeft
                          : ArrowUpRight
                "
                :size="20"
            /></span>
            <span class="plan-detail">
              <span class="plan-line justify-between flex-wrap"
                ><strong>{{ e.name }}</strong
                ><strong
                  >{{ visible ? (e.direction === 'income' ? '+' : '−') : ''
                  }}{{ money(e.amount) }}</strong
                ></span
              >
              <small
                ><template v-if="view === 'agenda'">{{ dateLabel(e.date, true) }} · </template
                >{{ itemType(e)
                }}<span v-if="!e.done && e.date < planner.today" class="plan-danger">
                  · {{ t('plan.late') }}</span
                ></small
              >
            </span>
            <ChevronRight :size="16" />
          </button>
        </div>
        <button
          v-if="view === 'day' && displayed.some((e) => e.kind === 'actual')"
          class="plan-link w-full"
          type="button"
          @click="history(day)"
        >
          {{ t('plan.viewHistory') }}<ArrowUpRight :size="17" />
        </button>
        <p class="plan-caption mt-4">{{ t('plan.expectedHint') }}</p>
      </div>
    </div>
    <BottomSheet
      :is-open="open"
      :title="t(original ? 'plan.editEvent' : 'plan.newEvent')"
      @close="open = false"
    >
      <div class="plan-form event-form">
        <SegmentControl
          v-model="direction"
          :label="t('plan.direction')"
          :options="[
            { value: 'expense', label: t('transaction.expenseLabel') },
            { value: 'income', label: t('transaction.incomeLabel') },
          ]"
        />
        <label
          >{{ t('plan.eventName')
          }}<input
            v-model="name"
            maxlength="80"
            :placeholder="t('plan.eventHint')"
            autocomplete="off"
        /></label>
        <CurrencyInput
          v-model="amount"
          :label="t('transaction.amount')"
          :income="direction === 'income'"
        />
        <BaseDatePicker v-model="date" :label="t('plan.eventDate')" max-date="9999-12-31" />
        <p class="plan-info">{{ t('plan.planHint') }}</p>
        <button
          v-if="original"
          class="plan-link toggle-event"
          :disabled="planner.busy || !name.trim() || !amount"
          type="button"
          @click="save(true)"
        >
          <Check :size="17" />{{ t(original.done ? 'plan.reopen' : 'plan.mark') }}
        </button>
      </div>
      <template #footer
        ><PlanButtons
          :edit="!!original"
          :disabled="!name.trim() || !amount || !isBookDate(date)"
          @save="save()"
          @cancel="open = false"
          @remove="removing = true"
      /></template>
    </BottomSheet>
    <ConfirmModal
      :is-open="removing"
      :title="t('plan.removeEvent')"
      :message="t('plan.keepTx')"
      :confirm-text="t('common.delete')"
      @confirm="remove"
      @close="removing = false"
    />
  </div>
</template>
<style scoped>
.calendar-paper {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 24px;
  overflow: hidden;
  container-type: inline-size;
}
.calendar-sums {
  padding: 9px clamp(14px, 5cqi, 22px) 16px;
  background: linear-gradient(120deg, #f9ebdc, var(--latte));
  color: #35251b;
}
.calendar-sums::before {
  opacity: 0.16;
  mask-image: linear-gradient(230deg, black, transparent 60%);
}
.calendar-sums .plan-pair {
  margin-top: 9px;
}
.calendar-sums .plan-pair strong {
  letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums;
}
.calendar-sums :deep(button:focus-visible) {
  outline-color: currentColor !important;
}
.dark .calendar-sums {
  color: #fff3e6;
  background: #433329;
}
.calendar-sums small {
  font-size: 13px;
  font-weight: 530;
}
@container (width < 305px) {
  .calendar-sums small {
    font-size: 12px;
  }
  .calendar-sums .plan-pair {
    gap: 8px;
  }
  .calendar-sums .plan-pair > div + div {
    padding-left: 8px;
  }
}
.day-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  margin: 10px 12px 8px;
  gap: 2px 0;
  text-align: center;
  touch-action: pan-y pinch-zoom;
}
.day-grid > span {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  padding: 4px 0 6px;
}
.day-grid button {
  border-radius: 50%;
  width: min(100%, 44px);
  justify-self: center;
  display: grid;
  align-content: center;
  gap: 3px;
  font-size: 14px;
  min-width: 0;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  transition:
    color 0.15s,
    background-color 0.15s,
    box-shadow 0.15s,
    scale 0.12s;
}
@media (prefers-reduced-motion: no-preference) {
  .day-grid {
    animation: show-month 0.21s var(--ease-out);
  }
  @keyframes show-month {
    from {
      opacity: 0.5;
      transform: translateY(5px);
    }
  }
}
@media (hover: hover) {
  .day-grid button:hover:not([aria-pressed='true']) {
    background: var(--subtle);
  }
}
.day-grid button[aria-current] {
  background: var(--subtle);
  box-shadow: inset 0 0 0 1px var(--coffee);
}
.day-grid button[aria-pressed='true'] {
  background: var(--ink);
  color: var(--paper);
  box-shadow: none;
}
.dots,
.legend,
.legend span {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.dots {
  height: 5px;
  gap: 2px;
}
.dots i,
.legend i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--muted);
}
i.income {
  background: #36815e;
}
i.expense {
  background: #c95d44;
}
i.planned {
  background: #b38030;
}
[aria-pressed='true'] i.income,
.dark i.income {
  background: #8ccfa3;
}
[aria-pressed='true'] i.expense,
.dark i.expense {
  background: #ffa393;
}
[aria-pressed='true'] i.planned,
.dark i.planned {
  background: #ecc275;
}
.dark [aria-pressed='true'] i.income {
  background: #36815e;
}
.dark [aria-pressed='true'] i.expense {
  background: #c95d44;
}
.dark [aria-pressed='true'] i.planned {
  background: #b38030;
}
.legend {
  font-size: 12px;
  gap: 14px;
  flex-wrap: wrap;
  color: var(--muted);
  padding: 11px 4px 14px;
  border-top: 1px solid var(--line);
}
@media (max-width: 480px) and (max-height: 710px) {
  .money-calendar {
    padding-top: 12px;
  }
  .money-calendar :deep(.page-heading) {
    margin-bottom: 12px;
  }
  .calendar-sums {
    padding-block: 5px 12px;
  }
  .calendar-sums .plan-pair {
    margin-top: 3px;
  }
  .day-grid {
    row-gap: 0;
    margin-block: 5px 4px;
  }
  .legend {
    padding-block: 7px;
  }
}
</style>
