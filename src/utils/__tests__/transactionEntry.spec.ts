import { describe, it, expect } from 'vitest'
import { entriesForSave, entryErrors, pocketChange, readRupiah } from '../transactionEntry'
import { parseTextInput } from '../textParser'
import { localDate } from '../localDate'

const draft = {
  type: 'expense',
  date: localDate(),
  amount: 10000,
  description: ' Kopi ',
  category: 'Coffee/Minuman',
  pocketId: 'main-pocket',
} as const

describe('transaction input', () => {
  it.each([
    ['20.000', 20000],
    ['Rp 20.000,00', 20000],
    ['Rp 20,000.00', 20000],
    ['25rb', 25000],
    ['1,5 jt', 1500000],
    ['1.25 juta', 1250000],
    ['1.2', null],
    ['-100', null],
    ['1e6', null],
    ['9007199254740992', null],
  ])('reads %s without losing precision', (input, expected) => {
    expect(readRupiah(input)).toBe(expected)
  })

  it.each([
    ['Bayar Rp 20.000 kemarin', 20000],
    ['Beli 2 kopi 25k', 25000],
    ['Ngopi Rp 25.000,00', 25000],
    ['Gaji masuk 1,5jt', 1500000],
    ['Beli keyboard 1 juta 520 ribu', 1520000],
    ['Beli dispenser 1juta520rb', 1520000],
    ['Beli camilan lima puluh ribu lima ratus', 50500],
    ['Beli bensin seratus lima puluh ribu', 150000],
    ['Beli roti dua belas ribu', 12000],
    ['Bayar makan siang 2 hari lalu 25rb', 25000],
    ['Bayar Rp 500', 500],
    ['Beli roti 25.000 2024-01-02', 25000],
    ['Beli 25 ribu 12/02/2024', 25000],
    ['Gaji Rp 5.000.000', 5000000],
    ['Bayar 50000 kemarin', 50000],
  ])('detects the amount from %s', (input, amount) => {
    expect(parseTextInput(input)).toMatchObject({ success: true, data: { amount } })
  })

  it('keeps quantities and percentages out of the total and refuses ambiguous prices', () => {
    expect(parseTextInput('Beli voucher 50% 25rb').data).toMatchObject({
      description: 'voucher 50%',
      amount: 25000,
    })
    expect(parseTextInput('Beli 2 kopi 50rb').data.description).toBe('2 kopi')
    expect(parseTextInput('Beli kopi 25rb dan makan 30rb').success).toBe(false)
    expect(parseTextInput('Beli kopi 25rb 90 hari lalu').data.amount).toBe(25000)
  })

  it('uses the calendar date without treating it as money', () => {
    expect(parseTextInput('Beli 12/12/2024').success).toBe(false)
    expect(parseTextInput('Beli roti 25rb 31/02/2024').success).toBe(false)
    expect(parseTextInput('Gaji 25jt besok').success).toBe(false)
    expect(parseTextInput('Ngopi 12,5rb 2024-01-02').data).toMatchObject({
      date: '2024-01-02',
      amount: 12500,
      description: 'Ngopi',
    })
  })

  it('includes an unfinished row for validation and replaces edited drafts exactly once', () => {
    const empty = { ...draft, amount: 0, description: '' }
    expect(entriesForSave([draft], empty, null)).toHaveLength(1)
    const both = entriesForSave([draft], { ...empty, amount: 10000 }, null)
    expect(both).toHaveLength(2)
    expect(entryErrors(both[1]!)).toHaveProperty('description')
    expect(entriesForSave([draft], { ...draft, amount: 200 }, 0)).toEqual([
      { ...draft, description: 'Kopi', amount: 200 },
    ])
    expect(entryErrors({ ...draft, date: '2025-02-29', amount: 2.5 })).toMatchObject({
      amount: 'transaction.amountRequired',
      date: 'transaction.dateRequired',
    })
  })

  it('keeps zero amounts exclusive to existing split bill records', () => {
    expect(entryErrors({ ...draft, amount: 0, referenceType: 'split' })).toEqual({})
    expect(entryErrors({ ...draft, amount: 0 })).toHaveProperty('amount')
  })

  it('excludes goal income and other pockets from projected cash', () => {
    expect(pocketChange(draft, 'main-pocket')).toBe(-10000)
    expect(pocketChange(draft, 'other')).toBe(0)
    expect(pocketChange({ ...draft, type: 'income', goalId: 'first' }, 'main-pocket')).toBe(0)
  })
})
