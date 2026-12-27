import { describe, it, expect } from 'vitest'
import { activityReport, reportText } from '../chatActivity'
import { LocalFinancialAI } from '../financialAI'
import type { Transaction } from '@/types/transaction'

const now = new Date(2026, 0, 2, 14)
function entry(date: string, type: Transaction['type'], amount: number): Transaction {
  return { id: date, date, createdAt: date, updatedAt: date, type, amount, category: 'Kopi', description: '', pocketId: 'main' }
}
const rows = [
  entry('2025-12-31', 'expense', 12000),
  entry('2026-01-01', 'expense', 5000),
  entry('2026-01-02', 'income', 100000),
  entry('2026-01-02', 'transfer', 70000),
  entry('2026-01-03', 'expense', 2000),
]

describe('MinFan', () => {
  it('uses calendar dates and excludes both transfers and future transactions', () => {
    const report = activityReport('Pengeluaran terbesar bulan ini?', rows, 'id', now)!
    expect(report).toMatchObject({ income: 100000, spending: 5000, categories: [{ name: 'Kopi', amount: 5000 }] })
    expect(reportText(report, false)).toContain('Rp 95.000')
    expect(activityReport('What did I spend this week?', rows, 'en', now)?.spending).toBe(17000)
    expect(activityReport('Income today?', rows, 'en', now)?.spending).toBe(0)
  })

  it('does not silently substitute a previous month for an empty month', () => {
    const report = activityReport('This month’s spending', rows.slice(0, 1), 'en', now)!
    expect(reportText(report, true)).toContain('No income or expenses')
    expect(activityReport('Saldo kantong?', rows, 'id', now)).toBeUndefined()
  })

  it('prioritizes pocket balances and savings goals over generic keywords', async () => {
    const ai = new LocalFinancialAI(rows)
    expect(await ai.processMessage('Berapa saldo tiap kantong?')).toContain('belum punya kantong')
    expect(await ai.processMessage('How close am I to my savings goals?', 'en')).toContain('Savings goals')
  })
})
