<script setup lang="ts">
import { useMembershipStore } from '@/stores/membership'
import { useToastStore } from '@/stores/toast'
import { forPeriod, cashflow, type Period } from '@/utils/ledgerRange'
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { useTransactions } from '@/composables/useTransactions'
import { useProfileStore } from '@/stores/profile'
import { useGoalStore } from '@/stores/goal'
import PlannerLinks from '@/components/planner/PlannerLinks.vue'
import TransactionCard from '@/components/transactions/TransactionCard.vue'
import AddTransactionModal from '@/components/transactions/AddTransactionModal.vue'
import SplitBillSheet from '@/components/split/SplitBillSheet.vue'
import WeeklyTransactionsBarChart from '@/components/charts/WeeklyTransactionsBarChart.vue'
import DailyActivitySheet from '@/components/home/DailyActivitySheet.vue'
import BaseCard from '@/components/ui/BaseCard.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import {
  ArrowDownLeft, ArrowUpRight, CalendarClock, ChevronRight, Eye, EyeOff,
  Plus, ReceiptText, Wallet, ChartNoAxesColumn, Target, Clock3,
} from '@lucide/vue'
import { formatIDR } from '@/utils/currency'
import { useI18n } from 'vue-i18n'
import { useGreeting } from '@/composables/useGreeting'

const { t, locale } = useI18n()
const { greeting } = useGreeting()
const router = useRouter()
const profileStore = useProfileStore()
const member = useMembershipStore()
const goalStore = useGoalStore()

const {
  transactions,
  pocketBalances,
  recentTransactions,
  fetchTransactions,
  deleteTransaction,
} = useTransactions()

// Local visibility states removed in favor of global profileStore.profile.showBalance
const showDeleteConfirm = ref(false)
const showDailyActivitySheet = ref(false)
const showAddModal = ref(false)
const showSplitBillSheet = ref(false)
const paymentModalStore = usePaymentModalStore()
watch(() => paymentModalStore.closeAllModalsTrigger, () => {
  showAddModal.value = false
  showDailyActivitySheet.value = false
  showSplitBillSheet.value = false
})

const displayName = computed(() => {
  const name = profileStore.profile.name.trim()
  return name && name !== 'User' ? name.split(/\s+/)[0] : ''
})
const todayLabel = computed(() => new Date().toLocaleDateString(
  locale.value === 'id' ? 'id-ID' : 'en-GB',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
))
function amount(value: number) {
  return profileStore.profile.showBalance ? formatIDR(value) : 'Rp ••••••'
}
const transactionToDelete = ref<string | null>(null)
const deletingSplit = computed(() => transactions.value.find(tx => tx.id === transactionToDelete.value)?.referenceType === 'split')

const transactionMenuOpenId = ref<string | null>(null)
provide('transactionMenuOpenId', transactionMenuOpenId)
provide('transactionMenuSetOpenId', (id: string | null) => {
  transactionMenuOpenId.value = id
})

const totalBalanceAllPockets = computed(() => {
  const bal = pocketBalances.value
  const pocketsTotal = Object.values(bal).reduce((s, n) => s + n, 0)
  const goalsTotal = Object.values(goalStore.goalDisplayBalances).reduce((s, n) => s + n, 0)
  return pocketsTotal + goalsTotal
})

const displayTotalBalance = computed(() =>
  amount(totalBalanceAllPockets.value),
)

const period = ref<Exclude<Period,'none'>>('today')
const todayTransactions = computed(() => forPeriod(transactions.value,'today'))
const activity = computed(() => period.value === 'today'
  ? todayTransactions.value
  : forPeriod(transactions.value, period.value))
const totals = computed(() => cashflow(activity.value))

function viewPeriod() {
  if (period.value === 'today') openDailyActivity()
  else router.push({path:'/transactions',query:{ period:period.value }})
}

function handleAddTransaction() {
  showAddModal.value = true
}



const toast = useToastStore()
async function confirmDelete() {
  if (!transactionToDelete.value) return
  try { await deleteTransaction(transactionToDelete.value) } catch { toast.error(t('transactions.deleteFailed')) }
  transactionToDelete.value = null
  showDeleteConfirm.value = false
}

function handleViewAll() {
  router.push('/transactions')
}

function openDailyActivity() {
  showDailyActivitySheet.value = true
}

function openSplitBill() {
  showSplitBillSheet.value = true
}

const goalsWithBalances = computed(() => goalStore.goalsWithBalances)

function goToGoal(id: string) {
  router.push(`/goals/${id}`)
}

function goToGoalsTab() {
  router.push('/pockets?tab=goal')
}

onMounted(() => {
  fetchTransactions()
  goalStore.fetchGoals()
})
</script>

<template>
  <div class="overview frame">
    <div class="welcome">
      <p role="heading" aria-level="1">{{ greeting }}{{ displayName ? `, ${displayName}` : '' }}</p>
      <p>{{ todayLabel }}</p>
    </div>

    <div class="balance" role="region" :aria-label="t('home.totalBalance')">
      <div v-if="member.edition" class="summit-art" aria-hidden="true"></div>
      <div v-else class="bank-cards" aria-hidden="true"></div>
      <div class="balance-body">
        <div class="flex items-center gap-2">
          <h2 class="flex items-center gap-2"><Wallet :size="19" />{{ t('home.totalBalance') }}</h2>
          <button type="button" class="reveal"
            :aria-label="profileStore.profile.showBalance ? t('home.hideBalance') : t('home.showBalance')"
            @click="profileStore.updateProfile({ showBalance: !profileStore.profile.showBalance })">
            <component :is="profileStore.profile.showBalance ? Eye : EyeOff" :size="19" />
          </button>
        </div>
        <p class="total" :class="{ 'long-total': displayTotalBalance.length > 15 }">
          {{ displayTotalBalance }}
        </p>
        <p class="today-count">
          {{ period === 'today'
            ? (activity.length ? t('home.transactionsTodayCount', {count:activity.length}) : t('home.transactionsTodayCountZero'))
            : t('mobile.entries', {count:activity.length}) }}
        </p>
        <div class="period-strip" role="group" :aria-label="t('mobile.range')">
          <button v-for="option in (['today','last7days','last30days'] as const)" :key="option"
            type="button" :aria-pressed="period === option" @click="period = option">
            {{ t(option === 'today' ? 'mobile.today' : option === 'last7days' ? 'mobile.week' : 'mobile.month') }}
          </button>
        </div>
        <div class="daily" aria-live="polite">
          <div>
            <p><ArrowDownLeft :size="16" />{{ t('home.pemasukan') }}</p>
            <p>{{ amount(totals.totalIncome) }}</p>
          </div>
          <div>
            <p><ArrowUpRight :size="16" />{{ t('home.pengeluaran') }}</p>
            <p>{{ amount(totals.totalExpenses) }}</p>
          </div>
        </div>
        <BaseButton variant="ghost" class="today-link" @click="viewPeriod">
          {{ t(period === 'today' ? 'home.viewDailyActivity' : 'mobile.linked') }} <ChevronRight :size="16" />
        </BaseButton>
      </div>
    </div>

    <div class="card goals">
      <div class="panel-heading flex items-center justify-between">
        <h2><Target :size="21" />{{ t('nav.goals') }}</h2>
        <button type="button" class="text-link" :aria-label="t('home.viewAll') + ' · ' + t('nav.goals')" @click="goToGoalsTab">
          {{ t('home.viewAll') }} <ChevronRight :size="15" />
        </button>
      </div>
      <div class="goal-rail">
        <template v-if="goalsWithBalances.length">
          <button v-for="g in goalsWithBalances" :key="g.id" type="button" class="goal-item"
            @click="goToGoal(g.id)">
            <div class="flex items-center gap-2">
              <span class="text-xl" aria-hidden="true">{{ g.icon }}</span>
              <span class="truncate font-semibold">{{ g.name }}</span>
            </div>
            <p>{{ amount(g.currentBalance) }} / {{ amount(g.targetAmount) }}</p>
            <div class="goal-track">
              <div :style="{ width: `${Math.max(0, Math.min(100, g.targetAmount > 0 ? (g.currentBalance / g.targetAmount) * 100 : 0))}%` }" />
              <span>{{ g.targetAmount > 0 ? Math.min(100, Math.round((g.currentBalance / g.targetAmount) * 100)) : 0 }}%</span>
            </div>
          </button>
        </template>
        <div v-else class="goal-empty">
          <span aria-hidden="true"></span>
          <p>{{ t('goal.noGoalsYet') }}</p>
          <BaseButton variant="secondary" size="sm" @click="router.push('/pockets?tab=goal&create=1')">
            <Plus class="mr-1" :size="16" />{{ t('goal.addGoal') }}
          </BaseButton>
        </div>
      </div>
    </div>

    <div class="quick" role="group" :aria-label="t('mobile.shortcuts')">
      <button type="button" @click="openSplitBill">
        <span aria-hidden="true"><ReceiptText :size="19" /></span>
        <div>
          <p>{{ t('split.quickAction') }}</p>
          <p class="sr-only">{{ t('split.quickActionDesc') }}</p>
        </div>
      </button>
      <button type="button" @click="router.push('/recurring')">
        <span aria-hidden="true"><CalendarClock :size="19" /></span>
        <div>
          <p>{{ t('mobile.routine') }}</p>
          <p class="sr-only">{{ t('nav.recurring') }}</p>
        </div>
      </button>
      <button type="button" @click="router.push('/dashboard')">
        <span aria-hidden="true"><ChartNoAxesColumn :size="20" /></span>
        {{ t('mobile.report') }}
      </button>
      <button type="button" @click="goToGoalsTab">
        <span aria-hidden="true"><Target :size="20" /></span>
        {{ t('mobile.goal') }}
      </button>
    </div>

    <PlannerLinks />

    <BaseCard class="recent">
      <template #header>
        <div class="flex items-center justify-between">
          <h2><Clock3 :size="21" />{{ t('home.recentTransactions') }}</h2>
          <button type="button" class="text-link" :aria-label="t('home.viewAll') + ' · ' + t('home.recentTransactions')" @click="handleViewAll">
            {{ t('home.viewAll') }} <ChevronRight :size="15" />
          </button>
        </div>
      </template>
      <div v-if="recentTransactions.length">
        <TransactionCard v-for="tx in recentTransactions" :key="tx.id" :transaction="tx" :hide-amount="!profileStore.profile.showBalance" flat hide-actions />
      </div>
      <div v-else class="recent-empty">
        <span class="empty-receipt" aria-hidden="true"></span>
        <h3>{{ t('home.emptyNoTransactionsTitle') }}</h3>
        <p>{{ t('home.emptyTransactionsStateTitle') }}</p>
        <BaseButton variant="primary" size="sm" class="mt-4" @click="handleAddTransaction">
          <Plus :size="17" class="mr-1" />{{ t('home.startTransaction') }}
        </BaseButton>
      </div>
    </BaseCard>

    <BaseCard class="weekly">
      <template #header>
        <h2>
          <ChartNoAxesColumn :size="21" />{{ t('nav.weekly') }}
          <button type="button" class="text-link ml-auto" @click="router.push('/dashboard')">
            {{ t('nav.report') }} <ArrowUpRight :size="16" />
          </button>
        </h2>
      </template>
      <WeeklyTransactionsBarChart :transactions="transactions" />
    </BaseCard>

    <!-- Daily activity bottom sheet (today's transactions + insights) -->
    <DailyActivitySheet :is-open="showDailyActivitySheet" :transactions="todayTransactions"
      @close="showDailyActivitySheet = false" />

    <ConfirmModal :is-open="showDeleteConfirm" :title="t('home.deleteTransaction')"
      :message="t(deletingSplit ? 'transactions.deleteLinkedSplit' : 'home.deleteTransactionConfirm')" :confirm-text="t('common.delete')" variant="danger"
      @close="showDeleteConfirm = false; transactionToDelete = null" @confirm="confirmDelete" />

    <AddTransactionModal :is-open="showAddModal" @close="showAddModal = false" />
    <SplitBillSheet :is-open="showSplitBillSheet" @close="showSplitBillSheet = false" />

  </div>
</template>

<style scoped src="./overview.css"></style>
