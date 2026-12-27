// @vitest-environment node
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

const script = readFileSync('public/notification-events.js', 'utf8')

function worker(storage: Map<string, string>, showNotification = vi.fn()) {
  const handlers = new Map<string, (event: object) => void>()
  const openWindow = vi.fn()
  runInNewContext(script, {
    self: {
      addEventListener: handlers.set.bind(handlers),
      registration: { showNotification },
      location: { origin: 'https://example.invalid' },
      clients: { matchAll: async () => [], openWindow },
    },
    caches: { open: async () => ({
      match: async (key: URL) => storage.has(key.href) ? new Response(storage.get(key.href)) : undefined,
      put: async (key: URL, value: Response) => storage.set(key.href, await value.text()),
    }) },
    URL, Response,
  })
  function dispatch(name: string, event: object) {
    let done: Promise<void> | undefined
    handlers.get(name)!({ ...event, waitUntil: (work: Promise<void>) => { done = work } })
    return done
  }
  return {
    showNotification, openWindow, dispatch,
    push: (slot: string) => dispatch('push', {
      data: { json: () => ({ type: 'fanplanner-reminder', slot, locale: 'id', body: 'Private text' }) },
    }),
  }
}

it('deduplicates concurrent, replayed and late push after the service worker restarts', async () => {
  const storage = new Map<string, string>()
  const first = worker(storage)
  const time = '2026-12-26T01:00Z'
  await Promise.all([first.push(time), first.push(time)])
  expect(first.showNotification).toHaveBeenCalledOnce()
  expect(JSON.stringify(first.showNotification.mock.calls)).not.toContain('Private text')
  const next = worker(storage)
  await next.push(time)
  await next.push('2026-12-25T01:00Z')
  await next.push('invalid')
  expect(next.showNotification).not.toHaveBeenCalled()
  await next.push('2026-12-27T01:00Z')
  expect(next.showNotification).toHaveBeenCalledOnce()
})

it('opens only the local inbox on cold start regardless of payload links', async () => {
  const app = worker(new Map())
  const close = vi.fn()
  await app.dispatch('notificationclick', {
    notification: { close, tag: 'fanplanner-activity', data: { url: 'https://other.invalid' } },
  })
  expect(close).toHaveBeenCalledOnce()
  expect(app.openWindow).toHaveBeenCalledWith('/?notifications=1')
})
