import { beforeEach, describe, it, expect } from 'vitest'
import {
  calendarItems,
  changePlans,
  daysInMonth,
  expenseTotals,
  readPlans,
  remaining,
  shiftMonth,
  validPlans,
  type Budget,
  type Debt,
  type Reminder,
} from '../planner'
import { keys } from '../storage'
import type { RecurringTransaction } from '@/types/recurring'
import type { Transaction } from '@/types/transaction'
const debt: Debt = {
  id: 'd',
  kind: 'debt',
  name: 'Ari',
  date: '2028-02-29',
  note: '',
  amount: 95000,
  direction: 'income',
  payments: [{ id: '1', date: '2028-02-01', amount: 30000 }],
}
const budget: Budget = {
  id: 'b',
  kind: 'budget',
  category: 'food',
  month: '2028-02',
  amount: 300000,
}
const event: Reminder = {
  id: 'e',
  kind: 'event',
  name: 'Sewa',
  direction: 'expense',
  date: '2028-02-01',
  amount: 500,
  done: false,
}
const recurring: RecurringTransaction = {
  id: 'r',
  frequency: 'monthly',
  start_date: '2028-01-31',
  amount: 3000,
  type: 'expense',
  name: 'Phone',
  pocket_id: 'main-pocket',
  is_active: true,
  custom_interval_days: null,
  last_generated_at: null,
  created_at: '2028-01-31',
}
const row: Transaction = {
  id: 'a',
  type: 'expense',
  category: 'Makanan',
  description: 'Makan',
  amount: 25000,
  date: '2028-02-01',
  createdAt: '2028-02-01T01:00:00Z',
  updatedAt: '2028-02-01T01:00:00Z',
  pocketId: 'main-pocket',
}
beforeEach(() => localStorage.clear())
describe('financial planner', () => {
  it('keeps category totals stable across languages and excludes transfers, income and other months', () => {
    const totals = expenseTotals(
      [
        row,
        { ...row, category: 'Food' },
        { ...row, type: 'transfer' },
        { ...row, type: 'income' },
        { ...row, date: '2028-01-31' },
        { ...row, category: 'Belanja' },
      ],
      '2028-02',
    )
    expect(totals.get('food')).toBe(50000)
    expect(totals.get('*')).toBe(75000)
  })
  it('prevents duplicate budgets and keeps existing data when edits are stale', async () => {
    await changePlans(null, [budget])
    await expect(changePlans(null, [{ ...budget, id: 'other' }])).rejects.toThrow()
    await changePlans(budget, [{ ...budget, amount: 500000 }])
    await expect(changePlans(budget, [])).rejects.toThrow('STALE_PLAN')
    expect(readPlans()[0]?.amount).toBe(500000)
  })
  it('refuses invalid amounts, duplicate payments and a malformed local list', async () => {
    expect(validPlans([{ ...budget, amount: Number.MAX_SAFE_INTEGER + 1 }])).toBe(false)
    expect(validPlans([{ ...debt, amount: 20000 }])).toBe(false)
    expect(validPlans([{ ...debt, payments: debt.payments.concat(debt.payments) }])).toBe(false)
    localStorage.setItem(keys.plans, 'broken')
    await expect(changePlans(null, [event])).rejects.toThrow()
    expect(localStorage.getItem(keys.plans)).toBe('broken')
  })
  it('shows only the unpaid principal on the due date, without booking cash', async () => {
    await changePlans(null, [debt, event, budget])
    const items = calendarItems('2028-02', '2028-02-01', [row], readPlans(), [])
    expect(remaining(debt)).toBe(65000)
    expect(items.map((e) => [e.kind, e.amount])).toEqual([
      ['event', 500],
      ['actual', 25000],
      ['debt', 65000],
    ])
    const settled = {
      ...debt,
      payments: [...debt.payments, { id: '2', date: debt.date, amount: 65000 }],
    }
    await changePlans(debt, [settled])
    expect(calendarItems('2028-02', '2028-02-01', [], readPlans(), []).map((e) => e.kind)).toEqual([
      'event',
    ])
    expect(localStorage.getItem(keys.transactions)).toBeNull()
  })
  it('clamps monthly bills to month end and handles leap years and year transitions', () => {
    expect(shiftMonth('2028-01', -1)).toBe('2027-12')
    expect(daysInMonth('2028-02')).toBe(29)
    for (const [m, expected] of [
      ['2028-02', '2028-02-29'],
      ['2028-03', '2028-03-31'],
      ['2029-02', '2029-02-28'],
    ] as const) {
      expect(calendarItems(m, '2028-01-31', [], [], [recurring]).map((e) => e.date)).toEqual([
        expected,
      ])
    }
  })
  it('excludes posted, paused and past routines and keeps custom intervals aligned', () => {
    const posted = {
      ...row,
      referenceType: 'recurring' as const,
      referenceId: 'r',
      date: '2028-02-29',
    }
    const items = calendarItems(
      '2028-02',
      '2028-02-28',
      [posted],
      [],
      [
        recurring,
        { ...recurring, id: 'off', is_active: false },
        { ...recurring, id: 'daily', frequency: 'daily', last_generated_at: '2028-02-28' },
      ],
    )
    expect(items.map((e) => e.id)).toEqual(['daily', 'a'])
    expect(
      calendarItems(
        '2028-02',
        '2028-02-20',
        [],
        [],
        [{ ...recurring, frequency: 'custom', custom_interval_days: 4 }],
      ).map((e) => e.date),
    ).toEqual(['2028-02-20', '2028-02-24', '2028-02-28'])
  })
})
