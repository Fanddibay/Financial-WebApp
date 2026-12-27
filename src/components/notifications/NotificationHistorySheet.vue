<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Bell, BellRing, CheckCheck, ChevronRight, Eye, EyeOff, ReceiptText, Settings2, X } from '@lucide/vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useNotification, daysBefore } from '@/composables/useNotification'
import { useNotificationStore } from '@/stores/notification'
import { useProfileStore, type NotificationFrequency } from '@/stores/profile'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore } from '@/stores/goal'
import { preparePush } from '@/services/push'
import { formatIDR } from '@/utils/currency'
import type { ActivityDay } from '@/types/notification'
import type { Transaction } from '@/types/transaction'

const { t, locale } = useI18n()
const router = useRouter()
const inbox = useNotificationStore()
const profile = useProfileStore()
const pockets = usePocketStore()
const goals = useGoalStore()
const { days, unread, today, supported, permission, unavailable, status, deviceReminder, zone, saveReminder, check } = useNotification()

const selected = ref('')
const filter = ref('all')
const visibleDays = computed(() => filter.value === 'all' ? days.value : unread.value)
const activeDay = computed(() => days.value.find(day => day.date === selected.value))
const detail = ref<Transaction>()
const hidden = ref('')
const reveal = ref(false)
const limit = ref(40)
const browserEnabled = computed(() => {
  const optedIn = deviceReminder.value === undefined ? profile.profile.notificationsEnabled : !!deviceReminder.value
  return supported && optedIn && permission.value === 'granted'
})
const reminderLabel = computed(() => {
  if (status.value === 'pending') return t('inbox.waiting')
  if (!browserEnabled.value) return t('inbox.off')
  if (status.value === 'expired' || unavailable.value) return t('inbox.reconnect')
  if (status.value === 'local') return t('inbox.local')
  return t('inbox.active', { time: deviceReminder.value?.time ?? profile.profile.notificationTime })
})
const enabled = ref(false)
const frequency = ref<NotificationFrequency>('daily')
const time = ref('09:00')
const interval = ref(3)
const saving = ref(false)
const warning = ref('')
const frequencies = ['daily', 'weekly', 'monthly', 'custom'] as const
const labels = { daily: 'frequencyDaily', weekly: 'frequencyWeekly', monthly: 'frequencyMonthly', custom: 'frequencyCustom' }
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value === 'id' ? 'id-ID' : 'en-GB', {
  weekday: 'short', day: 'numeric', month: 'short',
}))

watch(() => inbox.view, view => {
  filter.value = 'all'
  selected.value = ''
  detail.value = undefined
  hidden.value = ''
  if (view === 'settings') {
    void check()
    if (supported && permission.value !== 'denied' && navigator.onLine) {
      void preparePush().catch(() => { /* Show an actionable error only on Save. */ })
    }
    const settings = profile.profile
    enabled.value = browserEnabled.value
    frequency.value = deviceReminder.value?.frequency ?? settings.notificationFrequency
    time.value = deviceReminder.value?.time ?? settings.notificationTime
    interval.value = deviceReminder.value?.days ?? settings.notificationCustomDays
    warning.value = ''
  }
})

function label(date: string) {
  if (date === today.value) return t('notificationCenter.relativeToday')
  if (date === daysBefore(today.value, 1)) return t('notificationCenter.relativeYesterday')
  return dateFormat.value.format(new Date(date + 'T12:00:00'))
}

function openDay(day: ActivityDay) {
  goals.fetchGoals()
  inbox.markRead(day.id)
  reveal.value = profile.profile.showBalance
  limit.value = 40
  selected.value = day.date
}

function amount(n: number) {
  return reveal.value ? formatIDR(n) : '••••••'
}

const summary = computed(() => {
  let income = 0
  let expense = 0
  const categories = new Map<string, number>()
  for (const tx of activeDay.value?.entries ?? []) {
    if (tx.type === 'income') income += tx.amount
    if (tx.type === 'expense') {
      expense += tx.amount
      categories.set(tx.category, (categories.get(tx.category) ?? 0) + tx.amount)
    }
  }
  const top = [...categories].sort((a, b) => b[1] - a[1])[0]?.[0]
  return { income, expense, top }
})

function destination(tx: Transaction) {
  const id = tx.goalId || tx.transferToGoalId
  if (id) return goals.getGoalById(id)?.name
  const pocket = pockets.getPocketById(tx.transferToPocketId || tx.pocketId)
  return pocket?.type === 'main' && pocket.name === 'Main Pocket' ? t('pocket.mainPocket') : pocket?.name
}

async function save() {
  if (saving.value) return
  saving.value = true
  try {
    if (!Number.isInteger(interval.value) || interval.value < 1 || interval.value > 365) {
      if (enabled.value && frequency.value === 'custom') return
      interval.value = profile.profile.notificationCustomDays
    }
    if (!time.value) time.value = profile.profile.notificationTime
    warning.value = ''
    const edit = enabled.value ? { frequency: frequency.value, time: time.value, days: interval.value } : null
    if (!(await saveReminder(edit))) {
      warning.value = t(permission.value === 'denied' ? 'inbox.denied' : 'inbox.unsupported')
      return
    }
    profile.updateProfile({
      notificationsEnabled: enabled.value,
      notificationTime: time.value,
      notificationFrequency: frequency.value,
      notificationCustomDays: interval.value,
    })
    if (status.value !== 'pending' && inbox.view === 'settings') inbox.view = 'inbox'
  } catch {
    warning.value = t('inbox.failed')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <button class="header-control inbox-trigger relative" type="button"
    :aria-label="t('inbox.bell', { count: unread.length })" aria-haspopup="dialog"
    :aria-expanded="inbox.view !== null" @click="inbox.view = 'inbox'">
    <Bell :size="19" />
    <span v-if="unread.length" aria-hidden="true">{{ unread.length }}</span>
  </button>

  <BottomSheet :is-open="inbox.view === 'inbox'" :title="t('notificationCenter.title')" :subtitle="t('inbox.recent')"
    @close="inbox.view = null">
    <template #header-actions>
      <button class="inbox-icon" :aria-label="t('inbox.settings')" @click="inbox.view = 'settings'"><Settings2 :size="20" /></button>
    </template>
    <template v-if="days.length" #headerBottom>
      <SegmentControl v-model="filter" :label="t('mobile.filters')" :options="[
        {value:'all',label:t('mobile.all')}, {value:'unread',label:t('mobile.unread') + ' (' + unread.length + ')'},
      ]" />
    </template>
    <div class="inbox">
      <div v-if="days.length" class="mb-2 flex flex-wrap items-center justify-between gap-x-2 text-sm">
        <strong>{{ unread.length ? t('inbox.unread', { count: unread.length }) : t('inbox.read') }}</strong>
        <button v-if="unread.length" class="inbox-link" @click="inbox.markRead(...unread.map(day => day.id))">
          <CheckCheck :size="17" /> {{ t('inbox.markAll') }}
        </button>
      </div>
      <TransitionGroup v-if="visibleDays.length" name="activity" tag="div">
        <div v-for="day in visibleDays" :key="day.id" class="activity" :class="{ fresh: !inbox.isRead(day.id) }">
          <button class="flex min-w-0 flex-1 items-center gap-3 text-left" @click="openDay(day)">
            <span class="inbox-icon"><ReceiptText :size="19" /></span>
            <span class="min-w-0 flex-1">
              <strong>{{ label(day.date) }}</strong>
              <span class="block text-sm text-[var(--muted)]">{{ t(day.entries.length === 1 ? 'inbox.one' : 'inbox.count', { count: day.entries.length }) }}</span>
            </span>
            <ChevronRight :size="16" />
          </button>
          <button class="inbox-icon" :aria-label="t('inbox.dismiss', { day: label(day.date) })"
            @click="hidden = day.id; inbox.hide(day.id)"><X :size="16" /></button>
        </div>
      </TransitionGroup>
      <div v-else-if="days.length" role="status" class="flex flex-col items-center gap-3 py-6 text-center">
        <CheckCheck :size="30" />
        <BaseButton @click="filter='all'">{{ t('mobile.all') }} ({{ days.length }})</BaseButton>
      </div>
      <div v-else class="flex flex-col items-center gap-3 py-6 text-center">
        <span class="inbox-icon bg-[var(--latte)] text-[#543824]"><Bell :size="21" /></span>
        <h3 class="text-lg font-bold">{{ t('notificationCenter.emptyTitle') }}</h3>
        <p class="max-w-xs text-sm text-[var(--muted)]">{{ t('inbox.empty') }}</p>
        <BaseButton @click="inbox.view = null; router.push('/transactions/new')">{{ t('home.addTransaction') }}</BaseButton>
      </div>
      <div v-if="hidden" role="status" class="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[var(--subtle)] px-3 text-sm">
        {{ t('inbox.hidden') }}
        <button class="inbox-link" @click="inbox.undo(hidden); hidden = ''">{{ t('inbox.undo') }}</button>
      </div>
    </div>
    <template #footer>
      <button class="flex w-full items-center gap-3 text-left text-sm font-semibold" @click="inbox.view = 'settings'">
        <BellRing :size="19" /> {{ t('inbox.settings') }}
        <span class="ml-auto text-xs text-[var(--muted)]">{{ reminderLabel }}</span>
        <ChevronRight :size="16" />
      </button>
    </template>
  </BottomSheet>

  <BottomSheet :is-open="inbox.view === 'settings'" :title="t('inbox.settings')" @close="inbox.view = null">
    <form id="reminder-settings" class="space-y-4" @submit.prevent="save">
      <label class="flex min-h-11 items-center justify-between gap-3 font-semibold">
        {{ t('inbox.device') }}
        <input v-model="enabled" type="checkbox" role="switch" class="reminder-switch"
          :disabled="!supported || permission === 'denied' || saving" />
      </label>
      <p class="rounded-2xl bg-[var(--subtle)] p-4 text-sm leading-relaxed text-[var(--muted)]">
        {{ !supported ? t('inbox.unsupported') : permission === 'denied' ? t('inbox.denied') : t('inbox.hint') }}
        <span v-if="browserEnabled && status === 'local'" class="mt-2 block font-medium text-[var(--ink)]">{{ t('inbox.upgrade') }}</span>
      </p>
      <template v-if="enabled">
        <label class="block text-sm font-medium">{{ t('settings.notificationFrequency') }}
          <select v-model="frequency" :disabled="saving" class="reminder-field">
            <option v-for="key in frequencies" :key="key" :value="key">{{ t('settings.' + labels[key]) }}</option>
          </select>
        </label>
        <label v-if="frequency === 'custom'" class="block text-sm font-medium">{{ t('settings.frequencyCustomHelper') }}
          <input v-model.number="interval" :disabled="saving" class="reminder-field" type="number" min="1" max="365" step="1" required />
        </label>
        <label class="block text-sm font-medium">{{ t('settings.notificationTime') }}
          <input v-model="time" :disabled="saving" class="reminder-field" type="time" required />
        </label>
        <p class="text-sm text-[var(--muted)]">
          {{ zone.replace(/_/g, ' ') }}
          <span v-if="frequency === 'weekly'"> · {{ t('inbox.weekly') }}</span>
          <span v-if="frequency === 'monthly'"> · {{ t('inbox.monthly') }}</span>
        </p>
      </template>
      <Transition name="push-status">
        <p v-if="warning || unavailable || status === 'pending' || status === 'expired'" role="status"
          class="text-sm font-medium text-[var(--coffee)]">
          {{ warning || t(status === 'pending' ? 'inbox.pending' : status === 'expired' ? 'inbox.expired' : 'inbox.failed') }}
        </p>
      </Transition>
    </form>
    <template #footer>
      <div class="flex gap-2">
        <BaseButton class="flex-1" variant="secondary" @click="inbox.view = 'inbox'">{{ t('notificationCenter.title') }}</BaseButton>
        <BaseButton v-if="supported && permission !== 'denied'" class="flex-1" :loading="saving" type="submit" form="reminder-settings">{{ t('common.save') }}</BaseButton>
      </div>
    </template>
  </BottomSheet>

  <BottomSheet :is-open="!!activeDay" :title="activeDay ? label(activeDay.date) : ''" @close="selected = ''">
    <template #header-actions>
      <button class="inbox-icon" :aria-label="t(reveal ? 'home.hideBalance' : 'home.showBalance')" @click="reveal = !reveal">
        <component :is="reveal ? EyeOff : Eye" :size="19" />
      </button>
    </template>
    <div v-if="activeDay" class="space-y-3">
      <div class="rounded-2xl bg-[#f5e8da] p-4 text-[#36261b]">
        <div class="flex flex-wrap gap-3 [overflow-wrap:anywhere]">
          <p v-for="key in (['income', 'expense'] as const)" :key="key" class="min-w-0 flex-auto">
            <span class="block text-sm">{{ t('inbox.' + key) }}</span><strong>{{ amount(summary[key]) }}</strong>
          </p>
        </div>
        <p v-if="summary.top" class="mt-3 border-t border-black/10 pt-3 text-sm [overflow-wrap:anywhere]">{{ t('inbox.top', { category: summary.top }) }}</p>
      </div>
      <button v-for="tx in activeDay.entries.slice(0, limit)" :key="tx.id"
        class="flex w-full items-center gap-3 py-1 text-left text-sm" @click="detail = tx">
        <span class="min-w-0 flex-1">
          <strong class="block truncate">{{ tx.description || tx.category }}</strong>
          <span class="block truncate text-[var(--muted)]">{{ destination(tx) || tx.category }}</span>
        </span>
        <strong class="max-w-[49%] text-right [overflow-wrap:anywhere]">{{ tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : '↔' }}{{ amount(tx.amount) }}</strong>
        <ChevronRight :size="15" />
      </button>
      <button v-if="activeDay.entries.length > limit" class="inbox-link" @click="limit += 40">{{ t('inbox.more') }}</button>
    </div>
    <template #footer>
      <BaseButton variant="secondary" class="w-full" @click="selected = ''">{{ t('notificationCenter.back') }}</BaseButton>
    </template>
  </BottomSheet>

  <BottomSheet :is-open="!!detail" :title="detail ? t('inbox.' + detail.type) : ''" @close="detail = undefined">
    <div v-if="detail" class="space-y-2 [overflow-wrap:anywhere]">
      <h3 class="text-2xl font-bold">{{ amount(detail.amount) }}</h3>
      <p>{{ detail.description }}</p>
      <p class="text-sm text-[var(--muted)]">{{ [detail.category, destination(detail), label(detail.date.slice(0,10))].filter(Boolean).join(' · ') }}</p>
    </div>
  </BottomSheet>
</template>

<style scoped>
.inbox-trigger span {
  position: absolute; top: -4px; right: -4px; border: 2px solid var(--paper); border-radius: 50%;
  background: var(--ink); color: var(--paper); font: 700 10px/16px 'Inter Variable'; width: 20px;
}
.inbox-icon, .inbox-link { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; flex: none }
.inbox-icon { width: 44px; border-radius: 50% }
button.inbox-icon { color: var(--muted) }
button.inbox-icon:hover, .activity .inbox-icon:first-child { background: var(--subtle) }
.inbox-link { font-size: 13px; font-weight: 600; gap: 6px; color: var(--coffee) }
.activity { display: flex; align-items: center; padding-block: 10px }
.activity + .activity { border-top: 1px solid var(--line) }
.activity strong { font-size: 15px; font-weight: 550 }
.fresh strong { font-weight: 720 }
.fresh strong::after { content: ''; display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin: 0 0 2px 8px; background: var(--coffee) }
.fresh .inbox-icon:first-child { color: #66472d; background: var(--latte) }
.activity-move, .activity-leave-active { transition: opacity .16s, transform .22s var(--ease-out) }
.activity-leave-to { opacity: 0; transform: translateX(14px) }
@media (prefers-reduced-motion: no-preference) {
  .push-status-enter-active { transition: opacity .16s, transform .16s var(--ease-out) }
  .push-status-enter-from { opacity: 0; transform: translateY(4px) }
}
.reminder-field {
  display: block; width: 100%; min-width: 0; min-height: 48px; margin-top: 6px; border-radius: 14px;
  border: 1px solid var(--line); color: var(--ink); background-color: var(--paper); padding-inline: 14px;
}
.reminder-switch {
  appearance: none; min-width: 46px; height: 28px; border-radius: 16px; border: 0; background: var(--muted); padding: 3px;
}
.reminder-switch::before { content: ''; display: block; width: 22px; height: 22px; border-radius: 50%; background: var(--paper); transition: transform .2s var(--ease-out) }
.reminder-switch:checked { background: var(--ink); background-image: none }
.reminder-switch:checked::before { transform: translateX(18px) }
.reminder-switch:disabled { opacity: .5 }
</style>
