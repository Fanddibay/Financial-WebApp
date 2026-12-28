<script setup lang="ts">
import { forPeriod, cashflow } from '@/utils/ledgerRange'
import { useProfileStore } from '@/stores/profile'
import { localDate } from '@/utils/localDate'
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { usePocketStore } from '@/stores/pocket'
import { useTransactionStore } from '@/stores/transaction'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { useToastStore } from '@/stores/toast'
import { useTokenStore } from '@/stores/token'
import AddTransactionModal from '@/components/transactions/AddTransactionModal.vue'
import MoveMoneyModal from '@/components/pockets/MoveMoneyModal.vue'
import PocketActionMenu from '@/components/pockets/PocketActionMenu.vue'
import EditPocketModal from '@/components/pockets/EditPocketModal.vue'
import DeletePocketModal from '@/components/pockets/DeletePocketModal.vue'
import ExportPocketJsonModal from '@/components/pockets/ExportPocketJsonModal.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import TransactionCard from '@/components/transactions/TransactionCard.vue'
import ExpenseChart from '@/components/charts/ExpenseChart.vue'
import { exportToCSV } from '@/utils/export'
import { formatIDR } from '@/utils/currency'
import { getCategoryIcon } from '@/utils/categoryIcons'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import {
  ChevronLeft,
  Ellipsis,
  Eye,
  EyeOff,
  Plus,
  ArrowLeftRight,
  Download,
  ChevronRight,
} from '@lucide/vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import { DEFAULT_POCKET_COLOR, luminance } from '@/utils/pocketColors'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const pocketStore = usePocketStore()
const txStore = useTransactionStore()
const paymentModalStore = usePaymentModalStore()
const toastStore = useToastStore()
const tokenStore = useTokenStore()
const { isPocketDisabled } = usePocketLimits()

const pocketId = computed(() => {
  const id = route.params.id
  return typeof id === 'string' ? id : Array.isArray(id) ? id[0] : ''
})

const pocket = computed(() => (pocketId.value ? pocketStore.getPocketById(pocketId.value) : null))

const balance = computed(() => {
  if (!pocketId.value) return 0
  return txStore.pocketBalances[pocketId.value] ?? 0
})

const profile = useProfileStore()
const showBalance = computed({
  get: () => profile.profile.showBalance,
  set: (showBalance: boolean) => profile.updateProfile({ showBalance }),
})
const activeTab = ref<'transactions' | 'overview'>('transactions')
const showAddModal = ref(false)
watch(
  () => paymentModalStore.closeAllModalsTrigger,
  () => {
    showAddModal.value = false
    showMoveModal.value = false
    showActionMenu.value = false
    showEditPocketModal.value = false
    showDeletePocketModal.value = false
    showExportJsonModal.value = false
  },
)
const showMoveModal = ref(false)
const showDeleteConfirm = ref(false)
const transactionToDelete = ref<string | null>(null)
const deletingSplit = computed(
  () =>
    txStore.transactions.find((tx) => tx.id === transactionToDelete.value)?.referenceType ===
    'split',
)
const showActionMenu = ref(false)
const showEditPocketModal = ref(false)
const showDeletePocketModal = ref(false)
const showExportJsonModal = ref(false)

const transactionMenuOpenId = ref<string | null>(null)
provide('transactionMenuOpenId', transactionMenuOpenId)
provide('transactionMenuSetOpenId', (id: string | null) => {
  transactionMenuOpenId.value = id
})

const insufficientForMove = computed(() => balance.value <= 0)

const pocketTransactions = computed(() => {
  const id = pocketId.value
  if (!id) return []
  return txStore.transactions
    .filter((tx) => {
      if (tx.goalOnly || (tx.type === 'income' && tx.goalId)) return false
      return tx.pocketId === id || tx.transferToPocketId === id
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
})

const month = computed(() => cashflow(forPeriod(pocketTransactions.value, 'last30days')))
const latestSeven = computed(() => pocketTransactions.value.slice(0, 7))

const pocketNames = computed(() => {
  const map: Record<string, string> = {}
  pocketStore.pockets.forEach((p) => {
    map[p.id] = p.name
  })
  return map
})

const typeLabelKeys: Record<string, string> = {
  main: 'typeMain',
  spending: 'typeSpending',
  saving: 'typeSaving',
  investment: 'typeInvestment',
}
const pocketTypeLabel = computed(() => {
  const p = pocket.value
  if (!p) return ''
  const key = typeLabelKeys[p.type] ?? 'typeMain'
  return t(`pocket.${key}`)
})

const headerBg = computed(() =>
  pocket.value?.color && pocket.value.color !== DEFAULT_POCKET_COLOR
    ? pocket.value.color
    : '#efddcb',
)
const isDarkHeader = computed(() => luminance(headerBg.value) < 0.18)

const pocketDisabled = computed(
  () =>
    !!pocketId.value &&
    isPocketDisabled(pocketId.value, pocketStore.pockets, tokenStore.isLicenseActive),
)

// Overview tab: categories from this pocket only (income + expense, exclude transfer)
const overviewIncome = computed(() => pocketTransactions.value.filter((tx) => tx.type === 'income'))
const overviewExpense = computed(() =>
  pocketTransactions.value.filter((tx) => tx.type === 'expense'),
)

const overviewIncomeByCategory = computed(() => {
  const m = new Map<string, { total: number; count: number }>()
  overviewIncome.value.forEach((tx) => {
    if (!tx.category) return
    const cur = m.get(tx.category) ?? { total: 0, count: 0 }
    m.set(tx.category, { total: cur.total + tx.amount, count: cur.count + 1 })
  })
  return Array.from(m.entries())
    .map(([category, data]) => ({ category, ...data }))
    .sort((a, b) => b.total - a.total)
})

const overviewExpenseByCategory = computed(() => {
  const m = new Map<string, { total: number; count: number }>()
  overviewExpense.value.forEach((tx) => {
    if (!tx.category) return
    const cur = m.get(tx.category) ?? { total: 0, count: 0 }
    m.set(tx.category, { total: cur.total + tx.amount, count: cur.count + 1 })
  })
  return Array.from(m.entries())
    .map(([category, data]) => ({ category, ...data }))
    .sort((a, b) => b.total - a.total)
})

const overviewAllCategories = computed(() => {
  const incomeLabel = `(${t('transaction.incomeLabel')})`
  const expenseLabel = `(${t('transaction.expenseLabel')})`
  const income = overviewIncomeByCategory.value.map((item) => ({
    ...item,
    original: item.category,
    direction: 'income',
    category: `${item.category} ${incomeLabel}`,
  }))
  const expense = overviewExpenseByCategory.value.map((item) => ({
    ...item,
    original: item.category,
    direction: 'expense',
    category: `${item.category} ${expenseLabel}`,
  }))
  return [...income, ...expense].sort((a, b) => b.total - a.total)
})

const overviewChartBalance = computed(() => balance.value)

const chartColors = [
  '#10b981',
  '#3b82f6',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#84cc16',
]

function getCategoryColor(index: number) {
  return chartColors[index % chartColors.length]
}

function getCategoryIconForDisplay(category: string): string {
  const incomeLabel = `(${t('transaction.incomeLabel')})`
  const expenseLabel = `(${t('transaction.expenseLabel')})`
  if (category.includes(incomeLabel)) {
    const base = category.replace(` ${incomeLabel}`, '').trim()
    return getCategoryIcon(base, 'income')
  }
  if (category.includes(expenseLabel)) {
    const base = category.replace(` ${expenseLabel}`, '').trim()
    return getCategoryIcon(base, 'expense')
  }
  return getCategoryIcon(category, 'expense')
}

function goBack() {
  if (window.history.state?.back) router.back()
  else router.replace('/pockets')
}

function handleAddTransaction() {
  showAddModal.value = true
}

function handleMoveMoney() {
  if (insufficientForMove.value) return
  showMoveModal.value = true
}

function handleExportCSV() {
  const list = pocketTransactions.value
  const name = pocket.value?.name ?? 'pocket'
  const filename = `transactions-${name.replace(/\s+/g, '-')}-${localDate()}.csv`
  exportToCSV(list, { includePocket: true, pocketNames: pocketNames.value }, filename)
}

function handleSeeAllTransactions() {
  router.push({ path: '/transactions', query: { pocketId: pocketId.value } })
}

function handleEdit(id: string) {
  router.push({ name: 'transaction-edit', params: { id } })
}

function handleDelete(id: string) {
  transactionToDelete.value = id
  showDeleteConfirm.value = true
}

async function confirmDelete() {
  if (!transactionToDelete.value) return

  const transaction = txStore.transactions.find((t) => t.id === transactionToDelete.value)
  const description = transaction?.description || 'Transaction'

  try {
    await txStore.deleteTransaction(transactionToDelete.value)
  } catch {
    toastStore.error(t('transactions.deleteFailed'))
    return
  }
  transactionToDelete.value = null
  showDeleteConfirm.value = false
  toastStore.deleteToast(t('transactions.deleteSuccessDesc', { description }))
}

function handleAddModalClose() {
  showAddModal.value = false
}

function handleEditPocketSaved(data: { name: string; icon: string; color: string }) {
  if (!pocketId.value) return
  pocketStore.updatePocket(pocketId.value, data)
  showEditPocketModal.value = false
  toastStore.success(t('pocket.editSuccess'))
}

async function handleDeletePocketConfirm() {
  if (!pocketId.value || !pocket.value) return
  if (pocket.value.id === MAIN_POCKET_ID) return
  const pocketName = pocket.value.name
  try {
    await txStore.deleteByPocketId(pocketId.value)
    pocketStore.fetchPockets()
    showDeletePocketModal.value = false
    toastStore.deleteToast(t('pocket.deleteSuccess', { name: pocketName }))
    await router.replace('/pockets')
  } catch (e) {
    toastStore.error(e instanceof Error ? e.message : t('common.error'))
  }
}

function handleExportJsonSuccess(message: string) {
  toastStore.success(message)
  showExportJsonModal.value = false
}

function handleExportJsonError(message: string) {
  toastStore.error(message)
}

onMounted(() => {
  pocketStore.fetchPockets()
  txStore.fetchTransactions()
})
</script>

<template>
  <div class="detail-page space-y-6" :class="pocket ? 'pt-0' : 'pt-4'">
    <div v-if="!pocket" class="py-12 text-center text-slate-500 dark:text-slate-400">
      <p>{{ t('pocket.selectPocket') }}</p>
      <button
        type="button"
        class="mt-4 rounded-lg bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark"
        @click="router.push('/')"
      >
        {{ t('nav.home') }}
      </button>
    </div>

    <!-- Disabled pocket (Basic, >2): direct URL / bookmark -->
    <div v-else-if="pocketDisabled" class="space-y-6">
      <header
        class="sticky top-0 z-10 -mx-4 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
      >
        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          :aria-label="t('nav.back')"
          @click="goBack"
        >
          <font-awesome-icon :icon="['fas', 'chevron-left']" class="h-5 w-5" />
        </button>
        <h1 class="truncate text-xl font-semibold text-slate-900 dark:text-slate-100">
          {{ t('pocket.disabled.title') }}
        </h1>
      </header>
      <div class="flex flex-col items-center gap-6 py-8">
        <div
          class="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:bg-amber-400/20 dark:text-amber-400"
        >
          <font-awesome-icon :icon="['fas', 'wallet']" class="h-9 w-9" />
          <span
            class="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-slate-700 text-white dark:bg-slate-600"
          >
            <font-awesome-icon :icon="['fas', 'lock']" class="h-3.5 w-3.5" />
          </span>
        </div>
        <p class="text-center text-sm text-slate-600 dark:text-slate-400">
          {{ t('pocket.disabled.description') }}
        </p>
        <div class="flex w-full max-w-xs flex-col gap-3">
          <BaseButton class="w-full" size="lg" @click="paymentModalStore.openPaymentModal()">
            {{ t('pocket.disabled.upgrade') }}
          </BaseButton>
          <BaseButton variant="secondary" class="w-full" @click="router.push('/')">
            {{ t('pocket.disabled.backHome') }}
          </BaseButton>
        </div>
      </div>
    </div>

    <template v-else>
      <div class="account-view">
        <div class="summary-area space-y-4">
          <div
            class="wallet-detail engraved"
            :style="{ backgroundColor: headerBg }"
            :class="{ inverted: isDarkHeader }"
          >
            <div class="nav-detail">
              <button type="button" :aria-label="t('nav.back')" @click="goBack">
                <ChevronLeft :size="22" />
              </button>
              <span>{{ pocketTypeLabel }}</span>
              <button
                type="button"
                aria-haspopup="dialog"
                :aria-label="t('pocket.actionMenuTitle')"
                @click="showActionMenu = true"
              >
                <Ellipsis :size="21" />
              </button>
            </div>
            <div class="wallet-name">
              <span aria-hidden="true">{{ pocket.icon }}</span>
              <h1>
                {{
                  pocket.type === 'main' && pocket.name === 'Main Pocket'
                    ? t('pocket.mainPocket')
                    : pocket.name
                }}
              </h1>
            </div>
            <div class="balance-line">
              <p :class="{ long: showBalance && Math.abs(balance) >= 1000000000 }">
                {{ showBalance ? formatIDR(balance) : 'Rp ••••••' }}
              </p>
              <button
                type="button"
                :aria-label="t(showBalance ? 'home.hideBalance' : 'home.showBalance')"
                @click="showBalance = !showBalance"
              >
                <component :is="showBalance ? Eye : EyeOff" :size="20" />
              </button>
            </div>
            <div
              v-if="showBalance"
              class="wallet-flow"
              :class="{ stack: Math.max(month.totalIncome, month.totalExpenses) >= 1000000000 }"
            >
              <span class="col-span-full text-xs font-medium">{{
                t('transactions.last30Days')
              }}</span>
              <span
                >↙ {{ t('transaction.incomeLabel')
                }}<strong>{{ formatIDR(month.totalIncome) }}</strong></span
              >
              <span
                >↗ {{ t('transaction.expenseLabel')
                }}<strong>{{ formatIDR(month.totalExpenses) }}</strong></span
              >
            </div>
          </div>
          <div class="wallet-actions grid grid-cols-3 gap-2">
            <button type="button" @click="handleAddTransaction">
              <Plus :size="20" />{{ t('funds.entry') }}
            </button>
            <button type="button" :disabled="insufficientForMove" @click="handleMoveMoney">
              <ArrowLeftRight :size="20" />{{ t('pocket.moveMoney') }}
            </button>
            <button type="button" :disabled="!pocketTransactions.length" @click="handleExportCSV">
              <Download :size="20" />{{ t('pocket.exportCSV') }}
            </button>
          </div>
          <p v-if="insufficientForMove && showBalance" class="text-sm text-[var(--muted)]">
            {{ t('funds.insufficient') }}
          </p>
        </div>
        <div class="min-w-0 space-y-4">
          <SegmentControl
            v-model="activeTab"
            :label="t('pocket.title')"
            :options="[
              { value: 'transactions', label: t('pocket.tabTransactions') },
              { value: 'overview', label: t('pocket.tabOverview') },
            ]"
          />
          <!-- Tab: Transactions -->
          <div v-show="activeTab === 'transactions'" class="space-y-4">
            <div
              v-if="latestSeven.length === 0"
              class="py-8 text-center text-slate-500 dark:text-slate-400"
            >
              <p>{{ t('transactions.noTransactions') }}</p>
            </div>
            <div v-else class="activity-card">
              <TransactionCard
                flat
                history-row
                v-for="tx in latestSeven"
                :key="tx.id"
                :transaction="tx"
                :hide-amount="!showBalance"
                :context-pocket-id="pocketId"
                :disable-transfer-navigation="true"
                @edit="handleEdit"
                @delete="handleDelete"
              />
            </div>
            <button
              v-if="pocketTransactions.length > 0"
              type="button"
              class="see-more"
              @click="handleSeeAllTransactions"
            >
              {{ t('pocket.seeAllTransactions') }}
            </button>
          </div>

          <!-- Tab: Overview -->
          <div v-show="activeTab === 'overview'" class="space-y-6">
            <div
              v-if="overviewAllCategories.length === 0"
              class="py-12 text-center text-slate-500 dark:text-slate-400"
            >
              <font-awesome-icon
                :icon="['fas', 'chart-pie']"
                class="mx-auto mb-3 block h-12 w-12 text-slate-400"
              />
              <p>{{ t('home.noTransactions') }}</p>
              <p class="mt-1 text-sm">{{ t('home.noTransactionsDesc') }}</p>
            </div>
            <template v-else>
              <div v-if="showBalance" class="card">
                <ExpenseChart
                  :transactions-by-category="overviewAllCategories"
                  :all-categories-for-color-mapping="overviewAllCategories"
                  :total-expenses="overviewChartBalance"
                  :label="t('home.balance')"
                  :is-negative="overviewChartBalance < 0"
                  :is-expense="false"
                />
              </div>
              <div class="space-y-3">
                <p class="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {{ t('home.categoryBreakdown') }}
                </p>
                <div class="activity-card">
                  <button
                    v-for="(item, index) in overviewAllCategories"
                    :key="item.category"
                    class="category"
                    @click="
                      router.push({
                        path: '/transactions',
                        query: { pocketId, type: item.direction },
                        state: { category: item.original },
                      })
                    "
                  >
                    <i :style="{ backgroundColor: getCategoryColor(index) }" /><span
                      >{{ getCategoryIconForDisplay(item.category) }} {{ item.original
                      }}<small>{{
                        t(
                          item.direction === 'expense'
                            ? 'transaction.expenseLabel'
                            : 'transaction.incomeLabel',
                        )
                      }}</small></span
                    >
                    <strong>{{ showBalance ? formatIDR(item.total) : 'Rp ••••••' }}</strong
                    ><ChevronRight :size="16" />
                  </button>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </template>

    <AddTransactionModal
      :is-open="showAddModal"
      :locked-pocket-id="pocketId"
      @close="handleAddModalClose"
    />

    <MoveMoneyModal
      :is-open="showMoveModal"
      :pocket-id="pocket?.id ?? ''"
      :pocket-name="pocket?.name ?? ''"
      :available-balance="balance"
      @close="showMoveModal = false"
      @create="router.push({ path: '/pockets', query: { tab: $event, create: '1' } })"
    />

    <PocketActionMenu
      :is-open="showActionMenu"
      :pocket="pocket"
      @close="showActionMenu = false"
      @edit="showEditPocketModal = true"
      @download-json="showExportJsonModal = true"
      @delete="showDeletePocketModal = true"
    />

    <EditPocketModal
      :is-open="showEditPocketModal"
      :pocket="pocket"
      @close="showEditPocketModal = false"
      @saved="handleEditPocketSaved"
    />

    <DeletePocketModal
      :is-open="showDeletePocketModal"
      :pocket="pocket"
      @close="showDeletePocketModal = false"
      @confirm="handleDeletePocketConfirm"
    />

    <ExportPocketJsonModal
      :is-open="showExportJsonModal"
      :pocket="pocket"
      :pocket-transactions="pocketTransactions"
      @close="showExportJsonModal = false"
      @success="handleExportJsonSuccess"
      @error="handleExportJsonError"
    />

    <ConfirmModal
      :is-open="showDeleteConfirm"
      :title="t('home.deleteTransaction')"
      :message="
        t(deletingSplit ? 'transactions.deleteLinkedSplit' : 'home.deleteTransactionConfirm')
      "
      :confirm-text="t('common.delete')"
      :cancel-text="t('common.cancel')"
      variant="danger"
      :icon="['fas', 'trash']"
      @confirm="confirmDelete"
      @close="showDeleteConfirm = false"
    />
  </div>
</template>

<style scoped>
.account-view {
  display: grid;
  gap: 20px;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
}
.wallet-detail {
  border-radius: 25px;
  padding: 14px 20px 20px;
  color: #1c140e;
  container-type: inline-size;
}
.wallet-detail.inverted {
  color: #fff;
}
.wallet-detail::before {
  mask-image: linear-gradient(248deg, #000, transparent 50%);
}
.nav-detail,
.balance-line,
.wallet-name,
.wallet-detail button,
.category,
.wallet-actions button {
  display: flex;
  align-items: center;
  gap: 9px;
}
.wallet-detail .nav-detail {
  margin: 0 -5px;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 650;
}
.wallet-detail button {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  justify-content: center;
  flex: none;
}
.wallet-name {
  margin-top: 16px;
}
.wallet-name span {
  background: #fff9;
  border-radius: 14px;
  width: 40px;
  height: 40px;
  flex: none;
  display: grid;
  place-items: center;
  font-size: 21px;
}
.wallet-name h1 {
  font-size: 18px;
  font-weight: 680;
  line-height: 1.2;
}
.balance-line {
  margin-top: 8px;
  justify-content: space-between;
}
.wallet-detail .balance-line p.long {
  font-size: clamp(16px, 6.5cqi, 24px);
}
.wallet-flow {
  border-color: color-mix(in srgb, currentColor 24%, transparent);
  row-gap: 10px;
  margin-top: 12px;
}
.wallet-flow.stack {
  grid-template-columns: 1fr;
}
.wallet-actions button {
  flex-direction: column;
  padding-block: 14px;
  font-size: 13px;
  font-weight: 620;
  justify-content: center;
}
.wallet-actions button:not(:first-child),
.activity-card,
.see-more {
  border: 1px solid var(--line);
  background: var(--paper);
}
.wallet-actions button:disabled {
  color: var(--muted);
  background: var(--subtle);
  cursor: not-allowed;
}
.activity-card {
  border-radius: 22px;
  padding: 2px 14px;
}
.activity-card :deep(.tx-row) {
  padding-inline: 0;
  gap: 6px;
}
.activity-card :deep(.tx-price) {
  margin-right: -10px;
  gap: 0;
}
.activity-card :deep(.tx-row.price-below) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  padding-bottom: 5px;
}
.activity-card :deep(.price-below .tx-price) {
  max-width: 100%;
  justify-content: flex-end;
}
.activity-card :deep(.tx-symbol) {
  height: 35px;
  width: 35px;
}
.activity-card :deep(.tx-row .gap-3) {
  gap: 7px;
}
.see-more {
  width: 100%;
  min-height: 46px;
  border-radius: 24px;
  font-size: 14px;
  font-weight: 620;
  color: var(--coffee);
}
.category {
  text-align: left;
  width: 100%;
  padding: 13px 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.category + .category {
  border-top: 1px solid var(--line);
}
.category i {
  width: 5px;
  height: 32px;
  flex: none;
  border-radius: 5px;
}
.category span {
  min-width: 0;
  flex: 1;
  font-weight: 640;
}
.category small {
  display: block;
  color: var(--muted);
  font-weight: 500;
}
.category strong {
  max-width: 46%;
  font-variant-numeric: tabular-nums;
}
@media (min-width: 840px) {
  .detail-page:has(.account-view) {
    max-width: 1040px;
  }
  .account-view {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.18fr);
    gap: 24px;
  }
  .summary-area {
    position: sticky;
    top: 12px;
  }
}
</style>
