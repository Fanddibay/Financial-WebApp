type Action = 'activate' | 'check' | 'deactivate'
type Operation = Action | 'register' | 'disable' | 'revoke_order'
type Result = { success: boolean; code?: string; data?: { status: string; device_id: string } }

export function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Cache-Control': 'no-store',
    },
  })
}

export function required(name: string) {
  const value = Deno.env.get(name)
  if (!value) throw new Error('Configuration missing')
  return value
}

export async function rpc(
  operation: Operation,
  license_key: string | null,
  device: string | null,
  verified_order: string | null = null,
): Promise<Result> {
  const key = required('SUPABASE_SERVICE_ROLE_KEY')
  const response = await fetch(required('SUPABASE_URL') + '/rest/v1/rpc/license_operation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
    body: JSON.stringify({ operation, license_key, device, verified_order }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('Storage unavailable')
  const result = await response.json()
  if (typeof result?.success !== 'boolean') throw new Error('Unexpected response')
  return result
}

function id(value: unknown) {
  return (typeof value === 'number' || typeof value === 'string') &&
      /^[1-9]\d*$/.test(String(value))
    ? String(value)
    : null
}

function matchesProduct(store: unknown, product: unknown) {
  return id(store) === required('LEMON_STORE_ID') && id(product) === required('LEMON_PRODUCT_ID')
}

function validField(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256
}

async function verifyPurchase(key: string) {
  required('LEMON_STORE_ID')
  required('LEMON_PRODUCT_ID')
  const res = await fetch('https://api.lemonsqueezy.com/v1/licenses/validate', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({ license_key: key }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok && res.status !== 404) throw new Error('Provider unavailable')
  const body = await res.json()
  if (body?.valid === false) return null
  if (!res.ok || body?.valid !== true || !body.meta || !body.license_key) {
    throw new Error('Unexpected response')
  }
  const license = body.license_key
  const canonical = (s: string) => s.toUpperCase().replaceAll('-', '')
  if (
    !validField(license.key) || canonical(key) !== canonical(license.key) ||
    !['active', 'inactive'].includes(license.status) || license.test_mode === true ||
    !matchesProduct(body.meta.store_id, body.meta.product_id)
  ) return null
  return id(body.meta.order_id)
}

export function post(
  handler: (body: Record<string, unknown>, key: string, device: string) => Promise<Response>,
) {
  return async (req: Request) => {
    if (req.method === 'OPTIONS') return json({})
    if (req.method !== 'POST') return json({ success: false }, 405)
    const body = await req.json().catch(() => null)
    const key = body?.license_key ?? body?.licenseKey
    const device = body?.device_id ?? body?.deviceId
    if (!validField(key) || !validField(device)) {
      return json({ success: false, code: 'INVALID_REQUEST' }, 400)
    }
    try {
      return await handler(body, key.trim(), device)
    } catch {
      return json({ success: false, code: 'PENDING' }, 503)
    }
  }
}

export function licenseHandler(action: Action) {
  return post(async (_, key, device) => {
    let result = await rpc(action, key, device)
    if (action === 'activate' && result.code === 'VERIFY_PURCHASE') {
      const order = await verifyPurchase(key)
      if (!order) return json({ success: false, code: 'INVALID_LICENSE' })
      result = await rpc(action, key, device, order)
    }
    return json(result)
  })
}

async function signed(bytes: ArrayBuffer, signature: string) {
  const secret = new TextEncoder().encode(required('LEMON_WEBHOOK_SECRET'))
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false
  const key = await crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const mac = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16))
  return crypto.subtle.verify('HMAC', key, mac, bytes)
}

export async function webhook(req: Request) {
  if (req.method !== 'POST') return json({}, 405)
  try {
    const bytes = await req.arrayBuffer()
    if (!await signed(bytes, req.headers.get('x-signature') ?? '')) return json({}, 401)
    const { meta, data } = JSON.parse(new TextDecoder().decode(bytes))
    const a = data?.attributes
    if (!a || !meta?.event_name) return json({}, 400)
    if (meta.test_mode || a.test_mode || id(a.store_id) !== required('LEMON_STORE_ID')) {
      return json({ ignored: true })
    }
    let result: Result
    switch (meta.event_name) {
      case 'license_key_created':
      case 'license_key_updated':
        if (!matchesProduct(a.store_id, a.product_id)) return json({ ignored: true })
        if (
          !validField(a.key) || !id(a.order_id) ||
          !['active', 'inactive', 'disabled', 'expired'].includes(a.status)
        ) return json({}, 400)
        result = await rpc(
          a.disabled || ['disabled', 'expired'].includes(a.status) ? 'disable' : 'register',
          a.key,
          null,
          id(a.order_id),
        )
        break
      case 'order_refunded':
      case 'subscription_expired': {
        if (meta.event_name === 'order_refunded' && a.status !== 'refunded') {
          return json({ ignored: true })
        }
        const order = id(meta.event_name === 'order_refunded' ? data.id : a.order_id)
        if (!order) return json({}, 400)
        result = await rpc('revoke_order', null, null, order)
        break
      }
      default:
        return json({ ignored: true })
    }
    return result.success ? json({ success: true }) : json({ success: false }, 503)
  } catch {
    return json({ success: false }, 503)
  }
}
