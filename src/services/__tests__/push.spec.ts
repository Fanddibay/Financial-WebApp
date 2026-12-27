import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
import { installation, syncPush } from '../push'
import { callFunction } from '../licenseService'
import { localDate } from '@/utils/localDate'

vi.mock('../licenseService', () => ({ callFunction: vi.fn() }))

const api = vi.mocked(callFunction)
const reminder = { frequency: 'custom', time: '09:30', days: 3 } as const
const unsubscribe = vi.fn(async () => true)
const current = {
  toJSON: () => ({ endpoint: 'https://web.push.apple.com/testendpoint', keys: { auth: 'fixture' } }),
  unsubscribe,
}
const getSubscription = vi.fn<() => Promise<typeof current | null>>()
const subscribe = vi.fn(async () => current)
const browser = { onLine: true, serviceWorker: {
  getRegistration: async () => ({ active: {}, pushManager: { getSubscription, subscribe } }),
} }
const success = { active: true, nextAt: '2026-12-28T02:30:00Z' }

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  api.mockReset()
  getSubscription.mockResolvedValue(current)
  browser.onLine = true
  vi.stubGlobal('navigator', browser)
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('Notification', { permission: 'granted' })
})
afterEach(() => vi.unstubAllGlobals())

it('does not silently enroll a restored profile or upload ledger data', async () => {
  localStorage.setItem('financial_tracker_profile', '{"name":"Private","notificationsEnabled":true}')
  expect(await syncPush('id')).toBe('local')
  expect(api).not.toHaveBeenCalled()
  expect(subscribe).not.toHaveBeenCalled()
  localStorage.setItem('fanplanner_last_notified_activity_custom_3', localDate())
  api.mockResolvedValueOnce(success)
  expect(await syncPush('id', reminder)).toBe('active')
  const body = api.mock.calls[0]![1]
  expect(body).toMatchObject({ action: 'save', schedule: { ...reminder, lastLocalDay: localDate() } })
  expect(JSON.stringify(body)).not.toContain('Private')
  expect(JSON.stringify(installation())).not.toContain('endpoint')
})

it('subscribes on explicit opt-in, reuses an existing subscription and notices a missing one', async () => {
  getSubscription.mockResolvedValueOnce(null)
  api.mockResolvedValueOnce({ publicKey: 'B' + 'a'.repeat(86) }).mockResolvedValue(success)
  expect(await syncPush('id', reminder)).toBe('active')
  expect(await syncPush('id')).toBe('active')
  expect(api).toHaveBeenCalledTimes(2)
  expect(await syncPush('en')).toBe('active')
  expect(api).toHaveBeenLastCalledWith('push-subscription', expect.objectContaining({
    schedule: expect.objectContaining({ locale: 'en' }),
  }), 10000)
  getSubscription.mockResolvedValueOnce(null)
  expect(await syncPush('en')).toBe('expired')
  expect(subscribe).toHaveBeenCalledTimes(1)
})

it('waits for a first install to activate before saving exactly one subscription', async () => {
  const registered = await browser.serviceWorker.getRegistration()
  let activate!: (value: typeof registered) => void
  const ready = new Promise<typeof registered>(resolve => { activate = resolve })
  vi.stubGlobal('navigator', {
    onLine: true,
    serviceWorker: { getRegistration: async () => ({ installing: {} }), ready },
  })
  api.mockResolvedValue(success)
  const save = syncPush('id', reminder)
  await Promise.resolve()
  expect(getSubscription).not.toHaveBeenCalled()
  activate(registered)
  expect(await save).toBe('active')
  expect(getSubscription).toHaveBeenCalledOnce()
  expect(api).toHaveBeenCalledOnce()
})

it('keeps timed out edits pending and disables offline with a newer revision', async () => {
  api.mockRejectedValueOnce(new Error('timeout'))
  expect(await syncPush('en', reminder)).toBe('pending')
  const first = installation()!
  browser.onLine = false
  expect(await syncPush('en', null)).toBe('pending')
  expect(unsubscribe).toHaveBeenCalledOnce()
  const revoked = installation()!
  expect(revoked.revision).toBeGreaterThan(first.revision)
  expect(revoked.owner).toBe(first.owner)
  browser.onLine = true
  api.mockResolvedValueOnce({ active: false })
  expect(await syncPush('en')).toBe('off')
  expect(api).toHaveBeenLastCalledWith('push-subscription', {
    action: 'disable', owner: first.owner, revision: revoked.revision,
  }, 10000)
  expect(installation()?.pending).toBe(false)
})

it('revokes on permission loss and does not reactivate on return', async () => {
  api.mockResolvedValueOnce(success).mockResolvedValueOnce({ active: false })
  await syncPush('id', reminder)
  vi.stubGlobal('Notification', { permission: 'denied' })
  expect(await syncPush('id')).toBe('off')
  vi.stubGlobal('Notification', { permission: 'granted' })
  expect(await syncPush('id')).toBe('off')
  expect(api).toHaveBeenCalledTimes(2)
  expect(installation()?.reminder).toBeNull()
})

it('uses an identical revision after an ambiguous response, then advances it on an offline edit', async () => {
  api.mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(success)
  expect(await syncPush('id', reminder)).toBe('pending')
  const first = installation()!
  expect(await syncPush('id')).toBe('active')
  expect(api.mock.calls[0]?.[1]).toEqual(api.mock.calls[1]?.[1])
  browser.onLine = false
  expect(await syncPush('id', { ...reminder, time: '22:10' })).toBe('pending')
  const edited = installation()!
  expect(edited.revision).toBeGreaterThan(first.revision)
  expect(api).toHaveBeenCalledTimes(2)
  browser.onLine = true
  expect(await syncPush('id')).toBe('active')
  expect(api).toHaveBeenLastCalledWith('push-subscription', expect.objectContaining({
    revision: edited.revision, schedule: expect.objectContaining({ time: '22:10' }),
  }), 10000)
})
