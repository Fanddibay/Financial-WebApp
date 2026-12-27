import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Transaction } from '@/types/transaction'
import { useNotificationStore } from '@/stores/notification'
import { activityDays, reminderWindow } from '../useNotification'

const today = '2026-01-02'
function tx(date: string, id = date): Transaction {
  return { id, date, createdAt: date, updatedAt: date, type: 'expense', description: 'Test', category: 'Food', amount: 12, pocketId: 'main' }
}

describe('activity notifications', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('groups only real book dates within seven days, without a synthetic fallback', () => {
    const old = tx('2025-12-26')
    const future = tx('2026-01-03')
    expect(activityDays([old, future], today)).toEqual([])
    const days = activityDays([old, future, tx(today), tx(today, '2'), tx('2025-12-27')], today)
    expect(days.map(day => [day.date, day.entries.length])).toEqual([[today, 2], ['2025-12-27', 1]])
  })

  it('persists read and hidden states without modifying the ledger, and reopens a day for new activity', () => {
    const rows = [tx(today)]
    const first = activityDays(rows, today)[0]!
    const inbox = useNotificationStore()
    inbox.markRead(first.id)
    inbox.hide(first.id)
    const fresh = useNotificationStore(createPinia())
    expect(fresh.isRead(first.id)).toBe(true)
    expect(fresh.isHidden(first.id)).toBe(true)
    const revised = activityDays([...rows, tx(today, '2')], today)[0]!
    expect(fresh.isHidden(revised.id)).toBe(false)
    expect(fresh.isRead(revised.id)).toBe(false)
    fresh.undo(first.id)
    expect(fresh.isHidden(first.id)).toBe(false)
    expect(rows).toEqual([tx(today)])
  })

  it('waits for the chosen time, including for a custom interval spanning new year', () => {
    const schedule = { notificationFrequency: 'custom', notificationCustomDays: 3, notificationTime: '09:30' } as const
    const now = new Date(2026, 0, 2, 9, 29)
    expect(reminderWindow(now, schedule, null)).toBeUndefined()
    now.setMinutes(30)
    expect(reminderWindow(now, schedule, '2025-12-31')).toBeUndefined()
    expect(reminderWindow(now, schedule, '2025-12-30')).toEqual({ start: '2025-12-31', today })
  })

  it('deduplicates daily, Monday-based weekly and calendar month reminders', () => {
    const now = new Date(2026, 0, 2, 18)
    for (const [frequency, start] of [['daily', today], ['weekly', '2025-12-29'], ['monthly', '2026-01-01']] as const) {
      const schedule = { notificationFrequency: frequency, notificationTime: '08:00', notificationCustomDays: 3 }
      expect(reminderWindow(now, schedule, null)?.start).toBe(start)
      expect(reminderWindow(now, schedule, start)).toBeUndefined()
    }
  })
})
