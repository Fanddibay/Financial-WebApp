<script setup lang="ts">
import { useProfileStore } from '@/stores/profile'
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useGoalStore } from '@/stores/goal'
import { useTokenStore } from '@/stores/token'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { useTransactionStore } from '@/stores/transaction'
import { useToastStore } from '@/stores/toast'
import AddTransactionModal from '@/components/transactions/AddTransactionModal.vue'
import WithdrawFromGoalModal from '@/components/goals/WithdrawFromGoalModal.vue'
import GoalActionMenu from '@/components/goals/GoalActionMenu.vue'
import EditGoalModal from '@/components/goals/EditGoalModal.vue'
import DeleteGoalModal from '@/components/goals/DeleteGoalModal.vue'
import ExportGoalJsonModal from '@/components/goals/ExportGoalJsonModal.vue'
import TransactionCard from '@/components/transactions/TransactionCard.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import * as investmentGoalService from '@/services/investmentGoalService'
import { formatIDR } from '@/utils/currency'
import { DEFAULT_POCKET_COLOR } from '@/utils/pocketColors'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

function luminance(hex: string): number {
  const h = hex.replace(/^#/, '')
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h.slice(0, 6), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const goalStore = useGoalStore()
const tokenStore = useTokenStore()
const txStore = useTransactionStore()
const toastStore = useToastStore()
const paymentModalStore = usePaymentModalStore()
const { isGoalDisabled } = usePocketLimits()

const goalId = computed(() => {
  const id = route.params.id
  return typeof id === 'string' ? id : Array.isArray(id) ? id[0] : ''
})

const goal = computed(() => (goalId.value ? goalStore.getGoalById(goalId.value) : null))

const goalDisabled = computed(() =>
  !!goalId.value &&
  isGoalDisabled(goalId.value, goalStore.goals, tokenStore.isLicenseActive),
)

const currentBalance = computed(() => {
  if (!goalId.value) return 0
  return goalStore.goalDisplayBalances[goalId.value] ?? 0
})

const progressPercent = computed(() => {
  if (!goal.value || goal.value.targetAmount === 0) return 0
  return Math.min(100, Math.round((currentBalance.value / goal.value.targetAmount) * 100))
})

const showBalance = ref(useProfileStore().profile.showBalance)
const activeTab = ref<'transactions' | 'overview' | 'investment-activity'>('transactions')

const isInvestmentGoal = computed(() => goal.value?.type === 'investment')

const investmentState = computed(() => {
  if (!goalId.value || !isInvestmentGoal.value) return { principal: 0, simulatedReturn: 0 }
  const activities = investmentGoalService.getActivityEntries(goalId.value)
  return investmentGoalService.computeInvestmentState(goalId.value, goalTransactions.value, activities)
})

const investmentActivityList = computed(() => {
  if (!goalId.value) return []
  return investmentGoalService.getActivityEntries(goalId.value)
})
const showAddModal = ref(false)
watch(() => paymentModalStore.closeAllModalsTrigger, () => {
  showAddModal.value = false
  showWithdrawModal.value = false
  showActionMenu.value = false
  showEditGoalModal.value = false
  showDeleteGoalModal.value = false
  showExportJsonModal.value = false
})
const showWithdrawModal = ref(false)
const showDeleteConfirm = ref(false)
const transactionToDelete = ref<string | null>(null)
const showActionMenu = ref(false)
const showEditGoalModal = ref(false)
const showDeleteGoalModal = ref(false)
const showExportJsonModal = ref(false)

const transactionMenuOpenId = ref<string | null>(null)
provide('transactionMenuOpenId', transactionMenuOpenId)
provide('transactionMenuSetOpenId', (id: string | null) => {
  transactionMenuOpenId.value = id
})

const availablePrincipal = computed(() => goalId.value ? goalStore.goalBalances[goalId.value] ?? 0 : 0)
const canWithdraw = computed(() => availablePrincipal.value > 0)

const goalTransactions = computed(() => {
  const id = goalId.value
  if (!id) return []
  return txStore.transactions
    .filter((tx) => tx.goalId === id || tx.transferToGoalId === id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
})

const latestSeven = computed(() => goalTransactions.value.slice(0, 7))

const remainingAmount = computed(() => {
  if (!goal.value) return 0
  return Math.max(0, goal.value.targetAmount - currentBalance.value)
})

const inflowTransactions = computed(() =>
  goalTransactions.value.filter(
    (t) => (t.type === 'income' && t.goalId) || (t.type === 'transfer' && t.transferToGoalId)
  )
)

const averagePerTransaction = computed(() => {
  const list = inflowTransactions.value
  const total = list.reduce((sum, t) => sum + t.amount, 0)
  if (list.length === 0) return 0
  return Math.round(total / list.length)
})

const goalInsights = computed(() => {
  const insights: string[] = []
  const count = goalTransactions.value.length
  const inflowCount = inflowTransactions.value.length
  const target = goal.value?.targetAmount ?? 0
  const remaining = remainingAmount.value
  const percent = progressPercent.value

  if (percent >= 100) {
    insights.push(t('goal.insightCompleted'))
    return insights
  }
  if (remaining > 0 && target > 0) {
    insights.push(t('goal.insightRemaining', { amount: formatIDR(remaining), percent: 100 - percent }))
  }
  if (count === 0) {
    insights.push(t('goal.insightNoTransactions'))
  } else {
    if (inflowCount > 0) {
      insights.push(t('goal.insightAvgPerTransaction', { amount: formatIDR(averagePerTransaction.value), count: inflowCount }))
    }
    if (percent < 30 && count > 0) {
      insights.push(t('goal.insightAddMore'))
    }
  }
  return insights
})

const headerBg = computed(() => goal.value?.color && goal.value.color !== DEFAULT_POCKET_COLOR
  ? goal.value.color : '#efddcb')
const isDarkHeader = computed(() => luminance(headerBg.value) < 0.4)

function goBack() {
  if (window.history.state?.back) router.back()
  else router.replace('/pockets?tab=goal')
}

function handleAddTransaction() {
  showAddModal.value = true
}

function handleWithdraw() {
  showWithdrawModal.value = true
}

function handleSeeAllTransactions() {
  router.push({ path: '/transactions', query: { goalId: goalId.value } })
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

  const transaction = txStore.transactions.find(t => t.id === transactionToDelete.value)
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

function handleWithdrawSuccess() {
  txStore.fetchTransactions()
  goalStore.fetchGoals()
}

function handleEditGoalSaved(data: { name: string; icon: string; targetAmount: number; durationMonths: number; color: string }) {
  if (!goalId.value) return
  goalStore.updateGoal(goalId.value, data)
  toastStore.success(t('goal.editSuccess'))
}

async function handleDeleteGoalConfirm() {
  if (!goalId.value || !goal.value) return
  const goalName = goal.value.name
  try {
    await goalStore.deleteGoal(goalId.value)
  } catch (error) {
    toastStore.error(error instanceof Error ? error.message : t('common.error'))
    return
  }
  showDeleteGoalModal.value = false
  toastStore.deleteToast(t('goal.deleteSuccess', { name: goalName }))
  router.push('/pockets?tab=goal')
}

function handleExportJsonSuccess(message: string) {
  toastStore.success(message)
}

function handleExportJsonError(message: string) {
  toastStore.error(message)
}

onMounted(() => {
  goalStore.fetchGoals()
  txStore.fetchTransactions()
  if (goal.value?.type === 'investment') {
    goalStore.runInvestmentSimulations()
  }
})
</script>

<template>
  <div class="detail-page space-y-6" :class="goal ? 'pt-0' : 'pt-4'">
    <div v-if="!goal" class="py-12 text-center text-slate-500 dark:text-slate-400">
      <p>{{ t('goal.selectGoal') }}</p>
      <button type="button" class="mt-4 rounded-lg bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark"
        @click="router.push('/pockets')">
        {{ t('nav.back') }}
      </button>
    </div>

    <!-- Disabled goal (Basic, >1): only first goal accessible -->
    <div v-else-if="goalDisabled" class="space-y-6">
      <header
        class="sticky top-0 z-10 -mx-4 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <button type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          :aria-label="t('nav.back')" @click="goBack">
          <font-awesome-icon :icon="['fas', 'chevron-left']" class="h-5 w-5" />
        </button>
        <h1 class="truncate text-xl font-semibold text-slate-900 dark:text-slate-100">
          {{ t('goal.disabled.title') }}
        </h1>
      </header>
      <div class="flex flex-col items-center gap-6 py-8">
        <div
          class="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:bg-amber-400/20 dark:text-amber-400">
          <span class="text-4xl" aria-hidden="true">🎯</span>
          <span
            class="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-slate-700 text-white dark:bg-slate-600">
            <font-awesome-icon :icon="['fas', 'lock']" class="h-3.5 w-3.5" />
          </span>
        </div>
        <p class="text-center text-sm text-slate-600 dark:text-slate-400">
          {{ t('goal.disabled.description') }}
        </p>
        <div class="flex w-full max-w-xs flex-col gap-3">
          <BaseButton class="w-full" size="lg" @click="paymentModalStore.openPaymentModal()">
            {{ t('goal.disabled.upgrade') }}
          </BaseButton>
          <BaseButton variant="secondary" class="w-full" @click="router.push('/pockets')">
            {{ t('pocket.disabled.backHome') }}
          </BaseButton>
        </div>
      </div>
    </div>

    <template v-else>
      <div class="flex flex-col">
        <div class="flex shrink-0 flex-col gap-4">
          <div class="wallet-detail engraved rounded-[22px] px-5 pb-6 pt-3 sm:px-7 sm:pb-7 sm:pt-5"
            :style="{ backgroundColor: headerBg }" :class="{ inverted:isDarkHeader }">
            <!-- Top row: Back + Actions -->
            <div class="flex items-center justify-between">
              <button type="button" :class="[
                'flex h-10 w-10 items-center justify-center rounded-full transition',
                isDarkHeader
                  ? 'text-white/90 hover:bg-white/20 hover:text-white'
                  : 'text-slate-600 hover:bg-black/10 hover:text-slate-900',
              ]" :aria-label="t('nav.back')" @click="goBack">
                <font-awesome-icon :icon="['fas', 'chevron-left']" class="h-5 w-5" />
              </button>
              <button type="button" :class="[
                'flex h-10 w-10 items-center justify-center rounded-full transition',
                isDarkHeader
                  ? 'text-white/90 hover:bg-white/20 hover:text-white'
                  : 'text-slate-600 hover:bg-black/10 hover:text-slate-900',
              ]" :aria-label="t('goal.actionMenuTitle')" @click="showActionMenu = true">
                <font-awesome-icon :icon="['fas', 'ellipsis-vertical']" class="h-5 w-5" />
              </button>
            </div>

            <!-- Goal: icon + name + balance -->
            <div class="mt-4 flex items-start gap-4">
              <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl shadow-sm"
                :class="isDarkHeader ? 'bg-white/20' : 'bg-white/90'">
                {{ goal.icon }}
              </div>
              <div class="min-w-0 flex-1">
                <h1 :class="[
                  'mt-0.5 truncate text-xl font-bold',
                  isDarkHeader ? 'text-white' : 'text-slate-900',
                ]">
                  {{ goal.name }}
                </h1>
                <p v-if="isInvestmentGoal && (goal.annualReturnPercentage ?? 0) > 0" :class="[
                  'mt-1 text-sm',
                  isDarkHeader ? 'text-white/80' : 'text-slate-600 dark:text-slate-400',
                ]">
                  {{ t('goal.returnHeader', { percent: goal.annualReturnPercentage }) }}
                </p>
              </div>
            </div>
            <div class="mt-4 flex items-center gap-4">
              <p :class="[
                'min-w-0 flex-1 text-2xl font-bold tracking-tight',
                isDarkHeader ? 'text-white' : 'text-slate-900',
              ]">
                {{ showBalance ? formatIDR(currentBalance) : '••••••••' }}
              </p>
              <button type="button" :class="[
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition',
                isDarkHeader
                  ? 'text-white/90 hover:bg-white/20 hover:text-white'
                  : 'text-slate-600 hover:bg-black/10 hover:text-slate-900',
              ]" :aria-label="showBalance ? t('home.hideBalance') : t('home.showBalance')"
                @click="showBalance = !showBalance">
                <font-awesome-icon :icon="['fas', showBalance ? 'eye' : 'eye-slash']" class="h-5 w-5" />
              </button>
            </div>
            <div v-if="goal.targetAmount>0" class="goal-meter">
              <div class="mb-2 flex justify-between gap-3 text-sm">
                <span class="font-bold">{{ progressPercent }}%</span>
                <span v-if="showBalance" class="min-w-0 text-right [overflow-wrap:anywhere]">
                  {{ !remainingAmount ? t('mobile.reached') : t('mobile.remaining',{amount:formatIDR(remainingAmount)}) }}
                </span>
              </div>
              <div class="h-2.5 overflow-hidden rounded-full bg-black/10" role="progressbar" :aria-label="t('goal.progress')" :aria-valuenow="Math.max(0,progressPercent)" aria-valuemin="0" aria-valuemax="100">
                <div class="h-full rounded-full bg-current" :style="{width: Math.max(0,progressPercent)+'%'}"></div>
              </div>
            </div>
          </div>

          <!-- Action buttons: horizontal icon + label -->
          <div class="wallet-actions grid grid-cols-2 gap-2">
            <button type="button"
              class="flex items-center justify-center gap-2 rounded-xl border-2 border-slate-200 bg-white py-2.5 transition hover:border-brand/40 hover:bg-brand/5 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-brand/40"
              @click="handleAddTransaction">
              <font-awesome-icon :icon="['fas', 'plus']" class="h-5 w-5 shrink-0 text-brand" />
              <span class="text-xs font-medium text-slate-700 dark:text-slate-300">{{ t('pocket.addTransaction')
                }}</span>
            </button>
            <button type="button" :disabled="!canWithdraw"
              class="flex items-center justify-center gap-2 rounded-xl border-2 border-slate-200 bg-white py-2.5 transition hover:border-brand/40 hover:bg-brand/5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:hover:border-brand/40 dark:disabled:hover:border-slate-700 dark:disabled:hover:bg-slate-800"
              @click="handleWithdraw">
              <font-awesome-icon :icon="['fas', 'arrow-up-from-bracket']" class="h-5 w-5 shrink-0"
                :class="canWithdraw ? 'text-brand dark:text-brand-light' : 'text-slate-400 dark:text-slate-500'" />
              <span class="text-xs font-medium text-slate-700 dark:text-slate-300">{{ t('goal.withdraw') }}</span>
            </button>
          </div>

          <p v-if="!canWithdraw"
            class="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
            {{ t('goal.useFromGoalInsufficient') }}
          </p>

          <!-- Tabs: same width and style as Pocket detail -->
          <div class="detail-tabs shrink-0">
            <div class="flex gap-1 px-0">
              <button type="button" :class="[
                'flex-1  px-0 py-3 text-sm font-medium transition',
                activeTab === 'transactions'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300',
              ]" :aria-pressed="activeTab === 'transactions'" @click="activeTab = 'transactions'">
                {{ t('pocket.tabTransactions') }}
              </button>
              <button type="button" :class="[
                'flex-1 px-2 py-3 text-sm font-semibold transition',
                activeTab === 'overview'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300',
              ]" :aria-pressed="activeTab === 'overview'" @click="activeTab = 'overview'">
                {{ t('pocket.tabOverview') }}
              </button>
              <button v-if="isInvestmentGoal" type="button" :class="[
                'flex-1 px-2 py-3 text-sm font-semibold transition',
                activeTab === 'investment-activity'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300',
              ]" :aria-pressed="activeTab === 'investment-activity'" @click="activeTab = 'investment-activity'">
                {{ t('goal.investmentActivityTitle') }}
              </button>
            </div>
          </div>
        </div>

        <!-- Scrollable content -->
        <div class="min-w-0">
          <!-- Transactions tab -->
          <div v-if="activeTab === 'transactions'" class="space-y-4 py-4">
            <div v-if="latestSeven.length > 0" class="space-y-2">
              <TransactionCard v-for="tx in latestSeven" :key="tx.id" :transaction="tx" :hide-amount="!showBalance"
                :disable-transfer-navigation="true" @edit="handleEdit(tx.id)" @delete="handleDelete(tx.id)" />
              <button v-if="goalTransactions.length > 7" type="button"
                class="w-full rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-3 text-sm font-medium text-slate-600 transition hover:border-brand/40 hover:bg-brand/5 hover:text-brand dark:border-slate-700 dark:bg-slate-800/30 dark:text-slate-400"
                @click="handleSeeAllTransactions">
                {{ t('pocket.seeAllTransactions') }}
              </button>
            </div>
            <div v-else class="py-12 text-center text-slate-500 dark:text-slate-400">
              <p>{{ t('transactions.noTransactions') }}</p>
            </div>
          </div>

          <!-- Overview tab -->
          <div v-if="activeTab === 'overview'" class="space-y-4 pt-4 pb-12">
            <!-- Investment Growth (investment goals only) -->
            <div v-if="isInvestmentGoal" class="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-800">
              <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">📊 {{ t('goal.investmentGrowthTitle')
              }}</h3>
              <div class="mt-2 space-y-2">
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600 dark:text-slate-400">{{ t('goal.currentBalance') }}</span>
                  <span class="font-semibold text-slate-900 dark:text-slate-100">
                    {{ showBalance ? formatIDR(currentBalance) : '••••••••' }}
                  </span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600 dark:text-slate-400">{{ t('goal.initialInvested') }}</span>
                  <span class="font-semibold text-slate-900 dark:text-slate-100">
                    {{ showBalance ? formatIDR(investmentState.principal) : '••••••••' }}
                  </span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600 dark:text-slate-400">{{ t('goal.totalReturn') }}</span>
                  <span class="font-semibold text-green-600 dark:text-green-400">
                    {{ showBalance ? formatIDR(investmentState.simulatedReturn) : '••••••••' }}
                  </span>
                </div>
                <div class="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div class="h-full bg-brand transition-all" :style="{ width: `${progressPercent}%` }" />
                </div>
                <p class="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {{ t('goal.simulatedGrowthLabel') }}
                </p>
                <p v-if="investmentState.principal === 0" class="text-xs text-slate-500 dark:text-slate-400">
                  {{ t('goal.startInvestingToSeeGrowth') }}
                </p>
                <p class="text-xs text-brand dark:text-brand-light">
                  {{ t('goal.investmentDisclaimerShort') }}
                </p>
              </div>
            </div>

            <div class="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-800">
              <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ t('goal.progress') }}</h3>
              <div class="mt-2 space-y-2">
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600 dark:text-slate-400">{{ t('goal.currentBalance') }}</span>
                  <span class="font-semibold text-slate-900 dark:text-slate-100">
                    {{ showBalance ? formatIDR(currentBalance) : '••••••••' }}
                  </span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600 dark:text-slate-400">{{ t('goal.targetAmountLabel') }}</span>
                  <span class="font-semibold text-slate-900 dark:text-slate-100">
                    {{ showBalance ? formatIDR(goal.targetAmount) : '••••••••' }}
                  </span>
                </div>
                <div class="flex justify-between text-sm">
                  <span class="text-slate-600 dark:text-slate-400">{{ t('goal.progress') }}</span>
                  <span class="font-semibold text-slate-900 dark:text-slate-100">{{ progressPercent }}%</span>
                </div>
                <div class="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div class="h-full bg-brand transition-all" :style="{ width: `${progressPercent}%` }" />
                </div>
              </div>
            </div>
            <div class="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-800">
              <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ t('pocket.tabTransactions') }}
              </h3>
              <p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
                {{ goalTransactions.length }} {{ t('pocket.transactionsCount') }}
              </p>
            </div>

            <!-- Insight section: helpful summary below transaction count -->
            <div v-if="showBalance && goalInsights.length > 0"
              class="rounded-xl border border-brand/20 bg-brand/5 p-4 dark:bg-brand/10">
              <h3 class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ t('goal.insightTitle') }}</h3>
              <ul class="mt-3 space-y-2">
                <li v-for="(insight, i) in goalInsights" :key="i"
                  class="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <font-awesome-icon :icon="['fas', 'lightbulb']" class="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <span>{{ insight }}</span>
                </li>
              </ul>
            </div>
          </div>

          <!-- Investment Activity tab (investment goals only) -->
          <div v-if="activeTab === 'investment-activity'" class="space-y-4 pt-4 pb-12">
            <p class="text-xs text-slate-500 dark:text-slate-400">
              {{ t('goal.investmentDisclaimerShort') }}
            </p>
            <div v-if="investmentActivityList.length > 0" class="space-y-2">
              <div v-for="entry in investmentActivityList" :key="entry.id"
                class="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/30">
                <div class="min-w-0 flex-1">
                  <p class="font-medium text-slate-900 dark:text-slate-100">
                    {{ showBalance ? '+' + formatIDR(entry.amount) : '••••••' }} — {{ locale === 'id' ? t('goal.dailyInvestmentReturnId') :
                      t('goal.dailyInvestmentReturn') }}
                  </p>
                  <p class="text-xs text-slate-500 dark:text-slate-400">
                    {{ new Date(entry.date.slice(0,10)+'T00:00:00').toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-US', {
                      day: 'numeric',
                      month: 'short', year: 'numeric'
                    }) }}
                  </p>
                </div>
                <span
                  class="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                  {{ t('goal.simulationBadge') }}
                </span>
              </div>
            </div>
            <div v-else
              class="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-12 px-4 text-center dark:border-slate-700 dark:bg-slate-800/30">
              <p class="text-sm text-slate-500 dark:text-slate-400">
                {{ t('goal.startInvestingToSeeGrowth') }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </template>

    <AddTransactionModal :is-open="showAddModal" :locked-goal-id="goalId" @close="handleAddModalClose" />
    <WithdrawFromGoalModal v-if="goal" :is-open="showWithdrawModal" :goal-id="goal.id" :goal-name="goal.name"
      :current-balance="availablePrincipal" @close="showWithdrawModal = false" @success="handleWithdrawSuccess" />
    <GoalActionMenu :is-open="showActionMenu" :goal="goal" @close="showActionMenu = false"
      @edit="showEditGoalModal = true" @download-json="showExportJsonModal = true"
      @delete="showDeleteGoalModal = true" />

    <EditGoalModal :is-open="showEditGoalModal" :goal="goal" @close="showEditGoalModal = false"
      @saved="handleEditGoalSaved" />

    <DeleteGoalModal :is-open="showDeleteGoalModal" :goal="goal" @close="showDeleteGoalModal = false"
      @confirm="handleDeleteGoalConfirm" />

    <ExportGoalJsonModal :is-open="showExportJsonModal" :goal="goal" :goal-transactions="goalTransactions"
      @close="showExportJsonModal = false" @success="handleExportJsonSuccess" @error="handleExportJsonError" />

    <ConfirmModal :is-open="showDeleteConfirm" :title="t('transactions.deleteTransaction')"
      :message="t('transactions.deleteTransactionConfirm')" :confirm-text="t('common.delete')" variant="danger"
      @confirm="confirmDelete" @close="showDeleteConfirm = false" />
  </div>
</template>
