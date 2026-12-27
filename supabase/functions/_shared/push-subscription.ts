import { json } from './license.ts'
import { allowedEndpoint, rpc, tokenPattern, vapid } from './push.ts'

async function validKey(value: unknown) {
  if (typeof value !== 'string' || !/^B[A-Za-z0-9_-]{86}$/.test(value)) return false
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  return await crypto.subtle.importKey('raw', bytes, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
    .then(() => true, () => false)
}

export async function subscription(request: Request) {
  if (request.method === 'OPTIONS') return json({})
  if (request.method !== 'POST') return json({ success: false }, 405)
  const invalid = () => json({ success: false }, 400)
  if (Number(request.headers.get('content-length')) > 8192) return invalid()
  const text = await request.text()
  if (text.length > 8192) return invalid()
  try {
    const body = JSON.parse(text)
    if (body?.action === 'config') return json({ publicKey: (await vapid(true)).publicKey })
    const { owner, revision, action, subscription, schedule } = body ?? {}
    if (typeof owner !== 'string' || !tokenPattern.test(owner) ||
        !Number.isSafeInteger(revision) || revision < 1) return invalid()
    let settings = null
    if (action === 'save') {
      const { zone, locale, frequency, days, time, lastLocalDay } = schedule ?? {}
      const { endpoint, keys } = subscription ?? {}
      if (!allowedEndpoint(endpoint) || typeof keys?.auth !== 'string' ||
          !/^[A-Za-z0-9_-]{22}$/.test(keys.auth) || !(await validKey(keys.p256dh)) ||
          !['id', 'en'].includes(locale) || !['daily', 'weekly', 'monthly', 'custom'].includes(frequency) ||
          !Number.isInteger(days) || days < 1 || days > 365 ||
          typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
          typeof zone !== 'string' || !/^[A-Za-z0-9_+\/-]{1,64}$/.test(zone) ||
          (lastLocalDay != null && (typeof lastLocalDay !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(lastLocalDay)))) return invalid()
      new Intl.DateTimeFormat('en', { timeZone: zone })
      settings = { endpoint, keys: { auth: keys.auth, p256dh: keys.p256dh },
        zone, locale, frequency, time, days, lastLocalDay }
    } else if (action !== 'disable') return invalid()

    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(owner))
    const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
    const result = await rpc<{ stale?: boolean; active: boolean; nextAt?: string }>('save', {
      p_owner: hash, p_revision: revision, p_settings: settings,
    })
    if (result.stale) return json({ success: false, stale: true }, 409)
    return json({ active: result.active, nextAt: result.nextAt })
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof RangeError) return invalid()
    return error instanceof Response ? error : json({ success: false }, 503)
  }
}
