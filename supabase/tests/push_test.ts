import { subscription } from '../functions/_shared/push-subscription.ts'
import { dispatch } from '../functions/_shared/push-dispatch.ts'
import { allowedEndpoint, type Vapid } from '../functions/_shared/push.ts'

function assert(ok: unknown, message = 'Unexpected result'): asserts ok {
  if (!ok) throw new Error(message)
}
function request(body: object, token = '') {
  return new Request('https://example.invalid', {
    method: 'POST', headers: { 'X-Push-Dispatch': token }, body: JSON.stringify(body),
  })
}

Deno.test('Only recognized HTTPS push URLs are permitted', () => {
  for (const url of ['https://web.push.apple.com/token-123',
    'https://fcm.googleapis.com/fcm/send/token:123', 'https://fcm.googleapis.com/wp/token:123',
    'https://updates.push.services.mozilla.com/wpush/v2/token-123']) assert(allowedEndpoint(url))
  for (const url of ['https://example.org/', 'http://web.push.apple.com/token-123',
    'https://web.push.apple.com.invalid/token-123', 'https://fcm.googleapis.com/fcm/send/?target=foo',
    'https://web.push.apple.com@invalid/token-123']) assert(!allowedEndpoint(url))
})

Deno.test('Push registration, encrypted dispatch, expiration and timeout without real network access', async () => {
  const original = globalThis.fetch
  const env = { SUPABASE_URL: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'fixture' }
  const previous = Object.keys(env).map(k => [k, Deno.env.get(k)] as const)
  for (const [k, value] of Object.entries(env)) Deno.env.set(k, value)
  const token = 'b'.repeat(64)
  const owner = 'a'.repeat(64)
  const attempts = ['accepted', 'expired', 'expired', 'unknown', 'rejected']
  const providers = ['https://web.push.apple.com/testtoken', 'https://fcm.googleapis.com/fcm/send/testtoken',
    'https://fcm.googleapis.com/wp/testtoken', 'https://web.push.apple.com/testtoken2','https://invalid/']
  const calls: string[] = []
  let signing: Vapid | null = null
  let browserKey = ''
  let claims = 0
  let saves = 0
  let finished = false
  const keys = () => ({ p256dh: browserKey, auth: 'A'.repeat(22) })
  globalThis.fetch = async (url, init) => {
    const path = String(url)
    if (!path.startsWith(env.SUPABASE_URL + '/rest/v1/rpc/fp_push_')) {
      const index = providers.indexOf(path)
      const headers = new Headers(init?.headers)
      assert(index >= 0 && index < 4 && init?.redirect === 'error')
      assert(headers.get('authorization')?.startsWith('vapid '))
      assert(headers.get('content-encoding') === 'aes128gcm' && headers.get('ttl') === '900')
      assert(headers.get('topic') === 'fanplanner-activity')
      assert(init?.body instanceof Uint8Array && init.body.length > 100)
      assert(!new TextDecoder().decode(init.body).includes('fanplanner-reminder'))
      calls.push(path)
      if (index === 3) throw new Error('ambiguous timeout')
      return new Response(null, { status: [201, 410, 404][index] })
    }
    const args = await new Response(init?.body).json()
    if (path.endsWith('init')) {
      if (args.p_keys) signing = args.p_keys
      return Response.json(signing)
    }
    if (path.endsWith('save')) {
      assert(args.p_owner.length === 64 && args.p_owner !== owner && args.p_revision === 1)
      assert(args.p_settings?.extra === undefined)
      saves++
      return Response.json({ active: !!args.p_settings })
    }
    if (path.endsWith('claim')) {
      if (args.p_token !== token) return new Response(null, { status: 403 })
      return Response.json(claims++ ? [] : providers.map((endpoint, i) => ({
        keys: keys(), endpoint, attempt: String(i), slot: '2026-12-25T09:00:00Z', locale: 'id',
      })))
    }
    assert(path.endsWith('finish'))
    assert(args.p_results.every((row: { status: string; attempt: string }, i: number) =>
      row.status === attempts[i] && row.attempt === String(i)), JSON.stringify(args.p_results))
    finished = true
    return new Response(null, { status: 204 })
  }
  try {
    assert((await dispatch(request({}))).status === 403)
    assert((await dispatch(request({}, owner))).status === 403)
    const config = await (await subscription(request({ action: 'config' }))).json()
    assert(Object.keys(config).join() === 'publicKey' && config.publicKey.length === 87)
    browserKey = config.publicKey
    const save = {
      action: 'save', revision: 1, owner, subscription: { endpoint: providers[0], keys: keys() },
      schedule: { zone: 'Asia/Jakarta', locale: 'id', frequency: 'daily', days: 1, time: '09:30', extra: 'private' },
    }
    for (const change of [{ zone: 'Fake/Zone' }, { days: 0 }, { time: '24:05' }, { frequency: 'hourly' }]) {
      assert((await subscription(request({ ...save, schedule: { ...save.schedule, ...change } }))).status === 400)
    }
    assert((await subscription(request({ ...save, owner: 'bad' }))).status === 400)
    assert((await subscription(request(save))).ok)
    assert((await subscription(request({ owner, revision: 1, action: 'disable' }))).ok)
    assert(saves === 2)
    const result = await (await dispatch(request({}, token))).json()
    assert(finished && result.accepted === 1 && result.claimed === 5, JSON.stringify(result))
    assert((await (await dispatch(request({}, token))).json()).claimed === 0)
    assert(calls.length === 4 && new Set(calls).size === 4)
  } finally {
    globalThis.fetch = original
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key)
      else Deno.env.set(key, value)
    }
  }
})
