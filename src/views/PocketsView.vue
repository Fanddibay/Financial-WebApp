<script setup lang="ts">
import {
  Eye,
  EyeOff,
  Target,
  Wallet,
  ArrowLeftRight,
  Plus,
  Search,
  X,
  CirclePlus,
} from '@lucide/vue'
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
import MoveMoneyModal from '@/components/pockets/MoveMoneyModal.vue'
import WalletArt from '@/components/pockets/WalletArt.vue'
import AddTransactionModal from '@/components/transactions/AddTransactionModal.vue'
import PocketCard from '@/components/pockets/PocketCard.vue'
import GoalCard from '@/components/goals/GoalCard.vue'
import CreatePocketModal from '@/components/pockets/CreatePocketModal.vue'
import CreateGoalModal from '@/components/goals/CreateGoalModal.vue'
import PocketLimitUpgradeSheet from '@/components/pockets/PocketLimitUpgradeSheet.vue'
import PocketDisabledSheet from '@/components/pockets/PocketDisabledSheet.vue'
import GoalLimitUpgradeSheet from '@/components/goals/GoalLimitUpgradeSheet.vue'
import GoalDisabledSheet from '@/components/goals/GoalDisabledSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { formatIDR } from '@/utils/currency'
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
const { getSortedPockets, isAtPocketLimit, isAtGoalLimit, isPocketDisabled, isGoalDisabled } =
  usePocketLimits()

const activeTab = ref<'pocket' | 'goal'>('pocket')
const showMove = ref(false)
const showEntry = ref(false)
const search = ref('')
const masked = computed(() => !profileStore.profile.showBalance)
const showCreateModal = ref(false)
const showCreateGoalModal = ref(false)
const showPocketLimitUpgrade = ref(false)
const showGoalLimitUpgrade = ref(false)
const showPocketDisabledSheet = ref(false)
const showGoalDisabledSheet = ref(false)

watch(
  () => paymentModalStore.closeAllModalsTrigger,
  () => {
    showMove.value = false
    showEntry.value = false
    showCreateModal.value = false
    showCreateGoalModal.value = false
    showPocketLimitUpgrade.value = false
    showGoalLimitUpgrade.value = false
    showPocketDisabledSheet.value = false
    showGoalDisabledSheet.value = false
  },
)

const inPockets = computed(() => Object.values(pocketBalances.value).reduce((s, n) => s + n, 0))
const inGoals = computed(() =>
  Object.values(goalStore.goalDisplayBalances).reduce((s, n) => s + n, 0),
)
const totalBalanceAllPockets = computed(() => inPockets.value + inGoals.value)
const share = computed(() => {
  if (
    !profileStore.profile.showBalance ||
    inPockets.value < 0 ||
    inGoals.value < 0 ||
    !totalBalanceAllPockets.value
  )
    return null
  return (inPockets.value / totalBalanceAllPockets.value) * 100
})

function money(amount: number) {
  return masked.value ? 'Rp ••••••' : formatIDR(amount)
}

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

const isGoal = computed(() => activeTab.value === 'goal')
const source = computed(
  () =>
    pocketsWithBalances.value.find((p) => !p.disabled && p.balance > 0) ??
    pocketsWithBalances.value.find((p) => !p.disabled),
)
const canMove = computed(
  () =>
    !!source.value &&
    source.value.balance > 0 &&
    (goalsWithBalances.value.some((g) => !g.disabled) ||
      (!isGoal.value &&
        pocketsWithBalances.value.some((p) => !p.disabled && p.id !== source.value?.id))),
)
const items = computed(() => (isGoal.value ? goalsWithBalances.value : pocketsWithBalances.value))
function matches(name: string) {
  return (name === 'Main Pocket' ? t('pocket.mainPocket') : name)
    .toLowerCase()
    .includes(search.value.trim().toLowerCase())
}
const visiblePockets = computed(() => pocketsWithBalances.value.filter((p) => matches(p.name)))
const visibleGoals = computed(() => goalsWithBalances.value.filter((g) => matches(g.name)))
watch(activeTab, () => {
  search.value = ''
})
function chooseCreatePocket() {
  if (isAtPocketLimit(tokenStore.isLicenseActive, pocketStore.pockets.length)) {
    showPocketLimitUpgrade.value = true
    return
  }
  showCreateModal.value = true
}

function chooseCreateGoal() {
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

function handleCreatePocket(data: {
  name: string
  icon: string
  type: 'spending' | 'saving'
  color?: string
}) {
  if (!showCreateModal.value) return
  const created = pocketStore.createPocket(data)
  search.value = ''
  showCreateModal.value = false
  toastStore.showToast(t('funds.created', { name: data.name }), 'success', 4000, {
    label: t('funds.view'),
    path: `/pockets/${created.id}`,
  })
}

function handleCreateGoal(data: {
  name: string
  icon: string
  targetAmount: number
  durationMonths: number
  color?: string
}) {
  try {
    if (!showCreateGoalModal.value) return
    const created = goalStore.createGoal(data)
    search.value = ''
    showCreateGoalModal.value = false
    toastStore.showToast(t('funds.created', { name: data.name }), 'success', 4000, {
      label: t('funds.view'),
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
watch(
  () => route.query.tab,
  (tab) => {
    activeTab.value = tab === 'goal' ? 'goal' : 'pocket'
  },
  { immediate: true },
)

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
  if (route.query.create === '1') {
    handleCreateClick()
    setTab(activeTab.value)
  }
})

function createDestination(tab: 'pocket' | 'goal') {
  setTab(tab)
  handleCreateClick()
}
</script>

<template>
  <div class="fp-page funds">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <h1>{{ t('pocket.title') }}</h1>
      <BaseButton size="sm" class="create-fund" @click="handleCreateClick"
        ><Plus :size="18" />{{ t(isGoal ? 'goal.createGoal' : 'pocket.createPocket') }}</BaseButton
      >
    </header>
    <div class="funds-layout">
      <section class="assets-summary engraved" :aria-label="t('funds.total')">
        <div class="total-line">
          <h2>{{ t('funds.total') }}</h2>
          <button
            class="balance-toggle"
            type="button"
            :aria-label="t(masked ? 'home.showBalance' : 'home.hideBalance')"
            @click="profileStore.updateProfile({ showBalance: masked })"
          >
            <component :is="masked ? EyeOff : Eye" :size="19" />
          </button>
        </div>
        <WalletArt class="illustration" />
        <p
          class="money-figure"
          :class="{ wide: !masked && Math.abs(totalBalanceAllPockets) >= 1000000000 }"
        >
          {{ money(totalBalanceAllPockets) }}
        </p>
        <div v-if="share !== null" class="allocation" aria-hidden="true">
          <i :style="{ width: share + '%' }" />
        </div>
        <div
          class="pocket-tabs"
          role="group"
          :aria-label="t('funds.show')"
          :class="{
            stack: !masked && Math.max(Math.abs(inPockets), Math.abs(inGoals)) >= 1000000000,
          }"
        >
          <button
            v-for="tab in ['pocket', 'goal'] as const"
            :key="tab"
            type="button"
            :aria-pressed="activeTab === tab"
            @click="setTab(tab)"
          >
            <span
              ><component :is="tab === 'pocket' ? Wallet : Target" :size="16" />{{
                t(tab === 'pocket' ? 'goal.tabPocket' : 'goal.tabGoal')
              }}</span
            >
            <strong>{{ money(tab === 'pocket' ? inPockets : inGoals) }}</strong>
          </button>
        </div>
      </section>
      <section class="accounts">
        <div class="accounts-head">
          <h2>{{ t(isGoal ? 'funds.goals' : 'funds.pockets') }}</h2>
          <button v-if="canMove" type="button" class="quick-move" @click="showMove = true">
            <ArrowLeftRight :size="16" />{{ t('pocket.moveMoney') }}
          </button>
          <button
            v-else-if="!isGoal && items.length"
            type="button"
            class="quick-move"
            @click="showEntry = true"
          >
            <CirclePlus :size="17" />{{ t('funds.entry') }}
          </button>
        </div>
        <div v-if="items.length > 4 || search" class="fund-search">
          <Search :size="19" /><input
            v-model="search"
            :aria-label="t(isGoal ? 'goal.searchGoals' : 'pocket.searchPockets')"
            :placeholder="t(isGoal ? 'goal.searchGoals' : 'pocket.searchPockets')"
          />
          <button
            v-if="search"
            type="button"
            :aria-label="t('book.clearSearch')"
            @click="search = ''"
          >
            <X :size="18" />
          </button>
        </div>
        <div class="accounts-list" :key="activeTab">
          <template v-if="isGoal">
            <GoalCard
              v-for="g in visibleGoals"
              :key="g.id"
              :goal="g"
              :current-balance="g.currentBalance"
              :hide-balance="masked"
              :disabled="g.disabled"
              @disabled-click="showGoalDisabledSheet = true"
            />
          </template>
          <template v-else>
            <PocketCard
              v-for="p in visiblePockets"
              :key="p.id"
              :pocket="p"
              :balance="p.balance"
              :hide-balance="masked"
              :disabled="p.disabled"
              @disabled-click="showPocketDisabledSheet = true"
            />
          </template>
          <p
            v-if="search && !(isGoal ? visibleGoals : visiblePockets).length"
            role="status"
            class="py-8 text-center text-sm text-[var(--muted)]"
          >
            {{ t('book.noResults') }}
          </p>
          <div v-else-if="!items.length" class="empty-funds">
            <component
              :is="isGoal ? Target : Wallet"
              :size="38"
              class="mx-auto mb-3 text-[var(--coffee)]"
            />
            <h3>{{ t(isGoal ? 'goal.noGoalsYet' : 'pocket.noPocketsYet') }}</h3>
            <p>{{ t(isGoal ? 'funds.startGoal' : 'pocket.noPocketsYetDesc') }}</p>
            <BaseButton variant="secondary" @click="handleCreateClick"
              ><Plus :size="18" />{{
                t(isGoal ? 'goal.createGoal' : 'pocket.createPocket')
              }}</BaseButton
            >
          </div>
        </div>
      </section>
    </div>
    <MoveMoneyModal
      v-if="source"
      :is-open="showMove"
      :pocket-id="source.id"
      :pocket-name="source.name"
      :available-balance="source.balance"
      allow-source
      :prefer-goals="isGoal"
      @close="showMove = false"
      @create="createDestination"
    />
    <AddTransactionModal :is-open="showEntry" @close="showEntry = false" />
    <CreatePocketModal
      :is-open="showCreateModal"
      @close="showCreateModal = false"
      @created="handleCreatePocket"
    />
    <CreateGoalModal
      :is-open="showCreateGoalModal"
      @close="showCreateGoalModal = false"
      @created="handleCreateGoal"
    />
    <PocketLimitUpgradeSheet
      :is-open="showPocketLimitUpgrade"
      @close="showPocketLimitUpgrade = false"
    />
    <GoalLimitUpgradeSheet :is-open="showGoalLimitUpgrade" @close="showGoalLimitUpgrade = false" />
    <PocketDisabledSheet
      :is-open="showPocketDisabledSheet"
      @close="showPocketDisabledSheet = false"
    />
    <GoalDisabledSheet :is-open="showGoalDisabledSheet" @close="showGoalDisabledSheet = false" />
  </div>
</template>

<style scoped>
.funds {
  max-width: 1040px;
}
.funds h1 {
  font-size: clamp(24px, 6vw, 32px);
  font-weight: 760;
  letter-spacing: -0.05em;
}
.funds-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: 18px;
  margin-top: 18px;
}
.create-fund {
  gap: 6px;
  padding-inline: 16px;
}
.assets-summary {
  container-type: inline-size;
  padding: 14px clamp(16px, 4vw, 22px) 16px;
  background: linear-gradient(127deg, #f8e9d9, #ebccad);
  border-radius: 26px;
  color: #322117;
  isolation: isolate;
}
.assets-summary::before {
  mask-image: linear-gradient(245deg, #000, transparent 60%);
  opacity: 0.35;
}
.total-line,
.balance-toggle,
.pocket-tabs span,
.accounts-head,
.quick-move,
.fund-search,
.fund-search button {
  display: flex;
  align-items: center;
  gap: 7px;
}
.total-line h2 {
  font:
    600 14px Inter,
    sans-serif;
  letter-spacing: -0.02em;
}
.balance-toggle,
.fund-search button {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  justify-content: center;
}
.illustration {
  position: absolute;
  width: min(30cqi, 126px);
  top: 8px;
  right: 12px;
  pointer-events: none;
}
.money-figure {
  font-size: clamp(20px, 8.4cqi, 34px);
  min-height: 1.25em;
  margin-top: 1px;
  max-width: 75%;
  overflow-wrap: anywhere;
}
.money-figure.wide {
  font-size: clamp(16px, 5.9cqi, 26px);
  max-width: 100%;
  margin-top: 18px;
}
.assets-summary:has(.money-figure.wide) .illustration {
  width: min(23cqi, 88px);
  top: 5px;
}
.allocation {
  margin-top: 22px;
  height: 5px;
  background: #b0764b;
  border-radius: 10px;
  overflow: hidden;
}
.allocation i {
  display: block;
  height: 100%;
  background: #3a281d;
  transition: width 0.32s var(--ease-out);
}
.pocket-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-top: 16px;
}
.pocket-tabs.stack {
  grid-template-columns: 1fr;
}
.pocket-tabs button {
  background: #ffffff5e;
  min-width: 0;
  border-radius: 17px;
  padding: 12px clamp(8px, 3.6cqi, 16px);
  text-align: left;
  overflow-wrap: anywhere;
}
.pocket-tabs button[aria-pressed='true'] {
  background: #38271e;
  color: #fff9f2;
  box-shadow: 0 4px 10px #44301e20;
}
.pocket-tabs button[aria-pressed='true'] span {
  color: #edd6bf;
}
.pocket-tabs span {
  font-size: 13px;
  font-weight: 560;
}
.pocket-tabs strong {
  display: block;
  margin-top: 4px;
  font-size: clamp(14px, 4.8cqi, 19px);
  font-weight: 730;
  letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums;
}
.pocket-tabs.stack button {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 5px;
}
.pocket-tabs.stack strong {
  margin: 0;
}
.accounts-head {
  justify-content: space-between;
  flex-wrap: wrap;
  min-height: 44px;
  margin-bottom: 9px;
}
.accounts h2,
.accounts h3 {
  font-size: 18px;
  font-weight: 720;
  letter-spacing: -0.036em;
}
.quick-move {
  color: var(--coffee);
  font-size: 13px;
  font-weight: 650;
  min-height: 44px;
  padding: 0 4px;
}
.accounts-list,
.fund-search {
  padding: 0 16px;
  background: var(--paper);
  box-shadow: inset 0 0 0 1px var(--line);
  border-radius: 23px;
  min-width: 0;
}
.fund-search {
  border-radius: 18px;
  margin-bottom: 12px;
  color: var(--muted);
  padding-right: 6px;
}
.fund-search input {
  border: none;
  flex: 1;
  min-width: 0;
  height: 48px;
  background: transparent;
  padding: 0 4px;
  color: var(--ink);
}
.empty-funds {
  text-align: center;
  padding: 28px 0;
}
.empty-funds p {
  font-size: 14px;
  color: var(--muted);
  margin: 6px auto 18px;
  max-width: 32ch;
}
.dark .assets-summary {
  background: linear-gradient(120deg, #46362b, #30261f);
  color: #fff4e8;
}
.dark .pocket-tabs button {
  background: #ffffff0d;
}
.dark .pocket-tabs button[aria-pressed='true'] {
  background: var(--latte);
  color: #322117;
}
.dark .pocket-tabs button[aria-pressed='true'] span {
  color: #503526;
}
.dark .allocation {
  background: #a36a44;
}
.dark .allocation i {
  background: var(--latte);
}
@media (min-width: 840px) {
  .funds-layout {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.24fr);
    gap: 28px;
  }
  .assets-summary {
    position: sticky;
    top: 16px;
    padding-block: 20px;
  }
  .accounts-head {
    margin-top: -6px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .accounts-list {
    animation: fund-in 0.24s var(--ease-out);
  }
  @keyframes fund-in {
    from {
      opacity: 0.35;
      translate: 0 7px;
    }
  }
}
</style>
