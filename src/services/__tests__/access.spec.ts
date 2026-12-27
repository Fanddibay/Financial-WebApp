import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { User } from '@supabase/supabase-js'
import { useTokenStore } from '@/stores/token'
import { isAdminUser } from '@/utils/adminAuth'
import { syncCacheToLocalStorage, syncLocalStorageToCache } from '@/utils/pwaDataSync'
import { keys } from '../storage'
import { licenseService } from '../licenseService'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('uses only the server-managed admin claim', () => {
  const user: User = {
    id: 'example',
    aud: 'authenticated',
    created_at: '2026-01-01',
    email: 'admin@example.test',
    user_metadata: { role: 'admin' },
    app_metadata: {},
  }
  expect(isAdminUser(user)).toBe(false)
  expect(isAdminUser({ ...user, app_metadata: { role: 'admin' } })).toBe(true)
})

it('never writes a new license when verification is unavailable', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.invalid')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'placeholder')
  const fetch = vi.fn().mockRejectedValue(new Error('offline'))
  vi.stubGlobal('fetch', fetch)
  const store = useTokenStore()
  expect((await store.activateLicense('sample')).success).toBe(false)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch.mock.calls[0]![0]).toBe('https://example.invalid/functions/v1/activate-license')
  expect(store.isLicenseActive).toBe(false)
  expect(localStorage.getItem('financial_tracker_tokens')).toBeNull()
})

it('keeps existing offline access until the server confirms revocation', async () => {
  const key = 'financial_tracker_tokens'
  const stored = JSON.stringify({ licenseToken: 'demo', deviceId: 'first' })
  localStorage.setItem(key, stored)
  const check = vi
    .spyOn(licenseService, 'checkLicenseStatus')
    .mockResolvedValue({ success: false, error: 'offline', code: 'PENDING' })
  const store = useTokenStore()
  await store.checkLicenseStatus()
  expect(store.isLicenseActive).toBe(true)
  expect(localStorage.getItem(key)).toBe(stored)
  check.mockResolvedValue({ success: false, error: 'inactive', code: 'INACTIVE' })
  await store.checkLicenseStatus()
  expect(store.isLicenseActive).toBe(false)
  expect(store.tokenState.licenseToken).toBeNull()
})

it('only restores missing data on an empty PWA and never copies AI keys', async () => {
  let snapshot: Record<string, string> = {}
  vi.stubGlobal('caches', {
    open: async () => ({
      put: async (_: unknown, value: Response) => {
        snapshot = await value.json()
      },
      match: async () => ({ json: async () => snapshot }),
    }),
  })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('Request', class {})
  localStorage.setItem(keys.transactions, '[{"id":"old"}]')
  localStorage.setItem(keys.splits, '[]')
  localStorage.setItem('openai_api_key', 'dummy')
  await syncLocalStorageToCache()
  expect(snapshot.openai_api_key).toBeUndefined()
  snapshot.openai_api_key = 'old-dummy'
  localStorage.clear()
  localStorage.setItem(keys.transactions, '[{"id":"new"}]')
  expect((await syncCacheToLocalStorage()).applied).toBe(false)
  expect(localStorage.getItem(keys.transactions)).toContain('new')
  localStorage.clear()
  expect((await syncCacheToLocalStorage()).fullRestore).toBe(true)
  expect(localStorage.getItem(keys.transactions)).toContain('old')
  expect(localStorage.getItem(keys.splits)).toBe('[]')
  expect(localStorage.getItem('openai_api_key')).toBeNull()
  expect((await syncCacheToLocalStorage()).applied).toBe(false)
})
