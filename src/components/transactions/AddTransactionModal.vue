<script setup lang="ts">
import { SquarePen, ScanLine, Keyboard, ChevronRight } from '@lucide/vue'
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import { useEntrySave } from '@/composables/useEntrySave'
import { useProfileStore } from '@/stores/profile'
import BaseCard from '@/components/ui/BaseCard.vue'
import AlertModal from '@/components/ui/AlertModal.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import ReceiptScanner from '@/components/transactions/ReceiptScanner.vue'
import TextInputModal from '@/components/transactions/TextInputModal.vue'
import type { TransactionFormData } from '@/types/transaction'
import { useTransactions } from '@/composables/useTransactions'
import {
  useAddTransactionFlow,
  type AddTransactionPayload,
} from '@/composables/useAddTransactionFlow'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore } from '@/stores/goal'
import { useTransactionStore } from '@/stores/transaction'
import { useTokenStore } from '@/stores/token'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import { formatIDR } from '@/utils/currency'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

interface Props {
  isOpen: boolean
  /** When adding from a pocket detail, lock transactions to this pocket. */
  lockedPocketId?: string
  /** When adding from a goal detail, lock transactions to this goal. */
  lockedGoalId?: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  close: []
}>()

const route = useRoute()
const router = useRouter()
const pocketStore = usePocketStore()
const goalStore = useGoalStore()
const txStore = useTransactionStore()
const tokenStore = useTokenStore()
const profile = useProfileStore()
const { saving, duplicateDialog, saveEntries, saveError } = useEntrySave()
const { categories, fetchTransactions } = useTransactions()
const { successThenRedirect, dismissFeedback } = useAddTransactionFlow()
const { getActivePockets, getActiveGoals } = usePocketLimits()

const showScanner = ref(false)
const showTextInput = ref(false)
const step = ref<'select' | 'options'>('select')
const selectedPocketId = ref<string | null>(null)
const selectedGoalId = ref<string | null>(null)
const searchPocketQuery = ref('')
const searchGoalQuery = ref('')
const destinationTab = ref<'pocket' | 'goal'>('pocket')
const originRoute = ref('')

const failure = ref('')

const activePockets = computed(() =>
  getActivePockets(pocketStore.pockets, tokenStore.isLicenseActive),
)
const hasMultiplePockets = computed(() => activePockets.value.length > 1)
const singlePocketId = computed(() =>
  activePockets.value.length === 1 ? (activePockets.value[0]?.id ?? null) : null,
)

const showSelectStep = computed(
  () => hasMultiplePockets.value && !props.lockedPocketId && !props.lockedGoalId,
)

const effectivePocketId = computed(
  () =>
    props.lockedPocketId ||
    selectedPocketId.value ||
    singlePocketId.value ||
    MAIN_POCKET_ID,
)

const effectiveGoalId = computed(() => props.lockedGoalId || selectedGoalId.value || undefined)

const isGoalSelected = computed(() => !!selectedGoalId.value)

const isLockedInvestmentGoal = computed(() => {
  const id = effectiveGoalId.value
  return id ? goalStore.getGoalById(id)?.type === 'investment' : false
})

const pocketsWithBalances = computed(() => {
  const balances = txStore.pocketBalances
  return activePockets.value.map((p) => ({
    ...p,
    balance: balances[p.id] ?? 0,
  }))
})

const filteredPocketsForSelect = computed(() => {
  const q = searchPocketQuery.value.trim().toLowerCase()
  const list = pocketsWithBalances.value
  if (!q) return list
  return list.filter((p) => p.name.toLowerCase().includes(q))
})

const goalsWithBalances = computed(() => {
  const active = new Set(getActiveGoals(goalStore.goals, tokenStore.isLicenseActive).map(g => g.id))
  return goalStore.goalsWithBalances.filter(g => active.has(g.id))
})

const filteredGoalsForSelect = computed(() => {
  const q = searchGoalQuery.value.trim().toLowerCase()
  const list = goalsWithBalances.value
  if (!q) return list
  return list.filter((g) => g.name.toLowerCase().includes(q))
})

const sheetTitle = computed(() => {
  if (showSelectStep.value && step.value === 'select') {
    return destinationTab.value === 'pocket'
      ? t('transaction.selectPocketStepTitle')
      : t('goal.selectGoalStepTitle')
  }
  return t('transaction.addTransaction')
})

const sheetSubtitle = computed(() => {
  if (showSelectStep.value && step.value === 'select') {
    return destinationTab.value === 'pocket'
      ? t('transaction.selectPocketStepSubtitle')
      : t('goal.selectGoalStepSubtitle')
  }
  if (isGoalSelected.value) {
    return t('goal.addTransactionToGoalDesc')
  }
  const pocket = pocketStore.getPocketById(effectivePocketId.value)
  if (!pocket) return t('transaction.addTransactionDesc')
  return pocket.type === 'main' && pocket.name === 'Main Pocket' ? t('pocket.mainPocket') : pocket.name
})

const showOptionsView = computed(
  () => (showSelectStep.value && step.value === 'options') || !showSelectStep.value,
)
const showChangePocketLink = computed(() => showSelectStep.value && step.value === 'options')

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      failure.value = ''
      dismissFeedback()
      originRoute.value = route.fullPath
      pocketStore.fetchPockets()
      goalStore.fetchGoals()
      fetchTransactions()
      if (props.lockedGoalId) {
        // If locked to a goal, skip selection and go directly to options
        selectedGoalId.value = props.lockedGoalId
        step.value = 'options'
        destinationTab.value = 'goal'
      } else {
        step.value = showSelectStep.value ? 'select' : 'options'
        selectedPocketId.value = null
        selectedGoalId.value = null
        destinationTab.value = 'pocket'
      }
      searchPocketQuery.value = ''
      searchGoalQuery.value = ''
    } else {
      // Saat modal ditutup dari luar (mis. closeAllModalsTrigger / navigasi ke Profile), tutup juga child modals
      showScanner.value = false
      showTextInput.value = false
    }
  },
)

function selectPocket(id: string) {
  selectedPocketId.value = id
  selectedGoalId.value = null
  step.value = 'options'
}

function selectGoal(id: string) {
  selectedGoalId.value = id
  selectedPocketId.value = null
  step.value = 'options'
}

function handleAddByForm() {
  emit('close')
  const q: Record<string, string> = { returnTo: originRoute.value || '/' }
  if (isGoalSelected.value && effectiveGoalId.value) {
    q.goalId = effectiveGoalId.value
    // For goals, we still need a pocketId (can be main pocket)
    q.pocketId = effectivePocketId.value
  } else if (effectivePocketId.value) {
    q.pocketId = effectivePocketId.value
  }
  router.push({ path: '/transactions/new', query: q })
}

function handleAddByScan() {
  // Scan is disabled for Goals
  if (isGoalSelected.value) return
  showScanner.value = true
}

function handleAddByText() {
  showTextInput.value = true
}

async function handleScanComplete(data: TransactionFormData | TransactionFormData[]) {
  if (saving.value || !showScanner.value || effectiveGoalId.value) return
  const pocketId = effectivePocketId.value
  const entries = (Array.isArray(data) ? data : [data]).map(row => ({ ...row, pocketId }))
  try {
    if (!await saveEntries(entries)) return
    tokenStore.recordReceiptScan()
    showScanner.value = false
    emit('close')
    const row = entries[0]!
    const payload: AddTransactionPayload = entries.length > 1
      ? { multi: true, count: entries.length }
      : { pocketId, amount: row.amount, type: row.type === 'income' ? 'income' : 'expense' }
    await successThenRedirect(originRoute.value || '/', payload)
  } catch (error) {
    failure.value = saveError(error)
  }
}

function handleClose() {
  showScanner.value = false
  showTextInput.value = false
  step.value = 'select'
  selectedPocketId.value = null
  selectedGoalId.value = null
  destinationTab.value = 'pocket'
  emit('close')
}

function backToSelectPocket() {
  step.value = 'select'
  selectedPocketId.value = null
  selectedGoalId.value = null
}

function handleTextInputEdit() {
  showTextInput.value = false
  emit('close')
}

function handleTextInputSubmit(payload?: AddTransactionPayload) {
  showTextInput.value = false
  emit('close')
  successThenRedirect(originRoute.value || '/', payload)
}
</script>

<template>
  <!-- Always use BottomSheet (slide-up from bottom). Multi-pocket: select → options; single/locked: options only. -->
  <BottomSheet :is-open="isOpen" :title="sheetTitle" :subtitle="sheetSubtitle" @close="handleClose">
    <template v-if="showSelectStep && step === 'select'" #headerBottom>
      <!-- Tabs for Pocket/Goals -->
      <div class="mb-3 flex gap-2 border-b border-slate-200 dark:border-slate-700">
        <button
          type="button"
          :class="[
            'flex-1 py-2 text-sm font-medium transition-colors',
            destinationTab === 'pocket'
              ? 'border-b-2 border-brand text-brand'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300',
          ]"
          @click="destinationTab = 'pocket'"
        >
          💼 {{ t('goal.tabPocket') }}
        </button>
        <button
          type="button"
          :class="[
            'flex-1 py-2 text-sm font-medium transition-colors',
            destinationTab === 'goal'
              ? 'border-b-2 border-brand text-brand'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300',
          ]"
          @click="destinationTab = 'goal'"
        >
          🎯 {{ t('goal.tabGoal') }}
        </button>
      </div>
      <!-- Search bar -->
      <div class="relative">
        <font-awesome-icon :icon="['fas', 'search']"
          class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          v-if="destinationTab === 'pocket'"
          v-model="searchPocketQuery"
          type="text"
          :placeholder="t('pocket.searchPockets')"
          class="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        <input
          v-else
          v-model="searchGoalQuery"
          type="text"
          :placeholder="t('goal.searchGoals')"
          class="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>
    </template>
    <!-- Step 1: Select destination (Pocket or Goal) -->
    <div v-if="showSelectStep && step === 'select'" class="space-y-2">
      <!-- Pocket list -->
      <template v-if="destinationTab === 'pocket'">
      <button v-for="p in filteredPocketsForSelect" :key="p.id" type="button"
        class="flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
        @click="selectPocket(p.id)">
        <div
          class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl dark:bg-slate-700">
          {{ p.icon }}
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold text-slate-900 dark:text-slate-100">
            {{ p.type === 'main' && p.name === 'Main Pocket' ? t('pocket.mainPocket') : p.name }}
          </p>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            {{ profile.profile.showBalance ? formatIDR(p.balance) : '••••••' }}
          </p>
        </div>
        <span class="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
          {{ t(`pocket.type${p.type === 'main' ? 'Main' : p.type.charAt(0).toUpperCase() + p.type.slice(1)}`) }}
        </span>
        <font-awesome-icon :icon="['fas', 'chevron-right']" class="h-4 w-4 shrink-0 text-slate-400" />
      </button>
        <p v-if="filteredPocketsForSelect.length === 0"
          class="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {{ searchPocketQuery.trim() ? t('pocket.noSearchResults') : t('pocket.noPocketsYetDesc') }}
        </p>
      </template>
      <!-- Goal list -->
      <template v-else>
        <button
          v-for="g in filteredGoalsForSelect"
          :key="g.id"
          type="button"
          class="flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600 dark:hover:bg-slate-800/80"
          @click="selectGoal(g.id)"
        >
          <div
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl dark:bg-slate-700"
          >
            {{ g.icon }}
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold text-slate-900 dark:text-slate-100">
              {{ g.name }}
            </p>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              {{ profile.profile.showBalance ? formatIDR(g.currentBalance) + ' / ' + formatIDR(g.targetAmount) : '••••••' }}
            </p>
            <div v-if="profile.profile.showBalance" class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                class="h-full bg-brand transition-all"
                :style="{ width: `${Math.min(100, (g.currentBalance / g.targetAmount) * 100)}%` }"
              />
            </div>
          </div>
          <font-awesome-icon :icon="['fas', 'chevron-right']" class="h-4 w-4 shrink-0 text-slate-400" />
        </button>
        <p v-if="filteredGoalsForSelect.length === 0"
          class="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {{ searchGoalQuery.trim() ? t('goal.noSearchResults') : t('goal.noGoalsYetDesc') }}
        </p>
      </template>
    </div>

    <!-- Options: 3 transaction methods. "Ganti kantong/goal" only when multi-pocket/goal step 2. -->
    <div v-else-if="showOptionsView" class="space-y-2 py-1">
      <button v-if="showChangePocketLink" type="button"
        class="flex items-center gap-2 py-1 text-sm font-medium text-brand hover:underline dark:text-brand-light"
        @click="backToSelectPocket">
        <font-awesome-icon :icon="['fas', 'chevron-left']" class="h-4 w-4" />
        {{ isGoalSelected ? t('goal.changeGoal') : t('transaction.changePocket') }}
      </button>
      <!-- Info message for Goals -->
      <div v-if="isGoalSelected" class="rounded-lg bg-blue-50 px-4 py-3 dark:bg-blue-900/20">
        <p class="text-sm text-blue-900 dark:text-blue-200">
          {{ t('goal.addTransactionToGoalInfo') }}
        </p>
      </div>
      <div class="space-y-2">
        <BaseCard class="method first-method">
          <button type="button"
            class="flex w-full items-center gap-3 rounded-2xl p-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-700"
            @click="handleAddByForm">
            <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f5e8da] text-[#745439]">
              <SquarePen :size="20" />
            </div>
            <div class="min-w-0 flex-1">
              <h3 class="font-semibold text-slate-900 dark:text-slate-100">
                {{ t('transaction.addViaForm') }}
              </h3>
              <p class="mt-0.5 text-sm leading-snug text-slate-500 dark:text-slate-400">
                {{ t('entry.inputHint') }}
              </p>
            </div>
            <ChevronRight :size="20" />
          </button>
        </BaseCard>
        <!-- Scan and text-input disabled for Goals; text-input also disabled for Investment goals -->
        <BaseCard class="method" v-if="!effectiveGoalId">
          <button type="button"
            class="flex w-full items-center gap-3 rounded-2xl p-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-700"
            @click="handleAddByScan">
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f5e8da] text-[#745439]">
              <ScanLine :size="20" />
            </div>
            <div class="min-w-0 flex-1">
              <h3 class="font-semibold text-slate-900 dark:text-slate-100">
                {{ t('transaction.scanReceipt') }}
              </h3>
              <p class="mt-0.5 text-sm leading-snug text-slate-500 dark:text-slate-400">
                {{ t('entry.scanHint') }}
              </p>
            </div>
            <ChevronRight :size="20" />
          </button>
        </BaseCard>
        <BaseCard class="method" v-if="!isLockedInvestmentGoal">
          <button type="button"
            class="flex w-full items-center gap-3 rounded-2xl p-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-700"
            @click="handleAddByText">
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f5e8da] text-[#745439]">
              <Keyboard :size="20" />
            </div>
            <div class="min-w-0 flex-1">
              <h3 class="font-semibold text-slate-900 dark:text-slate-100">
                {{ t('transaction.textInput') }}
              </h3>
              <p class="mt-0.5 text-sm leading-snug text-slate-500 dark:text-slate-400">
                {{ t(isGoalSelected ? 'entry.exampleGoal' : 'entry.textHint') }}
              </p>
            </div>
            <ChevronRight :size="20" />
          </button>
        </BaseCard>
      </div>
    </div>

  </BottomSheet>

  <ReceiptScanner :is-open="showScanner" :saving="saving" :categories="categories" @close="showScanner = false"
    @navigate-away="handleClose" @scan-complete="handleScanComplete"
    @scan-complete-multiple="handleScanComplete" />
  <TextInputModal
    :is-open="showTextInput"
    :locked-pocket-id="effectivePocketId"
    :locked-goal-id="effectiveGoalId"
    :origin-route="originRoute"
    @close="showTextInput = false"
    @edit-navigate="handleTextInputEdit"
    @submit-complete="handleTextInputSubmit"
  />

  <ConfirmModal v-bind="duplicateDialog" />
  <AlertModal :is-open="!!failure" :title="t('transaction.saveFailed')" :message="failure"
    variant="warning" @close="failure = ''" />
</template>

<style scoped>
.method { border-radius: 17px; padding: 0; box-shadow: none }
.first-method { background: color-mix(in srgb, var(--latte) 38%, var(--paper)); border-color: transparent }
.first-method button > div:first-child { background: var(--ink); color: var(--paper) }
.method button:hover { background: color-mix(in srgb,var(--latte) 24%,var(--paper)) }
.method button > svg { color: var(--muted); transition: transform .2s var(--ease-out) }
.method button:hover > svg { transform: translateX(3px) }
.first-method p { color: var(--muted) }
:global(.dark .first-method) { background: #3b3027 }
.method h3 { letter-spacing: -.02em; font-weight: 700 }
.method p { font-size: 13px }
@media (max-height: 510px) and (orientation: landscape) {
  .method button { padding: 4px 12px }
  .method h3 { font-size: 14px }
  .method p { margin: 0; font-size: 12px }
  .method button > div:first-child { width: 36px; height: 36px }
}
</style>
