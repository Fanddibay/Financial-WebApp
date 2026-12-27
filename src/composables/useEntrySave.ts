import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TransactionFormData } from '@/types/transaction'
import { useTransactionStore } from '@/stores/transaction'
import { useProfileStore } from '@/stores/profile'
import { DuplicateEntryError } from '@/services/transactionService'
import { formatIDR } from '@/utils/currency'

/** A confirmation belongs to one immutable submission, never to a later form. */
export function useEntrySave() {
  const { t } = useI18n()
  const store = useTransactionStore()
  const profile = useProfileStore()
  const saving = ref(false)
  const duplicate = ref('')
  let resolve: ((yes: boolean) => void) | undefined
  function answer(yes: boolean) {
    resolve?.(yes)
    resolve = undefined
    duplicate.value = ''
  }
  onBeforeUnmount(() => answer(false))

  const duplicateDialog = computed(() => ({
    isOpen: !!duplicate.value,
    title: t('entry.duplicate'),
    message: duplicate.value,
    confirmText: t('entry.saveAgain'),
    cancelText: t('entry.review'),
    variant: 'warning' as const,
    onConfirm: () => answer(true),
    onClose: () => answer(false),
  }))

  async function saveEntries(items: TransactionFormData[]) {
    if (saving.value || !items.length) return false
    saving.value = true
    const rows = items.map((item) => ({ ...item, description: item.description.trim() }))
    try {
      try {
        await store.createBatch(rows, { checkDuplicates: true })
      } catch (e) {
        if (!(e instanceof DuplicateEntryError)) throw e
        duplicate.value = t('entry.duplicateHint', { name: e.entry.description })
        const confirmed = await new Promise<boolean>((done) => {
          resolve = done
        })
        if (!confirmed) return false
        await store.createBatch(rows, { checkDuplicates: false })
      }
      return true
    } finally {
      saving.value = false
    }
  }

  function saveError(error: unknown) {
    const err = error as Error & { currentBalance?: number; amount?: number }
    if (err.message === 'STALE_ENTRY') return t('entry.stale')
    if (err.message === 'INSUFFICIENT_GOAL_BALANCE') return t('entry.goalShort')
    if (err.message === 'INSUFFICIENT_POCKET_BALANCE') {
      if (!profile.profile.showBalance || err.currentBalance == null || err.amount == null)
        return t('entry.short')
      return t('pocket.insufficientBalanceMessage', {
        balance: formatIDR(err.currentBalance),
        amount: formatIDR(err.amount),
      })
    }
    return t('transaction.saveFailedDesc')
  }

  return { saving, duplicateDialog, saveEntries, saveError }
}
