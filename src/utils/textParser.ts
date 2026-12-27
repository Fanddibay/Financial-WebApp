import { readRupiah } from './transactionEntry'
import { isBookDate, localDate } from '@/utils/localDate'
import type { TransactionFormData } from '@/types/transaction'

/**
 * Parse result with confidence indicators
 */
export interface TextParseResult {
  success: boolean
  data: Partial<TransactionFormData>
  confidence: {
    amount: 'high' | 'medium' | 'low' | 'none'
    type: 'high' | 'medium' | 'low' | 'none'
    category: 'high' | 'medium' | 'low' | 'none'
    date: 'high' | 'medium' | 'low' | 'none'
  }
  errors?: string[]
  warnings?: string[]
}

/**
 * Get today's date string in YYYY-MM-DD format
 */
function getTodayDateString(): string {
  const dateKey = localDate(new Date())
  return dateKey
}

/**
 * Get yesterday's date string in YYYY-MM-DD format
 */
function getYesterdayDateString(): string {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const dateKey = localDate(yesterday)
  return dateKey
}

const datesInText =
  /\b(?:\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})|\d+\s*hari\s*(?:yang\s*)?lalu)\b/gi
const words: Record<string, string> = {
  seribu: '1 ribu',
  seratus: '1 ratus',
  sejuta: '1 juta',
  sebelas: '11',
  sepuluh: '10',
  setengah: '0.5',
  satu: '1',
  dua: '2',
  tiga: '3',
  empat: '4',
  lima: '5',
  enam: '6',
  tujuh: '7',
  delapan: '8',
  sembilan: '9',
}
const units: Record<string, number> = {
  ribu: 1000,
  rb: 1000,
  k: 1000,
  rebu: 1000,
  juta: 1e6,
  jt: 1e6,
  m: 1e6,
  jut: 1e6,
  milyar: 1e9,
  miliar: 1e9,
  b: 1e9,
  ratus: 100,
  rts: 100,
  puluh: 10,
  plh: 10,
  belas: 1,
}
const wordPattern = new RegExp('\\b(' + Object.keys(words).join('|') + ')\\b', 'gi')
const unitPattern = Object.keys(units).join('|')
const amountToken = new RegExp(
  '(rp\\.?\\s*)?(\\d+(?:[.,]\\d+)*)(?:\\s*(' +
    unitPattern +
    ')(?![a-z]))?|\\b(' +
    unitPattern +
    ')\\b',
  'gi',
)

/** Only combine adjacent money tokens. Quantities, dates and words starting with k/m/b are not units. */
function parseAmount(text: string): {
  amount: number
  confidence: TextParseResult['confidence']['amount']
} {
  const source = text
    .toLowerCase()
    .replace(datesInText, ' ')
    .replace(wordPattern, (word) => words[word]!)
  const invalid = { amount: 0, confidence: 'none' } as const
  let amount = 0
  let group = 0
  let end = 0
  let hasUnit = false
  let explicit = false
  let best = 0
  let amountsFound = 0
  let confidence: TextParseResult['confidence']['amount'] = 'none'

  function finish() {
    const value = amount + group
    const rank = hasUnit || explicit ? 3 : value >= 1000 ? 2 : 1
    if (rank >= 2 && value > 0) amountsFound++
    if (rank > best || (rank === best && value > result)) {
      best = rank
      result = value
    }
    amount = group = 0
    hasUnit = explicit = false
  }

  let result = 0
  for (const match of source.matchAll(amountToken)) {
    const [, rp, raw, suffix, standalone] = match
    const unit = suffix || standalone
    const index = match.index!
    if (source.slice(end, index).trim() || (raw && group && !hasUnit)) finish()
    end = index + match[0].length
    if (source.charAt(end) === '%') continue
    if (standalone && !group && standalone.length === 1) continue
    const scale = unit ? units[unit]! : 1
    const number = raw
      ? suffix && /^\d+[.,]\d{1,3}$/.test(raw)
        ? Number(raw.replace(',', '.'))
        : readRupiah(raw)
      : 0
    if (number === null || (raw && source.slice(0, index).trimEnd().endsWith('-'))) return invalid
    explicit ||= !!rp || !!raw?.match(/[.,]/)
    hasUnit ||= !!unit
    if (scale >= 1000) {
      amount += Math.round((group + number || (standalone ? 1 : 0)) * scale)
      group = 0
    } else if (unit === 'belas') {
      group += 10 + number
    } else {
      group += (raw ? number : 1) * scale
    }
  }
  finish()
  if (amountsFound > 1 || !Number.isSafeInteger(result) || result <= 0 || result > 10000000000)
    return invalid
  if (best === 3) confidence = 'high'
  else if (best === 2) confidence = 'medium'
  else if (/(beli|bayar|gaji|transfer|tagihan|pembayaran|pengeluaran|pendapatan)/i.test(text)) {
    result *= 1000
    confidence = 'low'
  } else return invalid
  return { amount: result, confidence }
}

/**
 * Detect transaction type (expense or income)
 */
function detectTransactionType(text: string): {
  type: 'expense' | 'income'
  confidence: 'high' | 'medium' | 'low' | 'none'
} {
  const lowerText = text.toLowerCase()

  // Income keywords (high confidence)
  const incomeKeywordsHigh = [
    'gaji',
    'salary',
    'income',
    'pendapatan',
    'transfer masuk',
    'transfer dari',
    'dapat',
    'terima',
    'bonus',
    'tunjangan',
    'uang masuk',
    'freelance',
    'hadiah',
    'dividen',
    'return investasi',
  ]

  // Income keywords (medium confidence)
  const incomeKeywordsMedium = ['masuk', 'diterima', 'dapat uang', 'uang masuk']

  // Expense keywords (high confidence)
  const expenseKeywordsHigh = [
    'beli',
    'buy',
    'purchase',
    'bayar',
    'pay',
    'payment',
    'pembayaran',
    'belanja',
    'shopping',
    'expense',
    'pengeluaran',
    'tagihan',
    'bill',
    'bayar tagihan',
  ]

  // Expense keywords (medium confidence)
  const expenseKeywordsMedium = ['keluar', 'spend', 'habis', 'uang keluar', 'pengeluaran']

  // Check for income keywords
  for (const keyword of incomeKeywordsHigh) {
    if (lowerText.includes(keyword)) {
      return { type: 'income', confidence: 'high' }
    }
  }

  for (const keyword of incomeKeywordsMedium) {
    if (lowerText.includes(keyword)) {
      return { type: 'income', confidence: 'medium' }
    }
  }

  // Check for expense keywords
  for (const keyword of expenseKeywordsHigh) {
    if (lowerText.includes(keyword)) {
      return { type: 'expense', confidence: 'high' }
    }
  }

  for (const keyword of expenseKeywordsMedium) {
    if (lowerText.includes(keyword)) {
      return { type: 'expense', confidence: 'medium' }
    }
  }

  // Default to expense if no clear indicator (most transactions are expenses)
  return { type: 'expense', confidence: 'low' }
}

/**
 * Infer category from text
 */
function inferCategory(
  text: string,
  transactionType: 'expense' | 'income',
): { category: string; confidence: 'high' | 'medium' | 'low' | 'none' } {
  const lowerText = text.toLowerCase()

  if (transactionType === 'income') {
    const incomeCategories: Record<string, string[]> = {
      Gaji: ['gaji', 'salary', 'pendapatan tetap'],
      Freelance: ['freelance', 'project', 'proyek', 'kontrak'],
      Investasi: ['investasi', 'dividen', 'return', 'profit'],
      Hadiah: ['hadiah', 'gift', 'bonus', 'tunjangan'],
    }

    for (const [category, keywords] of Object.entries(incomeCategories)) {
      if (keywords.some((keyword) => lowerText.includes(keyword))) {
        return { category, confidence: 'high' }
      }
    }

    return { category: 'Gaji', confidence: 'low' } // Default for income
  } else {
    // Expense categories
    const expenseCategories: Record<string, string[]> = {
      Makanan: [
        'makan',
        'makanan',
        'food',
        'restaurant',
        'warung',
        'bakso',
        'nasi',
        'ayam',
        'sate',
        'mie',
        'bakmi',
        'soto',
        'gudeg',
        'rendang',
        'nasi goreng',
        'mie goreng',
      ],
      Transportasi: [
        'transport',
        'transportasi',
        'bensin',
        'gas',
        'fuel',
        'parkir',
        'parking',
        'tol',
        'toll',
        'grab',
        'gojek',
        'taxi',
        'ojek',
        'angkot',
      ],
      Belanja: [
        'belanja',
        'shopping',
        'toko',
        'store',
        'mall',
        'supermarket',
        'minimarket',
        'alfamart',
        'indomaret',
      ],
      Tagihan: [
        'tagihan',
        'bill',
        'listrik',
        'air',
        'internet',
        'wifi',
        'telepon',
        'phone',
        'pulsa',
        'paket data',
      ],
      'Coffee/Minuman': [
        'ngopi',
        'kopi',
        'coffee',
        'minuman',
        'beverage',
        'beverages',
        'starbucks',
        'kopi susu',
        'es kopi',
        'latte',
        'cappuccino',
        'americano',
        'teh',
        'tea',
        'jus',
        'juice',
        'smoothie',
        'boba',
        'bubble tea',
      ],
      Hiburan: [
        'hiburan',
        'entertainment',
        'nonton',
        'cinema',
        'bioskop',
        'game',
        'games',
        'netflix',
        'spotify',
      ],
      Kesehatan: [
        'kesehatan',
        'health',
        'obat',
        'medicine',
        'apotek',
        'pharmacy',
        'dokter',
        'doctor',
        'rumah sakit',
        'hospital',
        'klinik',
        'clinic',
      ],
      Lainnya: [], // Default fallback
    }

    for (const [category, keywords] of Object.entries(expenseCategories)) {
      if (category === 'Lainnya') continue
      if (keywords.some((keyword) => lowerText.includes(keyword))) {
        return { category, confidence: 'high' }
      }
    }

    return { category: 'Lainnya', confidence: 'low' } // Default for expense
  }
}

/**
 * Parse date from text
 * Handles: "hari ini", "kemarin", "yesterday", "today", etc.
 */
function parseDate(text: string): { date: string; confidence: 'high' | 'medium' | 'low' | 'none' } {
  const lowerText = text.toLowerCase()

  // Today keywords
  if (
    lowerText.includes('hari ini') ||
    lowerText.includes('today') ||
    lowerText.includes('sekarang')
  ) {
    return { date: getTodayDateString(), confidence: 'high' }
  }

  // Yesterday keywords
  if (lowerText.includes('kemarin') || lowerText.includes('yesterday')) {
    return { date: getYesterdayDateString(), confidence: 'high' }
  }

  // Relative days
  const daysAgoMatch = lowerText.match(/(\d+)\s*(hari|lusa)\s*(yang\s*)?lalu/i)
  if (daysAgoMatch && daysAgoMatch[1]) {
    const daysAgo = parseInt(daysAgoMatch[1], 10)
    if (!isNaN(daysAgo) && daysAgo >= 1 && daysAgo <= 36500) {
      const date = new Date()
      date.setDate(date.getDate() - daysAgo)
      const dateKey = localDate(date)
      return { date: dateKey, confidence: 'medium' }
    }
    return { date: '', confidence: 'none' }
  }

  if (/\b(besok|tomorrow|lusa)\b/.test(lowerText)) return { date: '', confidence: 'none' }
  const match = lowerText.match(/\b(\d{4}|\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{1,2})\b/)
  if (match) {
    const [, first, middle, last] = match
    const [day, year] = first!.length === 4 ? [last!, first!] : [first!, last!]
    const date = [
      year.length === 2 ? '20' + year : year,
      middle!.padStart(2, '0'),
      day.padStart(2, '0'),
    ].join('-')
    if (!isBookDate(date) || date > localDate()) return { date: '', confidence: 'none' }
    return { date, confidence: 'medium' }
  }

  // Default to today if no date found
  return { date: getTodayDateString(), confidence: 'low' }
}

function extractDescription(text: string, keepQuantities: boolean): string {
  const clean = text
    .replace(datesInText, ' ')
    .replace(wordPattern, (word) => words[word.toLowerCase()]!)
    .replace(amountToken, (token, currency, digits, unit, standalone, index, source) => {
      if (source.charAt(index + token.length) === '%') return token
      if (keepQuantities && !currency && !unit && !standalone && /^\d{1,2}$/.test(digits))
        return token
      return ' '
    })
    .replace(/\b(hari ini|kemarin|yesterday|today|sekarang)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  const description = clean
    .replace(/\b(beli|buy|bayar|pay|masuk|keluar)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return description || clean || 'Transaksi'
}

/**
 * Main parsing function
 * Parse natural language text to extract transaction data
 * @param text - The text to parse
 * @param forcedType - Optional: force transaction type (e.g., 'income' for goals)
 */
export function parseTextInput(text: string, forcedType?: 'income' | 'expense'): TextParseResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!text || text.trim().length === 0) {
    return {
      success: false,
      data: {},
      confidence: {
        amount: 'none',
        type: 'none',
        category: 'none',
        date: 'none',
      },
      errors: ['Teks tidak boleh kosong'],
    }
  }

  // Parse amount
  const amountResult = parseAmount(text)
  if (amountResult.confidence === 'none') {
    errors.push(
      'Tidak dapat mendeteksi jumlah transaksi. Pastikan teks mengandung jumlah seperti "20 ribu", "Rp 20.000", atau "5 juta".',
    )
  } else if (amountResult.confidence === 'low') {
    warnings.push(
      'Jumlah yang terdeteksi memiliki keyakinan rendah. Silakan periksa kembali sebelum menyimpan.',
    )
  }

  // Detect transaction type (or use forced type)
  const typeResult = forcedType
    ? { type: forcedType, confidence: 'high' as const }
    : detectTransactionType(text)

  if (!forcedType && typeResult.confidence === 'none') {
    warnings.push(
      'Tipe transaksi tidak terdeteksi dengan jelas. Default: Expense. Gunakan kata seperti "beli", "bayar" untuk expense atau "gaji", "masuk" untuk income.',
    )
  }

  // Infer category
  const categoryResult = inferCategory(text, typeResult.type)
  if (categoryResult.confidence === 'none') {
    warnings.push('Kategori tidak terdeteksi. Akan menggunakan kategori default.')
  } else if (categoryResult.confidence === 'low') {
    warnings.push(
      'Kategori yang terdeteksi memiliki keyakinan rendah. Disarankan untuk memverifikasi sebelum menyimpan.',
    )
  }

  // Parse date
  const dateResult = parseDate(text)
  if (dateResult.confidence === 'none') {
    errors.push('Gunakan tanggal yang valid, hari ini atau sebelumnya.')
  }

  // Extract description
  const description = extractDescription(text, amountResult.confidence !== 'low')
  if (!description || description.trim().length < 3) {
    warnings.push(
      'Deskripsi tidak dapat diekstrak dengan baik dari teks. Silakan periksa sebelum menyimpan.',
    )
  }

  const data: Partial<TransactionFormData> = {
    type: typeResult.type,
    amount: amountResult.amount,
    description: description || 'Transaksi',
    category: categoryResult.category || (typeResult.type === 'income' ? 'Gaji' : 'Lainnya'),
    date: dateResult.date,
  }

  // Determine overall success - require at least amount and type
  const success =
    !errors.length &&
    amountResult.confidence !== 'none' &&
    amountResult.amount > 0 &&
    typeResult.confidence !== 'none'

  return {
    success,
    data,
    confidence: {
      amount: amountResult.confidence,
      type: typeResult.confidence,
      category: categoryResult.confidence,
      date: dateResult.confidence,
    },
    errors: errors.length > 0 ? errors : undefined,
    warnings: warnings.length > 0 ? warnings : undefined,
  }
}
