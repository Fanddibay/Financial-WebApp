import { describe, expect, it } from 'vitest'
import type { Transaction, TransactionType } from '@/types/transaction'
import { cashflow, forPeriod } from '../ledgerRange'

function transaction(date: string, type: TransactionType = 'expense', amount = 100): Transaction {
  return {
    id: date,
    date,
    type,
    amount,
    createdAt: date,
    updatedAt: date,
    category: '',
    description: '',
    pocketId: 'main-pocket',
  }
}

describe('mobile ledger summaries', () => {
  const today = new Date(2026, 0, 2, 0, 15)
  const rows = [
    transaction('2025-12-03'),
    transaction('2025-12-04'),
    transaction('2025-12-26'),
    transaction('2025-12-27'),
    transaction('2026-01-02T12:20:00'),
    transaction('2026-01-03'),
  ]
  it('counts calendar days, including today and both boundaries, in local time', () => {
    expect(forPeriod(rows, 'today', today)).toEqual(rows.slice(4, 5))
    expect(forPeriod(rows, 'last7days', today)).toEqual(rows.slice(3, 5))
    expect(forPeriod(rows, 'last30days', today)).toEqual(rows.slice(1, 5))
    expect(forPeriod(rows, 'none', today)).toEqual(rows)
    expect(today.getDate()).toBe(2)
    expect(rows).toHaveLength(6)
  })
  it('ignores internal transfers for both totals and counts', () => {
    const movement = transaction('2026-01-01', 'transfer', 230000)
    const entries = [movement, transaction('2026-01-02', 'income', 1000), transaction('2026-01-02')]
    expect(cashflow(entries)).toEqual({
      totalIncome: 1000,
      totalExpenses: 100,
      incomeCount: 1,
      expenseCount: 1,
      balance: 900,
    })
    expect(cashflow([movement])).toEqual(cashflow([]))
  })
})
