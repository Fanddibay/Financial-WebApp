// A single monotonic slot per installation survives worker restarts and redelivery.
// The notification text and click destination are always defined locally.
async function displayReminder(data) {
  const slot = Date.parse(data?.slot)
  if (data?.type !== 'fanplanner-reminder' || !Number.isFinite(slot)) return
  const key = new URL('/__fanplanner_last_push__', self.location.origin)
  let cache
  try {
    cache = await caches.open('fanplanner-reminders-v1')
    const previous = await cache.match(key)
    if (previous && Number(await previous.text()) >= slot) return
  } catch { /* Storage pressure must not prevent a user-visible alert. */ }
  await self.registration.showNotification('Fanplanner', {
    body: data.locale === 'en' ? 'Take a moment to review your activity.' : 'Yuk, cek catatan keuanganmu hari ini.',
    icon: '/fanplanner-192.png',
    tag: 'fanplanner-activity',
    renotify: false,
  })
  if (cache) await cache.put(key, new Response(String(slot))).catch(() => {})
}

let pendingReminder = Promise.resolve()
self.addEventListener('push', event => {
  let data
  try { data = event.data?.json() } catch { return }
  pendingReminder = pendingReminder.catch(() => {}).then(() => displayReminder(data))
  event.waitUntil(pendingReminder)
})

self.addEventListener('notificationclick', event => {
  if (event.notification.tag !== 'fanplanner-activity') return
  event.notification.close()
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window' })
    const app = tabs.find(tab => !new URL(tab.url).pathname.startsWith('/admin'))
    if (!app) return self.clients.openWindow('/?notifications=1')
    await app.focus()
    app.postMessage({ type: 'fanplanner-open-inbox' })
  })())
})
