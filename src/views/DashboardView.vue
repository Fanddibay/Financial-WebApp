<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChartNoAxesColumn,
  ChartLine,
  ChartPie,
  CalendarDays,
  Plus,
  ChartBar,
} from '@lucide/vue'
import LedgerHeader from '@/components/transactions/LedgerHeader.vue'
import SummaryCard from '@/components/transactions/SummaryCard.vue'
import CategoryBreakdownChart from '@/components/charts/CategoryBreakdownChart.vue'
import IncomeExpenseComparisonChart from '@/components/charts/IncomeExpenseComparisonChart.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { categoryGlyph } from '@/components/transactions/categoryGlyph'
import { useProfileStore } from '@/stores/profile'
import { useToastStore } from '@/stores/toast'
import { useTransactions } from '@/composables/useTransactions'
import { cashflow } from '@/utils/ledgerRange'
import {
  reportRange,
  reportColumns,
  dateCaption,
  inRange,
  type ReportPeriod,
} from '@/utils/reportRange'
import { formatIDR } from '@/utils/currency'
import { localDate, isBookDate } from '@/utils/localDate'
import { exportSummaryToPDF } from '@/utils/export'

type Flow = 'income' | 'expense'
type Chart = 'bar' | 'line' | 'doughnut'
const { t, locale } = useI18n()
const router = useRouter()
const profile = useProfileStore()
const toast = useToastStore()
const { transactions, fetchTransactions, getTransactionsByCategory } = useTransactions()
const today = localDate()
const currentMonth = today.slice(0, 7)
const saved = window.history.state?.report
const period = ref<ReportPeriod>(
  ['last7days', 'last30days', 'month'].includes(saved?.period) ? saved.period : 'none',
)
const month = ref<string>(
  isBookDate(saved?.month + '-01') && saved.month <= currentMonth ? saved.month : currentMonth,
)
const selected = ref<number>(Number.isInteger(saved?.selected) ? saved.selected : -1)
const focus = ref<Flow | 'all'>(['income', 'expense'].includes(saved?.focus) ? saved.focus : 'all')
const line = ref(saved?.line === true)
const type = ref<Flow>(saved?.type === 'income' ? 'income' : 'expense')
const chart = ref<Chart>(['doughnut', 'line'].includes(saved?.chart) ? saved.chart : 'bar')
const busy = ref(false)
const masked = computed(() => !profile.profile.showBalance)
const periodOptions = computed(() => [
  { value: 'none', label: t('common.all') },
  { value: 'last7days', label: t('mobile.week') },
  { value: 'last30days', label: t('mobile.month') },
  { value: 'month', label: t('book.month') },
])
const flowOptions = computed(() => [
  { value: 'expense', label: t('transaction.expenseLabel') },
  { value: 'income', label: t('transaction.incomeLabel') },
])
const charts = computed(
  () =>
    [
      { value: 'bar', label: t('dashboard.barChart'), icon: ChartBar },
      { value: 'line', label: t('dashboard.lineChart'), icon: ChartLine },
      { value: 'doughnut', label: t('dashboard.doughnutChart'), icon: ChartPie },
    ] as const,
)
const rows = computed(() => transactions.value.filter((tx) => tx.type !== 'transfer'))
const range = computed(() => reportRange(rows.value, period.value, month.value, today))
const periodRows = computed(() => inRange(rows.value, range.value))
const columns = computed(() => reportColumns(periodRows.value, range.value))
const column = computed(() => columns.value[selected.value])
const viewRows = computed(() =>
  column.value ? inRange(periodRows.value, column.value) : periodRows.value,
)
const summary = computed(() => cashflow(viewRows.value))
const caption = computed(() => dateCaption(column.value ?? range.value, locale.value))
const groups = computed(() => getTransactionsByCategory(type.value, viewRows.value))
const total = computed(() =>
  type.value === 'income' ? summary.value.totalIncome : summary.value.totalExpenses,
)
const percentage = (amount: number) => (total.value ? (amount / total.value) * 100 : 0)
const percentText = (amount: number) =>
  amount && percentage(amount) < 1 ? '<1%' : Math.round(percentage(amount)) + '%'
function monthName(iso: string) {
  return new Date(iso + '-01T12:00:00').toLocaleDateString(
    locale.value === 'id' ? 'id-ID' : 'en-GB',
    { month: 'long', year: 'numeric' },
  )
}
function shiftMonth(base: string, offset: number) {
  const d = new Date(base + '-01T12:00:00')
  d.setMonth(d.getMonth() + offset)
  return localDate(d).slice(0, 7)
}
const months = computed(() => {
  const set = new Set([
    month.value,
    ...Array.from({ length: 12 }, (_, i) => shiftMonth(currentMonth, -i)),
  ])
  for (const row of rows.value) set.add(row.date.slice(0, 7))
  return Array.from(set)
    .filter((m) => m <= currentMonth)
    .sort()
    .reverse()
})
watch(focus, (direction) => {
  if (direction !== 'all') type.value = direction
})
watch([period, month], () => {
  selected.value = -1
})
onMounted(fetchTransactions)

function openHistory(category?: string) {
  // Keep drill-down context on the visit, without exposing category names in links.
  const history = router.options.history
  history.replace(history.location, {
    report: {
      period: period.value,
      month: month.value,
      selected: selected.value,
      type: type.value,
      chart: chart.value,
      line: line.value,
      focus: focus.value,
    },
  })
  const exact = column.value ?? (period.value === 'month' ? range.value : null)
  const direction = focus.value === 'all' ? 'flow' : focus.value
  router.push({
    path: '/transactions',
    query: { period: exact ? 'custom' : period.value, type: category ? type.value : direction },
    state: { category: category ?? null, start: exact?.start ?? null, end: exact?.end ?? null },
  })
}
async function download() {
  if (busy.value || !viewRows.value.length) return
  busy.value = true
  const { start, end } = column.value ?? range.value
  try {
    await exportSummaryToPDF(
      summary.value,
      'financial-summary-' + start + '-' + end + '.pdf',
      caption.value.replace('–', ' - '),
      locale.value,
    )
  } catch {
    toast.error(t('book.exportFailed'))
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div class="fp-page reports">
    <LedgerHeader report :busy="busy" :count="viewRows.length" @download="download" />
    <div class="workspace">
      <div class="overview-side">
        <SegmentControl v-model="period" :label="t('mobile.range')" :options="periodOptions" />
        <div class="month-switch" v-if="period === 'month'">
          <button :aria-label="t('book.prevMonth')" @click="month = shiftMonth(month, -1)">
            <ChevronLeft :size="19" />
          </button>
          <label>
            <CalendarDays :size="17" />{{ monthName(month) }}<ChevronDown :size="16" />
            <select v-model="month" :aria-label="t('book.monthLabel')">
              <option v-for="m in months" :key="m" :value="m">{{ monthName(m) }}</option>
            </select>
          </label>
          <button
            :disabled="month >= currentMonth"
            :aria-label="t('book.nextMonth')"
            @click="month = shiftMonth(month, 1)"
          >
            <ChevronRight :size="19" />
          </button>
        </div>
        <SummaryCard
          v-if="periodRows.length"
          v-model:line="line"
          v-model:focus="focus"
          :has-chart="columns.length > 1"
          :summary="summary"
          :selected="!!column"
          :caption="caption"
          :entries="viewRows.length"
          :hidden-amounts="masked"
          @clear="selected = -1"
          @history="openHistory()"
        >
          <IncomeExpenseComparisonChart
            v-model="selected"
            :columns="columns"
            :line="line && columns.length > 1"
            :focus="focus"
            :hidden-amounts="masked"
          />
        </SummaryCard>
        <div v-else class="card no-flow">
          <ChartNoAxesColumn class="mx-auto mb-4 text-[var(--coffee)]" :size="36" />
          <h2 class="text-lg font-bold">{{ t('book.emptyFlow') }}</h2>
          <p class="my-3 text-sm text-[var(--muted)]">{{ t('book.emptyHint') }}</p>
          <BaseButton v-if="rows.length" @click="period = 'none'">{{
            t('book.showAll')
          }}</BaseButton>
          <BaseButton v-else @click="router.push('/transactions/new')"
            ><Plus :size="18" />{{ t('dashboard.addTransaction') }}</BaseButton
          >
        </div>
      </div>
      <section v-if="periodRows.length" class="breakdown">
        <div class="flex items-center justify-between gap-1">
          <h2 class="text-lg font-bold">{{ t('book.category') }}</h2>
          <div class="chart-options" role="group" :aria-label="t('dashboard.chartType')">
            <button
              v-for="c in charts"
              :key="c.value"
              :title="c.label"
              :aria-label="c.label"
              :aria-pressed="chart === c.value"
              @click="chart = c.value"
            >
              <component :is="c.icon" :size="18" />
            </button>
          </div>
        </div>
        <SegmentControl
          v-model="type"
          :options="flowOptions"
          :label="t('dashboard.selectTransactionType')"
        />
        <p v-if="!groups.length" role="status" class="py-6 text-sm text-center text-[var(--muted)]">
          {{ t(type === 'income' ? 'book.noIncome' : 'book.noExpense') }}
        </p>
        <template v-else>
          <CategoryBreakdownChart
            v-if="chart !== 'bar' && total"
            :hidden-amounts="masked"
            :transactions-by-category="groups"
            :chart-type="chart"
          />
          <div class="ranked" :key="type">
            <button
              v-for="group in groups"
              :key="group.category"
              @click="openHistory(group.category)"
            >
              <span class="category-mark"
                ><component :is="categoryGlyph(group.category, type)" :size="19"
              /></span>
              <span class="min-w-0 flex-1">
                <span class="rank-top">
                  <strong>{{ group.category }}</strong>
                  <b>{{ masked ? 'Rp ••••••' : formatIDR(group.total) }}</b>
                </span>
                <span class="rank-detail"
                  ><span>{{ t('mobile.entries', { count: group.count }) }}</span
                  ><span>{{ percentText(group.total) }}</span></span
                >
                <span v-if="chart === 'bar'" class="share-track"
                  ><i :style="{ width: percentage(group.total) + '%' }"
                /></span>
              </span>
              <ChevronRight class="text-[var(--muted)]" :size="16" />
            </button>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>
<style scoped>
.reports {
  max-width: 1060px;
}
.workspace,
.overview-side {
  display: grid;
  align-items: start;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}
.month-switch,
.month-switch label,
.month-switch button,
.chart-options,
.chart-options button,
.ranked button,
.category-mark {
  display: flex;
  align-items: center;
  justify-content: center;
}
.month-switch {
  gap: 5px;
  margin-block: -6px;
}
.month-switch button,
.chart-options button {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: var(--muted);
}
.month-switch button:disabled {
  opacity: 0.42;
}
.month-switch label {
  position: relative;
  gap: 8px;
  font-size: 14px;
  min-height: 44px;
  font-weight: 650;
}
.month-switch select {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  cursor: pointer;
}
.month-switch label:focus-within {
  outline: 2px solid var(--coffee);
  border-radius: 12px;
}
.breakdown {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 26px;
  padding: 12px clamp(15px, 4.6vw, 25px) 5px;
}
.breakdown .segments {
  margin-block: 10px 4px;
}
.no-flow {
  text-align: center;
  padding: 42px 18px;
}
.chart-options {
  margin-right: -5px;
}
.chart-options button[aria-pressed='true'] {
  background: var(--subtle);
  color: var(--coffee);
}
.ranked button {
  width: 100%;
  text-align: left;
  gap: 12px;
  min-height: 80px;
  padding: 15px 0;
  overflow-wrap: anywhere;
}
.ranked button + button {
  border-top: 1px solid var(--line);
}
.category-mark {
  width: 40px;
  height: 40px;
  background: var(--subtle);
  color: var(--coffee);
  border-radius: 15px;
}
.rank-top,
.rank-detail {
  display: flex;
  justify-content: space-between;
  gap: 3px 8px;
  flex-wrap: wrap;
  font-size: 14px;
  align-items: baseline;
  font-variant-numeric: tabular-nums;
}
.rank-top strong,
.rank-top b {
  font-weight: 680;
  letter-spacing: -0.022em;
}
.rank-top b {
  margin-left: auto;
  text-align: right;
}
.rank-detail {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}
.share-track,
.share-track i {
  display: block;
  height: 5px;
  border-radius: 6px;
}
.share-track {
  background: var(--subtle);
  margin-top: 7px;
}
.share-track i {
  background: var(--coffee);
  transition: width 0.32s var(--ease-out);
}
@media (prefers-reduced-motion: no-preference) {
  .share-track i {
    transform-origin: left;
    animation: fill-share 0.3s var(--ease-out);
  }
  @keyframes fill-share {
    from {
      transform: scaleX(0.02);
    }
  }
}
@media (max-width: 370px) {
  .breakdown {
    padding-inline: 12px;
  }
  .ranked button {
    gap: 7px;
  }
  .category-mark {
    width: 34px;
    height: 34px;
  }
  .rank-top {
    font-size: 13px;
  }
  .breakdown h2 {
    font-size: 16px;
  }
}
@media (min-width: 840px) {
  .workspace:has(.breakdown) {
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 24px;
  }
  .overview-side {
    position: sticky;
    top: 18px;
  }
}
@media (hover: hover) {
  .ranked button:hover strong {
    color: var(--coffee);
    text-decoration: underline;
  }
}
</style>
