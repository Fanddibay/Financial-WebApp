import { parseReceiptTextDetailed, type ReceiptParseResult } from '@/utils/receiptParser'
import { checkImageSize } from '@/utils/imageValidation'
import { quickPreprocessImageForOCR } from '@/utils/imagePreprocessing'
import { lineAmount } from '@/utils/receiptAmounts'

interface Reading {
  text: string
  confidence: number
  parseResult: ReceiptParseResult
}

function score({ parseResult: r, confidence }: Reading) {
  if (!r.detectedAmount) return -1
  return (
    (r.source === 'printed' ? 5 : 0) +
    (r.checkedItems ? 4 : 0) +
    (r.checkedCash ? 3 : 0) +
    (r.items?.length ? 1 : 0) -
    (r.conflict ? 2 : 0) +
    confidence / 100
  )
}

// Both capture flows use the same local model, preprocessing and reconciliation.
export async function recognizeReceipt(
  file: File,
  logger?: (m: { status: string; progress: number }) => void,
  cancelled?: () => boolean,
): Promise<Reading> {
  const { default: ocr } = await import('tesseract.js')
  let expired = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      expired = true
      reject(new Error('OCR timeout'))
    }, 60000)
  })
  const start = ocr
    .createWorker('eng', ocr.OEM.LSTM_ONLY, {
      workerPath: '/tesseract/worker.min.js',
      corePath: '/tesseract/tesseract-core.wasm.js',
      langPath: '/tesseract/lang-data',
      logger: logger ?? (() => {}),
    })
    .then((worker) => {
      if (expired) void worker.terminate()
      return worker
    })
  const worker = await Promise.race([start, timeout]).catch((error) => {
    clearTimeout(timer)
    throw error
  })
  async function read(retry: boolean): Promise<Reading> {
    const image = await quickPreprocessImageForOCR(file, retry).catch(() => file)
    if (expired || cancelled?.()) throw new Error('Scan cancelled')
    const { data } = await worker.recognize(
      image,
      { rotateAuto: true },
      { text: true, blocks: false, hocr: false, tsv: false },
    )
    return {
      text: data.text,
      confidence: data.confidence,
      parseResult: parseReceiptTextDetailed(data.text),
    }
  }
  async function scan() {
    await worker.setParameters({
      tessedit_pageseg_mode: ocr.PSM.SINGLE_BLOCK,
      tessedit_char_whitelist:
        '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:/-() %',
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    })
    const first = await read(false)
    const r = first.parseResult
    if (
      cancelled?.() ||
      (r.source === 'printed' &&
        !r.conflict &&
        (r.checkedItems || r.checkedCash || first.confidence >= 65))
    )
      return first
    logger?.({ status: 'checking total', progress: 0 })
    const other = await read(true).catch(() => null)
    if (!other) return first
    const best = score(other) > score(first) ? other : first
    const second = other.parseResult
    if (
      second.source === 'printed' &&
      r.source === 'printed' &&
      r.detectedAmount !== second.detectedAmount &&
      !best.parseResult.checkedItems &&
      !best.parseResult.checkedCash
    ) {
      best.parseResult.conflict = true
      best.parseResult.confidenceLevel = 'low'
    }
    return best
  }
  try {
    return await Promise.race([scan(), timeout])
  } finally {
    clearTimeout(timer)
    await worker.terminate()
  }
}

export interface ReceiptOcrResult extends Reading {
  items: Array<{ name: string; qty: number; unit_price: number }>
}

/**
 * Run OCR on receipt image and extract line items for split bill.
 * Returns items with name, qty (default 1), unit_price.
 */
export async function extractReceiptItems(
  imageFile: File,
  previewUrl?: string,
): Promise<ReceiptOcrResult> {
  const url = previewUrl || URL.createObjectURL(imageFile)
  try {
    const { isTooSmall } = await checkImageSize(url)
    if (isTooSmall) throw new Error('Image too small')
  } finally {
    if (!previewUrl) URL.revokeObjectURL(url)
  }
  const reading = await recognizeReceipt(imageFile)
  if (!reading.parseResult.detectedAmount && reading.text.trim().length < 10) {
    throw new Error('No receipt text')
  }
  return { ...reading, items: splitReceiptItems(reading.parseResult) }
}

export function splitReceiptItems(result: ReceiptParseResult): ReceiptOcrResult['items'] {
  const items = (result.items ?? []).map((item) => ({
    name: item.name.trim() || 'Item',
    qty: Math.max(1, item.quantity ?? 1),
    unit_price: lineAmount(item) / (item.quantity ?? 1),
  }))
  if (!items.length && result.detectedAmount > 0) {
    items.push({ name: 'Item from receipt', qty: 1, unit_price: result.detectedAmount })
  }
  return items
}
