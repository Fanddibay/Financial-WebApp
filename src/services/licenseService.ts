interface LicenseData {
  token: string
  device_id: string | null
  status: 'active' | 'inactive'
  activated_at: string | null
}
type Result = { success: true; data: LicenseData } | { success: false; code: string; error: string }

// Only public Supabase configuration belongs in the browser.
export async function callFunction(name: string, body: object, timeout = 20000) {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Unavailable')
  const headers = new Headers({ apikey: key, 'Content-Type': 'application/json' })
  if (!key.startsWith('sb_publishable_')) headers.set('Authorization', 'Bearer ' + key)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const res = await fetch(url + '/functions/v1/' + name, {
      method: 'POST',
      body: JSON.stringify(body),
      headers,
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) throw new Error('Unavailable')
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

const errors: Record<string, string> = {
  INACTIVE: 'Lisensi tidak aktif pada perangkat ini.',
  DEVICE_IN_USE: 'Lisensi sedang dipakai pada perangkat lain.',
  INVALID_LICENSE: 'Lisensi tidak valid untuk produk ini.',
}

async function request(
  action: 'activate' | 'deactivate' | 'check',
  licenseKey: string,
  deviceId: string,
): Promise<Result> {
  try {
    const body =
      action === 'activate'
        ? { license_key: licenseKey, device_id: deviceId }
        : { licenseKey, deviceId }
    const { success, data, code } = await callFunction(action + '-license', body)
    const valid =
      action === 'deactivate'
        ? data?.status === 'inactive' && data.device_id === null
        : data?.status === 'active' && data.device_id === deviceId
    if (success === true && valid && typeof data.token === 'string' && data.token)
      return { success, data }
    if (
      success === false &&
      typeof code === 'string' &&
      Object.prototype.hasOwnProperty.call(errors, code)
    ) {
      return { success: false, code, error: errors[code]! }
    }
  } catch {
    // An outage is not a revocation.
  }
  return {
    success: false,
    code: 'PENDING',
    error: 'Menunggu verifikasi lisensi. Coba lagi saat terhubung.',
  }
}

export const licenseService = {
  activateLicense: (key: string, device: string) => request('activate', key, device),
  deactivateLicense: (key: string, device: string) => request('deactivate', key, device),
  checkLicenseStatus: (key: string, device: string) => request('check', key, device),
}
