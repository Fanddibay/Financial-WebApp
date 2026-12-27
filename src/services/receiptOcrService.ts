/**
 * Receipt OCR for Split Bill: run Tesseract on image and parse into line items.
 * Reuses same Tesseract + receiptParser as ReceiptScanner.
 */
import { parseReceiptTextDetailed, type ReceiptParseResult } from '@/utils/receiptParser'
import { validateImageForReceipt } from '@/utils/imageValidation'
import { quickPreprocessImageForOCR } from '@/utils/imagePreprocessing'

// Both scanners use the local engine. The only bundled language pack is eng.
export async function recognizeReceipt(
  file: File,
  logger?: (m: { status: string; progress: number }) => void,
) {
  const { default: ocr } = await import('tesseract.js')
  let expired = false
  let timer: ReturnType<typeof setTimeout> | undefined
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
  const worker = await Promise.race([
    start,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        expired = true
        reject(new Error('OCR timeout'))
      }, 60000)
    }),
  ]).finally(() => clearTimeout(timer))
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: ocr.PSM.SINGLE_BLOCK,
      tessedit_char_whitelist:
        '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:/- ',
    })
    return (await worker.recognize(file)).data
  } finally {
    await worker.terminate()
  }
}

export interface ReceiptOcrResult {
  text: string
  confidence: number
  parseResult: ReceiptParseResult
  /** Line items for split: name, qty, unit_price. price in parser = unit price. */
  items: Array<{ name: string; qty: number; unit_price: number }>
}

/**
 * Run OCR on receipt image and extract line items for split bill.
 * Returns items with name, qty (default 1), unit_price.
 */
export async function extractReceiptItems(imageFile: File): Promise<ReceiptOcrResult> {
  const imageSrc = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve(e.target?.result as string)
    reader.onerror = reject
    reader.readAsDataURL(imageFile)
  })

  const preValidation = await validateImageForReceipt(imageSrc)
  if (preValidation.errorType === 'too-small') {
    throw new Error(preValidation.errorMessage ?? 'Image too small for scanning')
  }

  let processedFile: File
  try {
    processedFile = await quickPreprocessImageForOCR(imageFile)
  } catch {
    processedFile = imageFile
  }

  const { text, confidence } = await recognizeReceipt(processedFile)

  const postValidation = await validateImageForReceipt(imageSrc, text)
  if (!postValidation.isValid && text.trim().length < 10) {
    throw new Error('Could not read text from image. Try a clearer photo.')
  }

  const parseResult = parseReceiptTextDetailed(text)

  const items = splitReceiptItems(parseResult)
  return { text, confidence, parseResult, items }
}

export function splitReceiptItems(result: ReceiptParseResult): ReceiptOcrResult['items'] {
  const items = (result.items ?? []).map((item) => ({
    name: item.name.trim() || 'Item',
    qty: Math.max(1, item.quantity ?? 1),
    unit_price: item.price,
  }))
  if (!items.length && result.detectedAmount > 0) {
    items.push({ name: 'Item from receipt', qty: 1, unit_price: result.detectedAmount })
  }
  return items
}
