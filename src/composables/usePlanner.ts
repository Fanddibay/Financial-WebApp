import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useProfileStore } from '@/stores/profile'
import { usePlannerStore } from '@/stores/planner'
import { formatIDR } from '@/utils/currency'

export function usePlanner() {
  const { t, locale } = useI18n()
  const profile = useProfileStore()
  const planner = usePlannerStore()
  const visible = computed(() => profile.profile.showBalance)
  const language = computed(() => (locale.value === 'id' ? 'id-ID' : 'en-GB'))
  function money(n: number) {
    return visible.value ? formatIDR(n) : 'Rp ••••••'
  }
  function dateLabel(date: string, short = false) {
    return new Date(date + 'T12:00:00').toLocaleDateString(language.value, {
      day: 'numeric',
      month: short ? 'short' : 'long',
      year: short ? undefined : 'numeric',
    })
  }
  return { planner, profile, t, visible, money, dateLabel, language, locale }
}
