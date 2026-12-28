import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { chatService } from '../chatService'
import { callFunction } from '../licenseService'

vi.mock('@/stores/token', () => ({
  useTokenStore: () => ({ isLicenseActive: true, tokenState: {} }),
}))
vi.mock('../licenseService', () => ({ callFunction: vi.fn(async () => ({ reply: 'remote' })) }))
vi.mock('../financialAI', () => ({
  LocalFinancialAI: class {
    processMessage() {
      return 'local'
    }
  },
}))

beforeEach(() => {
  vi.stubEnv('VITE_EXTERNAL_CHAT', 'true')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('keeps the message local if the prompt is missing or dismissed', async () => {
  expect(await chatService.sendMessage('Hello')).toBe('local')
  expect(await chatService.sendMessage('Hello', undefined, async () => false)).toBe('local')
  expect(callFunction).not.toHaveBeenCalled()
})

it('requests new consent for each message and never sends after declining', async () => {
  const ask = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)
  expect(await chatService.sendMessage('First', undefined, ask)).toBe('remote')
  expect(await chatService.sendMessage('Second', undefined, ask)).toBe('local')
  expect(ask).toHaveBeenCalledTimes(2)
  expect(callFunction).toHaveBeenCalledTimes(1)
  expect(callFunction).toHaveBeenCalledWith(
    'minfan',
    expect.objectContaining({ consent: true, message: 'First' }),
    26000,
  )
})
