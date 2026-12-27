import { licenseHandler, webhook } from '../functions/_shared/license.ts'
import { minfan } from '../functions/_shared/minfan.ts'

// Deno runs these tests with --allow-env only, never network or real credentials.
const env = {
  SUPABASE_URL: 'https://db.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'test-secret',
  LEMON_STORE_ID: '100',
  LEMON_PRODUCT_ID: '200',
  LEMON_WEBHOOK_SECRET: 'test-signature',
  OPENAI_API_KEY: 'test',
  OPENAI_MODEL: 'example',
}
const fields = { licenseKey: 'sample-1', deviceId: 'device' }
const active = { success: true, data: { status: 'active', device_id: 'device' } }
const verify = { success: false, code: 'VERIFY_PURCHASE' }
const lemon = {
  valid: true,
  license_key: { key: fields.licenseKey, status: 'active' },
  meta: { store_id: 100, product_id: 200, order_id: 300 },
}
function assert(ok: unknown) {
  if (!ok) throw new Error('Unexpected response')
}
function request(body: unknown, signature = '') {
  return new Request('https://local.invalid', {
    method: 'POST',
    headers: { 'x-signature': signature },
    body: JSON.stringify(body),
  })
}
function fixture(
  name: string,
  test: (calls: Record<string, unknown>[], responses: unknown[]) => Promise<void>,
) {
  Deno.test(name, async () => {
    const previous = globalThis.fetch
    const responses: unknown[] = []
    const calls: Record<string, unknown>[] = []
    const before = Object.keys(env).map((k) => [k, Deno.env.get(k)] as const)
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v)
    globalThis.fetch = (url, init) => {
      if (String(url).includes('lemonsqueezy')) calls.push({ provider: true })
      else calls.push(JSON.parse(String(init?.body)))
      const result = responses.shift()
      return Promise.resolve(
        result == null ? new Response(null, { status: 503 }) : Response.json(result),
      )
    }
    try {
      await test(calls, responses)
      assert(responses.length === 0)
    } finally {
      globalThis.fetch = previous
      for (const [k, v] of before) {
        if (v === undefined) Deno.env.delete(k)
        else Deno.env.set(k, v)
      }
    }
  })
}
const activate = licenseHandler('activate')
fixture(
  'new activation requires a verified order, never a client claim',
  async (calls, responses) => {
    responses.push(verify, lemon, active)
    const res = await activate(request({ ...fields, operation: 'register', verified_order: '123' }))
    assert((await res.json()).success)
    assert(
      calls.length === 3 && calls[0].verified_order === null && calls[0].operation === 'activate' &&
        calls[2].verified_order === '300',
    )
  },
)
fixture('provider outage and missing configuration remain pending', async (calls, responses) => {
  responses.push(verify, null, verify)
  assert((await activate(request(fields))).status === 503)
  Deno.env.delete('LEMON_STORE_ID')
  assert((await activate(request(fields))).status === 503 && calls.length === 3)
})
fixture('different product does not issue a key', async (calls, responses) => {
  responses.push(verify, { ...lemon, meta: { ...lemon.meta, product_id: 201 } })
  assert(
    (await (await activate(request(fields))).json()).code === 'INVALID_LICENSE' &&
      calls.length === 2,
  )
})
fixture('existing device and both client payload formats', async (calls, responses) => {
  responses.push(active, active)
  assert(
    (await (await activate(request({ license_key: 'sample-1', device_id: 'device' }))).json())
      .success,
  )
  assert(
    (await (await licenseHandler('check')(request(fields))).json()).success && calls.length === 2,
  )
})
const event = {
  meta: { event_name: 'license_key_created' },
  data: { id: '300', attributes: { key: 'sample', status: 'inactive', ...lemon.meta } },
}
async function signed(body: unknown) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(env.LEMON_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify(body)))
  return request(
    body,
    Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join(''),
  )
}
fixture(
  'webhook verifies signature, retries storage errors and handles refunds',
  async (calls, responses) => {
    assert((await webhook(request(event, '0'.repeat(64)))).status === 401 && calls.length === 0)
    responses.push(null, { success: true }, { success: true })
    assert((await webhook(await signed(event))).status === 503)
    assert((await webhook(await signed(event))).status === 200 && calls[1].operation === 'register')
    const refund = {
      meta: { event_name: 'order_refunded' },
      data: { id: '300', attributes: { store_id: 100, status: 'refunded' } },
    }
    assert((await webhook(await signed(refund))).ok && calls[2].operation === 'revoke_order')
    assert(
      (await webhook(await signed({ ...event, meta: { ...event.meta, test_mode: true } }))).ok &&
        calls.length === 3,
    )
  },
)
fixture(
  'Minfan enforces opt-in, device authorization and an explicit payload allowlist',
  async (calls, responses) => {
    const payload = { ...fields, message: 'Budget', balance: 100, goals: ['private-name'] }
    assert((await minfan(request(payload))).status === 400 && calls.length === 0)
    responses.push({ success: false }, active, { choices: [{ message: { content: 'ok' } }] })
    assert((await minfan(request({ ...payload, consent: true }))).status === 403)
    assert((await minfan(request({ ...payload, consent: true }))).ok)
    const sent = JSON.stringify(calls[2])
    assert(sent.includes('100') && !sent.includes('private-name') && !sent.includes('sample-1'))
  },
)
