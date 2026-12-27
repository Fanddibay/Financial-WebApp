import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listenForPWAInstall, usePWAInstall } from '../usePWAInstall'

vi.mock('@/utils/pwaDataSync', () => ({ syncLocalStorageToCache: vi.fn(async () => {}) }))

function offer(outcome: 'accepted' | 'dismissed') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome }),
  })
  window.dispatchEvent(event)
  return event
}

describe('PWA install', () => {
  let stop: () => void
  beforeEach(() => {
    const media = Object.assign(new EventTarget(), { matches: false })
    vi.stubGlobal('matchMedia', () => media)
    stop = listenForPWAInstall()
  })
  afterEach(() => {
    stop()
    vi.unstubAllGlobals()
  })

  it('keeps an early offer and prompts synchronously only once', async () => {
    const event = offer('accepted')
    const state = usePWAInstall()
    expect(event.defaultPrevented).toBe(true)
    expect(state.isInstallable.value).toBe(true)
    const result = state.install()
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(state.isInstalling.value).toBe(true)
    expect(await state.install()).toBe(false)
    expect(await result).toBe(true)
    expect(state.isInstallable.value).toBe(false)
    expect(state.isInstalled.value).toBe(false)
    window.dispatchEvent(new Event('appinstalled'))
    expect(state.isInstalled.value).toBe(true)
  })

  it('discards a dismissed prompt and lets a new offer work', async () => {
    const state = usePWAInstall()
    const first = offer('dismissed')
    expect(await state.install()).toBe(false)
    expect(await state.install()).toBe(false)
    expect(first.prompt).toHaveBeenCalledOnce()
    expect(state.isInstalling.value).toBe(false)
    offer('accepted')
    expect(await state.install()).toBe(true)
  })

  it('detects iOS standalone and ignores installation prompts there', () => {
    stop()
    vi.stubGlobal('navigator', { userAgent: 'iPhone', standalone: true })
    stop = listenForPWAInstall()
    const state = usePWAInstall()
    expect(state.instructions).toBe('ios')
    expect(state.isInstalled.value).toBe(true)
    expect(offer('accepted').defaultPrevented).toBe(false)
    expect(state.isInstallable.value).toBe(false)
  })

  it('uses Android instructions and releases listeners on teardown', () => {
    vi.stubGlobal('navigator', { userAgent: 'Linux Android' })
    expect(usePWAInstall().instructions).toBe('android')
    stop()
    expect(offer('accepted').defaultPrevented).toBe(false)
  })
})
