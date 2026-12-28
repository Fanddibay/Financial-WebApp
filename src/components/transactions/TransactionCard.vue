<script setup lang="ts">
import { computed, inject } from 'vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import { useRouter } from 'vue-router'
import type { Transaction } from '@/types/transaction'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { formatIDR } from '@/utils/currency'
import { categoryGlyph } from './categoryGlyph'
import { ArrowLeftRight, ChevronRight, Ellipsis } from '@lucide/vue'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore } from '@/stores/goal'
import { useI18n } from 'vue-i18n'
import {
  DESC_PREFIX_TRANSFER_FROM_DELETED,
  DESC_PREFIX_TRANSFER_REVERTED_DELETED,
} from '@/services/transactionService'

interface Props {
  transaction: Transaction
  /** When listing per-pocket, pass current pocket id to show transfer direction (from/to). */
  contextPocketId?: string
  /** When true (e.g. on pocket/goal detail), clicking a transfer card does not navigate to the other pocket/goal. */
  disableTransferNavigation?: boolean
  historyRow?: boolean
  hideActions?: boolean
  hideAmount?: boolean
  /** List style: no card border/background, full-width row with bottom border only */
  flat?: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  edit: [id: string]
  delete: [id: string]
}>()

const { t, locale } = useI18n()
const router = useRouter()
const pocketStore = usePocketStore()
const goalStore = useGoalStore()

const openMenuId = inject<{ value: string | null }>('transactionMenuOpenId', { value: null })
const setOpenMenuId = inject<(id: string | null) => void>('transactionMenuSetOpenId', () => { })

const isMenuOpen = computed(() => openMenuId.value === props.transaction.id)

function toggleMenu(e: Event) {
  e.stopPropagation()
  const next = openMenuId.value === props.transaction.id ? null : props.transaction.id
  setOpenMenuId(next)
}

const isTransfer = computed(() => props.transaction.type === 'transfer')

const formattedAmount = computed(() => props.hideAmount ? 'Rp ••••••' : formatIDR(props.transaction.amount))


const categoryIcon = computed(() => {
  const { category, type } = props.transaction
  if (type === 'transfer') return ArrowLeftRight
  return categoryGlyph(category,type)
})

function pocketNameFor(id: string) {
  const pocket = pocketStore.getPocketById(id)
  return pocket?.type === 'main' && pocket.name === 'Main Pocket' ? t('pocket.mainPocket') : pocket?.name ?? ''
}

const displayTitle = computed(() => {
  const desc = props.transaction.description
  if (desc.startsWith(DESC_PREFIX_TRANSFER_FROM_DELETED) || desc.startsWith(DESC_PREFIX_TRANSFER_REVERTED_DELETED)) {
    return ''
  }
  if (!isTransfer.value) return desc
  const pid = props.contextPocketId
  const fromId = props.transaction.pocketId
  const toId = props.transaction.transferToGoalId
    ? 'goal:' + props.transaction.transferToGoalId
    : props.transaction.transferToPocketId
  const fromName = props.transaction.goalId
    ? goalStore.getGoalById(props.transaction.goalId)?.name
    : pocketNameFor(fromId)
  const toName = props.transaction.transferToGoalId
    ? goalStore.getGoalById(props.transaction.transferToGoalId)?.name
    : toId && pocketNameFor(toId)
  if (pid && pid === toId && fromName) return t('nav.from', { name: fromName })
  return toName ? t('nav.to', { name: toName }) : desc
})

const isFromDeletedPocket = computed(() =>
  props.transaction.description.startsWith(DESC_PREFIX_TRANSFER_FROM_DELETED),
)
const isRevertedDeletedPocket = computed(() =>
  props.transaction.description.startsWith(DESC_PREFIX_TRANSFER_REVERTED_DELETED),
)

const displayTitleMain = computed(() => {
  const desc = props.transaction.description
  if (desc.startsWith(DESC_PREFIX_TRANSFER_FROM_DELETED)) {
    const name = desc.slice(DESC_PREFIX_TRANSFER_FROM_DELETED.length) || 'Pocket'
    return t('transaction.fromPocketDeleted', { name })
  }
  if (desc.startsWith(DESC_PREFIX_TRANSFER_REVERTED_DELETED)) {
    const name = desc.slice(DESC_PREFIX_TRANSFER_REVERTED_DELETED.length) || 'Pocket'
    return t('transaction.revertedDeletedPocket', { name })
  }
  return ''
})

const displayTitleLabel = computed(() => {
  if (isFromDeletedPocket.value || isRevertedDeletedPocket.value) {
    return t('transaction.deletedPocketLabel')
  }
  return ''
})

const pocketLabel = computed(() => {
  const tx = props.transaction
  if (tx.type === 'transfer') {
    if (tx.goalId && tx.transferToPocketId) {
      const goalName = goalStore.getGoalById(tx.goalId)?.name ?? ''
      const pocketName = pocketNameFor(tx.transferToPocketId)
      return goalName && pocketName ? `${goalName} → ${pocketName}` : ''
    }
    if (tx.transferToGoalId) {
      const fromName = pocketNameFor(tx.pocketId)
      const toName = goalStore.getGoalById(tx.transferToGoalId)?.name ?? ''
      return fromName && toName ? `${fromName} → ${toName}` : ''
    }
    const from = pocketNameFor(tx.pocketId)
    const to = tx.transferToPocketId ? pocketNameFor(tx.transferToPocketId) : ''
    return from && to ? `${from} → ${to}` : ''
  }
  if (tx.goalId) {
    const goal = goalStore.getGoalById(tx.goalId)
    return goal?.name ?? ''
  }
  return pocketNameFor(tx.pocketId)
})

const isInflow = computed(() => {
  if (!isTransfer.value) return props.transaction.type === 'income'
  if (props.contextPocketId?.startsWith('goal:')) {
    return props.transaction.transferToGoalId === props.contextPocketId.slice(5)
  }
  return !!props.contextPocketId && props.contextPocketId === props.transaction.transferToPocketId
})

const amountClass = computed(() => isInflow.value ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white')

const allowEdit = computed(
  () =>
    !isTransfer.value &&
    !isFromDeletedPocket.value &&
    !isRevertedDeletedPocket.value,
)

function handleEdit() {
  setOpenMenuId(null)
  emit('edit', props.transaction.id)
}

function handleDelete() {
  setOpenMenuId(null)
  emit('delete', props.transaction.id)
}

function handleCardClick(e: Event) {
  const target = e.target as HTMLElement
  if (target.closest('button') || target.closest('[role="menu"]') || isMenuOpen.value) return

  if (props.historyRow) {
    toggleMenu(e)
    return
  }
  openSource()
}
function openSource() {
  setOpenMenuId(null)
  const tx = props.transaction
  if (props.disableTransferNavigation && tx.type === 'transfer') return

  if (tx.goalId && tx.type === 'income') {
    router.push(`/goals/${tx.goalId}`)
  } else if (tx.transferToGoalId) {
    router.push(`/goals/${tx.transferToGoalId}`)
  } else if (tx.goalId && tx.transferToPocketId) {
    router.push(`/goals/${tx.goalId}`)
  } else if (tx.transferToPocketId) {
    router.push(`/pockets/${tx.transferToPocketId}`)
  } else if (tx.pocketId) {
    router.push(`/pockets/${tx.pocketId}`)
  }
}
</script>

<template>
  <div :data-type="transaction.type"
    :tabindex="historyRow || (disableTransferNavigation && isTransfer) ? undefined : 0"
    @keydown.enter.self="handleCardClick"
    :class="[
      { 'price-below': historyRow && !hideAmount && transaction.amount >= 1_000_000_000 },
      'tx-row relative flex cursor-pointer items-center justify-between gap-2 transition',
      flat
        ? 'border-b border-slate-200 last:border-0 py-3.5 dark:border-slate-700 hover:bg-slate-50/50 dark:hover:bg-slate-700/30'
        : 'rounded-2xl border border-slate-200 bg-white p-3.5 hover:shadow-sm dark:border-slate-700 dark:bg-slate-800',
    ]"
    @click="handleCardClick">
    <!-- Left: icon + details -->
    <div class="min-w-0 flex-1">
      <div class="flex items-start gap-3">
        <div class="tx-symbol flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
          <component :is="categoryIcon" :size="20" />
        </div>
        <div class="min-w-0 flex-1 space-y-1">
          <h3 class="truncate font-sans text-[15px] font-semibold leading-tight tracking-[-.02em] text-slate-900 dark:text-slate-100">
            <template v-if="displayTitleLabel">{{ displayTitleMain }}</template>
            <template v-else>{{ displayTitle || transaction.description || transaction.category }}</template>
          </h3>
          <span v-if="displayTitleLabel"
            class="text-xs font-normal text-slate-500 dark:text-slate-400">
            {{ displayTitleLabel }}
          </span>
          <span v-else-if="!isTransfer"
            class="flex items-center gap-1.5 text-xs font-normal text-slate-600 dark:text-slate-300">
            <span class="line-clamp-1 break-all">{{ transaction.category }}</span>
            <span
              v-if="transaction.referenceType === 'recurring'"
              class="rounded-full bg-brand/20 px-2 py-0.5 text-[10px] font-medium text-brand dark:bg-brand/30"
            >
              {{ t('mobile.routine') }}
            </span>
          </span>
          <span v-else
            class="inline-flex items-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
            Transfer
          </span>
        </div>
      </div>
    </div>
    <!-- Right: amount + pocket (stacked), dots vertical di samping -->
    <div class="tx-price flex max-w-[52%] items-center gap-1">
      <div class="flex min-w-0 flex-col items-end gap-0.5 text-right [overflow-wrap:anywhere]">
        <span :class="['text-sm font-semibold tabular-nums tracking-[-.025em]', amountClass]">
          {{ isTransfer && !contextPocketId ? '' : isInflow ? '+' : '−' }}{{ formattedAmount }}
        </span>
        <p v-if="pocketLabel && !(historyRow && contextPocketId)" class="text-xs leading-tight text-slate-500 dark:text-slate-400">
          {{ pocketLabel }}
        </p>
      </div>
      <div :class="{ hidden: hideActions }" class="relative shrink-0">
        <button v-if="!hideActions" type="button" aria-haspopup="dialog" :aria-expanded="isMenuOpen"
          class="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/80 hover:text-slate-700 dark:hover:bg-slate-600 dark:hover:text-slate-300"
          :aria-label="historyRow ? t('book.open', {name:displayTitleMain || displayTitle || transaction.category}) : t('transaction.actions')" @click="toggleMenu" >
          <Ellipsis v-if="historyRow" :size="18" />
          <font-awesome-icon v-else :icon="['fas', 'ellipsis-vertical']" class="h-4 w-4" />
        </button>
        <BottomSheet v-if="isMenuOpen" :is-open="isMenuOpen" :title="t('transaction.actions')" @close="setOpenMenuId(null)">
          <div class="engraved mb-3 rounded-2xl bg-[var(--subtle)] p-4 [overflow-wrap:anywhere]">
            <p class="text-sm text-[var(--muted)]">{{ new Date(transaction.date.slice(0,10) + 'T12:00:00').toLocaleDateString(locale, { dateStyle:'medium' }) }} · {{ transaction.category }}</p>
            <p class="money-figure my-2" :class="{ '!text-[17px]': historyRow && !hideAmount && transaction.amount >= 1_000_000_000_000 }">{{ isTransfer && !contextPocketId ? '' : isInflow ? '+' : '−' }}{{ formattedAmount }}</p>
            <p class="font-semibold">{{ displayTitle || transaction.description || transaction.category }}</p>
            <p class="text-sm">{{ pocketLabel }}</p>
          </div>
          <template v-if="historyRow">
            <RouterLink v-if="transaction.referenceType === 'split' && transaction.referenceId" class="source" :to="{ name:'split-history-detail', params:{id:transaction.referenceId} }">
              {{ t('book.openSplit') }}<ChevronRight :size="16"/>
            </RouterLink>
            <button v-if="pocketLabel && !disableTransferNavigation" class="source" type="button" @click="openSource">
              {{ t(transaction.goalId || transaction.transferToGoalId ? 'book.openGoal':'book.openPocket') }}<ChevronRight :size="16"/>
            </button>
          </template>
          <div class="flex flex-wrap gap-2">
            <button v-if="allowEdit" type="button"
              class="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--subtle)] px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50"
              @click="handleEdit">
              <font-awesome-icon :icon="['fas', 'edit']" class="h-4 w-4 text-slate-500" />
              {{ t('common.edit') }}
            </button>
            <button type="button"
              class="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--subtle)] px-3 py-2.5 text-left text-sm text-red-700 transition hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-900/20"
              @click="handleDelete">
              <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4" />
              {{ t('common.delete') }}
            </button>
          </div>
        </BottomSheet>
      </div>
    </div>
  </div>
</template>

<style scoped>
.source{display:flex;width:100%;min-height:48px;align-items:center;justify-content:space-between;color:var(--coffee);font-weight:620;font-size:14px;margin-bottom:8px;border-bottom:1px solid var(--line)}

.tx-symbol { color: var(--coffee); background: var(--subtle) }
[data-type="income"] .tx-symbol { color: #31765a; background: #e8f4ec }
[data-type="transfer"] .tx-symbol { color: #704b2b; background: #efdfcf }
.dark [data-type="income"] .tx-symbol { color: #a4dfbd; background: #213a2e }
@media (max-width: 480px) {
  .tx-row { gap: 5px }
  .tx-row h3 { font-size: 14px }
  .tx-symbol { width: 33px; height: 33px }
  .tx-symbol svg { width: 17px }
  .tx-row .gap-3 { gap: 8px }
  .tx-row .text-sm { font-size: 13px }
}
</style>
