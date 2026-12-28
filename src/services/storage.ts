export const keys = {
  transactions: 'financial_tracker_transactions',
  pockets: 'financial_tracker_pockets',
  goals: 'financial_tracker_goals',
  splits: 'financial_tracker_splits',
  plans: 'financial_tracker_plans',
  recurring: 'financial_tracker_recurring',
  activity: 'financial_tracker_goal_investment_activity',
  profile: 'financial_tracker_profile',
  theme: 'financial_tracker_theme',
  language: 'fanplanner_language',
} as const

/** Never turn a damaged ledger into a new empty one on the next write. */
export function readList<T>(key: string): T[] {
  const raw = localStorage.getItem(key)
  if (raw === null) return []
  const list: unknown = JSON.parse(raw)
  if (
    !Array.isArray(list) ||
    list.some((row) => !row || typeof row !== 'object' || typeof row.id !== 'string')
  ) {
    throw new Error('Data lokal tidak valid. Data asli dipertahankan.')
  }
  return list
}

// Work inside the lock is synchronous so older browsers cannot interleave tasks in one tab.
export async function withLedgerLock<T>(work: () => T): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('fanplanner-ledger', async () => work())
  }
  return work()
}

/** Serialize before touching storage. Undo earlier writes if a later key hits quota. */
export function commitStorage(values: Record<string, string>): void {
  const changes = Object.entries(values)
    .map(([key, value]) => {
      const old = localStorage.getItem(key)
      return { key, old, value, growth: value.length - (old?.length ?? 0) }
    })
    .filter((c) => c.old !== c.value)
    .sort((a, b) => a.growth - b.growth)
  let written = 0
  try {
    for (const { key, value } of changes) {
      localStorage.setItem(key, value)
      written++
    }
  } catch (error) {
    for (const { key, old } of changes.slice(0, written).reverse()) {
      if (old === null) localStorage.removeItem(key)
      else localStorage.setItem(key, old)
    }
    throw error
  }
}

// randomUUID requires a secure context. LAN previews still expose getRandomValues.
export function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 15) | 64
  bytes[8] = (bytes[8]! & 63) | 128
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}
