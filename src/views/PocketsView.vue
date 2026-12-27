<script setup lang="ts">
import { Eye, EyeOff, Target, Wallet } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore, GOAL_LIMIT_REACHED } from '@/stores/goal'
import { useToastStore } from '@/stores/toast'
import { useTokenStore } from '@/stores/token'
import { useProfileStore } from '@/stores/profile'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { useTransactions } from '@/composables/useTransactions'
import PageHeader from '@/components/layout/PageHeader.vue'
import PocketCard from '@/components/pockets/PocketCard.vue'
import GoalCard from '@/components/goals/GoalCard.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import CreatePocketModal from '@/components/pockets/CreatePocketModal.vue'
import CreateGoalModal from '@/components/goals/CreateGoalModal.vue'
import PocketLimitUpgradeSheet from '@/components/pockets/PocketLimitUpgradeSheet.vue'
import PocketDisabledSheet from '@/components/pockets/PocketDisabledSheet.vue'
import GoalLimitUpgradeSheet from '@/components/goals/GoalLimitUpgradeSheet.vue'
import GoalDisabledSheet from '@/components/goals/GoalDisabledSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { formatIDR } from '@/utils/currency'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const pocketStore = usePocketStore()
const goalStore = useGoalStore()
const toastStore = useToastStore()
const tokenStore = useTokenStore()
const profileStore = useProfileStore()
const paymentModalStore = usePaymentModalStore()
const { pocketBalances, fetchTransactions } = useTransactions()
const { getSortedPockets, isAtPocketLimit, isAtGoalLimit, isPocketDisabled, isGoalDisabled } = usePocketLimits()

// Local visibility state removed in favor of global profileStore.profile.showBalance
const activeTab = ref<'pocket' | 'goal'>('pocket')
const showCreateChoiceModal = ref(false)
const showCreateModal = ref(false)
const showCreateGoalModal = ref(false)
const showPocketLimitUpgrade = ref(false)
const showGoalLimitUpgrade = ref(false)
const showPocketDisabledSheet = ref(false)
const showGoalDisabledSheet = ref(false)

watch(() => paymentModalStore.closeAllModalsTrigger, () => {
  showCreateChoiceModal.value = false
  showCreateModal.value = false
  showCreateGoalModal.value = false
  showPocketLimitUpgrade.value = false
  showGoalLimitUpgrade.value = false
  showPocketDisabledSheet.value = false
  showGoalDisabledSheet.value = false
})

const inPockets = computed(() => Object.values(pocketBalances.value).reduce((s,n) => s+n,0))
const inGoals = computed(() => Object.values(goalStore.goalDisplayBalances).reduce((s,n) => s+n,0))
const totalBalanceAllPockets = computed(() => inPockets.value + inGoals.value)
const share = computed(() => {
  if (!profileStore.profile.showBalance || inPockets.value < 0 || inGoals.value < 0 || !totalBalanceAllPockets.value) return null
  return inPockets.value / totalBalanceAllPockets.value * 100
})

const displayTotalBalance = computed(() =>
  profileStore.profile.showBalance ? formatIDR(totalBalanceAllPockets.value) : '••••••••',
)

const pocketsWithBalances = computed(() => {
  const sorted = getSortedPockets(pocketStore.pockets)
  const isPremium = tokenStore.isLicenseActive
  return sorted.map((p) => ({
    ...p,
    balance: pocketBalances.value[p.id] ?? 0,
    disabled: isPocketDisabled(p.id, pocketStore.pockets, isPremium),
  }))
})

const goalsWithBalances = computed(() => {
  const isPremium = tokenStore.isLicenseActive
  return goalStore.goalsWithBalances.map((g) => ({
    ...g,
    disabled: isGoalDisabled(g.id, goalStore.goals, isPremium),
  }))
})

function openCreateChoice() {
  showCreateChoiceModal.value = true
}

function chooseCreatePocket() {
  showCreateChoiceModal.value = false
  if (isAtPocketLimit(tokenStore.isLicenseActive, pocketStore.pockets.length)) {
    showPocketLimitUpgrade.value = true
    return
  }
  showCreateModal.value = true
}

function chooseCreateGoal() {
  showCreateChoiceModal.value = false
  if (isAtGoalLimit(tokenStore.isLicenseActive, goalStore.goals.length)) {
    showGoalLimitUpgrade.value = true
    return
  }
  showCreateGoalModal.value = true
}

function handleCreateClick() {
  if (activeTab.value === 'pocket') {
    chooseCreatePocket()
  } else {
    chooseCreateGoal()
  }
}

function handleCreatePocket(data: { name: string; icon: string; type: 'spending' | 'saving'; color?: string }) {
  const created = pocketStore.createPocket(data)
  showCreateModal.value = false
  toastStore.showToast(t('pocket.createSuccess', { name: data.name }), 'success', 4000, {
    label: t('pocket.viewPockets'),
    path: `/pockets/${created.id}`,
  })
}

function handleCreateGoal(data: { name: string; icon: string; targetAmount: number; durationMonths: number; color?: string }) {
  try {
    const created = goalStore.createGoal(data)
    showCreateGoalModal.value = false
    toastStore.showToast(t('goal.createSuccess', { name: data.name }), 'success', 4000, {
      label: t('goal.viewGoals'),
      path: `/goals/${created.id}`,
    })
  } catch (e) {
    const err = e as Error & { code?: string }
    if (err.code === GOAL_LIMIT_REACHED) {
      showCreateGoalModal.value = false
      showGoalLimitUpgrade.value = true
    } else {
      throw e
    }
  }
}

// Sync URL with tab so Back from goal detail returns to the same tab
watch(() => route.query.tab, (tab) => {
  activeTab.value = tab === 'goal' ? 'goal' : 'pocket'
}, { immediate: true })

function setTab(tab: 'pocket' | 'goal') {
  activeTab.value = tab
  router.replace({
    path: '/pockets',
    query: tab === 'goal' ? { tab: 'goal' } : {},
  })
}

onMounted(() => {
  pocketStore.fetchPockets()
  goalStore.fetchGoals()
  fetchTransactions()
  if (activeTab.value === 'goal' && route.query.create === '1') {
    chooseCreateGoal()
    setTab('goal')
  }
})
</script>

<template>
  <div class="fp-page space-y-4">
    <PageHeader :title="t('pocket.title')" :subtitle="t('pocket.pageSubtitle')">
      <template #right>
        <BaseButton variant="primary" size="sm" @click="openCreateChoice">
          <font-awesome-icon :icon="['fas', 'plus']" class="mr-2" />
          {{ t('common.create') }}
        </BaseButton>
      </template>
    </PageHeader>

    <section class="assets-summary engraved">
      <div class="flex items-center gap-2">
        <h2 class="font-sans text-sm font-semibold">{{ t('pocket.myAssets') }}</h2>
        <button type="button" class="grid h-11 w-11 place-items-center rounded-full"
          :aria-label="profileStore.profile.showBalance ? t('home.hideBalance') : t('home.showBalance')"
          @click="profileStore.updateProfile({ showBalance: !profileStore.profile.showBalance })">
          <component :is="profileStore.profile.showBalance ? Eye : EyeOff" :size="19" />
        </button>
      </div>
      <p class="money-figure" :key="displayTotalBalance">{{ displayTotalBalance }}</p>
      <div v-if="share !== null" class="allocation" aria-hidden="true">
        <div :style="{ width: share + '%' }"></div>
      </div>
      <div class="asset-figures">
        <div v-for="tab in (['pocket','goal'] as const)" :key="tab">
          <span>{{ t(tab === 'pocket' ? 'goal.tabPocket' : 'goal.tabGoal') }}</span>
          <strong>{{ profileStore.profile.showBalance ? formatIDR(tab === 'pocket' ? inPockets : inGoals) : '••••••' }}</strong>
        </div>
      </div>
    </section>

    <div class="pocket-tabs">
      <button type="button" :aria-pressed="activeTab === 'pocket'" @click="setTab('pocket')">
        <Wallet :size="18" /> {{ t('goal.tabPocket') }}
      </button>
      <button type="button" :aria-pressed="activeTab === 'goal'" @click="setTab('goal')">
        <Target :size="18" /> {{ t('goal.tabGoal') }}
      </button>
    </div>

    <!-- Pocket Tab Content -->
    <div v-if="activeTab === 'pocket'">
      <!-- Pocket grid (2 kolom) + Create Pocket -->
      <div v-if="pocketsWithBalances.length > 0" class="grid grid-cols-2 gap-3 sm:gap-4">
        <PocketCard v-for="p in pocketsWithBalances" :key="p.id" :pocket="p" :balance="p.balance"
          :hide-balance="!profileStore.profile.showBalance" :disabled="p.disabled"
          @disabled-click="showPocketDisabledSheet = true" />
        <button type="button"
          class="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-slate-200 bg-slate-50/50 text-slate-500 transition hover:border-brand/40 hover:bg-brand/5 hover:text-brand dark:border-slate-700 dark:bg-slate-800/30 dark:text-slate-400 dark:hover:border-brand/40"
          @click="handleCreateClick">
          <font-awesome-icon :icon="['fas', 'plus']" class="h-6 w-6" />
          <span class="text-sm font-medium">{{ t('pocket.createPocket') }}</span>
        </button>
      </div>

      <!-- Empty state: belum ada kantong -->
      <div v-else
        class="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-12 px-6 text-center dark:border-slate-700 dark:bg-slate-800/30">
        <span
          class="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-brand/10 text-4xl text-brand dark:bg-brand/20"
          aria-hidden="true">
          <font-awesome-icon :icon="['fas', 'wallet']" class="h-10 w-10" />
        </span>
        <h2 class="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {{ t('pocket.noPocketsYet') }}
        </h2>
        <p class="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          {{ t('pocket.noPocketsYetDesc') }}
        </p>
        <BaseButton variant="primary" size="lg" class="mt-6" @click="handleCreateClick">
          <font-awesome-icon :icon="['fas', 'plus']" class="mr-2" />
          {{ t('pocket.createPocket') }}
        </BaseButton>
      </div>
    </div>

    <!-- Goals Tab Content -->
    <div v-if="activeTab === 'goal'">
      <!-- Goals grid (2 kolom) + Add Goal -->
      <div v-if="goalsWithBalances.length > 0" class="grid grid-cols-2 gap-3 sm:gap-4">
        <GoalCard v-for="g in goalsWithBalances" :key="g.id" :goal="g" :current-balance="g.currentBalance"
          :hide-balance="!profileStore.profile.showBalance" :disabled="g.disabled"
          @disabled-click="showGoalDisabledSheet = true" />
        <button type="button"
          class="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-slate-200 bg-slate-50/50 text-slate-500 transition hover:border-brand/40 hover:bg-brand/5 hover:text-brand dark:border-slate-700 dark:bg-slate-800/30 dark:text-slate-400 dark:hover:border-brand/40"
          @click="handleCreateClick">
          <font-awesome-icon :icon="['fas', 'plus']" class="h-6 w-6" />
          <span class="text-sm font-medium">{{ t('goal.createGoal') }}</span>
        </button>
      </div>

      <!-- Empty state: belum ada goal -->
      <div v-else
        class="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 py-12 px-6 text-center dark:border-slate-700 dark:bg-slate-800/30">
        <span
          class="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-brand/10 text-4xl text-brand dark:bg-brand/20"
          aria-hidden="true">
          🎯
        </span>
        <h2 class="text-xl font-semibold text-slate-900 dark:text-slate-100">
          {{ t('goal.noGoalsYet') }}
        </h2>
        <p class="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          {{ t('goal.noGoalsYetDesc') }}
        </p>
        <BaseButton variant="primary" size="lg" class="mt-6" @click="handleCreateClick">
          <font-awesome-icon :icon="['fas', 'plus']" class="mr-2" />
          {{ t('goal.createGoal') }}
        </BaseButton>
      </div>
    </div>

    <!-- Create choice: Pocket or Goal (bottom sheet) -->
    <BottomSheet :is-open="showCreateChoiceModal" :title="t('pocket.createChoiceTitle')"
      :subtitle="t('pocket.createChoiceSubtitle')" max-height="60" @close="showCreateChoiceModal = false">
      <div class="space-y-2 px-1 py-2">
        <button type="button"
          class="flex w-full items-center gap-4 rounded-xl border-2 border-slate-200 bg-white px-4 py-4 text-left transition hover:border-brand/40 hover:bg-brand/5 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-brand/40"
          @click="chooseCreatePocket">
          <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700">
            <font-awesome-icon :icon="['fas', 'wallet']" class="h-6 w-6 text-slate-600 dark:text-slate-400" />
          </div>
          <div class="min-w-0 flex-1 text-left">
            <p class="font-semibold text-slate-900 dark:text-slate-100">{{ t('pocket.createPocket') }}</p>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{{ t('pocket.createDesc') }}</p>
          </div>
        </button>
        <button type="button"
          class="flex w-full items-center gap-4 rounded-xl border-2 border-slate-200 bg-white px-4 py-4 text-left transition hover:border-brand/40 hover:bg-brand/5 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-brand/40"
          @click="chooseCreateGoal">
          <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700 text-xl">
            🎯
          </div>
          <div class="min-w-0 flex-1 text-left">
            <p class="font-semibold text-slate-900 dark:text-slate-100">{{ t('goal.createGoal') }}</p>
            <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{{ t('goal.createDesc') }}</p>
          </div>
        </button>
      </div>
    </BottomSheet>

    <CreatePocketModal :is-open="showCreateModal" @close="showCreateModal = false" @created="handleCreatePocket" />
    <CreateGoalModal :is-open="showCreateGoalModal" @close="showCreateGoalModal = false" @created="handleCreateGoal" />
    <PocketLimitUpgradeSheet :is-open="showPocketLimitUpgrade" @close="showPocketLimitUpgrade = false" />
    <GoalLimitUpgradeSheet :is-open="showGoalLimitUpgrade" @close="showGoalLimitUpgrade = false" />
    <PocketDisabledSheet :is-open="showPocketDisabledSheet" @close="showPocketDisabledSheet = false" />
    <GoalDisabledSheet :is-open="showGoalDisabledSheet" @close="showGoalDisabledSheet = false" />
  </div>
</template>

<style scoped>
.assets-summary {
  padding:10px clamp(17px,5vw,28px) 18px; border-radius:24px; color:#2c1c12;
  background:linear-gradient(112deg,#f9eee1,#e7c4a3);
}
.allocation { margin-top:18px; height:10px; border-radius:20px; overflow:hidden; background:#a06943 }
.allocation div { height:100%; background:#30231a; transition:width .3s var(--ease-out) }
.asset-figures {display:grid; grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:14px}
.asset-figures span {font-size:13px;font-weight:550;display:flex;align-items:center;gap:6px}
.asset-figures span::before {content:'';width:9px;height:9px;border-radius:50%;background:#30231a}
.asset-figures div+div span::before {background:#a06943}
.asset-figures strong {font-size:clamp(14px,3.8vw,19px);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pocket-tabs { display: flex; background: var(--line); padding: 4px; border-radius: 36px }
.pocket-tabs button {
  display: flex; flex: 1; align-items: center; justify-content: center; gap: 8px;
  padding: 12px 8px; color: var(--muted); border-radius: 32px; font-weight: 600; font-size: 14px;
}
.pocket-tabs button[aria-pressed=true] { background: var(--paper); color: var(--ink); box-shadow: 0 2px 4px #2617000d }
@supports selector(:has(*)) {
  .pocket-tabs { position: relative; isolation: isolate }
  .pocket-tabs::before {
    content: '';
    position: absolute;
    inset: 4px 50% 4px 4px;
    z-index: -1;
    border-radius: inherit;
    background: var(--paper);
    box-shadow: 0 2px 4px #2617000d;
    transition: transform .28s var(--ease-out);
  }
  .pocket-tabs:has(button:last-child[aria-pressed=true])::before { transform: translateX(100%) }
  .pocket-tabs button[aria-pressed=true] { background: transparent; box-shadow: none }
}
</style>
