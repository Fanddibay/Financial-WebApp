import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useProfileStore, type NotificationFrequency } from '@/stores/profile'
import { useNotificationStore } from '@/stores/notification'
import { useTransactionStore } from '@/stores/transaction'
import type { Transaction } from '@/types/transaction'
import type { ActivityDay } from '@/types/notification'
import { installation, lastReminderKey, pushStorageKey, syncPush, withPushLock, type PushStatus, type Reminder } from '@/services/push'
import { isBookDate, localDate } from '@/utils/localDate'

export function daysBefore(day: string, n: number) {
  const date = new Date(day + 'T12:00:00')
  date.setDate(date.getDate() - n)
  return localDate(date)
}

export function activityDays(rows: Transaction[], today: string): ActivityDay[] {
  const from = daysBefore(today, 6)
  const days = new Map<string, ActivityDay>()
  for (const row of rows) {
    const date = row.date.slice(0, 10)
    if (date > today || date < from) continue
    const day = days.get(date) ?? { id: '', date, entries: [] as Transaction[] }
    day.entries.push(row)
    days.set(date, day)
  }
  for (const day of days.values()) {
    day.entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    day.id = [day.date, day.entries.length, day.entries[0]?.createdAt].join('|')
  }
  return Array.from(days.values()).sort((a, b) => b.date.localeCompare(a.date))
}

interface Schedule {
  notificationTime: string
  notificationFrequency: NotificationFrequency
  notificationCustomDays: number
}

export function reminderWindow(now: Date, schedule: Schedule, last: string | null) {
  const { notificationTime: time, notificationFrequency: freq, notificationCustomDays: days } = schedule
  if (now.getHours() * 60 + now.getMinutes() < Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) return
  const today = localDate(now)
  let start = today
  if (freq === 'weekly') start = daysBefore(today, (now.getDay() + 6) % 7)
  if (freq === 'monthly') start = today.slice(0, 7) + '-01'
  if (freq === 'custom') start = daysBefore(today, days - 1)
  if (last && isBookDate(last) && last >= start && last <= today) return
  return { start, today }
}

export function useNotification() {
  const profile = useProfileStore()
  const ledger = useTransactionStore()
  const inbox = useNotificationStore()
  const { t, locale } = useI18n()
  const router = useRouter()
  const today = ref(localDate())
  const days = computed(() => activityDays(ledger.transactions, today.value).filter(day => !inbox.isHidden(day.id)))
  const unread = computed(() => days.value.filter(day => !inbox.isRead(day.id)))
  const supported = typeof Notification !== 'undefined' && 'serviceWorker' in navigator &&
    typeof Notification.requestPermission === 'function' && typeof ServiceWorkerRegistration !== 'undefined' &&
    'showNotification' in ServiceWorkerRegistration.prototype
  const pushSupported = supported && 'pushManager' in ServiceWorkerRegistration.prototype && !!crypto.subtle
  const permission = ref<NotificationPermission>(supported ? Notification.permission : 'default')
  const unavailable = ref(false)
  const status = ref<PushStatus>('local')
  const deviceReminder = ref<Reminder | null>()
  const zone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone)
  let checking = false

  // Preserve the old, device-only behavior until an explicit opt-in. Never run
  // it while a server edit is pending, even if the HTTP response was lost.
  async function localReminder(now: Date) {
    const settings = profile.profile
    if (!settings.notificationsEnabled || permission.value !== 'granted') return
    await withPushLock(async () => {
      if (installation()) return
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration?.active) return
      const key = lastReminderKey({
        frequency: settings.notificationFrequency, days: settings.notificationCustomDays,
      })
      const period = reminderWindow(now, settings, localStorage.getItem(key))
      if (!period || !ledger.transactions.some(tx => {
        const date = tx.date.slice(0, 10)
        return date >= period.start && date <= period.today
      })) return
      await registration.showNotification('Fanplanner', {
        body: t('inbox.reminder'), icon: '/fanplanner-192.png', tag: 'fanplanner-activity',
      })
      localStorage.setItem(key, period.today)
    })
  }

  async function check() {
    if (document.visibilityState !== 'visible' || checking) return
    const now = new Date()
    today.value = localDate(now)
    zone.value = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!supported) return
    permission.value = Notification.permission
    checking = true
    try {
      if (installation()) {
        status.value = pushSupported ? await syncPush(locale.value) : 'expired'
        deviceReminder.value = installation()?.reminder
      } else {
        deviceReminder.value = undefined
        status.value = 'local'
        await localReminder(now)
      }
      unavailable.value = false
    } catch {
      unavailable.value = true
    } finally {
      checking = false
    }
  }

  async function saveReminder(edit: Reminder | null) {
    if (edit && !pushSupported) return false
    if (edit) {
      // iOS requires the permission prompt to start inside the Save gesture.
      permission.value = Notification.permission === 'default'
        ? await Notification.requestPermission() : Notification.permission
      if (permission.value !== 'granted') return false
    }
    status.value = await syncPush(locale.value, edit)
    deviceReminder.value = installation()?.reminder
    unavailable.value = false
    return true
  }

  function syncTabs(event: StorageEvent) {
    inbox.sync(event)
    if (event.key === 'financial_tracker_profile') profile.reloadProfile()
    if (event.key === pushStorageKey) void check()
  }

  function openFromNotification(event: MessageEvent) {
    if (event.data?.type === 'fanplanner-open-inbox') inbox.view = 'inbox'
  }
  const stop = router.afterEach((to, from, failure) => {
    if (!failure && to.path !== from.path) inbox.view = null
  })
  let timer: number
  watch(locale, check)
  watch(() => ledger.transactions.length, () => { if (status.value === 'local') void check() })
  onMounted(() => {
    // A cold start from a notification can mount the shell before Vue Router
    // finishes resolving the lazy-loaded home route.
    void router.isReady().then(() => {
      if (router.currentRoute.value.query.notifications !== '1') return
      inbox.view = 'inbox'
      const query = { ...router.currentRoute.value.query }
      delete query.notifications
      return router.replace({ query })
    })
    document.addEventListener('visibilitychange', check)
    window.addEventListener('storage', syncTabs)
    window.addEventListener('online', check)
    navigator.serviceWorker?.addEventListener('message', openFromNotification)
    void check()
    timer = window.setInterval(check, 60000)
  })
  onUnmounted(() => {
    stop()
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('storage', syncTabs)
    window.removeEventListener('online', check)
    navigator.serviceWorker?.removeEventListener('message', openFromNotification)
    window.clearInterval(timer)
  })
  return { days, unread, today, supported: pushSupported, permission, unavailable, status, deviceReminder, zone, saveReminder, check }
}
