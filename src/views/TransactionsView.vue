<script setup lang="ts">
import { scrollPageToTop } from '@/composables/usePageMotion'
import { isBookDate, localDate } from '@/utils/localDate'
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
import {
  Search,
  SlidersHorizontal,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowUp,
  FileSpreadsheet,
  FileText,
  Check,
  ChevronRight,
  CalendarDays,
  Wallet,
  Shapes,
  ListFilter,
} from '@lucide/vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import LedgerHeader from '@/components/transactions/LedgerHeader.vue'
import { useProfileStore } from '@/stores/profile'
import {
  emptyFilter,
  groupHistory,
  historyRows,
  matchesDirection,
  newestFirst,
  type Direction,
  type HistoryFilter,
} from '@/utils/historyRows'
import { dateCaption } from '@/utils/reportRange'
import { cashflow } from '@/utils/ledgerRange'
import { formatIDR } from '@/utils/currency'
import BaseDatePicker from '@/components/ui/BaseDatePicker.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import AlertModal from '@/components/ui/AlertModal.vue'

import { exportToXLSX, exportToPDF } from '@/utils/export'
import type { TransactionFormData } from '@/types/transaction'
import { getCategoryWithIcon } from '@/utils/categoryIcons'
import { useEntrySave } from '@/composables/useEntrySave'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toastStore = useToastStore()
const { transactions, categories, fetchTransactions, deleteTransaction } = useTransactions()
const pocketStore = usePocketStore()
const goalStore = useGoalStore()
const tokenStore = useTokenStore()
const paymentModalStore = usePaymentModalStore()
const { getActivePockets } = usePocketLimits()

const searchQuery = ref('')
const profile = useProfileStore()
const filters = ref(emptyFilter())
const draft = ref(emptyFilter())
const masked = computed(() => !profile.profile.showBalance)
const busy = ref(false)
const showScanner = ref(false)
watch(
  () => paymentModalStore.closeAllModalsTrigger,
  () => {
    showScanner.value = false
  },
)
const showDeleteConfirm = ref(false)
const transactionToDelete = ref<string | null>(null)
const deletingSplit = computed(
  () =>
    transactions.value.find((tx) => tx.id === transactionToDelete.value)?.referenceType === 'split',
)
const showScrollToTop = ref(false)
const showExportNoDataModal = ref(false)
const showExportDropdown = ref(false)

const { saving, duplicateDialog, saveEntries, saveError } = useEntrySave()
const scanError = ref('')

const transactionMenuOpenId = ref<string | null>(null)
provide('transactionMenuOpenId', transactionMenuOpenId)
provide('transactionMenuSetOpenId', (id: string | null) => {
  transactionMenuOpenId.value = id
})

const showFilters = ref(false)
const directionOptions = computed(
  () =>
    [
      { value: 'all', label: t('common.all') },
      { value: 'income', label: t('transaction.incomeLabel') },
      { value: 'expense', label: t('transaction.expenseLabel') },
      { value: 'transfer', label: t('book.transfer') },
      { value: 'flow', label: t('book.flow') },
    ] as const,
)
const dateOptions = computed(
  () =>
    [
      { value: 'none', label: t('transactions.allTime') },
      { value: 'today', label: t('transactions.today') },
      { value: 'month', label: t('book.currentMonth') },
      { value: 'last7days', label: t('mobile.week') },
      { value: 'last30days', label: t('mobile.month') },
      { value: 'custom', label: t('transactions.customRange') },
    ] as const,
)
const categoryOptions = computed(() => {
  const options = new Map<string, string>()
  for (const row of transactions.value) {
    if (row.type === 'transfer' || !row.category || !matchesDirection(row, draft.value.type))
      continue
    if (!options.has(row.category))
      options.set(row.category, getCategoryWithIcon(row.category, row.type))
  }
  return [...options]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
})
const wallets = computed(() => [
  ...getActivePockets(pocketStore.pockets, tokenStore.isLicenseActive).map((p) => ({
    value: p.id,
    label:
      p.icon +
      ' ' +
      (p.type === 'main' && p.name === 'Main Pocket' ? t('pocket.mainPocket') : p.name),
  })),
  ...goalStore.goals.map((g) => ({ value: 'goal:' + g.id, label: g.icon + ' ' + g.name })),
])
const sorted = computed(() => transactions.value.slice().sort(newestFirst))
function matchRows(filter: HistoryFilter) {
  return historyRows(sorted.value, filter, searchQuery.value, !masked.value)
}
const scopedRows = computed(() => matchRows(filters.value))
const filteredTransactions = computed(() =>
  scopedRows.value.filter((tx) => matchesDirection(tx, filters.value.type)),
)
const filteredSummary = computed(() => cashflow(filteredTransactions.value))
const draftCount = computed(
  () => matchRows(draft.value).filter((tx) => matchesDirection(tx, draft.value.type)).length,
)
const totals = computed(() => {
  const { totalIncome, totalExpenses } = cashflow(scopedRows.value)
  return [
    {
      type: 'income',
      label: t('transaction.incomeLabel'),
      icon: ArrowDownLeft,
      amount: totalIncome,
    },
    {
      type: 'expense',
      label: t('transaction.expenseLabel'),
      icon: ArrowUpRight,
      amount: totalExpenses,
    },
  ] as const
})
const pageSize = 50
const visibleCount = ref(pageSize)
const groupedByDate = computed(() => groupHistory(filteredTransactions.value, visibleCount.value))
const chips = computed(() => {
  const f = filters.value
  const result = []
  if (f.period !== 'none') {
    let label: string = dateOptions.value.find((opt) => opt.value === f.period)!.label
    if (f.period === 'custom' && (f.start || f.end))
      label =
        (f.start && f.end ? '' : t(f.start ? 'book.from' : 'book.until') + ' ') +
        dateCaption(f, locale.value)
    result.push({
      label,
      icon: CalendarDays,
      clear: () => {
        f.period = 'none'
        f.start = ''
        f.end = ''
      },
    })
  }
  if (f.type !== 'all')
    result.push({
      label: directionOptions.value.find((o) => o.value === f.type)!.label,
      icon: ListFilter,
      clear: () => (f.type = 'all'),
    })
  if (f.category) result.push({ label: f.category, icon: Shapes, clear: () => (f.category = '') })
  if (f.pocket)
    result.push({
      label: wallets.value.find((o) => o.value === f.pocket)?.label ?? t('pocket.title'),
      icon: Wallet,
      clear: () => (f.pocket = ''),
    })
  return result
})
const hasActiveFilters = computed(() => !!searchQuery.value.trim() || chips.value.length > 0)
function changeDirection(f: HistoryFilter, type: Direction) {
  f.type = type
  if (
    f.category &&
    !transactions.value.some((tx) => matchesDirection(tx, type) && tx.category === f.category)
  )
    f.category = ''
}
function openFilters() {
  draft.value = { ...filters.value }
  showFilters.value = true
}
function applyFilters() {
  const f = { ...draft.value }
  if (f.period === 'custom' && !f.start && !f.end) f.period = 'none'
  filters.value = f
  showFilters.value = false
}
function clearFilters() {
  filters.value = emptyFilter()
  searchQuery.value = ''
  showFilters.value = false
}
const today = localDate()
const yesterday = localDate(new Date(new Date().setDate(new Date().getDate() - 1)))
function dateLabel(date: string) {
  if (date === today) return t('transactions.today')
  if (date === yesterday) return t('transactions.yesterday')
  return new Date(date + 'T12:00:00').toLocaleDateString(
    locale.value === 'id' ? 'id-ID' : 'en-GB',
    { day: 'numeric', month: 'short', year: 'numeric' },
  )
}
function money(amount: number, sign = false) {
  return masked.value
    ? 'Rp ••••••'
    : (amount < 0 ? '−' : sign && amount > 0 ? '+' : '') + formatIDR(Math.abs(amount))
}
const hasTransactionsToExport = computed(() => filteredTransactions.value.length > 0)
watch(
  [filters, searchQuery],
  () => {
    visibleCount.value = pageSize
  },
  { deep: true },
)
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

async function download(format: 'xlsx' | 'pdf') {
  if (busy.value) return
  if (!hasTransactionsToExport.value) {
    showExportNoDataModal.value = true
    return
  }
  busy.value = true
  const filename = 'transactions-' + localDate() + '.' + format
  try {
    if (format === 'xlsx') await exportToXLSX(filteredTransactions.value, filename)
    else
      await exportToPDF(filteredTransactions.value, filteredSummary.value, filename, locale.value)
    showExportDropdown.value = false
  } catch {
    toastStore.error(t('book.exportFailed'))
  } finally {
    busy.value = false
  }
}
async function handleScanComplete(data: TransactionFormData | TransactionFormData[]) {
  if (!showScanner.value || saving.value) return
  try {
    if (!(await saveEntries(Array.isArray(data) ? data : [data]))) return
    tokenStore.recordReceiptScan()
    showScanner.value = false
  } catch (error) {
    scanError.value = saveError(error)
  }
}

function handleScroll(e: Event) {
  const target = e.target as HTMLElement
  if (
    visibleCount.value < filteredTransactions.value.length &&
    target.scrollHeight - target.scrollTop - target.clientHeight < 600
  ) {
    visibleCount.value += pageSize
  }
  const scrollThreshold = window.innerHeight * 0.8 // Show sooner
  showScrollToTop.value = target.scrollTop > scrollThreshold
}

onMounted(() => {
  pocketStore.fetchPockets()
  goalStore.fetchGoals()
  fetchTransactions()
  const { period, type, pocketId, goalId } = route.query
  const state = window.history.state
  const f = filters.value
  if (period === 'last7days' || period === 'last30days' || period === 'today') f.period = period
  if (
    period === 'custom' &&
    isBookDate(state?.start) &&
    isBookDate(state?.end) &&
    state.start <= state.end
  ) {
    f.period = 'custom'
    f.start = state.start
    f.end = state.end
  }
  if (type === 'income' || type === 'expense' || type === 'flow' || type === 'transfer')
    f.type = type
  if (typeof state?.category === 'string') f.category = state.category
  if (typeof pocketId === 'string' && wallets.value.some((p) => p.value === pocketId))
    f.pocket = pocketId
  if (typeof goalId === 'string' && goalStore.getGoalById(goalId)) f.pocket = 'goal:' + goalId
  document.querySelector('main')?.addEventListener('scroll', handleScroll, { passive: true })
})
onUnmounted(() => document.querySelector('main')?.removeEventListener('scroll', handleScroll))
</script>
<template>
  <div class="fp-page ledger">
    <LedgerHeader
      :count="filteredTransactions.length"
      :busy="busy"
      @download="showExportDropdown = true"
    />
    <div class="ledger-work">
      <div class="tools">
        <div class="search-line">
          <div class="search">
            <Search :size="19" class="shrink-0" />
            <input
              v-model="searchQuery"
              type="search"
              enterkeyhint="search"
              :aria-label="t('common.search')"
              :placeholder="t(masked ? 'book.searchHidden' : 'book.search')"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <button
              type="button"
              v-if="searchQuery"
              :aria-label="t('book.clearSearch')"
              @click="searchQuery = ''"
            >
              <X :size="17" />
            </button>
          </div>
          <button
            type="button"
            class="filter-trigger"
            aria-haspopup="dialog"
            :aria-label="t('mobile.filters') + ' ' + (chips.length || '')"
            @click="openFilters"
          >
            <SlidersHorizontal :size="19" /><span>{{ t('mobile.filters') }}</span
            ><b v-if="chips.length">{{ chips.length }}</b>
          </button>
        </div>
        <div
          class="history-totals"
          :class="{ stacked: !masked && totals.some((item) => item.amount >= 1_000_000_000) }"
          v-if="transactions.length && filters.type !== 'transfer'"
          role="group"
          :aria-label="t('transaction.type')"
        >
          <button
            type="button"
            v-for="item in totals"
            :key="item.type"
            :aria-pressed="filters.type === item.type"
            :class="item.type"
            class="engraved"
            @click="changeDirection(filters, filters.type === item.type ? 'all' : item.type)"
          >
            <span
              ><component :is="item.icon" :size="18" />{{ item.label
              }}<Check v-if="filters.type === item.type" :size="15" class="ml-auto"
            /></span>
            <strong>{{ money(item.amount) }}</strong>
          </button>
        </div>
        <div v-if="chips.length" class="chips">
          <button
            v-for="(chip, i) in chips"
            :key="i"
            type="button"
            :aria-label="t('book.remove', { name: chip.label })"
            @click="chip.clear"
          >
            <component :is="chip.icon" :size="15" /><span>{{ chip.label }}</span
            ><X :size="14" />
          </button>
        </div>
      </div>
      <div class="history-content">
        <div v-if="filteredTransactions.length" class="results">
          <span role="status">{{
            t('mobile.entries', { count: filteredTransactions.length })
          }}</span>
          <button v-if="hasActiveFilters" type="button" @click="clearFilters">
            {{ t('transactions.clearAllFilters') }}
          </button>
          <span v-else>{{ t('transactions.allTime') }}</span>
        </div>
        <div v-else class="card empty">
          <span class="empty-receipt" aria-hidden="true" />
          <h2 role="status" class="text-lg font-bold">
            {{ t(hasActiveFilters ? 'book.noResults' : 'transactions.emptyTitle') }}
          </h2>
          <p class="mb-5 mt-2 text-sm text-[var(--muted)]">
            {{
              t(hasActiveFilters ? 'transactions.emptyFilteredHint' : 'transactions.emptySubtitle')
            }}
          </p>
          <BaseButton @click="hasActiveFilters ? clearFilters() : router.push('/transactions/new')">
            {{ t(hasActiveFilters ? 'transactions.clearAllFilters' : 'home.addTransaction') }}
          </BaseButton>
        </div>
        <section class="history-day" v-for="group in groupedByDate" :key="group.date">
          <div class="day-heading">
            <h2>
              <time :datetime="group.date">{{ dateLabel(group.date) }}</time>
            </h2>
            <span class="rule" />
            <span v-if="group.count > 1 && !masked" class="net"
              ><span class="sr-only">{{ t('book.netDay') }}</span
              >{{ money(group.net, true) }}</span
            >
          </div>
          <TransactionCard
            v-for="tx in group.items"
            :key="tx.id"
            flat
            history-row
            :transaction="tx"
            :hide-amount="masked"
            :context-pocket-id="filters.pocket || undefined"
            @edit="handleEdit"
            @delete="handleDelete"
          />
        </section>
        <BaseButton
          v-if="visibleCount < filteredTransactions.length"
          variant="secondary"
          class="w-full mt-3"
          @click="visibleCount += pageSize"
          >{{ t('book.next') }}</BaseButton
        >
      </div>
    </div>

    <BottomSheet :is-open="showFilters" :title="t('mobile.filters')" @close="showFilters = false">
      <div class="history-filters space-y-5">
        <fieldset>
          <legend>{{ t('book.period') }}</legend>
          <div class="touch-choice grid grid-cols-3">
            <button
              v-for="opt in dateOptions"
              :key="opt.value"
              type="button"
              :aria-pressed="draft.period === opt.value"
              @click="draft.period = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>
          <div v-if="draft.period === 'custom'" class="grid gap-3 mt-3 sm:grid-cols-2">
            <BaseDatePicker
              v-model="draft.start"
              :label="t('book.from')"
              :max-date="draft.end || undefined"
            />
            <BaseDatePicker
              v-model="draft.end"
              :label="t('book.until')"
              :min-date="draft.start || undefined"
            />
          </div>
        </fieldset>
        <fieldset>
          <legend>{{ t('transaction.type') }}</legend>
          <div class="touch-choice flex-wrap">
            <button
              v-for="opt in directionOptions"
              :key="opt.value"
              type="button"
              :aria-pressed="draft.type === opt.value"
              @click="changeDirection(draft, opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </fieldset>
        <label class="block text-sm font-semibold"
          >{{ t('pocket.title') }}
          <select
            v-model="draft.pocket"
            class="mt-2 block w-full rounded-2xl border-[var(--line)] bg-[var(--subtle)] text-base"
          >
            <option value="">{{ t('transactions.allWallets') }}</option>
            <option v-for="opt in wallets" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </label>
        <fieldset v-if="categoryOptions.length">
          <legend>{{ t('transaction.categoryLabel') }}</legend>
          <div class="touch-choice flex-wrap">
            <button type="button" :aria-pressed="!draft.category" @click="draft.category = ''">
              {{ t('common.allCategories') }}
            </button>
            <button
              v-for="opt in categoryOptions"
              :key="opt.value"
              type="button"
              :aria-pressed="draft.category === opt.value"
              @click="draft.category = draft.category === opt.value ? '' : opt.value"
            >
              {{ opt.label }}
            </button>
          </div>
        </fieldset>
      </div>
      <template #footer>
        <div class="flex gap-2">
          <BaseButton variant="secondary" @click="clearFilters">{{ t('mobile.reset') }}</BaseButton>
          <BaseButton class="flex-1" @click="applyFilters">{{
            t('mobile.apply', { count: draftCount })
          }}</BaseButton>
        </div>
      </template>
    </BottomSheet>

    <BottomSheet
      :is-open="showExportDropdown"
      :title="t('transactions.exportFile')"
      @close="showExportDropdown = false"
    >
      <p class="text-sm text-[var(--muted)]">
        {{ t('book.exportHint', { count: filteredTransactions.length }) }}
      </p>
      <button
        v-for="format in ['xlsx', 'pdf'] as const"
        :key="format"
        type="button"
        class="export-row"
        :disabled="busy"
        @click="download(format)"
      >
        <component :is="format === 'xlsx' ? FileSpreadsheet : FileText" :size="23" />
        <span
          ><b>{{ t(format === 'xlsx' ? 'transactions.exportExcel' : 'transactions.exportPDF') }}</b
          ><small>{{ t(format === 'xlsx' ? 'book.sheet' : 'book.document') }}</small></span
        >
        <ChevronRight :size="18" />
      </button>
    </BottomSheet>
    <ReceiptScanner
      :is-open="showScanner"
      :saving="saving"
      :categories="categories"
      @close="showScanner = false"
      @scan-complete="handleScanComplete"
      @scan-complete-multiple="handleScanComplete"
    />

    <!-- Export no-data alert -->
    <AlertModal
      :is-open="showExportNoDataModal"
      :title="t('transactions.exportNoDataTitle')"
      :message="t('transactions.exportNoDataMessage')"
      variant="info"
      @close="showExportNoDataModal = false"
    />

    <ConfirmModal v-bind="duplicateDialog" />
    <AlertModal
      :is-open="!!scanError"
      :title="t('transaction.saveFailed')"
      :message="scanError"
      variant="warning"
      @close="scanError = ''"
    />

    <!-- Delete Confirmation Modal -->
    <ConfirmModal
      :is-open="showDeleteConfirm"
      :title="t('transactions.deleteTransaction')"
      :message="
        t(
          deletingSplit
            ? 'transactions.deleteLinkedSplit'
            : 'transactions.deleteTransactionConfirm',
        )
      "
      :confirm-text="t('common.delete')"
      :cancel-text="t('common.cancel')"
      variant="danger"
      :icon="['fas', 'trash']"
      @confirm="confirmDelete"
      @close="showDeleteConfirm = false"
    />

    <Transition name="jump">
      <button
        v-if="showScrollToTop"
        class="to-top"
        type="button"
        @click="scrollPageToTop"
        :aria-label="t('book.backTop')"
      >
        <ArrowUp :size="20" />
      </button>
    </Transition>
  </div>
</template>
<style scoped>
.ledger {
  max-width: 1060px;
}
.ledger-work {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
}
.search-line,
.search,
.search button,
.filter-trigger,
.history-totals span,
.results,
.day-heading,
.chips,
.chips button,
.export-row,
.to-top {
  display: flex;
  align-items: center;
}
.search-line {
  gap: 9px;
}
.search,
.filter-trigger {
  border-radius: 18px;
  min-height: 48px;
}
.search {
  background: var(--paper);
  border: 1px solid var(--line);
  flex: 1;
  min-width: 0;
  color: var(--muted);
  padding-left: 14px;
  gap: 7px;
}
.search:focus-within {
  outline: 2px solid var(--coffee);
  outline-offset: 2px;
}
.search input {
  background: transparent;
  border: 0;
  min-width: 0;
  flex: 1;
  padding: 0 3px;
  min-height: 44px;
  box-shadow: none;
  outline: none !important;
  color: var(--ink);
  font-size: 16px;
}
.search input::placeholder {
  font-size: 14px;
}
.search input::-webkit-search-cancel-button {
  display: none;
}
.search button,
.to-top {
  width: 44px;
  height: 44px;
  justify-content: center;
  border-radius: 50%;
}
.filter-trigger {
  background: var(--ink);
  color: var(--paper);
  font-size: 14px;
  font-weight: 640;
  gap: 7px;
  padding-inline: 15px;
  justify-content: center;
  min-width: 48px;
}
.filter-trigger b {
  background: var(--paper);
  color: var(--ink);
  font-size: 11px;
  padding: 1px 5px;
  border-radius: 10px;
}
.history-totals {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}
.history-totals button {
  border-radius: 20px;
  background: linear-gradient(115deg, #f7e9d9, #ecd2b9);
  color: #432e21;
  text-align: left;
  padding: 14px clamp(12px, 3.8vw, 21px);
  border: 1px solid transparent;
  transition: box-shadow 0.18s var(--ease-out);
}
.history-totals.stacked {
  grid-template-columns: minmax(0, 1fr);
}
.history-totals.stacked button {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.history-totals.stacked strong {
  margin: 0 0 0 auto;
}
.history-totals .income {
  background: linear-gradient(110deg, #efefea, #e1e6de);
  color: #2e3e32;
}
.history-totals button[aria-pressed='true'] {
  box-shadow: inset 0 0 0 1.5px currentColor;
}
.history-totals button::before {
  opacity: 0.28;
  mask-image: linear-gradient(232deg, #000, transparent 55%);
}
.history-totals span {
  font-size: 13px;
  font-weight: 600;
  gap: 5px;
  line-height: 1.3;
  flex-wrap: wrap;
}
.history-totals strong {
  display: block;
  overflow-wrap: anywhere;
  font:
    760 clamp(15px, 4.55vw, 21px) / 1.35 'Plus Jakarta Sans Variable',
    sans-serif;
  letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums;
  margin-top: 7px;
}
.dark .history-totals .income {
  color: #e4efdc;
  background: linear-gradient(110deg, #2a332c, #333e33);
}
.dark .history-totals .expense {
  color: #ffdfc4;
  background: linear-gradient(110deg, #3c2f26, #493729);
}
.chips {
  gap: 0 8px;
  margin-top: 9px;
  flex-wrap: wrap;
}
.chips button {
  max-width: 100%;
  gap: 7px;
  min-height: 44px;
  padding: 5px 11px;
  border: 4px solid transparent;
  border-inline: 0;
  background: var(--subtle);
  background-clip: padding-box;
  border-radius: 22px;
  color: var(--coffee);
  font-size: 13px;
  font-weight: 630;
}
.chips span {
  overflow-wrap: anywhere;
  text-align: left;
  min-width: 0;
}
.chips svg {
  flex-shrink: 0;
}
.results {
  min-height: 46px;
  justify-content: space-between;
  font-size: 13px;
  color: var(--muted);
  font-weight: 550;
  padding-inline: 3px;
}
.results button {
  min-height: 44px;
  color: var(--coffee);
  font-weight: 680;
}
.history-day {
  border-radius: 23px;
  background: var(--paper);
  padding: 6px clamp(13px, 3.8vw, 22px) 2px;
  box-shadow: 0 0 0 1px var(--line);
  margin: 1px 1px 15px;
  overflow-wrap: anywhere;
}
.day-heading {
  flex-wrap: wrap;
  gap: 0 12px;
  min-height: 34px;
  margin-top: 3px;
  justify-content: space-between;
}
.day-heading h2 {
  font-size: 14px;
  font-weight: 740;
}
.day-heading .rule {
  height: 1px;
  flex: 1;
  background: repeating-linear-gradient(to right, var(--line) 0 4px, transparent 4px 8px);
}
.net {
  font-size: 13px;
  font-weight: 620;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  max-width: 100%;
  text-align: right;
  margin-left: auto;
}
.history-day :deep(.tx-row) {
  margin-right: -12px;
  padding-block: 12px;
  gap: 6px;
  border-color: var(--line);
}
.history-day :deep(.tx-row.price-below) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  padding-bottom: 5px;
}
.history-day :deep(.price-below .tx-price) {
  max-width: 100%;
  justify-content: flex-end;
}
.history-day :deep(.tx-symbol) {
  height: 39px;
  width: 39px;
  border-radius: 14px;
}
.history-day :deep(.tx-row[data-type='expense'] .tx-symbol) {
  background: color-mix(in srgb, var(--latte) 32%, var(--subtle));
}
.history-day :deep(.tx-price) {
  gap: 0;
}
.history-day :deep(.tx-price button) {
  color: var(--muted);
}
.history-day :deep(.tx-row h3) {
  font-size: 15px;
  line-height: 1.35;
}
.history-day :deep(.tx-row .text-xs) {
  color: var(--muted);
}
.history-day :deep(.tx-row .text-sm) {
  font-size: 14px;
  line-height: 1.35;
}
.history-day :deep(.tx-row:focus-within) {
  background: var(--subtle);
}
.history-filters legend {
  font-size: 14px;
  font-weight: 650;
  margin-bottom: 9px;
}
.history-filters .flex-wrap button {
  flex: 1 0 auto;
  max-width: 100%;
  padding-inline: 12px;
}
.history-filters .touch-choice button {
  font-weight: 570;
  border-radius: 15px;
}
.empty {
  margin-top: 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-block: 40px;
}
.export-row {
  width: 100%;
  gap: 14px;
  text-align: left;
  background: var(--subtle);
  border-radius: 18px;
  padding: 14px;
  margin-top: 12px;
  font-size: 15px;
  color: var(--coffee);
}
.export-row span {
  min-width: 0;
  flex: 1;
  color: var(--ink);
}
.export-row small {
  display: block;
  color: var(--muted);
}
.to-top {
  position: fixed;
  z-index: 12;
  bottom: calc(var(--chat-bottom) + var(--chat-size) + 12px);
  right: calc(var(--chat-edge) + (var(--chat-size) - 44px) / 2);
  background: var(--ink);
  color: var(--paper);
  box-shadow: 0 4px 20px #211b1726;
}
.jump-enter-active,
.jump-leave-active {
  transition:
    opacity 0.16s,
    transform 0.16s;
}
.jump-enter-from,
.jump-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
@media (max-width: 399px) {
  .filter-trigger {
    padding-inline: 12px;
  }
  .filter-trigger span {
    display: none;
  }
  .history-day :deep(.tx-symbol) {
    width: 34px;
    height: 34px;
    border-radius: 12px;
  }
  .history-day :deep(.tx-row h3) {
    font-size: 14px;
  }
}
@media (max-width: 359px) {
  .history-totals button {
    padding-inline: 9px;
  }
  .history-totals span {
    font-size: 12px;
  }
  .history-day :deep(.tx-row .text-sm) {
    font-size: 13px;
  }
  .history-day :deep(.tx-row .gap-3) {
    gap: 6px;
  }
}
@media (min-width: 840px) {
  .ledger-work {
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    gap: 26px;
  }
  .tools {
    position: sticky;
    top: 20px;
  }
  .results {
    padding-top: 0;
    min-height: 32px;
    margin-bottom: 10px;
  }
  .history-totals strong {
    font-size: clamp(15px, 1.7vw, 19px);
  }
}
@media (max-width: 1050px) {
  .to-top {
    bottom: var(--chat-bottom);
    right: auto;
    left: var(--chat-edge);
    background: transparent;
    color: var(--ink);
    box-shadow: none;
  }
}
</style>
