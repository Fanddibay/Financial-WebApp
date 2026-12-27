import type { TransactionFormData } from '@/types/transaction'
import {
  normalizeOcrText,
  readReceiptAmounts,
  lineAmount,
  type ReceiptAmounts,
} from './receiptAmounts'
export type { ReceiptItem } from './receiptAmounts'

export interface ReceiptParseResult extends ReceiptAmounts {
  rawOcrText: string
  normalizedText: string
  date?: string
  merchant?: string
}

/**
 * Get today's date string in YYYY-MM-DD format
 */
function getTodayDateString(): string {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Check if a date is in the future
 */
function isDateInFuture(dateString: string): boolean {
  if (!dateString) return false
  const date = new Date(dateString)
  const today = new Date()
  today.setHours(23, 59, 59, 999) // End of today
  return date > today
}

const MONTH_NAMES_ID = [
  'januari',
  'februari',
  'maret',
  'april',
  'mei',
  'juni',
  'juli',
  'agustus',
  'september',
  'oktober',
  'november',
  'desember',
]
const MONTH_NAMES_EN = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

/**
 * Extract date from receipt or invoice text
 * Supports: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, "Tanggal: ...", "Date: ...", "5 Feb 2026", "05 Februari 2026"
 * Returns today's date if extraction fails or date is in the future
 */
function extractDate(text: string): string {
  const fullText = text.replace(
    /\b(\d{2})\.(\d{2})\.(\d{2}(?:\d{2})?)(?=\s*[- ]\s*\d{1,2}:\s*\d{2})/g,
    '$1/$2/$3',
  )

  // Try "Tanggal: DD/MM/YYYY" or "Date: YYYY-MM-DD" etc. first
  const labelPatterns = [
    /(?:tanggal|tgl|date|issued?)\s*:?\s*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/i,
    /(?:tanggal|tgl|date|issued?)\s*:?\s*(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/i,
    /(?:tanggal|tgl|date)\s*:?\s*(\d{1,2})\s+(jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)[a-z]*\s+(\d{2,4})/i,
  ]
  for (let pi = 0; pi < labelPatterns.length; pi++) {
    const pattern = labelPatterns[pi]!
    const match = fullText.match(pattern)
    if (!match) continue
    const m1 = match[1] ?? ''
    const m2 = match[2] ?? ''
    const m3 = match[3] ?? ''
    let day: string, month: string, year: string
    const isMonthNamePattern = pi === 2
    if (isMonthNamePattern) {
      const m2Lower = m2.toLowerCase()
      let monthIndex = MONTH_NAMES_ID.findIndex((m) => m.startsWith(m2Lower))
      if (monthIndex < 0) monthIndex = MONTH_NAMES_EN.findIndex((m) => m.startsWith(m2Lower))
      if (monthIndex < 0) continue
      day = m1.padStart(2, '0')
      month = String(monthIndex + 1).padStart(2, '0')
      year = m3.length === 2 ? '20' + m3 : m3
    } else if (m1.length === 4) {
      year = m1
      month = m2.padStart(2, '0')
      day = m3.padStart(2, '0')
    } else {
      day = m1.padStart(2, '0')
      month = m2.padStart(2, '0')
      year = m3.length === 2 ? '20' + m3 : m3
    }
    const dateStr = `${year}-${month}-${day}`
    const dateObj = new Date(dateStr)
    if (
      !isNaN(dateObj.getTime()) &&
      dateObj.getFullYear() >= 2020 &&
      dateObj.getFullYear() <= 2100
    ) {
      if (isDateInFuture(dateStr)) return getTodayDateString()
      return dateStr
    }
  }

  // Standalone date with month name (no label): "5 Feb 2026", "Feb 8, 2026", "05 Jan 2026"
  const monthNamePatterns = [
    /(\d{1,2})\s+(jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)[a-z]*\s+(\d{2,4})/i,
    /(jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i,
    /(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{2,4})/i,
    /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i,
  ]
  for (let pi = 0; pi < monthNamePatterns.length; pi++) {
    const match = fullText.match(monthNamePatterns[pi]!)
    if (!match) continue
    const m1 = match[1] ?? ''
    const m2 = match[2] ?? ''
    const m3 = match[3] ?? ''
    const m2Lower = m2.toLowerCase()
    let monthIndex = MONTH_NAMES_ID.findIndex((m) => m.startsWith(m2Lower))
    if (monthIndex < 0) monthIndex = MONTH_NAMES_EN.findIndex((m) => m.startsWith(m2Lower))
    if (monthIndex < 0) continue
    let day: string, month: string, year: string
    if (pi === 1 || pi === 3) {
      day = m2.padStart(2, '0')
      month = String(monthIndex + 1).padStart(2, '0')
      year = m3
    } else {
      day = m1.padStart(2, '0')
      month = String(monthIndex + 1).padStart(2, '0')
      year = m3.length === 2 ? '20' + m3 : m3
    }
    const dateStr = `${year}-${month}-${day}`
    const dateObj = new Date(dateStr)
    if (
      !isNaN(dateObj.getTime()) &&
      dateObj.getFullYear() >= 2020 &&
      dateObj.getFullYear() <= 2100
    ) {
      if (isDateInFuture(dateStr)) return getTodayDateString()
      return dateStr
    }
  }

  const datePatterns = [
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/,
    /(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/,
  ]
  for (const pattern of datePatterns) {
    const match = fullText.match(pattern)
    if (match) {
      let day: string, month: string, year: string
      const m1 = match[1] ?? ''
      const m2 = match[2] ?? ''
      const m3 = match[3] ?? ''
      if (m1.length === 4) {
        year = m1
        month = m2.padStart(2, '0')
        day = m3.padStart(2, '0')
      } else {
        day = m1.padStart(2, '0')
        month = m2.padStart(2, '0')
        year = m3.length === 2 ? '20' + m3 : m3
      }
      const dateStr = `${year}-${month}-${day}`
      const dateObj = new Date(dateStr)
      if (
        !isNaN(dateObj.getTime()) &&
        dateObj.getFullYear() >= 2020 &&
        dateObj.getFullYear() <= 2100
      ) {
        if (isDateInFuture(dateStr)) return getTodayDateString()
        return dateStr
      }
    }
  }
  return getTodayDateString()
}

/**
 * Extract merchant/store name from receipt or invoice
 * Handles: platform names, "From:", "Bill From", "Issued by", all-caps vendor lines
 */
function extractMerchant(text: string): string | undefined {
  const lines = text.split('\n')
  const firstLines = lines.slice(0, 15)
  const header = lines.slice(0, 6).join(' ')
  if (
    /\b[i1l]nd[o0]mar(?:et|c[o0])\b/i.test(header) ||
    (/\b[i1]kupon\b/i.test(text) && /\btotal\s+bela[nm][ij]a\b/i.test(text))
  )
    return 'Indomaret'
  if (/\b(?:alfamart|sumber\s*alfaria)\b/i.test(header)) return 'Alfamart'

  for (const line of firstLines) {
    const trimmed = line.trim()

    // Invoice-style: "From:", "Bill From", "Issued by", "Vendor:"
    const fromMatch = trimmed.match(
      /(?:from|bill\s*from|issued\s*by|vendor|dari|penerbit)\s*:?\s*(.+)/i,
    )
    if (fromMatch && fromMatch[1]) {
      const name = fromMatch[1].trim()
      if (name.length >= 2 && name.length <= 50 && !/^\d+$/.test(name)) {
        return name
      }
    }

    // Platform detection (highest priority when matched)
    const platforms = [
      { name: 'Shopee', pattern: /shopee/i },
      { name: 'Tokopedia', pattern: /tokopedia|toped/i },
      { name: 'GrabFood', pattern: /grabfood|grab/i },
      { name: 'GoFood', pattern: /gofood|gojek|gopay/i },
      { name: 'BCA', pattern: /bca|bank\s*central\s*asia/i },
      { name: 'Mandiri', pattern: /mandiri/i },
      { name: 'BNI', pattern: /bni/i },
      { name: 'BRI', pattern: /bri/i },
      { name: 'Indomaret', pattern: /indomaret|indomarco/i },
      { name: 'Alfamart', pattern: /alfamart|sumber\s*alfaria/i },
      { name: 'Lazada', pattern: /lazada/i },
      { name: 'TikTok Shop', pattern: /tiktok\s*shop|tiktok shop/i },
    ]

    for (const platform of platforms) {
      if (platform.pattern.test(trimmed)) {
        if (platform.name === 'Shopee') {
          if (/shopeepay/i.test(trimmed)) return 'ShopeePay'
          return 'Shopee'
        }
        return platform.name
      }
    }

    // Likely merchant name: all caps or title case, reasonable length, not a keyword line
    if (
      trimmed.length >= 3 &&
      trimmed.length <= 50 &&
      /^[A-Za-z0-9\s&.\-]+$/.test(trimmed) &&
      !/^TOTAL|RECEIPT|INVOICE|DATE|TIME|NOMINAL|TRANSFER|BAYAR|TANGGAL|TGL\b|NO\.|NUMBER/i.test(
        trimmed,
      )
    ) {
      if (/^[A-Z\s&]+$/.test(trimmed)) return trimmed
      if (trimmed.length >= 4 && !/^\d/.test(trimmed)) return trimmed
    }
  }
  return undefined
}

/**
 * Main parsing function
 * Parse OCR text from receipt to extract transaction data
 */
export function parseReceiptText(text: string) {
  return receiptTransactions(parseReceiptTextDetailed(text))
}

export function receiptTransactions(
  resultData: ReceiptParseResult,
): Partial<TransactionFormData> | Partial<TransactionFormData>[] {
  const { normalizedText, merchant, date, detectedAmount, items = [] } = resultData
  const isBank = merchant && ['BCA', 'Mandiri', 'BNI', 'BRI'].includes(merchant)

  // A5: Infer transaction type (Income vs Expense)
  let type: 'income' | 'expense' = 'expense'
  const incomeIndicators = [
    /transfer\s*berhasil/i,
    /jumlah\s*masuk/i,
    /diterima\s*dari/i,
    /credit\b/i,
    /nominal\s*transfer/i, // In many bank apps, this is the main amount
  ]

  // If it's a bank receipt and contains income indicators, mark as income
  if (isBank) {
    if (incomeIndicators.some((pattern) => pattern.test(normalizedText))) {
      type = 'income'
    }
  }

  // Special case for screenshots with "Transfer Berhasil" at the top (Mandiri/Livin)
  if (/transfer\s*berhasil/i.test(normalizedText) && /rekening\s*sumber/i.test(normalizedText)) {
    type = 'income'
  }

  // B2: If multiple items detected and total matches, return array
  if (
    items.length > 1 &&
    detectedAmount > 0 &&
    !resultData.conflict &&
    resultData.checkedItems &&
    type === 'expense'
  ) {
    // Calculate sum of items
    const itemsSum = items.reduce((sum, item) => sum + lineAmount(item), 0)

    // Fees and discounts belong in the paid amount. Split only an exact match.
    if (itemsSum === detectedAmount) {
      return items.map((item) => ({
        type: 'expense' as const,
        amount: lineAmount(item),
        description:
          item.quantity && item.quantity > 1 ? `${item.name} (${item.quantity}x)` : item.name,
        category: inferCategory(item.name),
        date,
      }))
    }
  }

  // Single transaction fallback
  const result: Partial<TransactionFormData> = {
    type,
    amount: detectedAmount,
    description: merchant ? `${merchant} Transaction` : 'Receipt Transaction',
    category: merchant ? inferCategory(merchant) : 'Lainnya',
    date,
  }

  // Refine description for specific platforms
  if (merchant === 'Indomaret' || merchant === 'Alfamart') {
    result.description = merchant
    result.category = 'Belanja'
  } else if (merchant === 'Shopee' || merchant === 'ShopeePay') {
    result.description = 'Belanja Shopee'
    result.category = 'Belanja'
  } else if (isBank && type === 'income') {
    result.description = merchant ? `Transfer Masuk ${merchant}` : 'Transfer Masuk'
    // Default to 'Gaji' for income if no specific category inferred
    if (!result.category || result.category === 'Lainnya' || result.category === 'Transfer') {
      result.category = 'Gaji'
    }
  }

  // User requirement: If category is 'Lainnya' and no specific merchant, clear description
  if (result.category === 'Lainnya' && !merchant) {
    result.description = ''
  }

  return result
}

/**
 * Infer category from text
 */
function inferCategory(text: string): string {
  const lowerText = text.toLowerCase()
  const categoryKeywords: Record<string, string[]> = {
    Makanan: [
      'restaurant',
      'cafe',
      'food',
      'grocery',
      'market',
      'supermarket',
      'warung',
      'makan',
      'minum',
      'kopi',
      'bakso',
      'nasi',
    ],
    Transportasi: [
      'gas',
      'fuel',
      'bensin',
      'taxi',
      'uber',
      'grab',
      'gojek',
      'parking',
      'parkir',
      'toll',
      'tol',
    ],
    Belanja: ['store', 'shop', 'toko', 'mall', 'retail', 'clothing', 'pakaian', 'shoes', 'sepatu'],
    Tagihan: [
      'utility',
      'listrik',
      'air',
      'internet',
      'phone',
      'telepon',
      'cable',
      'bill',
      'tagihan',
      'topup',
      'pulsa',
    ],
    Hiburan: [
      'movie',
      'cinema',
      'bioskop',
      'theater',
      'game',
      'entertainment',
      'netflix',
      'spotify',
      'youtube',
    ],
    Kesehatan: [
      'pharmacy',
      'apotek',
      'drug',
      'obat',
      'hospital',
      'rumah sakit',
      'clinic',
      'klinik',
      'doctor',
      'dokter',
      'halodoc',
    ],
    'E-commerce': ['shopee', 'tokopedia', 'lazada', 'blibli', 'bukalapak', 'tiktok\s*shop'],
    Transfer: [
      'transfer',
      'bca',
      'mandiri',
      'bni',
      'bri',
      'm-banking',
      'payment',
      'va',
      'virtual\s*account',
    ],
  }

  for (const [category, keywords] of Object.entries(categoryKeywords)) {
    if (keywords.some((keyword) => lowerText.includes(keyword))) {
      return category
    }
  }

  return 'Lainnya'
}

/**
 * Parse receipt with detailed result (for debugging and advanced features)
 */
export function parseReceiptTextDetailed(text: string): ReceiptParseResult {
  const normalizedText = normalizeOcrText(text)
  return {
    ...readReceiptAmounts(normalizedText),
    rawOcrText: text,
    normalizedText,
    date: extractDate(normalizedText),
    merchant: extractMerchant(normalizedText),
  }
}
