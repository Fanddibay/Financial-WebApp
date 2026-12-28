import { localDate, isBookDate } from '@/utils/localDate'
import { MAIN_POCKET_ID, getPocketById } from './pocketService'
import { keys, readList } from './storage'
import type { RecurringTransaction, RecurringFrequency } from '@/types/recurring'
import { changeLedger, newEntry, computePocketBalances } from '@/services/transactionService'

const STORAGE_KEY = 'financial_tracker_recurring'

function generateId(): string {
  return `recurring-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

function getRecurrings(): RecurringTransaction[] {
  return readList<RecurringTransaction>(STORAGE_KEY)
}

function saveRecurrings(items: RecurringTransaction[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}

function monthlyDate(start: string, year: number, month: number) {
  const last = new Date(year, month + 1, 0).getDate()
  return localDate(new Date(year, month, Math.min(Number(start.slice(8)), last)))
}

export function isDueToday(item: RecurringTransaction): boolean {
  return isScheduledOn(item, localDate())
}

export function isScheduledOn(item: RecurringTransaction, today: string): boolean {
  if (
    !item.is_active ||
    !isBookDate(item.start_date) ||
    item.start_date > today ||
    (item.last_generated_at && item.last_generated_at >= today)
  )
    return false
  if (item.frequency === 'monthly') {
    const now = new Date(today+'T12:00:00')
    return monthlyDate(item.start_date, now.getFullYear(), now.getMonth()) === today
  }
  const interval =
    item.frequency === 'weekly' ? 7 : item.frequency === 'daily' ? 1 : item.custom_interval_days
  const days = (Date.parse(today) - Date.parse(item.start_date)) / 86400000
  return !!interval && interval > 0 && days % interval === 0
}

export function getNextScheduledDate(item: RecurringTransaction): string {
  const today = localDate()
  if (today < item.start_date) return item.start_date
  if (isDueToday(item)) return today
  const base = new Date(today + 'T12:00:00')
  if (item.frequency === 'monthly') {
    const thisMonth = monthlyDate(item.start_date, base.getFullYear(), base.getMonth())
    return thisMonth > today
      ? thisMonth
      : monthlyDate(item.start_date, base.getFullYear(), base.getMonth() + 1)
  }
  const interval =
    item.frequency === 'weekly'
      ? 7
      : item.frequency === 'daily'
        ? 1
        : item.custom_interval_days || 1
  const days = (Date.parse(today) - Date.parse(item.start_date)) / 86400000
  base.setDate(base.getDate() + interval - (days % interval))
  return localDate(base)
}

function validateSchedule(item: RecurringTransaction) {
  if (
    !Number.isSafeInteger(item.amount) ||
    item.amount <= 0 ||
    !isBookDate(item.start_date) ||
    (item.frequency === 'custom' &&
      (!Number.isSafeInteger(item.custom_interval_days) ||
        Number(item.custom_interval_days) < 1)) ||
    (item.pocket_id !== MAIN_POCKET_ID && !getPocketById(item.pocket_id))
  ) {
    throw new Error('Periksa nominal, tanggal, interval dan kantong jadwal.')
  }
}

export const recurringService = {
  getAll(): RecurringTransaction[] {
    return getRecurrings()
  },

  getById(id: string): RecurringTransaction | null {
    return getRecurrings().find((r) => r.id === id) ?? null
  },

  create(data: {
    name: string
    amount: number
    type: 'income' | 'expense'
    pocket_id: string
    frequency: RecurringFrequency
    custom_interval_days?: number | null
    start_date: string
  }): RecurringTransaction {
    const now = new Date().toISOString()
    const item: RecurringTransaction = {
      id: generateId(),
      name: data.name.trim() || 'Catatan Rutin',
      amount: data.amount,
      type: data.type,
      pocket_id: data.pocket_id,
      frequency: data.frequency,
      custom_interval_days: data.frequency === 'custom' ? (data.custom_interval_days ?? 7) : null,
      start_date: data.start_date,
      last_generated_at: null,
      is_active: true,
      created_at: now,
    }
    const list = getRecurrings()
    validateSchedule(item)
    list.push(item)
    saveRecurrings(list)
    return item
  },

  update(
    id: string,
    updates: Partial<
      Pick<
        RecurringTransaction,
        | 'name'
        | 'amount'
        | 'type'
        | 'pocket_id'
        | 'frequency'
        | 'custom_interval_days'
        | 'start_date'
        | 'is_active'
      >
    >,
  ): RecurringTransaction {
    const list = getRecurrings()
    const idx = list.findIndex((r) => r.id === id)
    if (idx === -1) throw new Error('Recurring not found')
    const existing = list[idx]!
    const updated: RecurringTransaction = {
      ...existing,
      ...updates,
      custom_interval_days:
        (updates.frequency ?? existing.frequency) === 'custom'
          ? (updates.custom_interval_days ?? existing.custom_interval_days ?? 7)
          : null,
    }
    validateSchedule(updated)
    list[idx] = updated
    saveRecurrings(list)
    return updated
  },

  setLastGenerated(id: string, date: string): void {
    const list = getRecurrings()
    const idx = list.findIndex((r) => r.id === id)
    if (idx === -1) return
    list[idx]!.last_generated_at = date
    saveRecurrings(list)
  },

  delete(id: string): void {
    const list = getRecurrings().filter((r) => r.id !== id)
    saveRecurrings(list)
  },

  async processDueItems(onGenerated?: (name: string) => void) {
    const names: string[] = []
    const skipped: string[] = []
    if (getRecurrings().some(isDueToday)) {
      await changeLedger((rows, related) => {
        const items = getRecurrings()
        const today = localDate()
        const balances = computePocketBalances(rows)
        // Older clients used UTC for the book date, even after local midnight.
        const posted = new Set(
          rows
            .filter(
              (t) =>
                t.referenceType === 'recurring' &&
                (t.date.slice(0, 10) === today || localDate(new Date(t.createdAt)) === today),
            )
            .map((t) => t.referenceId),
        )
        // Same-day deposits can fund scheduled expenses, regardless of creation order.
        const due = items
          .filter(isDueToday)
          .sort((a, b) => Number(a.type === 'expense') - Number(b.type === 'expense'))
        for (const item of due) {
          if (!posted.has(item.id)) {
            if (item.pocket_id !== MAIN_POCKET_ID && !getPocketById(item.pocket_id)) {
              skipped.push(item.name)
              continue
            }
            const balance = balances[item.pocket_id] ?? 0
            if (item.type === 'expense' && item.amount > balance) {
              skipped.push(item.name)
              continue
            }
            const entry = newEntry({
              type: item.type,
              amount: item.amount,
              description: item.name,
              category: item.type === 'income' ? 'Gaji' : 'Lainnya',
              date: today,
              pocketId: item.pocket_id,
              referenceType: 'recurring',
              referenceId: item.id,
            })
            rows.push(entry)
            balances[item.pocket_id] =
              balance + (item.type === 'expense' ? -item.amount : item.amount)
            names.push(item.name)
            posted.add(item.id)
          }
          item.last_generated_at = today
        }
        related[keys.recurring] = JSON.stringify(items)
      })
    }
    names.forEach((name) => onGenerated?.(name))
    return { count: names.length, names, skipped }
  },
}
