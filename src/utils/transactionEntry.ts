import type { TransactionFormData } from '@/types/transaction'
import { isBookDate, localDate } from './localDate'

export function entryErrors(data: TransactionFormData) {
  const errors: Partial<Record<keyof TransactionFormData, string>> = {}
  if (
    !Number.isSafeInteger(data.amount) ||
    data.amount < 0 ||
    (!data.amount && data.referenceType !== 'split')
  )
    errors.amount = 'transaction.amountRequired'
  if (!data.description.trim()) errors.description = 'transaction.descriptionRequired'
  if (!data.category.trim()) errors.category = 'transaction.categoryRequired'
  if (!isBookDate(data.date)) errors.date = 'transaction.dateRequired'
  else if (data.date > localDate()) errors.date = 'transaction.dateFutureError'
  if (!data.pocketId) errors.pocketId = 'pocket.selectPocketToContinue'
  if (data.goalId && data.type !== 'income') errors.type = 'goal.onlyIncomeAllowed'
  return errors
}

/** Replacing a draft must keep its position and never count both versions. */
export function entriesForSave(
  pending: TransactionFormData[],
  current: TransactionFormData,
  editing: number | null,
) {
  const items = pending.slice()
  if (editing !== null) items[editing] = current
  else if (!items.length || current.amount !== 0 || current.description.trim()) items.push(current)
  return items.map((item) => ({ ...item, description: item.description.trim() }))
}

export function pocketChange(data: TransactionFormData, pocketId: string) {
  if (data.goalId || data.pocketId !== pocketId || data.type === 'transfer') return 0
  return data.type === 'income' ? data.amount : -data.amount
}

/** Pasted currency may contain grouping separators, but never guess a fractional rupiah. */
export function readRupiah(input: string): number | null {
  const raw = input.trim().replace(/^rp\.?\s*/i, '')
  const shorthand = raw.match(/^(\d+)(?:[.,](\d{1,3}))?\s*(k|rb|ribu|jt|juta)$/i)
  let amount: number
  if (shorthand) {
    const places = /^j/i.test(shorthand[3]!) ? 6 : 3
    amount = Number(shorthand[1] + (shorthand[2] ?? '').padEnd(places, '0'))
  } else {
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)(?:[,.]00)?$/.test(raw)) return null
    amount = Number(raw.replace(/[,.]00$/, '').replace(/[,.]/g, ''))
  }
  return Number.isSafeInteger(amount) ? amount : null
}
