import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useTokenStore } from './token'
import { useToastStore } from './toast'
import i18n from '@/i18n'

export const editions = ['onyx', 'jade', 'merlot'] as const
export type Edition = (typeof editions)[number]
export type Palette = Edition | `#${string}`
export const editionKey = 'fanplanner_card_edition'
export const chatEditionKey = 'fanplanner_chat_edition'

function valid(value: unknown): value is Palette {
  return (
    editions.some((item) => item === value) ||
    (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
  )
}

function load(key: string) {
  try {
    const value = localStorage.getItem(key)
    if (valid(value)) return value
  } catch {
    // Use the default if storage is unavailable.
  }
}

// Dialogs are teleported outside the app shell, so they need their own palette.
export function themeAttrs(value?: Palette) {
  if (!valid(value)) return {}
  return value.startsWith('#')
    ? { 'data-edition': 'custom', style: { '--custom-tone': value } }
    : { 'data-edition': value }
}

export const useMembershipStore = defineStore('membership', () => {
  const token = useTokenStore()
  const saved = ref<Palette>(load(editionKey) ?? 'onyx')
  const override = ref(load(chatEditionKey))
  const theme = computed(() => (token.isLicenseActive ? saved.value : undefined))
  const edition = computed(() => themeAttrs(theme.value)['data-edition'])
  const chatOverride = computed(() => (token.isLicenseActive ? override.value : undefined))
  const chatTheme = computed(() => chatOverride.value ?? theme.value)
  const open = ref(false)
  const picker = ref(false)
  const browseExtras = ref(false)

  function save(key: string, value?: Palette) {
    if (!token.isLicenseActive || (value !== undefined && !valid(value))) return false
    try {
      if (value === undefined) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
      return true
    } catch {
      useToastStore().error(i18n.global.t('member.failed'))
      return false
    }
  }
  function apply(value: Palette) {
    if (!valid(value) || !save(editionKey, value)) return false
    saved.value = value
    return true
  }
  function applyChat(value?: Palette) {
    if (!save(chatEditionKey, value)) return false
    override.value = value
    return true
  }
  return {
    edition,
    theme,
    chatOverride,
    chatTheme,
    open,
    picker,
    browseExtras,
    apply,
    applyChat,
    reload() {
      saved.value = load(editionKey) ?? 'onyx'
      override.value = load(chatEditionKey)
    },
  }
})
