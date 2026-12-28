import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useTokenStore } from './token'
import { companionAvatar, isPortrait, readPortrait } from '@/data/premiumAvatars'

const STORAGE_KEY = 'financial_tracker_profile'
export const AVATAR_STORAGE_KEY = 'financial_tracker_avatar'

export type NotificationFrequency = 'daily' | 'weekly' | 'monthly' | 'custom'

interface Profile {
  name: string
  phone: string
  avatar?: string
  notificationsEnabled: boolean
  notificationFrequency: NotificationFrequency
  notificationCustomDays: number
  /** Jam notifikasi format 24h, e.g. "09:00" */
  notificationTime: string
  showBalance: boolean
}

// Avatar is stored only in AVATAR_STORAGE_KEY so export/import never includes it.
function getStoredAvatar(): string {
  try {
    const v = localStorage.getItem(AVATAR_STORAGE_KEY)
    return typeof v === 'string' ? v : ''
  } catch {
    return ''
  }
}

function setStoredAvatar(value: string): boolean {
  try {
    if (value) {
      localStorage.setItem(AVATAR_STORAGE_KEY, value)
    } else {
      localStorage.removeItem(AVATAR_STORAGE_KEY)
    }
  } catch {
    return false
  }
  return true
}

export const useProfileStore = defineStore('profile', () => {
  const getInitialProfile = (): Profile => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored) as Record<string, unknown>
        const { avatar, ...rest } = parsed
        void avatar
        return {
          name: (rest.name as string) ?? 'User',
          phone: (rest.phone as string) ?? '',
          notificationsEnabled: rest.notificationsEnabled === true,
          notificationFrequency: (rest.notificationFrequency as NotificationFrequency) ?? 'daily',
          notificationCustomDays:
            typeof rest.notificationCustomDays === 'number'
              ? Math.max(1, Math.min(365, rest.notificationCustomDays))
              : 3,
          notificationTime:
            typeof rest.notificationTime === 'string' &&
            /^\d{2}:\d{2}$/.test(rest.notificationTime as string)
              ? (rest.notificationTime as string)
              : '09:00',
          avatar: getStoredAvatar(),
          showBalance: (rest.showBalance as boolean) ?? false,
        }
      }
    } catch {
      // Ignore parse errors
    }
    return {
      name: 'User',
      phone: '',
      notificationsEnabled: false,
      notificationFrequency: 'daily' as NotificationFrequency,
      notificationCustomDays: 3,
      notificationTime: '09:00',
      avatar: getStoredAvatar(),
      showBalance: false,
    }
  }

  const profile = ref<Profile>(getInitialProfile())

  const token = useTokenStore()
  const avatarUrl = computed(() => {
    const value = profile.value.avatar || ''
    if (isPortrait(value)) {
      const preset = readPortrait(value)
      return token.isLicenseActive && preset ? companionAvatar(preset.id, preset.tone) : ''
    }
    // Retire the original 100x100 gallery without deleting stored photos.
    return value.startsWith(
      'data:image/svg+xml,' +
        encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'),
    )
      ? ''
      : value
  })
  function updateProfile(updates: Partial<Profile>) {
    if (
      updates.avatar &&
      isPortrait(updates.avatar) &&
      (!token.isLicenseActive || !readPortrait(updates.avatar))
    )
      return false
    if (updates.avatar !== undefined && !setStoredAvatar(updates.avatar)) return false
    profile.value = { ...profile.value, ...updates }
    if (Object.keys(updates).some((key) => key !== 'avatar')) saveProfile()
    return true
  }

  // Persist only name/phone/notifications; never avatar (so export stays clean).
  function saveProfile() {
    try {
      const { avatar, ...toSave } = profile.value
      void avatar
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave))
    } catch {
      // Ignore storage errors
    }
  }

  return {
    profile,
    avatarUrl,
    reloadAvatar: () => {
      profile.value.avatar = getStoredAvatar()
    },
    updateProfile,
    reloadProfile: () => {
      profile.value = getInitialProfile()
    },
  }
})
