import { describe, expect, it } from 'vitest'
import type { Transaction, TransactionType } from '@/types/transaction'
import {
  emptyFilter,
  groupHistory,
  historyRows,
  matchesDirection,
  newestFirst,
} from '../historyRows'
import { inRange, reportColumns, reportRange } from '../reportRange'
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

describe('report and history consistency', () => {
  it('ends calendar months on leap day or today, whichever comes first', () => {
    expect(reportRange([], 'month', '2024-02', '2024-03-01')).toEqual({
      start: '2024-02-01',
      end: '2024-02-29',
    })
    expect(reportRange([], 'month', '2026-12', '2026-12-07')).toEqual({
      start: '2026-12-01',
      end: '2026-12-07',
    })
  })

  it('counts both edges, skips transfers, and keeps the empty days of a seven-day chart', () => {
    const rows = [
      transaction('2025-12-26'),
      transaction('2025-12-27', 'income', 900),
      transaction('2026-01-01', 'transfer', 400),
      transaction('2026-01-02T09:00:00'),
      transaction('2026-01-03'),
    ]
    const range = reportRange(rows, 'last7days', '', '2026-01-02')
    const parts = reportColumns(rows, range)
    expect(parts.map((part) => part.balance)).toEqual([900, 0, 0, 0, 0, 0, -100])
    expect(parts[5]?.expenseCount).toBe(0)
    expect(inRange(rows, range).filter((t) => matchesDirection(t, 'flow'))).toEqual([
      rows[1],
      rows[3],
    ])
  })

  it('partitions a long period without gaps or counting any transaction twice', () => {
    const rows = Array.from({ length: 800 }, (_, i) =>
      transaction(new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), 'expense', i + 1),
    )
    for (const period of ['none', 'last30days', 'month'] as const) {
      const range = reportRange(rows, period, '2025-12', '2026-01-05')
      const parts = reportColumns(rows, range)
      expect(parts.length).toBeLessThanOrEqual(7)
      expect(parts.flatMap((part) => inRange(rows, part))).toEqual(inRange(rows, range))
      expect(parts.reduce((total, part) => total + part.balance, 0)).toBe(
        cashflow(inRange(rows, range)).balance,
      )
    }
  })

  it('matches nominal searches only while the amounts are visible', () => {
    const row = {
      ...transaction('2026-01-02', 'expense', 28000),
      description: 'Es kopi',
      category: 'Minuman',
    }
    const rows = [row, transaction('2026-01-03', 'expense', 280000)]
    for (const q of ['Rp 28.000', '28,000', '28000']) {
      expect(historyRows(rows, emptyFilter(), q, true)).toEqual([row])
      expect(historyRows(rows, emptyFilter(), q, false)).toEqual([])
    }
    for (const q of ['KOPI', 'minuman'])
      expect(historyRows(rows, emptyFilter(), q, false)).toEqual([row])
  })

  it('respects dates and both ends of a wallet transfer without duplicating goal income', () => {
    const transfer = { ...transaction('2026-01-02', 'transfer'), transferToPocketId: 'cash' }
    const goal = { ...transaction('2026-01-02', 'income'), goalId: 'g' }
    const deposit = { ...transaction('2026-01-02', 'transfer'), transferToGoalId: 'g' }
    const rows = [transfer, goal, deposit, transaction('2026-01-03')]
    const filter = {
      ...emptyFilter(),
      period: 'custom' as const,
      start: '2026-01-02',
      end: '2026-01-02',
    }
    const pocketRows = (pocket: string) => historyRows(rows, { ...filter, pocket }, '', true)
    expect(pocketRows('main-pocket')).toEqual([transfer, deposit])
    expect(pocketRows('cash')).toEqual([transfer])
    expect(pocketRows('goal:g')).toEqual([goal, deposit])
  })

  it('preserves daily net when the page ends halfway through the day', () => {
    const rows = [
      transaction('2026-01-01'),
      ...Array.from({ length: 55 }, () => transaction('2026-01-02')),
      transaction('2026-01-02', 'transfer', 60000),
      transaction('2026-01-02', 'income', 7000),
    ].sort(newestFirst)
    const first = groupHistory(rows, 50)
    expect(first).toHaveLength(1)
    expect(first[0]?.items).toHaveLength(50)
    expect(first[0]).toMatchObject({ net: 1500, count: 56 })
    expect(groupHistory(rows, 100).map((day) => day.net)).toEqual([1500, -100])
  })
})
