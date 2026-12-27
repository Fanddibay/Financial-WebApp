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

describe('minimarket receipt reconciliation', () => {
  // Synthetic values and products, with the same column noise as a low-res thermal print.
  const basket = [
    'PT INDOMARCO PRISMATAMA',
    'JL. MELATI NO. 123',
    '02.04.25-20: 26',
    'SABUN 400ML   1   26000   26,000',
    'VOUCHER : (6,000)',
    'ROTI SUSU     2   5,000   10,000',
    'VOUCHER : (1.000)',
    'TEH 250ML     1   9000    9,000',
    'TOTAL BELAMIA 3   38,000',
    'v2 399 TUNAT : 50,000',
    'KEMBALI : 12,000',
    'ANDA HEMAT : 7,000',
    'DPP: 32,900 PPN: 3,100',
    'HARGA JUAL : 36,000',
    'KUPON BARU UNTUK DISKON RP 5,000',
    'CALL CENTER 1500 800',
  ].join('\n')

  it('checks both the cash and the net prices without posting the savings a second time', () => {
    const result = parseReceiptTextDetailed(basket)
    expect(result).toMatchObject({
      merchant: 'Indomaret',
      date: '2025-04-02',
      gross: 45000,
      discount: 7000,
      source: 'printed',
      detectedAmount: 38000,
      confidenceLevel: 'high',
      checkedItems: true,
      checkedCash: true,
      conflict: false,
    })
    expect(result.billDiscount).toBeUndefined()
    expect(splitReceiptItems(result)).toEqual([
      { name: 'SABUN 400ML', qty: 1, unit_price: 20000 },
      { name: 'ROTI SUSU', qty: 2, unit_price: 4500 },
      { name: 'TEH 250ML', qty: 1, unit_price: 9000 },
    ])
    expect(parseReceiptText(basket)).toMatchObject([
      { amount: 20000 },
      { amount: 9000 },
      { amount: 9000 },
    ])
  })

  it.each([
    ['TOTAL BELANJA 3 138,000', 138000],
    ['T0TAL BELANJA : 1S1,9OO', 151900],
    ['TOTAL : Rp.38.000', 38000],
    ['GRAND TOTAL 1.234.567,00', 1234567],
    ['total bayar\nRp 38.000', 38000],
    ['TOTAL 5 ITEM 38,500', 38500],
    ['AMOUNT DUE IDR 38,000.00', 38000],
    ['Nominal Transfer Rp38.000', 38000],
    ['TOTAL HARGA 55.000\nTOTAL BELANJA 38.000', 38000],
    ['TOTAL 38.000 TUNAI 50.000 KEMBALI 12.000', 38000],
  ])('finds the last monetary column in %s', (text, expected) => {
    expect(parseReceiptTextDetailed(text)).toMatchObject({
      source: 'printed',
      detectedAmount: expected,
    })
  })

  it('does not treat a discount below the subtotal as a voucher for the last product', () => {
    const text = 'SUSU 12.000\nROTI 6.000\nSUB TOTAL 18.000\nDISKON (2.000)\nTOTAL 16.000'
    const result = parseReceiptTextDetailed(text)
    expect(result).toMatchObject({ detectedAmount: 16000, billDiscount: 2000, checkedItems: true })
    expect(splitReceiptItems(result)).toMatchObject([{ unit_price: 12000 }, { unit_price: 6000 }])
    expect(parseReceiptText(text)).toMatchObject({ amount: 16000 })
  })

  it('keeps fractional per-unit discounts at bill level rather than rounding a rupiah away', () => {
    const result = parseReceiptTextDetailed('JUS 3 7.000 21.000\nVOUCHER (1.000)\nTOTAL 20.000')
    expect(result.billDiscount).toBe(1000)
    expect(splitReceiptItems(result)).toMatchObject([{ qty: 3, unit_price: 7000 }])
  })

  it('does not subtract discounts already reflected in the price', () => {
    const result = parseReceiptTextDetailed(
      'KOPI 1 12,000 12,000\nVOUCHER (3,000)\nTOTAL 12,000\nANDA HEMAT 3,000',
    )
    expect(result.checkedItems).toBe(true)
    expect(result.discount).toBeUndefined()
    expect(result.detectedAmount).toBe(12000)
  })

  it('prefers the explicitly labelled final total, flagging conflicting items for review', () => {
    const text = 'ROTI 20,000\nTEH 8,000\nTOTAL BARANG 28,000\nTOTAL BELANJA 26,000'
    expect(parseReceiptTextDetailed(text)).toMatchObject({
      detectedAmount: 26000,
      conflict: true,
      checkedItems: false,
      confidenceLevel: 'low',
    })
    expect(parseReceiptText(text)).toMatchObject({ amount: 26000 })
  })

  it('keeps the printed amount but asks for review when the cash check fails', () => {
    expect(parseReceiptTextDetailed(basket.replace('12,000', '11,000'))).toMatchObject({
      detectedAmount: 38000,
      checkedItems: true,
      checkedCash: false,
      confidenceLevel: 'low',
      conflict: true,
    })
  })

  it.each([
    ['TOTAL ITEM 3\nTUNAI 50,000\nKEMBALI 12,000', 38000],
    ['BAYAR 50,000\nKEMBALIAN 12,000', 38000],
    ['CASH 24,000\nCHANGE 0', 24000],
  ])('marks cash minus change as an estimate for %s', (text, amount) => {
    expect(parseReceiptTextDetailed(text)).toMatchObject({
      source: 'change',
      detectedAmount: amount,
      confidenceLevel: 'low',
      checkedCash: false,
    })
  })

  it.each([
    '',
    'TUNAI 50.000',
    'TOTAL\nTUNAI 50.000',
    'TOTAL DISCOUNT 5,000\nTOTAL PPN 1,000',
    'KEMBALIAN 12.000\nANDA HEMAT 7.000\nHARGA JUAL 42.000\nKUPON 50.000',
    'TOTAL ITEM 200\nCALL CENTER 1500 800',
  ])('never uses unrelated numbers as a total for %s', (text) => {
    expect(parseReceiptTextDetailed(text)).toMatchObject({
      source: 'unknown',
      detectedAmount: 0,
      confidenceLevel: 'low',
    })
  })
})
