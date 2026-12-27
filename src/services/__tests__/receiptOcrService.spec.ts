import { beforeEach, expect, it, vi } from 'vitest'
import { recognizeReceipt } from '../receiptOcrService'
import { quickPreprocessImageForOCR } from '@/utils/imagePreprocessing'

const worker = vi.hoisted(() => ({
  setParameters: vi.fn(),
  recognize: vi.fn(),
  terminate: vi.fn(),
}))
vi.mock('tesseract.js', () => ({
  default: {
    createWorker: async () => worker,
    OEM: { LSTM_ONLY: 1 },
    PSM: { SINGLE_BLOCK: 6 },
  },
}))
vi.mock('@/utils/imagePreprocessing', () => ({
  quickPreprocessImageForOCR: vi.fn(async (file: File) => file),
}))

const file = new File([], 'synthetic.png', { type: 'image/png' })
const matching = 'TEH 2 7.000 14.000\nTOTAL 14.000\nTUNAI 20.000\nKEMBALI 6.000'
function reading(text: string, confidence = 45) {
  worker.recognize.mockResolvedValueOnce({ data: { text, confidence } })
}

beforeEach(() => {
  vi.clearAllMocks()
  worker.recognize.mockReset()
})

it('uses one pass when the amount balances, even on faint print', async () => {
  reading(matching)
  const result = await recognizeReceipt(file)
  expect(result.parseResult.confidenceLevel).toBe('high')
  expect(worker.recognize).toHaveBeenCalledTimes(1)
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('prefers the complete balanced retry over a high OCR score with inconsistent amounts', async () => {
  reading(matching.replace('TOTAL 14.000', 'TOTAL 19.000'), 95)
  reading(matching)
  const notify = vi.fn()
  const result = await recognizeReceipt(file, notify)
  expect(notify).toHaveBeenCalledWith({ status: 'checking total', progress: 0 })
  expect(quickPreprocessImageForOCR).toHaveBeenNthCalledWith(2, file, true)
  expect(result.text).toBe(matching)
  expect(result.parseResult).toMatchObject({
    detectedAmount: 14000,
    checkedItems: true,
    checkedCash: true,
  })
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('flags disagreeing totals when neither pass has independent corroboration', async () => {
  reading('TOTAL 14,000')
  reading('TOTAL 19,000', 52)
  const result = await recognizeReceipt(file)
  expect(result.parseResult).toMatchObject({ confidenceLevel: 'low', conflict: true })
})

it('preserves the first reading for review when a second pass fails', async () => {
  reading('TUNAI 50,000\nKEMBALI 15,000')
  worker.recognize.mockRejectedValueOnce(new Error('retry failed'))
  const result = await recognizeReceipt(file)
  expect(result.parseResult).toMatchObject({
    detectedAmount: 35000,
    source: 'change',
    confidenceLevel: 'low',
  })
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('does not start recognition for an abandoned scan and releases the engine', async () => {
  await expect(recognizeReceipt(file, undefined, () => true)).rejects.toThrow('Scan cancelled')
  expect(worker.recognize).not.toHaveBeenCalled()
  expect(worker.terminate).toHaveBeenCalledOnce()
})
