import { keys, commitStorage, withLedgerLock } from '@/services/storage'
/**
 * PWA Data Sync: localStorage <-> Cache Storage
 *
 * Best effort only. Some browsers isolate the installed app's cache.
 * A shared cache can populate an empty install, never replace an existing ledger.
 */

const CACHE_NAME = 'fanplanner-data-sync'
const SYNC_URL = '/__fanplanner_sync__'
const SYNC_META_KEY = '__fanplanner_sync_ts__'

/** Keys we sync (data + license + preferences). Include known keys and prefixes for dynamic ones. */
const SYNC_KEYS_EXACT = [
  'financial_tracker_transactions',
  'financial_tracker_pockets',
  'financial_tracker_goals',
  'financial_tracker_profile',
  'financial_tracker_theme',
  'fanplanner_card_edition',
  'fanplanner_chat_edition',
  'financial_tracker_tokens',
  'financial_tracker_usage',
  'financial_tracker_device_uuid',
  'financial_tracker_chat_history',
  'financial_tracker_avatar',
  'financial_tracker_goal_investment_activity',
  'fanplanner_language',
  'fanplanner_notification_read_ids',
  'fanplanner_notification_deleted_ids',
  'fanplanner_notification_pending_period',
  'financial-insight-dismissed',
]
function allowed(key: string) {
  return (
    SYNC_KEYS_EXACT.includes(key) ||
    key === keys.plans ||
    key === keys.splits ||
    key === keys.recurring ||
    key.startsWith('fanplanner_last_notified_')
  )
}

function getAllSyncableEntries(): Record<string, string> {
  const entries: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key || !allowed(key)) continue
    const value = localStorage.getItem(key)
    if (value !== null) entries[key] = value
  }
  return entries
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  if (window.matchMedia('(display-mode: standalone)').matches) return true
  if ((window.navigator as { standalone?: boolean }).standalone === true) return true
  return false
}

/**
 * Write current localStorage (syncable keys) to Cache Storage.
 * Call from browser context so that when user later opens PWA, we can restore.
 */
export async function syncLocalStorageToCache(): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    const entries = await withLedgerLock(getAllSyncableEntries)
    const payload = {
      ...entries,
      [SYNC_META_KEY]: String(Date.now()),
    }
    const cache = await caches.open(CACHE_NAME)
    await cache.put(
      new Request(SYNC_URL, { method: 'GET' }),
      new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  } catch {
    // ignore
  }
}

export type SyncResult = { applied: boolean; fullRestore: boolean }

/**
 * Read from Cache Storage and write into localStorage (only if we're in standalone
 * and either localStorage is empty for critical keys, or cache has license we don't).
 * Call BEFORE creating Pinia/stores so they see the restored data.
 * fullRestore: true = we wrote all cache data and caller should reload so stores re-read.
 */
export async function syncCacheToLocalStorage(): Promise<SyncResult> {
  if (typeof caches === 'undefined') return { applied: false, fullRestore: false }
  try {
    if (!isStandalone()) return { applied: false, fullRestore: false }
    const cache = await caches.open(CACHE_NAME)
    const res = await cache.match(new Request(SYNC_URL, { method: 'GET' }))
    if (!res) return { applied: false, fullRestore: false }
    const payload = Object.fromEntries(
      Object.entries(await res.json()).filter(([k, v]) => allowed(k) && typeof v === 'string'),
    ) as Record<string, string>
    return await withLedgerLock(() => {
      const token = 'financial_tracker_tokens'
      const uuid = 'financial_tracker_device_uuid'
      const financial = [
        keys.transactions,
        keys.pockets,
        keys.goals,
        keys.plans,
        keys.splits,
        keys.recurring,
        keys.activity,
      ]
      const empty = financial.every((key) => localStorage.getItem(key) === null)
      const changes: Record<string, string> = {}
      if (empty && financial.some((k) => payload[k])) {
        for (const [k, v] of Object.entries(payload)) {
          if (k !== token && k !== uuid && localStorage.getItem(k) === null) changes[k] = v
        }
      }
      // Never overwrite a device's ledger or its newer license with stale browser data.
      const device = localStorage.getItem(uuid)
      if (!localStorage.getItem(token) && payload[token] && (!device || device === payload[uuid])) {
        changes[token] = payload[token]
        if (!device && payload[uuid]) changes[uuid] = payload[uuid]
      }
      commitStorage(changes)
      const applied = Object.keys(changes).length > 0
      return { applied, fullRestore: applied && empty && financial.some((k) => changes[k]) }
    })
  } catch {
    return { applied: false, fullRestore: false }
  }
}

/**
 * Request persistent storage so the browser is less likely to evict our data.
 */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) {
      await navigator.storage.persist()
    }
  } catch {
    // ignore
  }
}

let syncToCacheScheduled: ReturnType<typeof setTimeout> | null = null

function scheduleSyncToCache(): void {
  if (syncToCacheScheduled) return
  syncToCacheScheduled = setTimeout(() => {
    syncToCacheScheduled = null
    syncLocalStorageToCache()
  }, 500)
}

/**
 * Start syncing localStorage → Cache when in browser (so installed PWA can restore).
 * Call once after app mount. Skips when in standalone.
 */
export function startPwaSyncToCache(): void {
  if (typeof window === 'undefined' || isStandalone()) return
  syncLocalStorageToCache()
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSyncToCache()
  })
  window.addEventListener('beforeunload', () => syncLocalStorageToCache())
  // pagehide fires on mobile when switching tab or adding to home; keeps cache fresh
  window.addEventListener('pagehide', () => syncLocalStorageToCache())
  // Periodic backup so cache is fresh when user installs/add-to-home from any browser
  setInterval(scheduleSyncToCache, 30 * 1000)
}
