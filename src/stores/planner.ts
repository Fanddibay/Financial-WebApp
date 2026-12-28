import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { localDate } from '@/utils/localDate'
import { changePlans, readPlans, type Plan } from '@/services/planner'
import { useToastStore } from './toast'
import i18n from '@/i18n'

export const usePlannerStore = defineStore('planner', () => {
  const items = ref<Plan[]>([])
  const today = ref(localDate())
  const busy = ref(false)
  const unreadable = ref(false)
  const toast = useToastStore()
  const budgets = computed(() => items.value.filter((p) => p.kind === 'budget'))
  const debts = computed(() => items.value.filter((p) => p.kind === 'debt'))
  const month = computed(() => today.value.slice(0, 7))
  function refresh() {
    today.value = localDate()
    try {
      items.value = readPlans()
      unreadable.value = false
    } catch {
      if (!unreadable.value) toast.error(i18n.global.t('plan.unreadable'))
      unreadable.value = true
    }
  }
  async function save(original: Plan | null, next: Plan[], message = 'plan.saved') {
    if (busy.value || unreadable.value) return false
    busy.value = true
    try {
      items.value = await changePlans(original, next)
      toast.success(i18n.global.t(message))
      return true
    } catch (error) {
      refresh()
      toast.error(
        i18n.global.t(
          error instanceof Error && ['INVALID_PLANS', 'STALE_PLAN'].includes(error.message)
            ? 'plan.stale'
            : 'plan.failed',
        ),
      )
      return false
    } finally {
      busy.value = false
    }
  }
  refresh()
  return { items, today, month, debts, budgets, save, busy, refresh, unreadable }
})
