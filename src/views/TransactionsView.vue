<script setup lang="ts">
import { scrollPageToTop } from '@/composables/usePageMotion'
import { localDate } from '@/utils/localDate'
import { computed, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { useTransactions } from '@/composables/useTransactions'
import { useToastStore } from '@/stores/toast'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore } from '@/stores/goal'
import { useTokenStore } from '@/stores/token'
import { usePaymentModalStore } from '@/stores/paymentModal'
import TransactionCard from '@/components/transactions/TransactionCard.vue'
import ReceiptScanner from '@/components/transactions/ReceiptScanner.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { Search, SlidersHorizontal, X, ArrowDownLeft, ArrowUpRight } from '@lucide/vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import { cashflow, forPeriod } from '@/utils/ledgerRange'
import { formatIDR } from '@/utils/currency'
import BaseDatePicker from '@/components/ui/BaseDatePicker.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import AlertModal from '@/components/ui/AlertModal.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { exportToXLSX, exportToPDF } from '@/utils/export'
import type { TransactionFormData, TransactionType } from '@/types/transaction'
import { getCategoryWithIcon } from '@/utils/categoryIcons'
import { useEntrySave } from '@/composables/useEntrySave'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toastStore = useToastStore()
const {
  transactions,

  categories,
  fetchTransactions,
  deleteTransaction,
} = useTransactions()
const pocketStore = usePocketStore()
const goalStore = useGoalStore()
const tokenStore = useTokenStore()
const paymentModalStore = usePaymentModalStore()
const { getActivePockets } = usePocketLimits()

const searchQuery = ref('')
const filterType = ref<TransactionType | 'all'>('all')
const filterCategory = ref('')
const filterPocketId = ref('')
const showScanner = ref(false)
watch(() => paymentModalStore.closeAllModalsTrigger, () => {
  showScanner.value = false
})
const showDeleteConfirm = ref(false)
const transactionToDelete = ref<string | null>(null)
const deletingSplit = computed(() => transactions.value.find(tx => tx.id === transactionToDelete.value)?.referenceType === 'split')
const showScrollToTop = ref(false)
const showExportNoDataModal = ref(false)
const showExportDropdown = ref(false)
const exportDropdownRef = ref<HTMLElement | null>(null)
const { saving, duplicateDialog, saveEntries, saveError } = useEntrySave()
const scanError = ref('')

const transactionMenuOpenId = ref<string | null>(null)
provide('transactionMenuOpenId', transactionMenuOpenId)
provide('transactionMenuSetOpenId', (id: string | null) => {
  transactionMenuOpenId.value = id
})

// Date filter state
type DateFilterType = 'none' | 'today' | 'last7days' | 'last30days' | 'custom'
const dateFilterType = ref<DateFilterType>('none')
const showFilters = ref(false)
const filterCount = computed(() =>
  Number(!!filterCategory.value) + Number(!!filterPocketId.value) + Number(dateFilterType.value !== 'none'),
)
const customStartDate = ref('')
const customEndDate = ref('')

const typeOptions = computed(() => [
  { value: 'all', label: t('common.all') },
  { value: 'income', label: t('transaction.incomeLabel') },
  { value: 'expense', label: t('transaction.expenseLabel') },
])

const categoryOptions = computed(() => {
  const baseOptions = [{ value: '', label: t('common.allCategories') }]

  const available = new Map<string, 'income' | 'expense'>()
  for (const tx of transactions.value) {
    if (tx.type === 'transfer' || !tx.category) continue
    if (filterType.value !== 'all' && tx.type !== filterType.value) continue
    if (!available.has(tx.category)) available.set(tx.category,tx.type)
  }
  return [...baseOptions,...Array.from(available, ([value,type])=>({
    value, label:getCategoryWithIcon(value,type),
  }))]
})

const filteredTransactions = computed(() => {
  let result = [...transactions.value]

  if (filterType.value !== 'all') {
    result = result.filter((t) => t.type === filterType.value)
  }

  if (filterCategory.value) {
    result = result.filter((t) => t.category === filterCategory.value)
  }

  if (filterPocketId.value) {
    const raw = filterPocketId.value
    if (raw.startsWith('goal:')) {
      const gid = raw.slice(5)
      result = result.filter((t) => t.goalId === gid || t.transferToGoalId === gid)
    } else {
      result = result.filter((t) => {
        if (t.goalOnly || t.type === 'income' && t.goalId) return false
        return t.pocketId === raw || t.transferToPocketId === raw
      })
    }
  }

  if (dateFilterType.value !== 'custom') {
    result = forPeriod(result, dateFilterType.value)
  } else {
    result = result.filter(row => {
      const date = row.date.slice(0,10)
      return (!customStartDate.value || date >= customStartDate.value) &&
        (!customEndDate.value || date <= customEndDate.value)
    })
  }

  // Filter by search query
  if (searchQuery.value.trim()) {
    const query = searchQuery.value.trim().toLowerCase()
    result = result.filter(
      (t) =>
        t.description.toLowerCase().includes(query) ||
        t.category.toLowerCase().includes(query),
    )
  }

  return result.sort((a,b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''))
})

const walletFilterOptions = computed(() => {
  const base = [{ value: '', label: t('transactions.allWallets') }]
  const activePockets = getActivePockets(pocketStore.pockets, tokenStore.isLicenseActive)
  const pocketList = activePockets.map((p) => ({ value: p.id, label: `${p.icon} ${p.name}` }))
  const goalList = goalStore.goals.map((g) => ({
    value: `goal:${g.id}`,
    label: `${g.icon} ${g.name}`,
  }))
  return [...base, ...pocketList, ...goalList]
})

const filteredSummary = computed(() => cashflow(filteredTransactions.value))

const hasActiveFilters = computed(
  () =>
    !!searchQuery.value ||
    !!filterCategory.value ||
    filterType.value !== 'all' ||
    !!filterPocketId.value ||
    dateFilterType.value !== 'none',
)

function clearFilters() {
  searchQuery.value = ''
  customStartDate.value = ''
  customEndDate.value = ''
  filterCategory.value = ''
  filterType.value = 'all'
  filterPocketId.value = ''
  dateFilterType.value = 'none'
}

function handleEmptyStateAction() {
  if (hasActiveFilters.value) clearFilters()
  else router.push('/transactions/new')
}

const hasTransactionsToExport = computed(() => filteredTransactions.value.length > 0)



const dateFilterOptions = computed(() => [
  { value: 'none', label: t('transactions.allTime') },
  { value: 'today', label: t('transactions.today') },
  { value: 'last7days', label: t('transactions.last7Days') },
  { value: 'last30days', label: t('transactions.last30Days') },
  { value: 'custom', label: t('transactions.customRange') },
])

/** Group transactions by date: today, yesterday, then formatted date (e.g. 10 JAN 2026) */
const pageSize = 50
const visibleCount = ref(pageSize)
watch([filterType, filterCategory, filterPocketId, searchQuery, dateFilterType, customStartDate, customEndDate],
  () => { visibleCount.value = pageSize })
const groupedByDate = computed(() => {
  const list = filteredTransactions.value.slice(0,visibleCount.value)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayEnd = new Date(today)
  todayEnd.setHours(23, 59, 59, 999)
  const yesterdayStart = new Date(today)
  yesterdayStart.setDate(yesterdayStart.getDate() - 1)
  yesterdayStart.setHours(0, 0, 0, 0)
  const yesterdayEnd = new Date(yesterdayStart)
  yesterdayEnd.setHours(23, 59, 59, 999)
  const dateLocale = locale.value === 'id' ? 'id-ID' : 'en-US'
  const groups: { sectionLabel: string; sectionKey: string; items: typeof list }[] = []
  let currentKey = ''
  let currentLabel = ''
  let currentItems: typeof list = []
  for (const tx of list) {
    const d = new Date(tx.date.slice(0,10) + "T00:00:00")
    const time = d.getTime()
    let key: string
    let label: string
    if (time >= today.getTime() && time <= todayEnd.getTime()) {
      key = 'today'
      label = t('transactions.todaySection')
    } else if (time >= yesterdayStart.getTime() && time <= yesterdayEnd.getTime()) {
      key = 'yesterday'
      label = t('transactions.yesterdaySection')
    } else {
      key = localDate(d)
      label = d.toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()
    }
    if (key !== currentKey) {
      if (currentKey) groups.push({ sectionLabel: currentLabel, sectionKey: currentKey, items: currentItems })
      currentKey = key
      currentLabel = label
      currentItems = [tx]
    } else {
      currentItems.push(tx)
    }
  }
  if (currentKey) groups.push({ sectionLabel: currentLabel, sectionKey: currentKey, items: currentItems })
  return groups
})



// Reset category filter when type changes if the selected category is not available
watch(filterType, () => {
  if (filterCategory.value) {
    const availableCategories = categoryOptions.value.map((opt) => opt.value)
    if (!availableCategories.includes(filterCategory.value)) {
      filterCategory.value = ''
    }
  }
})


function handleEdit(id: string) {
  router.push({ name: 'transaction-edit', params: { id } })
}

function handleDelete(id: string) {
  transactionToDelete.value = id
  showDeleteConfirm.value = true
}

async function confirmDelete() {
  if (transactionToDelete.value) {
    const idToDelete = transactionToDelete.value
    showDeleteConfirm.value = false
    transactionToDelete.value = null

    try {
      await deleteTransaction(idToDelete)
      await nextTick()
      toastStore.deleteToast(t('transactions.deleteSuccess'))
    } catch (error) {
      console.error('Error deleting transaction:', error)
      toastStore.error(t('transactions.deleteFailed'))
    }
  }
}

function handleExportXLSX() {
  if (!hasTransactionsToExport.value) {
    showExportNoDataModal.value = true
    return
  }
  const filename = `transactions-${localDate()}.xlsx`
  exportToXLSX(filteredTransactions.value, filename)
}

function handleExportPDF() {
  if (!hasTransactionsToExport.value) {
    showExportNoDataModal.value = true
    return
  }
  const filename = `transactions-${localDate()}.pdf`
  exportToPDF(filteredTransactions.value, filteredSummary.value, filename)
}

async function handleScanComplete(data: TransactionFormData | TransactionFormData[]) {
  if (!showScanner.value || saving.value) return
  try {
    if (!await saveEntries(Array.isArray(data) ? data : [data])) return
    tokenStore.recordReceiptScan()
    showScanner.value = false
  } catch (error) {
    scanError.value = saveError(error)
  }
}

function handleScroll(e: Event) {
  const target = e.target as HTMLElement
  if (visibleCount.value < filteredTransactions.value.length && target.scrollHeight - target.scrollTop - target.clientHeight < 600) {
    visibleCount.value += pageSize
  }
  const scrollThreshold = window.innerHeight * 0.8 // Show sooner
  showScrollToTop.value = target.scrollTop > scrollThreshold
}

function closeExportDropdown(e?: MouseEvent) {
  if (e && exportDropdownRef.value && exportDropdownRef.value.contains(e.target as Node)) return
  showExportDropdown.value = false
}

onMounted(() => {
  pocketStore.fetchPockets()
  goalStore.fetchGoals()
  fetchTransactions()
  const { period, type } = route.query
  const category = window.history.state?.category
  if (period === 'last7days' || period === 'last30days' || period === 'today') dateFilterType.value = period
  if (type === 'income' || type === 'expense') filterType.value = type
  if (typeof category === 'string') filterCategory.value = category
  const q = route.query.pocketId
  if (q && typeof q === 'string') {
    const active = getActivePockets(pocketStore.pockets, tokenStore.isLicenseActive)
    if (active.some((p) => p.id === q)) {
      filterPocketId.value = q
    }
  }
  const goalQ = route.query.goalId
  if (goalQ && typeof goalQ === 'string' && goalStore.getGoalById(goalQ)) {
    filterPocketId.value = `goal:${goalQ}`
  }
  const main = document.querySelector('main')
  main?.addEventListener('scroll', handleScroll)
  document.addEventListener('click', closeExportDropdown)
})

onUnmounted(() => {
  const main = document.querySelector('main')
  main?.removeEventListener('scroll', handleScroll)
  document.removeEventListener('click', closeExportDropdown)
})

</script>

<template>
  <div class="fp-page space-y-4">
    <PageHeader :title="t('transactions.title')" :subtitle="t('transactions.subtitle')">
      <template #right>
        <div ref="exportDropdownRef" class="relative">
          <button type="button"
            class="flex text-xs items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2  font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            :class="{ 'ring-2 ring-brand ring-offset-2 dark:ring-offset-slate-900': showExportDropdown }"
            :disabled="!hasTransactionsToExport" :title="t('transactions.exportFile')"
            @click.stop="showExportDropdown = !showExportDropdown">
            {{ t('transactions.exportFile') }}
            <font-awesome-icon :icon="['fas', showExportDropdown ? 'chevron-up' : 'chevron-down']"
              class="h-3 w-3 text-slate-400" />

          </button>
          <Transition enter-active-class="transition duration-150 ease-out" enter-from-class="opacity-0 scale-95"
            enter-to-class="opacity-100 scale-100" leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 scale-100" leave-to-class="opacity-0 scale-95">
            <div v-if="showExportDropdown"
              class="absolute right-0 top-full z-50 mt-1.5 min-w-[140px] rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-slate-800">
              <button type="button"
                class="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/50"
                :disabled="!hasTransactionsToExport" @click.stop="showExportDropdown = false; handleExportXLSX()">
                <font-awesome-icon :icon="['fas', 'file-excel']" class="h-4 w-4 text-green-600 dark:text-green-400" />
                {{ t('transactions.exportExcel') }}
              </button>
              <button type="button"
                class="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/50"
                :disabled="!hasTransactionsToExport" @click.stop="showExportDropdown = false; handleExportPDF()">
                <font-awesome-icon :icon="['fas', 'file-pdf']" class="h-4 w-4 text-red-600 dark:text-red-400" />
                {{ t('transactions.exportPDF') }}
              </button>
            </div>
          </Transition>
        </div>
      </template>
    </PageHeader>

    <div class="flex items-center gap-2">
      <div class="relative min-w-0 flex-1">
        <Search class="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]" :size="18" />
        <input v-model="searchQuery" type="search" :aria-label="t('common.search')" :placeholder="t('transactions.searchPlaceholder')"
          class="min-h-12 w-full rounded-full border-[var(--line)] bg-[var(--paper)] pl-11 pr-4 text-[var(--ink)]" />
      </div>
      <button type="button" class="filter-trigger" :class="{active:filterCount}" @click="showFilters = true" aria-haspopup="dialog">
        <SlidersHorizontal :size="18"/> {{ t('mobile.filters') }} <span v-if="filterCount">{{ filterCount }}</span>
      </button>
    </div>
    <SegmentControl :options="typeOptions" v-model="filterType" :label="t('transaction.type')" />
    <div class="history-totals" aria-live="polite" v-if="filteredTransactions.length">
      <span><b class="sr-only">{{ t('transaction.incomeLabel') }}</b><ArrowDownLeft :size="16"/>{{ formatIDR(filteredSummary.totalIncome) }}</span>
      <span><b class="sr-only">{{ t('transaction.expenseLabel') }}</b><ArrowUpRight :size="16"/>{{ formatIDR(filteredSummary.totalExpenses) }}</span>
    </div>
    <div v-if="hasActiveFilters" class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>{{ t('mobile.entries', {count:filteredTransactions.length}) }}</span>
      <button class="flex min-h-11 items-center gap-1 font-semibold text-[var(--coffee)]" @click="clearFilters">
        <X :size="15" />{{ t('transactions.clearAllFilters') }}
      </button>
    </div>
    <BottomSheet :is-open="showFilters" :title="t('mobile.filters')" @close="showFilters = false">
      <div class="history-filters space-y-4">
        <fieldset>
          <legend class="mb-2 text-sm font-semibold">{{ t('transaction.date') }}</legend>
          <div class="touch-choice flex-wrap">
            <button v-for="opt in dateFilterOptions" :key="opt.value"
              type="button" :aria-pressed="dateFilterType === opt.value" @click="dateFilterType = opt.value as DateFilterType">
              {{ opt.label }}
            </button>
          </div>
        </fieldset>
        <div v-if="dateFilterType === 'custom'" class="grid gap-3">
          <BaseDatePicker v-model="customStartDate" :label="t('transactions.startDate')" :max-date="customEndDate || undefined" />
          <BaseDatePicker v-model="customEndDate" :label="t('transactions.endDate')" :min-date="customStartDate || undefined" />
        </div>
        <label class="block text-sm font-semibold">{{ t('pocket.title') }}
          <select v-model="filterPocketId" class="mt-2 w-full rounded-2xl border-[var(--line)] bg-[var(--subtle)]">
            <option v-for="opt in walletFilterOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </label>
        <fieldset>
          <legend class="mb-2 text-sm font-semibold">{{ t('transaction.categoryLabel') }}</legend>
          <div class="touch-choice flex-wrap">
            <button v-for="opt in categoryOptions" :key="opt.value"
              type="button" :aria-pressed="filterCategory === opt.value" @click="filterCategory = opt.value">{{ opt.label }}</button>
          </div>
        </fieldset>
      </div>
      <template #footer>
        <div class="flex gap-2">
          <BaseButton variant="secondary" @click="clearFilters">{{ t('mobile.reset') }}</BaseButton>
          <BaseButton class="flex-1" @click="showFilters = false">{{ t('mobile.apply',{count:filteredTransactions.length}) }}</BaseButton>
        </div>
      </template>
    </BottomSheet>

    <div v-if="filteredTransactions.length === 0"
      class="flex flex-col items-center card py-12 text-center">
      <span class="empty-receipt" aria-hidden="true"></span>
      <h2 class="text-xl font-semibold text-slate-900 dark:text-slate-100">
        {{
          searchQuery || filterCategory || filterType !== 'all' || filterPocketId || dateFilterType !== 'none'
            ? t('transactions.noTransactionsFiltered')
            : t('transactions.emptyTitle')
        }}
      </h2>
      <p class="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
        {{
          searchQuery || filterCategory || filterType !== 'all' || filterPocketId || dateFilterType !== 'none'
            ? t('transactions.emptyFilteredHint')
            : t('transactions.emptySubtitle')
        }}
      </p>
      <BaseButton variant="primary" size="lg" class="mt-6" @click="handleEmptyStateAction">
        <font-awesome-icon :icon="['fas', hasActiveFilters ? 'rotate-left' : 'plus']" class="mr-2" />
        {{ hasActiveFilters ? t('transactions.clearAllFilters') : t('home.addTransaction') }}
      </BaseButton>
    </div>

    <div v-else class="space-y-6">
      <section v-for="group in groupedByDate" :key="group.sectionKey" class="space-y-2">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {{ group.sectionLabel }}
        </h2>
        <div class="card history-list">
          <TransactionCard flat v-for="transaction in group.items" :key="transaction.id" :transaction="transaction"
            :context-pocket-id="filterPocketId || undefined" @edit="handleEdit" @delete="handleDelete" />
        </div>
      </section>
    </div>

    <ReceiptScanner :is-open="showScanner" :saving="saving" :categories="categories" @close="showScanner = false"
      @scan-complete="handleScanComplete" @scan-complete-multiple="handleScanComplete" />

    <!-- Export no-data alert -->
    <AlertModal :is-open="showExportNoDataModal" :title="t('transactions.exportNoDataTitle')"
      :message="t('transactions.exportNoDataMessage')" variant="info" @close="showExportNoDataModal = false" />

    <ConfirmModal v-bind="duplicateDialog" />
    <AlertModal :is-open="!!scanError" :title="t('transaction.saveFailed')" :message="scanError"
      variant="warning" @close="scanError = ''" />

    <!-- Delete Confirmation Modal -->
    <ConfirmModal :is-open="showDeleteConfirm" :title="t('transactions.deleteTransaction')"
      :message="t(deletingSplit ? 'transactions.deleteLinkedSplit' : 'transactions.deleteTransactionConfirm')" :confirm-text="t('common.delete')"
      :cancel-text="t('common.cancel')" variant="danger" :icon="['fas', 'trash']" @confirm="confirmDelete"
      @close="showDeleteConfirm = false" />

    <!-- Scroll to Top Button -->
    <Transition enter-active-class="transition-all duration-300 ease-out"
      enter-from-class="opacity-0 scale-90 translate-y-4" enter-to-class="opacity-100 scale-100 translate-y-0"
      leave-active-class="transition-all duration-200 ease-in" leave-from-class="opacity-100 scale-100 translate-y-0"
      leave-to-class="opacity-0 scale-90 translate-y-4">
      <button v-if="showScrollToTop" type="button" @click="scrollPageToTop"
        class="fixed bottom-[calc(6rem+var(--safe-bottom))] right-[var(--page-edge)] min-[1051px]:bottom-10 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-lg transition hover:bg-brand/90 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 dark:focus:ring-offset-slate-800"
        title="Scroll to top">
        <font-awesome-icon :icon="['fas', 'arrow-up']" class="h-5 w-5" />
      </button>
    </Transition>
  </div>
</template>

<style scoped>
.filter-trigger, .history-totals, .history-totals span {
  display:flex;align-items:center;justify-content:center;gap:7px;
}
.filter-trigger { border:1px solid var(--line); background:var(--paper); border-radius:24px; min-height:48px; padding-inline:14px; font-size:14px; font-weight:600 }
.filter-trigger.active {color:var(--paper);background:var(--ink)}
.history-filters .touch-choice > button { flex:1 0 30%; min-width:min(100px,100%); max-width:100%; padding-inline:9px }
.history-totals {
  padding:13px 6px; background:color-mix(in srgb, var(--latte) 28%,var(--paper));
  border-radius:16px; color:var(--coffee); font-variant-numeric:tabular-nums;
}
.history-totals span {min-width:0;flex:1;font-size:clamp(12px,3.5vw,15px);font-weight:680;overflow-wrap:anywhere}
.history-totals span+span {border-left:1px solid var(--line)}
.history-list {padding:0 clamp(12px,3.4vw,18px);border-radius:20px}
</style>
