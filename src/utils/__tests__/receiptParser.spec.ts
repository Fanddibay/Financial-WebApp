import { describe, expect, it, vi } from 'vitest'
import { splitReceiptItems } from '@/services/receiptOcrService'
import { parseReceiptText, parseReceiptTextDetailed } from '@/utils/receiptParser'

describe('receiptParser smoke tests', () => {
  it('parses total amount and items from common receipt text', () => {
    const text = [
      'WARUNG MAKAN BU SARI',
      'Tanggal: 18/02/2026',
      'Nasi Goreng',
      '2 x 10.000',
      'Es Teh',
      '1 x 4.000',
      'Subtotal 24.000',
      'Total Bayar 24.000',
    ].join('\n')

    const detailed = parseReceiptTextDetailed(text)
    expect(detailed.detectedAmount).toBe(24000)
    expect(detailed.items && detailed.items.length).toBeGreaterThan(0)

    const result = parseReceiptText(text)
    const rows = Array.isArray(result) ? result : [result]
    expect(rows.length).toBeGreaterThan(0)
    const sum = rows.reduce((s, row) => s + (row.amount ?? 0), 0)
    expect(sum).toBeGreaterThan(0)
  })

  it('keeps future-dated receipt from producing future date output', () => {
    const text = ['TOKO ABC', 'Tanggal: 01/01/2099', 'Total 10.000'].join('\n')

    // A calendar date parsed as UTC would incorrectly fail before 07:00 WIB.
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date(2026, 11, 27, 4, 30))
      expect(parseReceiptTextDetailed(text).date).toBe('2026-12-27')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('receipt totals and individual items', () => {
  it.each(['24000', 'Rp24.000', '24,000.00', '24.000,00', '24000.00', 'IDR 24 000'])(
    'reads the entire amount from %s even next to cash and change',
    (total) => {
      const text = [
        'WARUNG MAKAN BU SARI',
        'Tanggal 18/02/2026',
        'NASI GORENG 2 x 10000',
        'ES TEH 1 x 4000',
        'TOTAL BAYAR ' + total,
        'TUNAI 25000',
        'KEMBALI 1000',
      ].join('\n')
      expect(parseReceiptTextDetailed(text).detectedAmount).toBe(24000)
      const parsed = parseReceiptText(text)
      expect(parsed).toMatchObject([{ amount: 20000 }, { amount: 4000 }])
    },
  )
  it('keeps the amount paid when a fee makes the item subtotal different', () => {
    const text = 'WARUNG MAKAN BU SARI\nNASI GORENG 2 x 10000\nES TEH 1 x 4000\nTOTAL BAYAR 25000'
    expect(parseReceiptText(text)).toMatchObject({ amount: 25000 })
  })
})

describe('split receipt review', () => {
  it.each(['2 x 10000', '2 x 10000 20000'])('counts each unit once for %s', (line) => {
    const text = ['KEDAI', 'NASI GORENG ' + line, 'ES TEH 1 x 4000', 'TOTAL BAYAR 24000'].join('\n')
    const rows = splitReceiptItems(parseReceiptTextDetailed(text))
    expect(rows).toMatchObject([
      { qty: 2, unit_price: 10000 },
      { qty: 1, unit_price: 4000 },
    ])
    expect(rows.reduce((sum, row) => sum + row.qty * row.unit_price, 0)).toBe(24000)
  })
})
