import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useToastStore } from '../toast'

describe('toast queue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts time only while a message is visible and resumes after a pause', () => {
    const store = useToastStore()
    const first = store.success('Saved')
    vi.advanceTimersByTime(1000)
    store.pause(first)
    expect(store.success('Saved')).toBe(first)
    const second = store.info('Next')
    vi.advanceTimersByTime(8000)
    expect(store.toasts.map((t) => t.id)).toEqual([first, second])
    store.resume(first)
    vi.advanceTimersByTime(2000)
    expect(store.toasts[0]?.id).toBe(second)
    vi.advanceTimersByTime(2999)
    expect(store.toasts).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(store.toasts).toHaveLength(0)
  })

  it('preserves different links, allows time to act, and clears pending timeouts', () => {
    const store = useToastStore()
    const link = (path: string) =>
      store.showToast('Saved', 'success', 3000, { label: 'Open', path })
    const id = link('/a')
    expect(link('/a')).toBe(id)
    link('/b')
    vi.advanceTimersByTime(5000)
    expect(store.toasts).toHaveLength(2)
    store.removeToast(id)
    expect(store.toasts[0]?.action?.path).toBe('/b')
    store.clearAll()
    expect(vi.getTimerCount()).toBe(0)
    const sticky = store.error('Offline', 0)
    vi.advanceTimersByTime(60000)
    expect(store.toasts[0]?.id).toBe(sticky)
  })
})
