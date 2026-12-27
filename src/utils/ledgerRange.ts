import type { Transaction, TransactionSummary } from '@/types/transaction'
import { localDate } from './localDate'

export type Period = 'today' | 'last7days' | 'last30days' | 'none'

export function forPeriod(list: Transaction[], period: Period, now = new Date()) {
  if (period === 'none') return list
  const first = new Date(now)
  first.setDate(first.getDate() - (period === 'last7days' ? 6 : period === 'last30days' ? 29 : 0))
  const start = localDate(first)
  const end = localDate(now)
  return list.filter((row) => {
    const date = row.date.slice(0, 10)
    return date >= start && date <= end
  })
}

export function cashflow(rows: Transaction[]): TransactionSummary {
  let totalIncome = 0,
    totalExpenses = 0,
    incomeCount = 0,
    expenseCount = 0
  for (const row of rows) {
    if (row.type === 'income') {
      totalIncome += row.amount
      incomeCount++
    } else if (row.type === 'expense') {
      totalExpenses += row.amount
      expenseCount++
    }
  }
  return {
    totalIncome,
    totalExpenses,
    balance: totalIncome - totalExpenses,
    incomeCount,
    expenseCount,
  }
}
