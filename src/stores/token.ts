import { newId } from '@/services/storage'
import { localDate } from '@/utils/localDate'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { licenseService } from '@/services/licenseService'

const STORAGE_KEY = 'financial_tracker_tokens'
const USAGE_KEY = 'financial_tracker_usage'
const DEVICE_UUID_KEY = 'financial_tracker_device_uuid'

interface TokenState {
  licenseToken: string | null
  historyToken: string | null
  licenseActivatedAt: string | null
  historyImportedAt: string | null
  deviceId: string | null
}

interface UsageState {
  receiptScans: number
  textInputs: number
  chatMessages: number
  manualForms: number
  splitBillLastUsedAt: string | null
  lastResetDate: string
}

export const useTokenStore = defineStore('token', () => {
  // Initialize from localStorage
  const getInitialState = (): TokenState => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        return JSON.parse(stored)
      }
    } catch {
      // Ignore parse errors
    }
    return {
      licenseToken: null,
      historyToken: null,
      licenseActivatedAt: null,
      historyImportedAt: null,
      deviceId: null,
    }
  }

  const getInitialUsage = (): UsageState => {
    try {
      const stored = localStorage.getItem(USAGE_KEY)
      if (stored) {
        const usage = JSON.parse(stored)
        // Reset usage if it's a new day
        const today = localDate()
        if (usage.lastResetDate !== today) {
          return {
            receiptScans: 0,
            textInputs: 0,
            chatMessages: 0,
            manualForms: 0,
            splitBillLastUsedAt:
              typeof usage.splitBillLastUsedAt === 'string' ? usage.splitBillLastUsedAt : null,
            lastResetDate: today,
          }
        }
        return {
          ...usage,
          manualForms: typeof usage.manualForms === 'number' ? usage.manualForms : 0,
          splitBillLastUsedAt:
            typeof usage.splitBillLastUsedAt === 'string' ? usage.splitBillLastUsedAt : null,
        }
      }
    } catch {
      // Ignore parse errors
    }
    const today = localDate()
    return {
      receiptScans: 0,
      textInputs: 0,
      chatMessages: 0,
      manualForms: 0,
      splitBillLastUsedAt: null,
      lastResetDate: today,
    }
  }

  const tokenState = ref<TokenState>(getInitialState())
  const usageState = ref<UsageState>(getInitialUsage())

  // Keep the last verified local entitlement during outages. Paid server
  // operations always verify the key and its binding again on the server.
  const device = getOrCreateDeviceId()
  const licenseStatus = ref<'active' | 'inactive' | 'checking' | 'error'>(
    tokenState.value.licenseToken && tokenState.value.deviceId === device ? 'active' : 'inactive',
  )
  const isLicenseActive = computed(
    () =>
      licenseStatus.value === 'active' &&
      !!tokenState.value.licenseToken &&
      tokenState.value.deviceId === device,
  )
  let revision = 0
  const accountType = computed(() => (isLicenseActive.value ? 'premium' : 'basic'))

  function saveLicense(licenseToken: string | null, licenseActivatedAt: string | null) {
    const next = {
      ...tokenState.value,
      licenseToken,
      licenseActivatedAt,
      deviceId: licenseToken ? device : null,
    }
    licenseStatus.value = licenseToken ? 'active' : 'inactive'
    tokenState.value = next
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return { success: true }
    } catch {
      return {
        success: false,
        error:
          'Status di server berubah. Penyimpanan lokal penuh, simpan kunci lisensi untuk verifikasi ulang.',
      }
    }
  }

  function saveUsage() {
    try {
      localStorage.setItem(USAGE_KEY, JSON.stringify(usageState.value))
    } catch {
      // Ignore storage errors
    }
  }

  // Normalize license key: trim whitespace, convert to uppercase, remove extra spaces
  // Keep the separators in Lemon Squeezy license keys.
  // No format validation - all validation is done by backend
  function normalizeLicenseKey(key: string): string {
    if (!key) return ''
    // Trim and uppercase, remove spaces, but preserve dashes
    return key.trim().toUpperCase().replace(/\s+/g, '')
  }

  // Minimal frontend validation - only checks if key is not empty after normalization
  // All other validation is delegated to backend
  function validateLicenseKeyInput(key: string): { valid: boolean; error?: string } {
    const normalized = normalizeLicenseKey(key)
    if (!normalized) {
      return { valid: false, error: 'Please enter your license key before continuing.' }
    }
    return { valid: true }
  }

  function getOrCreateDeviceId(): string {
    const id = localStorage.getItem(DEVICE_UUID_KEY) || tokenState.value.deviceId || newId()
    if (!localStorage.getItem(DEVICE_UUID_KEY)) {
      try {
        localStorage.setItem(DEVICE_UUID_KEY, id)
      } catch {
        return id
      }
    }
    return id
  }

  async function activateLicense(key: string) {
    const normalized = normalizeLicenseKey(key)
    const validation = validateLicenseKeyInput(normalized)
    if (!validation.valid) return { success: false, error: validation.error }
    const previous = licenseStatus.value
    const current = ++revision
    licenseStatus.value = 'checking'
    const result = await licenseService.activateLicense(normalized, device)
    if (current !== revision) return { success: false }
    if (!result.success) {
      licenseStatus.value = previous === 'active' ? 'active' : 'error'
      return result
    }
    return saveLicense(result.data.token, result.data.activated_at ?? new Date().toISOString())
  }

  async function deactivateLicense() {
    const key = tokenState.value.licenseToken
    if (!key) return { success: false, error: 'Tidak ada lisensi aktif.' }
    const current = ++revision
    const result = await licenseService.deactivateLicense(key, device)
    if (current !== revision) return { success: false }
    if (!result.success && result.code !== 'INACTIVE') return result
    return saveLicense(null, null)
  }

  async function checkLicenseStatus() {
    // The online listener in main.ts retries when connectivity returns.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    const key = tokenState.value.licenseToken
    if (!key || tokenState.value.deviceId !== device || licenseStatus.value === 'checking') return
    const current = revision
    const result = await licenseService.checkLicenseStatus(key, device)
    if (current !== revision || getInitialState().licenseToken !== key) return
    if (result.success) licenseStatus.value = 'active'
    else if (result.code === 'INACTIVE') saveLicense(null, null)
  }

  function onStorageChange(event: StorageEvent) {
    if (event.key === USAGE_KEY) usageState.value = getInitialUsage()
    if (event.key !== STORAGE_KEY && event.key !== null) return
    revision++
    tokenState.value = getInitialState()
    licenseStatus.value =
      tokenState.value.deviceId === device && tokenState.value.licenseToken ? 'active' : 'inactive'
    if (isLicenseActive.value) void checkLicenseStatus()
  }

  function refreshUsage() {
    if (usageState.value.lastResetDate !== localDate()) usageState.value = getInitialUsage()
  }

  const MAX_BASIC_USAGE = 3
  const MAX_MANUAL_FORM_BASIC = 10
  const SPLIT_BILL_LIMIT_BASIC = 1
  const SPLIT_BILL_COOLDOWN_DAYS = 3
  const DAY_MS = 24 * 60 * 60 * 1000

  function getSplitBillUsageInfo(): {
    canUse: boolean
    used: number
    limit: number
    daysRemaining: number
    nextAvailableAt: string | null
  } {
    if (isLicenseActive.value) {
      return {
        canUse: true,
        used: 0,
        limit: SPLIT_BILL_LIMIT_BASIC,
        daysRemaining: 0,
        nextAvailableAt: null,
      }
    }

    const lastUsedAt = usageState.value.splitBillLastUsedAt
    if (!lastUsedAt) {
      return {
        canUse: true,
        used: 0,
        limit: SPLIT_BILL_LIMIT_BASIC,
        daysRemaining: 0,
        nextAvailableAt: null,
      }
    }

    const last = new Date(lastUsedAt).getTime()
    if (!Number.isFinite(last)) {
      return {
        canUse: true,
        used: 0,
        limit: SPLIT_BILL_LIMIT_BASIC,
        daysRemaining: 0,
        nextAvailableAt: null,
      }
    }

    const cooldownMs = SPLIT_BILL_COOLDOWN_DAYS * DAY_MS
    const elapsed = Date.now() - last
    if (elapsed >= cooldownMs) {
      return {
        canUse: true,
        used: 0,
        limit: SPLIT_BILL_LIMIT_BASIC,
        daysRemaining: 0,
        nextAvailableAt: null,
      }
    }

    const remainingMs = cooldownMs - elapsed
    const daysRemaining = Math.max(1, Math.ceil(remainingMs / DAY_MS))
    return {
      canUse: false,
      used: 1,
      limit: SPLIT_BILL_LIMIT_BASIC,
      daysRemaining,
      nextAvailableAt: new Date(last + cooldownMs).toISOString(),
    }
  }

  function canUseSplitBill(): boolean {
    refreshUsage()
    return getSplitBillUsageInfo().canUse
  }

  function recordSplitBillUse() {
    refreshUsage()
    if (!isLicenseActive.value) {
      usageState.value.splitBillLastUsedAt = new Date().toISOString()
      saveUsage()
    }
  }

  function canUseReceiptScan(): boolean {
    refreshUsage()
    if (isLicenseActive.value) return true
    return usageState.value.receiptScans < MAX_BASIC_USAGE
  }

  function canUseTextInput(): boolean {
    refreshUsage()
    if (isLicenseActive.value) return true
    return usageState.value.textInputs < MAX_BASIC_USAGE
  }

  function canUseChat(): boolean {
    refreshUsage()
    if (isLicenseActive.value) return true
    return usageState.value.chatMessages < MAX_BASIC_USAGE
  }

  function canUseManualForm(): boolean {
    refreshUsage()
    if (isLicenseActive.value) return true
    return usageState.value.manualForms < MAX_MANUAL_FORM_BASIC
  }

  function recordReceiptScan() {
    refreshUsage()
    if (!isLicenseActive.value) {
      usageState.value.receiptScans++
      saveUsage()
    }
  }

  function recordTextInput() {
    refreshUsage()
    if (!isLicenseActive.value) {
      usageState.value.textInputs++
      saveUsage()
    }
  }

  function recordChatMessage() {
    refreshUsage()
    if (!isLicenseActive.value) {
      usageState.value.chatMessages++
      saveUsage()
    }
  }

  function recordManualForm() {
    refreshUsage()
    if (!isLicenseActive.value) {
      usageState.value.manualForms++
      saveUsage()
    }
  }

  function getRemainingUsage(feature: 'receipt' | 'text' | 'chat' | 'manualForm'): number {
    refreshUsage()
    if (isLicenseActive.value) return Infinity
    const used = {
      receipt: usageState.value.receiptScans,
      text: usageState.value.textInputs,
      chat: usageState.value.chatMessages,
      manualForm: usageState.value.manualForms,
    }[feature]
    const max = feature === 'manualForm' ? MAX_MANUAL_FORM_BASIC : MAX_BASIC_USAGE
    return Math.max(0, max - used)
  }

  if (isLicenseActive.value) void checkLicenseStatus()

  return {
    // State
    tokenState,
    usageState,
    licenseStatus,
    isLicenseActive,
    accountType,

    // Actions
    activateLicense,
    deactivateLicense,
    checkLicenseStatus,
    getOrCreateDeviceId,
    onStorageChange,
    normalizeLicenseKey,
    validateLicenseKeyInput,

    // Usage tracking
    canUseReceiptScan,
    canUseTextInput,
    canUseChat,
    canUseSplitBill,
    recordReceiptScan,
    recordTextInput,
    recordChatMessage,
    recordManualForm,
    recordSplitBillUse,
    getRemainingUsage,
    getSplitBillUsageInfo,
    MAX_BASIC_USAGE,
    MAX_MANUAL_FORM_BASIC,
    SPLIT_BILL_LIMIT_BASIC,
    SPLIT_BILL_COOLDOWN_DAYS,
    canUseManualForm,
  }
})
