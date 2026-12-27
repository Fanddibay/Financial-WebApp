<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Check, ListChecks, Info, Pencil, Plus, Trash2 } from '@lucide/vue'
import { useTransactions } from '@/composables/useTransactions'
import { useAddTransactionFlow } from '@/composables/useAddTransactionFlow'
import { useEntrySave } from '@/composables/useEntrySave'
import { getActivePockets } from '@/composables/usePocketLimits'
import { scrollPageToTop } from '@/composables/usePageMotion'
import { useToastStore } from '@/stores/toast'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore } from '@/stores/goal'
import { useTokenStore } from '@/stores/token'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import {
  DESC_PREFIX_TRANSFER_FROM_DELETED,
  DESC_PREFIX_TRANSFER_REVERTED_DELETED,
} from '@/services/transactionService'
import { entriesForSave, pocketChange } from '@/utils/transactionEntry'
import { localDate } from '@/utils/localDate'
import { formatIDR } from '@/utils/currency'
import type { Transaction, TransactionFormData } from '@/types/transaction'
import TransactionForm from '@/components/transactions/TransactionForm.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import AlertModal from '@/components/ui/AlertModal.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toastStore = useToastStore()
const pocketStore = usePocketStore()
const goalStore = useGoalStore()
const tokenStore = useTokenStore()
const paymentModalStore = usePaymentModalStore()
const { successThenRedirect, dismissFeedback } = useAddTransactionFlow()
const { saving, duplicateDialog, saveEntries, saveError } = useEntrySave()
const {
  categories,
  transactions,
  pocketBalances,
  fetchTransactions,
  updateTransaction,
  getTransactionById,
} = useTransactions()
const isEdit = route.name === 'transaction-edit'
const query = route.query
const isFromTextInput = !isEdit && query.from === 'text-input'
const lockedPocketId = !isEdit && typeof query.pocketId === 'string' ? query.pocketId : undefined
const goalId = !isEdit && typeof query.goalId === 'string' ? query.goalId : undefined
const returnTo =
  typeof query.returnTo === 'string' &&
  /^\/(?!\/)/.test(query.returnTo) &&
  !/^\/transactions\/(?:new|[^/]+\/edit)/.test(query.returnTo)
    ? query.returnTo
    : goalId
      ? '/goals/' + goalId
      : lockedPocketId
        ? '/pockets/' + lockedPocketId
        : isEdit
          ? '/transactions'
          : '/'
const original = ref<Transaction>()
const form = ref<InstanceType<typeof TransactionForm>>()
const pending = ref<TransactionFormData[]>([])
const pendingList = ref<HTMLElement>()
function reviewList() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  pendingList.value?.focus({ preventScroll: true })
  pendingList.value?.scrollIntoView({ block: 'start', behavior: reduce ? 'instant' : 'smooth' })
}
const editing = ref<number | null>(null)
const deleting = ref<number | null>(null)
const committed = ref(false)
const busy = ref(false)
const ready = ref(false)
const loading = computed(() => busy.value || saving.value || committed.value)
const failure = ref('')
const showManualFormUpgradeModal = ref(false)
const manualFormRemaining = computed(() => tokenStore.getRemainingUsage('manualForm'))
const manualFormMax = tokenStore.MAX_MANUAL_FORM_BASIC

function blank(pocketId = lockedPocketId || MAIN_POCKET_ID): TransactionFormData {
  const income = goalId || pocketStore.getPocketById(pocketId)?.type === 'saving'
  return {
    type: income ? 'income' : 'expense',
    amount: 0,
    description: '',
    category: t(income ? 'transaction.categorySalary' : 'transaction.categoryFood'),
    date: localDate(),
    pocketId,
    goalId,
  }
}
const data = ref(blank())
const initial = ref('')
const hasContent = computed(() => data.value.amount !== 0 || !!data.value.description.trim())
const dirty = computed(
  () =>
    ready.value &&
    !committed.value &&
    (pending.value.length > 0 ||
      (isEdit ? JSON.stringify(data.value) !== initial.value : hasContent.value)),
)
const pocketOptions = computed(() =>
  getActivePockets(pocketStore.pockets, tokenStore.isLicenseActive).map((p) => ({
    value: p.id,
    label: p.type === 'main' && p.name === 'Main Pocket' ? t('pocket.mainPocket') : p.name,
  })),
)
const items = computed(() => entriesForSave(pending.value, data.value, editing.value))
const net = computed(() =>
  items.value.reduce((sum, row) => sum + (row.type === 'income' ? row.amount : -row.amount), 0),
)
const balance = computed(() => pocketBalances.value[data.value.pocketId] ?? 0)
const projected = computed(() => {
  const id = data.value.pocketId
  const undo = original.value ? pocketChange(original.value, id) : 0
  return items.value.reduce((total, row) => total + pocketChange(row, id), balance.value - undo)
})
function updateDraft(next: TransactionFormData) {
  if (
    !isEdit &&
    !hasContent.value &&
    editing.value === null &&
    data.value.pocketId !== next.pocketId &&
    pocketStore.getPocketById(next.pocketId)?.type === 'saving'
  ) {
    next = { ...next, type: 'income', category: t('transaction.categorySalary') }
  }
  data.value = next
}

// Keep the history scan independent of individual keystrokes in the draft.
const recentType = computed(() => data.value.type)
const recentPocket = computed(() => data.value.pocketId)
const recent = computed(() => {
  if (isEdit || editing.value !== null) return []
  const type = recentType.value
  const pocketId = recentPocket.value
  const seen = new Set<string>()
  return transactions.value
    .filter(
      (row) =>
        row.type === type &&
        row.pocketId === pocketId &&
        row.goalId === goalId &&
        !row.referenceType &&
        !row.goalOnly &&
        row.amount > 0 &&
        row.description.trim() &&
        !row.description.startsWith(DESC_PREFIX_TRANSFER_FROM_DELETED) &&
        !row.description.startsWith(DESC_PREFIX_TRANSFER_REVERTED_DELETED),
    )
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .filter((row) => {
      const key = row.description.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 8)
})

onMounted(async () => {
  dismissFeedback()
  pocketStore.fetchPockets()
  goalStore.fetchGoals()
  await fetchTransactions()
  if (isEdit) {
    const row = getTransactionById(String(route.params.id))
    if (!row || row.type === 'transfer') {
      await router.replace('/transactions')
      return
    }
    original.value = row
    const { type, amount, description, category, date, pocketId, goalId } = row
    data.value = {
      type,
      amount,
      description,
      category,
      date,
      pocketId,
      goalId,
      referenceType: row.referenceType,
    }
  } else {
    data.value = blank()
    if (isFromTextInput) {
      // Keep money and descriptions out of URLs. Older links are already decoded by Vue Router.
      const pref = window.history.state?.prefill ?? query
      const income = goalId || pref.type === 'income'
      data.value = {
        ...data.value,
        type: income ? 'income' : 'expense',
        amount:
          Number.isSafeInteger(Number(pref.amount)) && Number(pref.amount) > 0
            ? Number(pref.amount)
            : 0,
        description: typeof pref.description === 'string' ? pref.description : '',
        category:
          typeof pref.category === 'string'
            ? pref.category
            : t(income ? 'transaction.categorySalary' : 'transaction.categoryFood'),
        date: typeof pref.date === 'string' ? pref.date : localDate(),
      }
      await router.replace({
        query: { pocketId: lockedPocketId, goalId, returnTo },
        state: { prefill: null },
      })
    }
  }
  initial.value = JSON.stringify(data.value)
  ready.value = true
})

function reset() {
  editing.value = null
  data.value = blank(data.value.pocketId)
  scrollPageToTop()
}
function queue() {
  if (isEdit || loading.value || !form.value?.validate()) return
  if (items.value.length > tokenStore.getRemainingUsage('manualForm')) {
    showManualFormUpgradeModal.value = true
    return
  }
  pending.value = items.value
  reset()
}
function editRow(index: number) {
  if (loading.value || editing.value === index) return
  if (hasContent.value || editing.value !== null) {
    failure.value = t('entry.queueFirst')
    return
  }
  editing.value = index
  data.value = { ...pending.value[index]! }
  scrollPageToTop()
}
function deleteRow() {
  const index = deleting.value
  if (index == null || loading.value) return
  pending.value.splice(index, 1)
  if (editing.value === index) reset()
  else if (editing.value !== null && editing.value > index) editing.value--
  deleting.value = null
}
function formatDate(date: string) {
  return new Date(date + 'T00:00:00').toLocaleDateString(
    locale.value === 'id' ? 'id-ID' : 'en-US',
    { day: 'numeric', month: 'short', year: 'numeric' },
  )
}

async function submit() {
  if (loading.value || !ready.value) return
  if (
    (!pending.value.length ||
      editing.value !== null ||
      hasContent.value ||
      form.value?.invalidAmount()) &&
    !form.value?.validate()
  )
    return
  const rows = items.value
  const row = rows[0]!
  if (!isEdit && rows.length > tokenStore.getRemainingUsage('manualForm')) {
    showManualFormUpgradeModal.value = true
    return
  }
  busy.value = true
  try {
    if (original.value) {
      await updateTransaction(original.value.id, row, original.value.updatedAt)
    } else {
      if (!(await saveEntries(rows))) return
      for (let i = 0; i < rows.length; i++) tokenStore.recordManualForm()
    }
    committed.value = true
  } catch (error) {
    failure.value = saveError(error)
    return
  } finally {
    busy.value = false
  }
  if (isEdit) {
    toastStore.success(t('transaction.updateSuccess'))
    await router.replace(returnTo)
  } else {
    const type = row.type === 'income' ? 'income' : 'expense'
    await successThenRedirect(
      returnTo,
      rows.length > 1
        ? { multi: true, count: rows.length }
        : row.goalId
          ? { goalId: row.goalId, amount: row.amount, type }
          : { pocketId: row.pocketId, amount: row.amount, type },
    )
  }
}

const leaving = ref(false)
let resolveLeave: ((leave: boolean) => void) | undefined
function answerLeave(leave: boolean) {
  resolveLeave?.(leave)
  resolveLeave = undefined
  leaving.value = false
}
onBeforeRouteLeave(() => {
  if (committed.value) return true
  if (loading.value || leaving.value) return false
  if (!dirty.value) return true
  leaving.value = true
  return new Promise<boolean>((resolve) => {
    resolveLeave = resolve
  })
})
function leaveForm() {
  if (loading.value || leaving.value) return
  if (window.history.state?.back) router.back()
  else router.replace(returnTo)
}
function beforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}
watch(dirty, (changed) => {
  if (changed) window.addEventListener('beforeunload', beforeUnload)
  else window.removeEventListener('beforeunload', beforeUnload)
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

function openUpgrade() {
  showManualFormUpgradeModal.value = false
  paymentModalStore.openPaymentModal()
}
</script>

<template>
  <div class="fp-page entry-page" :class="{ mobile: original?.referenceType !== 'split' }">
    <PageHeader
      :title="t(isEdit ? 'transaction.editTransactionTitle' : 'transaction.addTransactionTitle')"
      :subtitle="
        editing !== null
          ? t('entry.editRow', { number: editing + 1 })
          : isFromTextInput
            ? t('entry.copied')
            : undefined
      "
      show-back
      :on-back="leaveForm"
    >
      <template v-if="!isEdit && (!tokenStore.isLicenseActive || pending.length)" #right>
        <button
          v-if="pending.length"
          type="button"
          class="review-list"
          :aria-label="t('entry.viewList') + ' (' + pending.length + ')'"
          @click="reviewList"
        >
          <ListChecks :size="18" /> {{ pending.length }}
        </button>
        <button
          v-if="!tokenStore.isLicenseActive"
          type="button"
          class="quota"
          aria-haspopup="dialog"
          :title="t('transaction.manualFormUsageLabelTap')"
          @click="showManualFormUpgradeModal = true"
        >
          <Info :size="15" /><span class="sr-only">{{ t('transaction.manualFormUsageLabelTap') }} </span>
          {{
            t('transaction.manualFormUsageLabel', {
              remaining: manualFormRemaining,
              max: manualFormMax,
            })
          }}
        </button>
      </template>
    </PageHeader>

    <TransactionForm
      v-if="ready"
      :key="editing ?? pending.length"
      ref="form"
      :model-value="data"
      @update:model-value="updateDraft"
      :categories="categories"
      :loading="loading"
      :pocket-options="pocketOptions"
      :locked-pocket-id="lockedPocketId"
      :balance="balance"
      :projected="projected"
      :recent="recent"
      :split="original?.referenceType === 'split'"
      @submit="submit"
    >
      <template #actions>
        <div class="review-area">
          <section
            v-if="pending.length"
            ref="pendingList"
            tabindex="-1"
            class="pending card"
            :aria-label="t('entry.queued')"
          >
            <h2 class="flex items-center justify-between text-base font-bold">
              {{ t('entry.queued') }} ({{ pending.length }})
            </h2>
            <article v-for="(row, i) in pending" :key="i" :class="{ editing: editing === i }">
              <button
                type="button"
                class="row-edit"
                :disabled="loading"
                :aria-label="t('common.edit') + ' ' + row.description"
                @click="editRow(i)"
              >
                <span class="min-w-0 flex-1">
                  <strong class="block truncate">{{ row.description }}</strong>
                  <small class="block truncate"
                    >{{ row.category }} · {{ formatDate(row.date) }}</small
                  >
                </span>
                <span class="row-amount"
                  >{{ row.type === 'income' ? '+' : '−' }}{{ formatIDR(row.amount) }}</span
                >
                <Pencil :size="16" />
              </button>
              <button
                type="button"
                class="remove"
                :disabled="loading"
                :aria-label="t('common.delete') + ' ' + row.description"
                @click="deleting = i"
              >
                <Trash2 :size="17" />
              </button>
            </article>
            <div class="flex justify-between gap-3 pt-3 text-sm" aria-live="polite">
              {{ t('entry.net') }} ({{ items.length }})
              <strong class="break-all">{{ formatIDR(net) }}</strong>
            </div>
          </section>

          <div class="entry-actions">
            <BaseButton
              v-if="!isEdit"
              variant="secondary"
              type="button"
              :disabled="loading || !hasContent"
              @click="queue"
            >
              <Plus v-if="editing === null" :size="17" />
              {{ t(editing !== null ? 'entry.apply' : 'entry.queue') }}
            </BaseButton>
            <BaseButton
              v-else
              variant="secondary"
              type="button"
              :disabled="loading"
              @click="leaveForm"
              >{{ t('common.cancel') }}</BaseButton
            >
            <BaseButton type="submit" :loading="loading">
              <Check :size="18" />
              {{
                pending.length
                  ? t('entry.save', { count: items.length })
                  : t(isEdit ? 'transaction.update' : 'transaction.save')
              }}
            </BaseButton>
          </div>
        </div>
      </template>
    </TransactionForm>
  </div>

  <ConfirmModal v-bind="duplicateDialog" />
  <ConfirmModal
    :is-open="deleting !== null"
    :title="t('transaction.deleteTransaction')"
    :message="t('transaction.deleteTransactionConfirm')"
    :confirm-text="t('common.delete')"
    :cancel-text="t('common.cancel')"
    @confirm="deleteRow"
    @close="deleting = null"
  />
  <ConfirmModal
    :is-open="leaving"
    :title="t('transaction.cancelTransaction')"
    :message="t('transaction.cancelTransactionConfirm')"
    :confirm-text="t('entry.discard')"
    :cancel-text="t('transaction.continueEdit')"
    variant="warning"
    @confirm="answerLeave(true)"
    @close="answerLeave(false)"
  />
  <AlertModal
    :is-open="!!failure"
    :title="t('transaction.validationFailed')"
    :message="failure"
    variant="warning"
    @close="failure = ''"
  />

  <!-- Manual form limit: upgrade to premium -->
  <BottomSheet
    :is-open="showManualFormUpgradeModal"
    :title="t('transaction.manualFormBasicLimit')"
    maxHeight="60"
    @close="showManualFormUpgradeModal = false"
  >
    <div class="space-y-4">
      <div class="flex flex-col items-center justify-center py-0 text-center">
        <div class="mb-4 rounded-full bg-slate-100 p-3 dark:bg-slate-800">
          <font-awesome-icon :icon="['fas', 'crown']" class="h-6 w-6 text-slate-400" />
        </div>
        <h3 class="mb-2 text-lg font-bold text-slate-900 dark:text-slate-100">
          {{ t('transaction.manualFormBasicLimit') }}
        </h3>
        <p class="text-sm text-slate-600 dark:text-slate-400 max-w-xs mx-auto">
          {{
            t('transaction.manualFormBasicLimitDesc', {
              remaining: manualFormRemaining,
              max: manualFormMax,
            })
          }}
        </p>
      </div>
      <div class="pt-2">
        <BaseButton class="w-full justify-center" size="lg" @click="openUpgrade">
          <font-awesome-icon :icon="['fas', 'crown']" class="mr-2" />
          {{ t('transaction.manualFormActivateLicense') }}
        </BaseButton>
      </div>
    </div>
  </BottomSheet>
</template>

<style scoped>
:global(.app-shell[data-screen^='transaction-'] .nav-create) {
  display: none;
}
.entry-page :deep(.page-heading) {
  margin-bottom: 16px;
}
.entry-page :deep(.page-heading > div) {
  align-items: center;
}
.entry-page :deep(.page-heading h1) {
  font-size: clamp(18px, 5.5vw, 26px);
  line-height: 1.2;
}
.quota,
.entry-actions,
.pending article,
.row-edit,
.remove {
  display: flex;
  align-items: center;
  gap: 6px;
}
.quota {
  font-weight: 600;
  color: var(--coffee);
  font-size: 13px;
  min-height: 44px;
  padding-inline: 12px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 24px;
}
.review-list {
  display: none;
}
.entry-actions {
  position: sticky;
  bottom: 0;
  z-index: 2;
  padding: 12px 0 calc(10px + var(--safe-bottom));
  gap: 10px;
  background: #f8f7f5;
}
:global(.dark .entry-page .entry-actions) {
  background: #171614;
}
.entry-actions button {
  flex: 1;
  gap: 6px;
  padding-inline: 8px;
  min-height: 50px;
  font-size: 15px;
}
.entry-actions button:first-child {
  border: 1px solid var(--line);
  background: var(--paper);
  color: var(--ink);
}
.entry-actions button:last-child {
  flex-grow: 1.18;
}
.pending {
  margin-top: 14px;
  padding: 16px 18px;
}
.pending h2 {
  margin-bottom: 6px;
}
.pending article {
  border-bottom: 1px solid var(--line);
  gap: 0;
}
.pending .editing {
  color: var(--coffee);
  background: var(--subtle);
}
.row-edit {
  min-width: 0;
  flex: 1;
  font-size: 14px;
  text-align: left;
  gap: 10px;
  padding-block: 12px;
}
.row-edit small,
.row-edit svg {
  color: var(--muted);
}
.row-amount {
  max-width: 48%;
  overflow-wrap: anywhere;
  font-weight: 650;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.remove {
  width: 44px;
  height: 44px;
  margin-right: -8px;
  justify-content: center;
  color: var(--muted);
}
.remove:hover {
  color: #bb433a;
}
@media (max-width: 400px) {
  .entry-actions button {
    font-size: 13px;
    gap: 4px;
  }
  .entry-page :deep(.page-heading > div > div:last-child button) {
    padding-inline: 7px;
    font-size: 12px;
  }
}
@media (max-width: 355px) {
  .entry-actions button svg {
    display: none;
  }
  .entry-page .quota svg {
    display: none;
  }
}
:global([data-keyboard] .entry-page .entry-actions) {
  position: static;
  padding-bottom: 0;
}
.review-area {
  display: contents;
}
@media (max-width: 639px) {
  :global(.app-shell[data-screen^='transaction-'] .entry-page.mobile) {
    --room: calc(100dvh - var(--safe-top) - var(--safe-bottom));
    /* Distribute spare height without shrinking the 44px touch targets. */
    --air: clamp(0px, calc((var(--room) - 704px) / 16), 20px);
    --tint: color-mix(in srgb, var(--latte) 84%, var(--paper));
    width: 100%;
    max-width: none;
    min-height: 100%;
    padding: calc(4px + var(--safe-top) + var(--air)) 0 0;
    display: flex;
    flex-direction: column;
    background: linear-gradient(
      var(--tint),
      color-mix(in srgb, var(--paper) 44%, var(--tint)) 320px
    );
  }
  :global(.dark .app-shell[data-screen^='transaction-'] .entry-page.mobile) {
    --tint: #443327;
  }
  .mobile :deep(.page-heading) {
    margin: 0 var(--page-edge) calc(6px + var(--air));
  }
  .mobile :deep(.page-heading > div) {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 4px;
    text-align: center;
  }
  .mobile :deep(.page-heading h1) {
    font-size: clamp(16px, 4.6vw, 20px);
    letter-spacing: -0.035em;
  }
  .mobile :deep(.page-heading > div > button) {
    background: transparent;
    border: 0;
    margin-left: -8px;
    color: var(--ink);
  }
  .mobile :deep(.page-heading > div > div:last-child:not(.min-w-0)) {
    justify-self: end;
    max-width: none;
  }
  .mobile .page-heading .quota {
    padding-inline: 0;
    border: 0;
    background: transparent;
    color: var(--coffee);
    font-size: 12px;
    gap: 4px;
    justify-content: end;
  }
  .mobile :deep(.transaction-form) {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
  }
  /* Only stick within the draft list so that no keys are covered. */
  .mobile .review-area {
    display: flow-root;
    flex: 1 0 auto;
    background: var(--subtle);
  }
  .mobile .entry-actions {
    background: var(--subtle);
    padding-inline: var(--page-edge);
    padding-block: calc(6px + var(--air)) calc(8px + var(--air) + var(--safe-bottom));
    gap: 8px;
  }
  .mobile .entry-actions button:first-child {
    border-color: var(--line);
    background: transparent;
  }
  .mobile .entry-actions button:last-child {
    flex-grow: 1.35;
  }
  .mobile .pending {
    margin: 12px var(--page-edge);
    padding: 12px;
    scroll-margin-bottom: 128px;
  }
  .mobile .review-list + .quota {
    display: none;
  }
  .mobile .page-heading .review-list {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    min-width: 44px;
    padding-inline: 0;
    font-weight: 600;
    font-size: 13px;
    color: var(--coffee);
  }
}
@media (max-width: 639px) and (max-height: 700px) {
  .mobile .entry-actions {
    padding-block: 4px calc(6px + var(--safe-bottom));
  }
  .mobile .entry-actions button {
    min-height: 46px;
  }
}
</style>
