// Keep the printed line total distinct from the quantity and the price of one unit.
export interface ReceiptItem {
  name: string
  price: number
  quantity?: number
  /** Discount for this whole row, only when the receipt balances. */
  discount?: number
}

export function lineAmount(item: ReceiptItem) {
  return item.price * (item.quantity ?? 1) - (item.discount ?? 0)
}

export interface ReceiptAmounts {
  detectedAmount: number
  sourceKeyword?: string
  confidenceLevel: 'high' | 'medium' | 'low'
  source: 'printed' | 'change' | 'items' | 'subtotal' | 'payment' | 'unknown'
  items?: ReceiptItem[]
  gross?: number
  discount?: number
  billDiscount?: number
  cash?: number
  change?: number
  checkedItems: boolean
  checkedCash: boolean
  conflict: boolean
}

export function normalizeOcrText(text: string) {
  return (
    text
      .normalize('NFKC')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/[×✕]/g, 'x')
      .replace(/[−–]/g, '-')
      .replace(/\bT[O0]TA[L1I](?=\b|\d)/gi, 'TOTAL')
      .replace(/\bTOTAL(?=\d)/gi, 'TOTAL ')
      .replace(/\bT [O0] T A [L1I]\b/gi, 'TOTAL')
      // Only repair digit-like glyphs inside a number. Never join across lines or columns.
      .replace(/\b(Rp)?([\dOoIl|SB]+(?:[.,][\dOoIl|SB]+)*)\b/gi, (match, prefix, token) => {
        if (/^\d+[SB]$/.test(token) || !/\d/.test(token) || !/\d{2}|[.,]\d/.test(token))
          return match
        return (
          (prefix || '') +
          token.replace(/[oO]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8')
        )
      })
      .replace(/(\d)[ \t]*([,.])[ \t]*(?=\d)/g, '$1$2')
      .trim()
  )
}

// A space is not a thousands separator between a count and a formatted price.
// "3 151,900" is two columns. "Rp 151 900" is a single amount.
function rupiah(raw: string): number | undefined {
  const value = raw.replace(/\s/g, '').replace(/^[Rr][Pp]\.?/, '')
  if (!/^(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?$/.test(value)) return
  const decimals = value.match(/[.,](\d{1,2})$/)
  const integer = (decimals ? value.slice(0, decimals.index) : value).replace(/[.,]/g, '')
  const number = Math.round(Number(integer + '.' + (decimals?.[1] ?? '0')))
  return number <= 1_000_000_000 ? number : undefined
}

function lastAmount(text: string, min = 100) {
  const tail = text
    .trim()
    .replace(/^(?:rp\.?|idr|rupiah)\s*/i, '')
    .replace(/[*)\-:]+$/, '')
    .trim()
  const spaced = tail.match(/^(?:(?:rp\.?|idr|rupiah)\s*)?(\d{1,3}(?: \d{3})+(?:[.,]\d{2})?)$/i)
  const raw = spaced?.[1] ?? tail.match(/(?:^|[^\d.,])(\d+(?:[.,]\d+)*)[.,]?$/)?.[1]
  if (!raw) return
  const n = rupiah(raw)
  return n !== undefined && n >= min ? n : undefined
}

const totalLabels = [
  /\b(?:grand\s*total|total\s*(?:belan[jiy]a|belam[jiy]a|akhir|bayar|tagihan|pembayaran|keseluruhan|setelah\s*(?:diskon|disc)|netto|bersih)|jumlah\s*bayar|yang\s*harus\s*dibayar|amount\s*due|balance\s*due)\b/i,
  /\b(?:payment\s*amount|nominal\s*transfer|total\s*(?:transaksi|pesanan|pembelian|harga|amount|price)|invoice\s*total)\b/i,
  /\b(?:total|jumlah)\b/i,
]
const excludedTotals =
  /\b(?:sub\s*total|total\s*(?:sub|ppn|pajak|service|biaya|hemat|diskon|disc(?:ount)?|potongan|promo|voucher|poin|points?|cashback|tabungan|dpp|tunai|cash|kembali|sebelum)|harga\s*ju[ar]l|anda\w*\s*hemat|penghematan|kupon|poin|cashback|saldo|dpp|ppn|pph|pajak|tax|change|kembalian)\b|^(?:total|jumlah)\s+(?:items?|barang|produk|qty)\s*[:=-]?\s*\d+\s*$/i
const itemNoise =
  /^(?:pt\.?\s|j[1li]\.?\s|jalan\b|alamat|kel\.|kec\.|kota\b|kab\.|rt\b|rw\b|tel[pn]?|hp\b|npwp|no[. :]|nomor|kasir|cashier|tgl|tanggal|waktu|jam\b|date|invoice|receipt|faktur|struk|nota|id\b|merchant|ref\b|trx\b|member|counter|call\s*center|layanan|sms|wa\b|bank\b|indomaret|alfamart|terima kasih|kode\b|qty\b|nama barang|harga\b|ongkir|ongkos|biaya|admin\b|service|servis|promo\b|pembulatan|pembayaran|pembelian|rekening|kartu|debit|kredit|qris|cash\b|diskon|disc\b|potongan|voucher|kupon|hemat|subtotal|total\b|jumlah\b|bayar|tagihan|transfer|nominal|tuna[i1t]|kembal|payment|balance|amount\b)/i
const metadata =
  /\d[/:]\d{2}|\b\d{1,4}[-/]\d{1,2}[-/]\d{2,4}\b|\b\d{1,2}\.\d{1,2}\.\d{2,4}\b|\b(?:npwp|telp|kasir|call center|kode pos|kec\.|kab\.|kota\.?|no\.?\s*(?:struk|ref))\b/i
const cashLabel = /\b(?:tun[a4][i1lt]|tum[a4][i1lt]|cash|uang\s*(?:tunai|diterima))\b/i
const changeLabel = /\b(?:ke[mw]bal[i1lt](?:an)?|change)\b/i
const couponLabel = /^(?:total\s+)?(?:voucher|diskon|disc(?:ount)?|potongan|promo)\b/i
const savingLabel = /\b(?:anda\w*\s+hemat|total\s+(?:anda\s+)?hemat|penghematan)\b/i

function nonItem(s: string) {
  return itemNoise.test(s) || excludedTotals.test(s) || metadata.test(s) || !/[a-z]{2}/i.test(s)
}

function readItem(line: string, previous: string): ReceiptItem | undefined {
  if (itemNoise.test(line) || excludedTotals.test(line) || metadata.test(line)) return
  // Two columns can disagree on low-resolution scans. Use the extended price on
  // the right, then verify the sum against the printed total, never multiply it twice.
  const tail = line.match(/(?:^|\s|@|[xX](?=\d))(?:(?:rp\.?|idr)\s*)?(\d[\d.,]*)\s*[*#]?$/i)
  if (!tail || tail.index === undefined) return
  const amount = rupiah(tail[1]!)
  if (!amount || amount < 100 || amount > 500_000_000) return
  let prefix = line.slice(0, tail.index).trim()
  if (/^[xX]/.test(tail[0])) prefix += 'x'
  let price = amount
  let quantity = 1
  const unitColumn = prefix.match(/(?:^|\s|@|[xX](?=\d))(?:(?:rp\.?|idr)\s*)?(\d[\d.,]*)$/i)
  const unit = unitColumn && rupiah(unitColumn[1]!)
  if (unit && unit >= 100 && unitColumn?.index !== undefined) {
    const namePart = prefix.slice(0, unitColumn.index).trim()
    const qty = namePart.match(/(?:^|\s)(\d{1,2})\s*[x@]?$/i)
    if (qty || unit === amount || unit >= 1000) {
      prefix = qty ? namePart.slice(0, qty.index).trim() : namePart
      if (qty && Number(qty[1]) * unit === amount) {
        quantity = Number(qty[1])
        price = unit
      }
    }
  } else {
    const qty = prefix.match(/(?:^|\s)(\d{1,2})\s*[x@]$/i)
    if (qty) {
      quantity = Number(qty[1])
      prefix = prefix.slice(0, qty.index).trim()
    }
  }
  if (!prefix && previous && !/\d[\d,.]{2,}$/.test(previous) && !nonItem(previous))
    prefix = previous
  const leading = prefix.match(/^(\d{1,2})\s*x\s+(.+)$/i)
  if (leading && !unit) {
    quantity = Number(leading[1])
    prefix = leading[2]!
  }
  if (!quantity || !prefix || prefix.length > 120 || nonItem(prefix)) return
  return { name: prefix, price, quantity: quantity > 1 ? quantity : undefined }
}

interface TotalCandidate {
  value: number
  label: string
  priority: number
  index: number
}
function amountByLabel(line: string, next: string, label: RegExpMatchArray, min = 100) {
  const tail = line
    .slice((label.index ?? 0) + label[0].length)
    .replace(/\b(?:tunai|cash|kembali(?:an)?|change|bayar\s*tunai)\b.*$/i, '')
    .replace(/^[\s:=.-]+/, '')
  const inline = lastAmount(tail, min)
  if (inline !== undefined) return inline
  // Never take a number from the preceding product, or from a labelled payment below.
  if (/^(?:rp\.?|idr)?\s*$/i.test(tail) && /^(?:(?:Rp\.?|IDR)\s*)?[\d., ]+$/i.test(next)) {
    return lastAmount(next, min)
  }
}

export function readReceiptAmounts(text: string): ReceiptAmounts {
  const lines = text
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s && !/^[-=*_ .]+$/.test(s))
  const totals: TotalCandidate[] = []
  let cash: number | undefined, change: number | undefined, subtotal: number | undefined
  let payment: number | undefined,
    savings = 0,
    discountTotal = 0
  let end = lines.length
  for (const [i, line] of lines.entries()) {
    const next = lines[i + 1] ?? ''
    const sub = line.match(/\bsub\s*total\b/i)
    if (sub) {
      subtotal = amountByLabel(line, next, sub) ?? subtotal
      if (subtotal) end = Math.min(end, i)
      continue
    }
    if (savingLabel.test(line)) savings = lastAmount(line) ?? savings
    if (/^total\s+(?:diskon|disc(?:ount)?|potongan|voucher)\b/i.test(line))
      discountTotal = lastAmount(line) ?? discountTotal
    const tender = line.match(cashLabel)
    const back = line.match(changeLabel)
    if (tender) cash = amountByLabel(line, next, tender) ?? cash
    if (back) change = amountByLabel(line, next, back, 0) ?? change
    if ((tender && cash) || (back && change !== undefined)) end = Math.min(end, i)
    if (
      excludedTotals.test(line) ||
      metadata.test(line) ||
      /\b(?:qty|nama barang|harga satuan)\b/i.test(line)
    )
      continue
    if (
      /^(?:bayar|pembayaran|nominal|tagihan|qris|debit|payment|diterima)\b/i.test(line) &&
      !back &&
      !tender
    ) {
      payment = lastAmount(line) ?? payment
      if (payment) end = Math.min(end, i)
    }
    for (const [priority, pattern] of totalLabels.entries()) {
      const match = line.match(pattern)
      if (!match) continue
      const value = amountByLabel(line, next, match)
      if (value) {
        totals.push({ value, label: match[0].toLowerCase(), priority, index: i })
        end = Math.min(end, i)
      }
      break
    }
  }
  const items: ReceiptItem[] = []
  const vouchers = new Map<ReceiptItem, number>()
  let deductions = 0
  let previousItem: ReceiptItem | undefined
  for (const [i, line] of lines.entries()) {
    if (couponLabel.test(line) && !/^total/i.test(line)) {
      const discount = lastAmount(line, 1)
      if (discount && i <= (totals[0]?.index ?? end)) {
        deductions += discount
        if (
          previousItem &&
          /^(?:voucher|disc(?:ount)?|diskon|potongan)\b/i.test(line) &&
          /[-(]/.test(line)
        ) {
          vouchers.set(previousItem, (vouchers.get(previousItem) ?? 0) + discount)
        }
      }
      continue
    }
    if (i >= end) {
      previousItem = undefined
      continue
    }
    previousItem = readItem(line, lines[i - 1] ?? '')
    if (previousItem) items.push(previousItem)
  }

  const gross = items.reduce((n, item) => n + lineAmount(item), 0)
  // Some tills label the tender simply "Bayar" when printing change.
  if (change !== undefined && cash === undefined) cash = payment
  const cashNet =
    cash !== undefined && change !== undefined && cash > change ? cash - change : undefined
  const discounts = [deductions, discountTotal, savings].filter((d) => d > 0 && d < gross)
  const matchesItems = (value: number) => gross === value || discounts.includes(gross - value)
  // Prefer a labelled final amount, using independent arithmetic to break ties.
  const rank = (candidate: TotalCandidate) =>
    Number(candidate.value === cashNet) * 2 +
    Number(matchesItems(candidate.value)) -
    candidate.priority * 4
  totals.sort((a, b) => rank(b) - rank(a) || b.index - a.index)
  const best = totals[0]
  let source: ReceiptAmounts['source'] = 'unknown'
  let detectedAmount = 0
  if (best) {
    source = 'printed'
    detectedAmount = best.value
  } else if (cashNet) {
    source = 'change'
    detectedAmount = cashNet
  } else if (payment && !cash && change === undefined) {
    source = 'payment'
    detectedAmount = payment
  } else if (subtotal) {
    source = 'subtotal'
    detectedAmount = subtotal - (discountTotal || deductions || 0)
  } else if (gross) {
    source = 'items'
    detectedAmount = gross - (discountTotal || deductions || 0)
  }
  if (!Number.isSafeInteger(detectedAmount) || detectedAmount <= 0 || detectedAmount > 1e9) {
    source = 'unknown'
    detectedAmount = 0
  }
  // Savings printed in the footer repeat vouchers. Apply only a deduction
  // independently confirmed by the total, never subtract the footer twice.
  const discount =
    detectedAmount && discounts.includes(gross - detectedAmount) ? gross - detectedAmount : 0
  let billDiscount = discount
  const attributed = [...vouchers.values()].reduce((sum, d) => sum + d, 0)
  if (
    discount &&
    attributed === discount &&
    [...vouchers].every(([item, d]) => lineAmount(item) > d && d % (item.quantity ?? 1) === 0)
  ) {
    for (const [item, d] of vouchers) item.discount = d
    billDiscount = 0
  }
  const checkedItems = !!gross && matchesItems(detectedAmount) && source !== 'items'
  const checkedCash = !!cashNet && cashNet === detectedAmount && source !== 'change'
  const conflict =
    (cash !== undefined && change !== undefined && cashNet !== detectedAmount) ||
    (!!gross && !matchesItems(detectedAmount)) ||
    totals.some((t) => t.priority === best?.priority && t.value !== detectedAmount)
  const confidenceLevel =
    conflict || !best ? 'low' : checkedItems || checkedCash ? 'high' : 'medium'
  return {
    detectedAmount,
    source,
    confidenceLevel,
    sourceKeyword: best?.label,
    gross: gross || undefined,
    items: items.length ? items : undefined,
    discount: discount || undefined,
    billDiscount: billDiscount || undefined,
    cash,
    change,
    checkedItems,
    checkedCash,
    conflict,
  }
}
