import { defineStore } from 'pinia'
import { ref } from 'vue'

const READ = 'fanplanner_notification_read_ids'
const HIDDEN = 'fanplanner_notification_deleted_ids'

function load(key: string): Set<string> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(list)) return new Set(list.filter(x => typeof x === 'string'))
  } catch {
    // The inbox can still work in memory when storage is unavailable.
  }
  return new Set()
}

function save(key: string, ids: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...ids]))
  } catch { /* Private browsing or storage full. */ }
}

// Replace only the earlier version of this day's alert. Never touch the ledger.
function replaceDay(ids: Set<string>, id: string) {
  for (const previous of ids) {
    if (previous.slice(0, 10) === id.slice(0, 10)) ids.delete(previous)
  }
  ids.add(id)
}

export const useNotificationStore = defineStore('notification', () => {
  const view = ref<'inbox' | 'settings' | null>(null)
  const read = ref(load(READ))
  const hidden = ref(load(HIDDEN))

  // Older versions stored YYYY-MM-DD without a transaction revision.
  function contains(set: Set<string>, id: string) {
    return set.has(id) || set.has(id.slice(0, 10))
  }

  function markRead(...ids: string[]) {
    ids.forEach(id => replaceDay(read.value, id))
    save(READ, read.value)
  }
  function hide(id: string) {
    replaceDay(hidden.value, id)
    save(HIDDEN, hidden.value)
  }
  function undo(id: string) {
    hidden.value.delete(id)
    save(HIDDEN, hidden.value)
  }
  function sync(event: StorageEvent) {
    if (event.key === READ) read.value = load(READ)
    if (event.key === HIDDEN) hidden.value = load(HIDDEN)
  }
  return {
    view, markRead, hide, undo, sync,
    isRead: (id: string) => contains(read.value, id),
    isHidden: (id: string) => contains(hidden.value, id),
  }
})
