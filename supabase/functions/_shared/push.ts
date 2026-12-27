import { json, required } from './license.ts'

export const tokenPattern = /^[a-f0-9]{64}$/

// Never forward requests to an arbitrary URL supplied by a client, even on redirect.
export function allowedEndpoint(url: unknown): url is string {
  return typeof url === 'string' && url.length <= 2048 &&
    /^https:\/\/(?:web\.push\.apple\.com\/|fcm\.googleapis\.com\/(?:fcm\/send|wp)\/|updates\.push\.services\.mozilla\.com\/wpush\/v[12]\/)[A-Za-z0-9_:.~=-]{8,}$/.test(url)
}

export async function rpc<T>(name: 'init' | 'save' | 'claim' | 'finish', args: object): Promise<T> {
  const key = required('SUPABASE_SERVICE_ROLE_KEY')
  const response = await fetch(required('SUPABASE_URL') + '/rest/v1/rpc/fp_push_' + name, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw json({ success: false }, response.status === 403 ? 403 : 503)
  }
  return response.status === 204 ? undefined as T : response.json()
}

export type Vapid = { publicKey: string; privateKey: string; subject: string }

export async function vapid(create = false): Promise<Vapid> {
  const p_url = required('SUPABASE_URL')
  const existing = await rpc<Vapid | null>('init', { p_url, p_keys: null })
  if (existing) return existing
  if (!create) throw new Error('Push has not been initialized')
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'],
  )
  const bytes = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const publicKey = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  const privateKey = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d
  // Concurrent first requests always use the winning pair returned by Vault.
  return rpc('init', { p_url, p_keys: { publicKey, privateKey, subject: p_url } })
}
