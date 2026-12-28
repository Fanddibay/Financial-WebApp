<script setup lang="ts">
import { computed } from 'vue'
import { ChartPie, HandCoins, CalendarDays, ChevronRight } from '@lucide/vue'
import { usePlanner } from '@/composables/usePlanner'
import { useTransactionStore } from '@/stores/transaction'
import { useRecurringStore } from '@/stores/recurring'
import { expenseTotals, remaining, calendarItems } from '@/services/planner'
const { planner, t, visible } = usePlanner()
const ledger = useTransactionStore()
const recurring = useRecurringStore()
const budget = computed(() => {
  const limits = planner.budgets.filter((b) => b.month === planner.month)
  const cap = limits.find((b) => b.category === '*')
  if (!cap || !visible.value)
    return limits.length ? t('plan.dueCount', { n: limits.length }) : t('plan.setLimit')
  const spent = expenseTotals(ledger.transactions, planner.month).get('*') ?? 0
  return spent > cap.amount
    ? t('plan.over')
    : t('plan.budgetStatus', { n: Math.round((100 * spent) / cap.amount) })
})
const debts = computed(() => planner.debts.filter((d) => remaining(d)))
const late = computed(() => debts.value.filter((d) => d.date < planner.today).length)
const count = computed(
  () =>
    calendarItems(
      planner.month,
      planner.today,
      ledger.transactions.filter((row) => row.referenceType === 'recurring'),
      planner.items,
      recurring.activeItems,
    ).filter((e) => !e.done).length,
)
const links = computed(() => [
  { path: '/budgets', title: t('plan.budget'), icon: ChartPie, detail: budget.value },
  {
    path: '/debts',
    title: t('plan.debts'),
    icon: HandCoins,
    detail: late.value
      ? late.value + ' ' + t('plan.late').toLowerCase()
      : t('plan.dueCount', { n: debts.value.length }),
  },
  {
    path: '/calendar',
    title: t('plan.calendar'),
    icon: CalendarDays,
    detail: t('plan.upNext', { n: count.value }),
  },
])
</script>
<template>
  <nav class="planner-links" :aria-label="t('plan.hub')">
    <router-link v-for="link in links" :key="link.path" :to="link.path">
      <span><component :is="link.icon" :size="20" /><ChevronRight :size="14" /></span>
      <strong>{{ link.title }}</strong>
      <small>{{ link.detail }}</small>
    </router-link>
  </nav>
</template>
<style scoped>
.planner-links {
  grid-area: planner;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  background: var(--paper);
  padding: 15px 0;
  border: 1px solid var(--line);
  border-radius: 22px;
}
a {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 2px clamp(10px, 3.6vw, 24px);
  gap: 3px;
  font-size: 14px;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}
a + a {
  border-left: 1px solid var(--line);
}
a span {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  color: var(--coffee);
  margin-bottom: 5px;
}
a span svg:last-child {
  color: var(--muted);
}
small {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.3;
  letter-spacing: -0.015em;
}
@media (min-width: 850px) {
  a {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    column-gap: 12px;
  }
  a span {
    grid-row: 1/3;
    gap: 6px;
    margin: 0;
    padding: 10px;
    border-radius: 14px;
    background: var(--subtle);
  }
  a span svg:last-child {
    display: none;
  }
}
@media (max-width: 360px) {
  a {
    font-size: 13px;
    padding-inline: 9px;
  }
}
</style>
