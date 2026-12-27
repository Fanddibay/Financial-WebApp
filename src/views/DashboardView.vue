<script setup lang="ts">
import { localDate } from '@/utils/localDate'
import { computed, onMounted, ref } from 'vue'
import { useTransactions } from '@/composables/useTransactions'
import SummaryCard from '@/components/transactions/SummaryCard.vue'
import CategoryBreakdownChart from '@/components/charts/CategoryBreakdownChart.vue'
import IncomeExpenseComparisonChart from '@/components/charts/IncomeExpenseComparisonChart.vue'
import BaseCard from '@/components/ui/BaseCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import { useRouter } from 'vue-router'
import { forPeriod, cashflow, type Period } from '@/utils/ledgerRange'
import { formatIDR } from '@/utils/currency'
import { ChevronRight } from '@lucide/vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { exportSummaryToPDF } from '@/utils/export'
import { useI18n } from 'vue-i18n'

const { t,locale } = useI18n()

type FilterType = 'all' | 'income' | 'expense'
type ChartType = 'bar' | 'line' | 'doughnut'

const { transactions, fetchTransactions, getTransactionsByCategory, getTransactionsByDate } = useTransactions()

const router = useRouter()
const period = ref<Period>('none')
const periodOptions = computed(() => [
  {value:'none',label:t('common.all')},
  {value:'last7days',label:t('mobile.week')},
  {value:'last30days',label:t('mobile.month')},
])
const rows = computed(() => forPeriod(transactions.value,period.value))
const summary = computed(() => cashflow(rows.value))
function openHistory(category?: string) {
  router.push({path:'/transactions',query:{period:period.value,type:filterType.value},state:{category:category ?? null}})
}

const filterType = ref<FilterType>('all')
const chartType = ref<ChartType>('bar')

const filteredTransactionsByCategory = computed(() => {
  return getTransactionsByCategory(filterType.value,rows.value)
})

// Data for comparison chart (when filter is 'all')
const incomeByDate = computed(() => getTransactionsByDate('income',rows.value))
const expenseByDate = computed(() => getTransactionsByDate('expense',rows.value))

// Check if we have data to show
const hasData = computed(() => {
  if (filterType.value === 'all') {
    return incomeByDate.value.length > 0 || expenseByDate.value.length > 0
  }
  return filteredTransactionsByCategory.value.length > 0
})

onMounted(() => {
  fetchTransactions()
})

function handleExportSummary() {
  const filename = `financial-summary-${period.value}-${localDate()}.pdf`
  exportSummaryToPDF(summary.value, filename, periodOptions.value.find(item => item.value === period.value)?.label, locale.value)
}

const filterOptions = computed(() => [
  { value: 'all', label: t('common.all') },
  { value: 'income', label: t('transaction.incomeLabel') },
  { value: 'expense', label: t('transaction.expenseLabel') },
])

const chartTypeOptions = computed(() => [
  { value: 'bar', label: t('dashboard.barChart') },
  { value: 'line', label: t('dashboard.lineChart') },
  { value: 'doughnut', label: t('dashboard.doughnutChart') },
])
</script>

<template>
  <div class="fp-page space-y-4">
    <PageHeader :title="t('dashboard.title')" :subtitle="t('dashboard.subtitle')">
      <template #right>
        <BaseButton variant="secondary" size="sm" @click="handleExportSummary">
          {{ t('dashboard.export') }}
          <font-awesome-icon :icon="['fas', 'file-pdf']" class="ml-2" />

        </BaseButton>
      </template>
    </PageHeader>

    <SegmentControl :options="periodOptions" :label="t('mobile.range')" v-model="period" />
    <SummaryCard :summary="summary" />

    <BaseCard>
      <template #header>
        <h2 class="mb-3 text-lg font-bold">
          {{ filterType === 'all' ? t('dashboard.comparisonTitle') : t('dashboard.categoryBreakdownTitle') }}
        </h2>
        <SegmentControl v-model="filterType" :options="filterOptions" :label="t('dashboard.selectTransactionType')" />
        <div v-if="filterType !== 'all'" role="group" :aria-label="t('dashboard.chartType')" class="touch-choice mt-3">
          <button v-for="option in chartTypeOptions" :key="option.value" type="button"
            :aria-pressed="chartType === option.value" @click="chartType = option.value as ChartType">{{ option.label }}</button>
        </div>
      </template>
      <!-- Show chart if has data -->
      <template v-if="hasData">
        <!-- Comparison Chart (when filter is 'all') -->
        <IncomeExpenseComparisonChart v-if="filterType === 'all'" :income-data="incomeByDate"
          :expense-data="expenseByDate" />
        <!-- Regular Category Chart (when filter is 'income' or 'expense') -->
        <CategoryBreakdownChart v-else :transactions-by-category="filteredTransactionsByCategory"
          :chart-type="chartType" />
        <div v-if="filterType !== 'all'" class="mt-3 divide-y divide-[var(--line)]">
          <button v-for="item in filteredTransactionsByCategory" :key="item.category"
            type="button" class="flex min-h-12 w-full items-center gap-2 py-2 text-left text-sm [overflow-wrap:anywhere]"
            @click="openHistory(item.category)">
            <span class="min-w-0 flex-1">{{ item.category }}</span>
            <strong class="max-w-[54%] text-right tabular-nums">{{ formatIDR(item.total) }}</strong>
            <ChevronRight :size="16"/>
          </button>
        </div>
        <BaseButton v-else variant="secondary" class="mt-3 w-full" @click="openHistory()">{{ t('mobile.linked') }} <ChevronRight :size="18"/></BaseButton>
      </template>

      <!-- Show empty state if no data -->
      <template v-else>
        <div class="py-12 text-center text-slate-500 dark:text-slate-400">
          <p>{{ t('dashboard.noTransactions') }}</p>
            <BaseButton class="mt-4" @click="router.push('/transactions/new')">
              <font-awesome-icon :icon="['fas', 'plus']" class="ml-2" />
              {{ t('dashboard.addTransaction') }}
            </BaseButton>

        </div>
      </template>
    </BaseCard>
  </div>
</template>
