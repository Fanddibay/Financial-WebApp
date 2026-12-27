import type { Transaction } from '@/types/transaction'
import { cashflow } from './ledgerRange'
import { localDate } from './localDate'

export type ReportPeriod = 'none' | 'last7days' | 'last30days' | 'month'
export type BookRange = { start: string; end: string }
const dayMs = 86400000

// Use the device's book date, then count calendar days independently of DST.
function daysFrom(date: string, days: number) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10)
}

export function reportRange(
  rows: Transaction[],
  period: ReportPeriod,
  month: string,
  today = localDate(),
): BookRange {
  if (period === 'month') {
    const start = month + '-01'
    const next = new Date(start)
    next.setUTCMonth(next.getUTCMonth() + 1)
    const end = daysFrom(next.toISOString().slice(0, 10), -1)
    return { start, end: end > today ? today : end }
  }
  if (period !== 'none')
    return { start: daysFrom(today, period === 'last7days' ? -6 : -29), end: today }
  let start = '',
    end = ''
  for (const row of rows) {
    const d = row.date.slice(0, 10)
    if (!start || d < start) start = d
    if (d > end) end = d
  }
  return { start: start || today, end: end || today }
}

export function inRange(rows: Transaction[], range: BookRange) {
  return rows.filter((row) => {
    const date = row.date.slice(0, 10)
    return (!range.start || date >= range.start) && (!range.end || date <= range.end)
  })
}

// Keep at most seven touch targets. Include empty days and keep both edges inclusive.
export function reportColumns(rows: Transaction[], range: BookRange) {
  const days = Math.round((Date.parse(range.end) - Date.parse(range.start)) / dayMs) + 1
  if (!Number.isFinite(days) || days < 1) return []
  const width = Math.ceil(days / 7)
  return Array.from({ length: Math.ceil(days / width) }, (_, i) => {
    const start = daysFrom(range.start, i * width)
    const end = daysFrom(range.start, Math.min(days - 1, (i + 1) * width - 1))
    return { start, end, ...cashflow(inRange(rows, { start, end })) }
  })
}

export function dateCaption(range: BookRange, locale: string) {
  const day = (value: string, year: boolean, month = true) =>
    new Date(value + 'T12:00:00').toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-GB', {
      day: 'numeric',
      month: month ? 'short' : undefined,
      year: year ? 'numeric' : undefined,
    })
  if (!range.start) return day(range.end, true)
  if (!range.end || range.start === range.end) return day(range.start, true)
  return (
    day(
      range.start,
      range.start.slice(0, 4) !== range.end.slice(0, 4),
      range.start.slice(0, 7) !== range.end.slice(0, 7),
    ) +
    '–' +
    day(range.end, true)
  )
}
