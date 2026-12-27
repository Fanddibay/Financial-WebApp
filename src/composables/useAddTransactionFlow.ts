import { nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useProfileStore } from '@/stores/profile'
import { useToastStore } from '@/stores/toast'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore } from '@/stores/goal'
import { useI18n } from 'vue-i18n'
import { formatIDR } from '@/utils/currency'

let lastFeedback: string | undefined

export type AddTransactionPayload =
  | { pocketId: string; amount: number; type: 'income' | 'expense' }
  | { goalId: string; amount: number; type: 'income' | 'expense' }
  | { multi: true; count: number }

/**
 * Shared logic for Add Transaction flow: success feedback + redirect to origin.
 * Use for manual form, scan receipt, and text-generated input.
 */
export function useAddTransactionFlow() {
  const router = useRouter()
  const toast = useToastStore()
  const profile = useProfileStore()
  function dismissFeedback() {
    if (lastFeedback) toast.removeToast(lastFeedback)
    lastFeedback = undefined
  }
  const pocketStore = usePocketStore()
  const goalStore = useGoalStore()
  const { t } = useI18n()

  async function successThenRedirect(origin: string, payload?: AddTransactionPayload) {
    dismissFeedback()
    if (payload && 'multi' in payload) {
      lastFeedback = toast.success(t('transaction.addedMulti', { count: payload.count }))
    } else if (payload && 'goalId' in payload) {
      const goal = goalStore.getGoalById(payload.goalId)
      const goalName = goal?.name ?? t('goal.title')
      const amount = profile.profile.showBalance ? formatIDR(payload.amount) : '••••••'
      const message = t('transaction.addedToGoal', { goal: goalName, amount })
      const action = {
        label: t('transaction.viewTransaction'),
        path: `/goals/${payload.goalId}`,
      }
      lastFeedback = toast.transactionAdded(message, payload.type, 5000, action)
    } else if (payload && 'pocketId' in payload) {
      const pocket = pocketStore.getPocketById(payload.pocketId)
      const pocketName = pocket?.name ?? t('pocket.title')
      const amount = profile.profile.showBalance ? formatIDR(payload.amount) : '••••••'
      const message = t('transaction.addedToPocket', { pocket: pocketName, amount })
      const action = {
        label: t('transaction.viewTransaction'),
        path: `/pockets/${payload.pocketId}`,
      }
      lastFeedback = toast.transactionAdded(message, payload.type, 5000, action)
    } else {
      lastFeedback = toast.success(t('transaction.addSuccess'))
    }
    await nextTick()
    if (router.currentRoute.value.name === 'transaction-new') await router.replace(origin)
    else if (router.currentRoute.value.fullPath !== origin) await router.push(origin)
  }

  return { successThenRedirect, dismissFeedback }
}
