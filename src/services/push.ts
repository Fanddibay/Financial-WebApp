import type { NotificationFrequency } from '@/stores/profile'
import { localDate } from '@/utils/localDate'
import { callFunction } from './licenseService'

export const pushStorageKey = 'fanplanner_push_installation_v1'
export type Reminder = { frequency: NotificationFrequency; time: string; days: number }
type Installation = {
  owner: string
  revision: number
  reminder: Reminder | null
  pending: boolean
  fingerprint?: string
  syncedAt?: number
}
export type PushStatus = 'local' | 'active' | 'off' | 'pending' | 'expired'

export function installation(): Installation | null {
  const value = localStorage.getItem(pushStorageKey)
  if (!value) return null
  const state = JSON.parse(value)
  if (!/^[a-f0-9]{64}$/.test(state?.owner) || !Number.isSafeInteger(state.revision)) {
    throw new Error('Invalid push state')
  }
  return state
}

function persist(state: Installation) {
  // The installation secret is intentionally outside profile sync and backups.
  localStorage.setItem(pushStorageKey, JSON.stringify(state))
}

export async function withPushLock<T>(work: () => Promise<T>) {
  return navigator.locks?.request ? await navigator.locks.request('fanplanner-push', work) : work()
}

export function lastReminderKey({ frequency, days }: Pick<Reminder, 'frequency' | 'days'>) {
  return 'fanplanner_last_notified_activity_' + frequency + (frequency === 'custom' ? '_' + days : '')
}

const api = (body: object) => callFunction('push-subscription', body, 10000)
let keyRequest: Promise<Uint8Array<ArrayBuffer>> | undefined

export function preparePush() {
  keyRequest ??= api({ action: 'config' }).then(({ publicKey }) => {
    if (typeof publicKey !== 'string' || !/^B[\w-]{86}$/.test(publicKey)) throw new Error('Invalid key')
    return Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  }).catch(error => {
    keyRequest = undefined
    throw error
  })
  return keyRequest
}

function newOwner() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function fingerprint(value: object) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
}

function revise(old: Installation | null, reminder: Reminder | null, fingerprint?: string): Installation {
  const state = {
    owner: old?.owner ?? newOwner(),
    revision: Math.max(Date.now(), (old?.revision ?? 0) + 1),
    pending: true, reminder, fingerprint,
  }
  persist(state)
  return state
}

// On a fresh installation Workbox may still be precaching when Save is tapped.
// Wait for the browser to activate the worker, with a limit for offline installs.
async function pushRegistration() {
  const workers = navigator.serviceWorker
  const existing = await workers.getRegistration()
  if (existing?.active) return existing
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      workers.ready,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Service worker not ready')), 25000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

// Called under one origin-wide lock. Only a user gesture may create a subscription.
// Persist intent before the network call so timeouts and offline edits can be reconciled.
export function syncPush(locale: string, edit?: Reminder | null): Promise<PushStatus> {
  return withPushLock(async (): Promise<PushStatus> => {
    const old = installation()
    if (!old && edit === undefined) return 'local'
    const reminder = edit === undefined ? old?.reminder : edit
    if (!reminder || Notification.permission !== 'granted') {
      if (!old || (!old.reminder && !old.pending)) return 'off'
      const state = old.reminder ? revise(old, null) : old
      try {
        const sub = await navigator.serviceWorker.getRegistration().then(reg => reg?.pushManager.getSubscription())
        await sub?.unsubscribe()
      } catch { /* The server can still revoke a missing browser subscription. */ }
      if (!navigator.onLine) return 'pending'
      try {
        const result = await api({ action: 'disable', owner: state.owner, revision: state.revision })
        if (result.active !== false) return 'pending'
        persist({ ...state, pending: false })
        return 'off'
      } catch { return 'pending' }
    }

    const registration = await pushRegistration()
    if (!registration?.active || !registration.pushManager) throw new Error('Service worker unavailable')
    let sub = await registration.pushManager.getSubscription()
    if (!sub) {
      if (!edit) return 'expired'
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: await preparePush(),
      })
    }

    // A switch of frequency during the upgrade must not produce another
    // reminder on a day already covered by the foreground scheduler.
    const today = localDate()
    const notified = (!old || old.pending) && Object.keys(localStorage).some(key =>
      key.startsWith('fanplanner_last_notified_activity_') && localStorage.getItem(key) === today,
    )
    const schedule = {
      ...reminder, days: reminder.frequency === 'custom' ? reminder.days : 1,
      locale: locale === 'en' ? 'en' : 'id', zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      lastLocalDay: notified ? today : null,
    }
    const subscription = sub.toJSON()
    const signature = await fingerprint({ ...schedule, lastLocalDay: undefined, subscription })
    if (!edit && !old?.pending && old?.fingerprint === signature &&
        Date.now() - (old.syncedAt ?? 0) < 86400000) return 'active'
    // Reuse the same revision on retry. A lost response may have followed a commit.
    const state = old?.pending && old.fingerprint === signature
      ? old : revise(old, reminder, signature)
    if (!navigator.onLine) return 'pending'
    try {
      const result = await api({
        action: 'save', owner: state.owner, revision: state.revision, schedule, subscription,
      })
      if (result.active !== true || !result.nextAt) return 'pending'
      persist({ ...state, pending: false, fingerprint: signature, syncedAt: Date.now() })
      return 'active'
    } catch { return 'pending' }
  })
}
