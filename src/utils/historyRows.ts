import type { Transaction, TransactionType } from '@/types/transaction'
import { forPeriod, type Period } from './ledgerRange'
import { inRange, type BookRange } from './reportRange'
import { localDate } from './localDate'

export type Direction = TransactionType | 'all' | 'flow'
export type HistoryFilter = BookRange & {
  period: Period | 'custom' | 'month'
  type: Direction
  category: string
  pocket: string
}

export function emptyFilter(): HistoryFilter {
  return { period: 'none', type: 'all', category: '', pocket: '', start: '', end: '' }
}
export function matchesDirection(tx: Transaction, type: Direction) {
  return type === 'all' || (type === 'flow' ? tx.type !== 'transfer' : tx.type === type)
}

// Keep both directions for the two total buttons. Apply matchesDirection to the list and export.
export function historyRows(
  rows: Transaction[],
  filter: HistoryFilter,
  search: string,
  showAmount: boolean,
  now = new Date(),
) {
  const { period, pocket, category } = filter
  const today = localDate(now)
  const list =
    period === 'custom'
      ? inRange(rows, filter)
      : period === 'month'
        ? inRange(rows, { start: today.slice(0, 7) + '-01', end: today })
        : forPeriod(rows, period, now)
  const q = search.trim().toLowerCase()
  const digits = showAmount && /^(?:rp[. ]*)?[\d., ]+$/.test(q) ? q.replace(/\D/g, '') : ''
  return list.filter((tx) => {
    if (category && category !== tx.category) return false
    if (pocket.startsWith('goal:')) {
      const goal = pocket.slice(5)
      if (tx.goalId !== goal && tx.transferToGoalId !== goal) return false
    } else if (pocket) {
      if (tx.goalOnly || (tx.type === 'income' && tx.goalId)) return false
      if (tx.pocketId !== pocket && tx.transferToPocketId !== pocket) return false
    }
    return (
      !q ||
      tx.description.toLowerCase().includes(q) ||
      tx.category.toLowerCase().includes(q) ||
      String(tx.amount) === digits
    )
  })
}

export function newestFirst(a: Transaction, b: Transaction) {
  return b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '')
}

// The visible page can end halfway through a day. Compute its full net amount
// before clipping the rendered rows, and ignore transfers in that calculation.
export function groupHistory(rows: Transaction[], limit: number) {
  const groups: { date: string; items: Transaction[]; net: number; count: number }[] = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    const date = row.date.slice(0, 10)
    let group = groups[groups.length - 1]
    if (!group || group.date !== date) {
      if (i >= limit) break
      group = { date, items: [], net: 0, count: 0 }
      groups.push(group)
    }
    if (i < limit) group.items.push(row)
    if (row.type === 'transfer') continue
    group.net += row.type === 'income' ? row.amount : -row.amount
    group.count++
  }
  return groups
}
