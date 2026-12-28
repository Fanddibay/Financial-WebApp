import { commitStorage, keys, readList, withLedgerLock } from './storage'
import { categoryId } from '@/utils/categories'
import { isBookDate, localDate } from '@/utils/localDate'
import { isScheduledOn } from './recurringService'
import type { Transaction } from '@/types/transaction'
import type { RecurringTransaction } from '@/types/recurring'

export type Direction = 'expense' | 'income'
export type Budget = { id: string; kind: 'budget'; month: string; category: string; amount: number }
export type Payment = { id: string; date: string; amount: number }
type Dated = Payment & { name: string; direction: Direction }
export type Debt = Dated & { kind: 'debt'; note: string; payments: Payment[] }
export type Reminder = Dated & { kind: 'event'; done: boolean }
export type Plan = Budget | Debt | Reminder

export function shiftMonth(month: string, by: number) {
  const date = new Date(month + '-01T12:00:00')
  date.setMonth(date.getMonth() + by)
  return localDate(date).slice(0, 7)
}

export function daysInMonth(month: string) {
  const date = new Date(month + '-01T12:00:00')
  date.setMonth(date.getMonth() + 1, 0)
  return date.getDate()
}

export function remaining(debt: Debt) {
  return debt.payments.reduce((n, p) => n - p.amount, debt.amount)
}

function validAmount(n: number) {
  return Number.isSafeInteger(n) && n > 0
}
function text(s: string, max = 160) {
  return typeof s === 'string' && !!s.trim() && s.length <= max
}
function id(s: string) {
  return text(s) && !(s in Object.prototype)
}
export function validPlans(rows: Plan[]): boolean {
  if (!Array.isArray(rows)) return false
  const ids = new Set<string>()
  const limits = new Set<string>()
  return rows.every((row) => {
    if (!row || !id(row.id) || ids.has(row.id) || !validAmount(row.amount)) return false
    ids.add(row.id)
    if (row.kind === 'budget') {
      if (
        typeof row.month !== 'string' ||
        !isBookDate(row.month + '-01') ||
        !text(row.category, 256)
      )
        return false
      const key = row.month + '|' + row.category
      if (limits.has(key)) return false
      limits.add(key)
      return true
    }
    if (
      !isBookDate(row.date) ||
      !text(row.name, 80) ||
      !['income', 'expense'].includes(row.direction)
    )
      return false
    if (row.kind === 'event') return typeof row.done === 'boolean'
    if (
      row.kind !== 'debt' ||
      typeof row.note !== 'string' ||
      row.note.length > 240 ||
      !Array.isArray(row.payments)
    )
      return false
    const paid = new Set<string>()
    return (
      row.payments.every((p) => {
        if (!p || !id(p.id) || paid.has(p.id) || !validAmount(p.amount) || !isBookDate(p.date))
          return false
        paid.add(p.id)
        return true
      }) && remaining(row) >= 0
    )
  })
}

export function readPlans() {
  const rows = readList<Plan>(keys.plans)
  if (!validPlans(rows)) throw new Error('INVALID_PLANS')
  return rows
}

// Recheck the edited version inside the same lock used by backup imports.
export function changePlans(original: Plan | null, replacements: Plan[]) {
  return withLedgerLock(() => {
    const rows = readPlans()
    if (
      original &&
      JSON.stringify(rows.find((p) => p.id === original.id)) !== JSON.stringify(original)
    )
      throw new Error('STALE_PLAN')
    const next = [...rows.filter((p) => p.id !== original?.id), ...replacements]
    if (!validPlans(next)) throw new Error('INVALID_PLANS')
    commitStorage({ [keys.plans]: JSON.stringify(next) })
    return next
  })
}

export function budgetCategory(row: Transaction) {
  const name = row.categoryId || row.category
  return categoryId(name) || name.trim().toLowerCase()
}
export function expenseTotals(rows: Transaction[], month: string) {
  const spent = new Map<string, number>()
  for (const row of rows) {
    if (row.type !== 'expense' || row.goalOnly || row.date.slice(0, 7) !== month) continue
    const key = budgetCategory(row)
    spent.set('*', (spent.get('*') ?? 0) + row.amount)
    if (key && key !== '*') spent.set(key, (spent.get(key) ?? 0) + row.amount)
  }
  return spent
}

export type CalendarItem = {
  kind: 'actual' | 'routine' | 'event' | 'debt'
  id: string
  date: string
  name: string
  amount: number
  direction: Direction
  done: boolean
}

export function calendarItems(
  month: string,
  today: string,
  transactions: Transaction[],
  plans: Plan[],
  routines: RecurringTransaction[],
) {
  const result: CalendarItem[] = []
  const posted = new Set<string>()
  for (const row of transactions) {
    if (row.type === 'transfer' || row.goalOnly) continue
    const date = row.date.slice(0, 10)
    if (row.referenceType === 'recurring' && row.referenceId) {
      posted.add(row.referenceId + '|' + date)
      if (localDate(new Date(row.createdAt)) === today) posted.add(row.referenceId + '|' + today)
    }
    if (date.slice(0, 7) === month)
      result.push({
        kind: 'actual',
        id: row.id,
        date,
        name: row.description || row.category,
        direction: row.type,
        amount: row.amount,
        done: true,
      })
  }
  for (const p of plans) {
    if (p.kind === 'budget' || p.date.slice(0, 7) !== month) continue
    const amount = p.kind === 'debt' ? remaining(p) : p.amount
    if (amount > 0)
      result.push({
        kind: p.kind,
        id: p.id,
        name: p.name,
        date: p.date,
        direction: p.direction,
        amount,
        done: p.kind === 'event' && p.done,
      })
  }
  const days = daysInMonth(month)
  for (let day = 1; day <= days; day++) {
    const date = month + '-' + String(day).padStart(2, '0')
    if (date < today) continue
    for (const r of routines) {
      if (!posted.has(r.id + '|' + date) && isScheduledOn(r, date))
        result.push({
          kind: 'routine',
          id: r.id,
          name: r.name,
          date,
          direction: r.type,
          amount: r.amount,
          done: false,
        })
    }
  }
  return result.sort((a, b) => a.date.localeCompare(b.date) || Number(a.done) - Number(b.done))
}
