<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useNotificationStore } from '@/stores/notification'
import {
  Bell,
  Languages,
  Moon,
  Check,
  Smartphone,
  KeyRound,
  ChevronDown,
  ChevronRight,
  Pencil,
  Crown,
  Camera,
  Download,
  Upload,
  HardDrive,
  MessageCircle,
  Mail,
  ArrowUpRight,
  Globe,
  ReceiptText,
} from '@lucide/vue'
import { useProfileStore } from '@/stores/profile'
import { useThemeStore } from '@/stores/theme'
import { useTransactionStore } from '@/stores/transaction'
import { usePocketStore } from '@/stores/pocket'
import { useTokenStore } from '@/stores/token'
import { usePlannerStore } from '@/stores/planner'
import { useToastStore } from '@/stores/toast'

import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import ExportModal from '@/components/settings/ExportModal.vue'
import ImportModal from '@/components/settings/ImportModal.vue'
import ImportExportGuideSheet from '@/components/settings/ImportExportGuideSheet.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import AvatarPickerModal from '@/components/profile/AvatarPickerModal.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { previewImport } from '@/utils/dataExport'
import { useGoalStore } from '@/stores/goal'
import { useSplitStore } from '@/stores/split'
import { useRecurringStore } from '@/stores/recurring'
import { usePWAInstall } from '@/composables/usePWAInstall'
import { useI18n } from 'vue-i18n'
import { saveLanguage } from '@/i18n'
import { APP_VERSION } from '@/constants/app'
import PaymentMethodModal from '@/components/profile/PaymentMethodModal.vue'
import ManualPaymentModal from '@/components/profile/ManualPaymentModal.vue'

const profileStore = useProfileStore()
const inbox = useNotificationStore()
const themeStore = useThemeStore()
const transactionStore = useTransactionStore()
const pocketStore = usePocketStore()
const tokenStore = useTokenStore()
const { isInstallable, isInstalled, isInstalling, install, instructions } = usePWAInstall()
const { t, locale } = useI18n()
const route = useRoute()
const licenseDetails = ref<HTMLDetailsElement>()
const editButton = ref<HTMLButtonElement>()
watch(
  () => route.hash,
  async (hash) => {
    if (hash !== '#license') return
    await nextTick()
    const details = licenseDetails.value
    if (!details) return
    details.open = true
    requestAnimationFrame(() => {
      if (!details.isConnected) return
      details.scrollIntoView({ block: 'start' })
      if (!document.querySelector('[role="dialog"]'))
        details.querySelector('summary')?.focus({ preventScroll: true })
    })
  },
  { immediate: true },
)
function showPlan() {
  if (tokenStore.isLicenseActive) showSubscribedPopup.value = true
  else showNotSubscribedPopup.value = true
}

const language = computed({
  get: () => (locale.value === 'id' ? ('id' as const) : ('en' as const)),
  set: handleLanguageChange,
})
const router = useRouter()

const isEditing = ref(false)
const editName = ref(profileStore.profile.name)
/** Snapshot avatar when entering edit mode; restored on Cancel. */
const avatarWhenEditStarted = ref('')
const isPWAInstallOpen = ref(false)

// Export/Import modals
const showExportModal = ref(false)
const showImportModal = ref(false)
const showImportExportGuide = ref(false)
const showImportConfirm = ref(false)
const preview = ref<Awaited<ReturnType<typeof previewImport>> | null>(null)
const importMessage = computed(() => {
  const result = preview.value?.summary
  if (!result) return ''
  return t('dataManagement.preview', { ...result, action: t('dataManagement.' + result.mode) })
})
const isLoading = ref(false)

const toast = useToastStore()
// Token Management
const licenseTokenInput = ref('')
const licenseError = ref<string | null>(null)
const isVerifyingLicense = ref(false)
const showDeactivateConfirm = ref(false)
const isDeactivating = ref(false)
const showSubscribedPopup = ref(false)
const showNotSubscribedPopup = ref(false)
const showPaymentMethods = ref(false)
const showManualPayment = ref(false)
const selectedManualMethodId = ref('')

// When navigated from "Upgrade Pro" anywhere: open payment method modal, then clean URL
watch(
  () => route.query.open,
  (open) => {
    if (open === 'payment') {
      showPaymentMethods.value = true
      nextTick(() => {
        router.replace({ path: '/profile', hash: '#license' })
      })
    }
  },
  { immediate: true },
)

async function handlePasteLicense() {
  try {
    const text = await navigator.clipboard.readText()
    // Normalize: trim, uppercase, remove extra spaces
    licenseTokenInput.value = tokenStore.normalizeLicenseKey(text)
    licenseError.value = null
  } catch {
    showNotification('error', t('license.pasteFailed'))
  }
}

function handleLicenseInput() {
  // Auto-normalize on input: trim, uppercase, remove extra spaces
  const normalized = tokenStore.normalizeLicenseKey(licenseTokenInput.value)
  licenseTokenInput.value = normalized
  // Clear error when user types
  licenseError.value = null
}

async function handleVerifyLicense() {
  // Normalize the input before processing
  const normalizedKey = tokenStore.normalizeLicenseKey(licenseTokenInput.value)

  // Basic validation - only check if key is not empty
  const validation = tokenStore.validateLicenseKeyInput(normalizedKey)
  if (!validation.valid) {
    licenseError.value = validation.error || t('license.enterKeyBeforeContinue')
    return
  }

  // Prevent double submission
  if (isVerifyingLicense.value) {
    return
  }

  isVerifyingLicense.value = true
  licenseError.value = null

  try {
    // Activate license - backend handles all validation
    const result = await tokenStore.activateLicense(normalizedKey)

    if (result.success) {
      showNotification('success', t('license.activationSuccess'))
      licenseTokenInput.value = ''
      licenseError.value = null
    } else {
      // Show user-friendly error message from backend
      const errorMsg = result.error || t('license.invalidKey')
      licenseError.value = errorMsg
      showNotification('error', errorMsg)
    }
  } catch (error) {
    console.error('Error activating license:', error)
    const errorMsg = t('license.networkError')
    licenseError.value = errorMsg
    showNotification('error', errorMsg)
  } finally {
    isVerifyingLicense.value = false
  }
}

async function handleDeactivateLicense() {
  showDeactivateConfirm.value = true
}

function handleOpenCheckout() {
  showNotSubscribedPopup.value = false
  showPaymentMethods.value = true
}

function handlePaymentMethodSelect(method: string) {
  if (method === 'visa') {
    window.open(
      'https://fanbayy.lemonsqueezy.com/checkout/buy/db17c48d-ec06-4575-b419-bd32433e0cbe',
      '_blank',
    )
    showPaymentMethods.value = false
  } else {
    selectedManualMethodId.value = method
    showPaymentMethods.value = false
    showManualPayment.value = true
  }
}

async function confirmDeactivateLicense() {
  isDeactivating.value = true

  try {
    const result = await tokenStore.deactivateLicense()

    if (result.success) {
      showNotification('success', t('license.deactivationSuccess'))
      showDeactivateConfirm.value = false
    } else {
      const errorMsg = result.error || t('license.deactivationError')
      showNotification('error', errorMsg)
    }
  } catch (error) {
    console.error('Error deactivating license:', error)
    showNotification('error', t('license.networkError'))
  } finally {
    isDeactivating.value = false
  }
}

function handleSave() {
  if (!editName.value.trim()) return
  profileStore.updateProfile({
    name: editName.value.trim(),
  })
  toast.success(t('access.saved'))
  isEditing.value = false
  nextTick(() => editButton.value?.focus())
}

function startEditing() {
  avatarWhenEditStarted.value = profileStore.profile.avatar ?? ''
  editName.value = profileStore.profile.name
  isEditing.value = true
  nextTick(() => document.getElementById('profile-name')?.focus())
}

function handleCancel() {
  editName.value = profileStore.profile.name
  profileStore.updateProfile({ avatar: avatarWhenEditStarted.value })
  isEditing.value = false
  nextTick(() => editButton.value?.focus())
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function showNotification(type: 'success' | 'error', message: string) {
  toast.showToast(message, type, 5000)
}

function handleExportSuccess(message: string) {
  showNotification('success', message)
  showExportModal.value = false
}

function handleExportError(message: string) {
  showNotification('error', message)
}

async function handleImportConfirm(file: File, passphrase: string) {
  if (isLoading.value) return
  isLoading.value = true
  try {
    preview.value = await previewImport(file, passphrase)
    showImportModal.value = false
    showImportConfirm.value = true
  } catch (error) {
    showNotification(
      'error',
      error instanceof Error && error.message !== 'DECRYPT_FAILED'
        ? error.message
        : t('dataManagement.importModal.decryptFailed'),
    )
  } finally {
    isLoading.value = false
  }
}

async function handleImportExecute() {
  if (!preview.value || isLoading.value) return
  isLoading.value = true
  showImportConfirm.value = false
  try {
    const result = await preview.value.apply()
    await transactionStore.fetchTransactions()
    pocketStore.fetchPockets()
    useGoalStore().fetchGoals()
    useSplitStore().fetchSplits()
    useRecurringStore().fetchRecurrings()
    usePlannerStore().refresh()
    if (result.mode === 'restore') {
      profileStore.reloadProfile()
      editName.value = profileStore.profile.name
      themeStore.applyTheme(
        localStorage.getItem('financial_tracker_theme') === 'dark' ? 'dark' : 'light',
      )
      locale.value = localStorage.getItem('fanplanner_language') === 'en' ? 'en' : 'id'
    }
    showNotification(
      'success',
      t('dataManagement.importSuccessWithPlans', {
        plans: result.planCount,
        pockets: result.pocketCount,
        transactions: result.transactionCount,
      }),
    )
  } catch (error) {
    showNotification('error', error instanceof Error ? error.message : t('common.error'))
  } finally {
    preview.value = null
    isLoading.value = false
  }
}

function handleImportError(message: string) {
  showNotification('error', message)
}

const avatarUrl = computed(() => profileStore.profile.avatar ?? '')
const displayName = computed(() => profileStore.profile.name || 'User')
const showAvatarPicker = ref(false)

async function handleInstall() {
  const success = await install()
  if (success) {
    showNotification('success', t(isInstalled.value ? 'pwa.installed' : 'pwa.accepted'))
  }
}

function handleLanguageChange(newLocale: 'id' | 'en') {
  locale.value = newLocale
  saveLanguage(newLocale)
  showNotification('success', t('settings.languageHelper'))
}

function goToSplitHistory() {
  router.push({ name: 'split-history' })
}

function cancelPreview() {
  showImportConfirm.value = false
  preview.value = null
}
function backToMethods() {
  showManualPayment.value = false
  showPaymentMethods.value = true
}
</script>

<template>
  <div class="fp-page profile-page">
    <PageHeader :title="t('profile.title')" />
    <section class="identity engraved" :aria-label="t('profile.title')">
      <div class="person">
        <button
          type="button"
          class="portrait"
          aria-haspopup="dialog"
          :aria-label="t('mobile.avatar')"
          @click="showAvatarPicker = true"
        >
          <img v-if="avatarUrl" :src="avatarUrl" alt="" />
          <span v-else>{{ getInitials(displayName) }}</span>
          <span class="camera" aria-hidden="true"><Camera :size="15" /></span>
        </button>
        <div class="min-w-0 flex-1">
          <h2 class="text-[21px] font-bold leading-tight">{{ displayName }}</h2>
          <button class="plan" type="button" aria-haspopup="dialog" @click="showPlan">
            <Crown :size="15" />{{
              t(tokenStore.isLicenseActive ? 'access.pro' : 'profile.basicAccount')
            }}<ChevronRight :size="14" />
          </button>
        </div>
        <button
          v-if="!isEditing"
          ref="editButton"
          type="button"
          class="edit"
          :aria-label="t('profile.editProfile')"
          @click="startEditing"
        >
          <Pencil :size="18" />
        </button>
      </div>
      <form
        v-if="isEditing"
        class="edit-box reveal-section space-y-3"
        @submit.prevent="handleSave"
        @keydown.esc="handleCancel"
      >
        <BaseInput
          id="profile-name"
          v-model="editName"
          :label="t('profile.name')"
          autocomplete="name"
          :error="!editName.trim() ? t('access.name') : undefined"
        />
        <div class="grid grid-cols-2 gap-2">
          <BaseButton variant="secondary" type="button" @click="handleCancel">{{
            t('common.cancel')
          }}</BaseButton>
          <BaseButton type="submit" :disabled="!editName.trim()">{{ t('common.save') }}</BaseButton>
        </div>
      </form>
    </section>

    <div class="profile-grid">
      <div class="space-y-5">
        <section>
          <h2 class="profile-heading">{{ t('access.prefs') }}</h2>
          <div class="settings-list">
            <button
              type="button"
              class="setting"
              aria-haspopup="dialog"
              @click="inbox.view = 'settings'"
            >
              <span class="symbol"><Bell :size="19" /></span>
              <span class="grow">{{ t('settings.notifications') }}</span>
              <span v-if="profileStore.profile.notificationsEnabled" class="aside">{{
                profileStore.profile.notificationTime
              }}</span>
              <ChevronRight :size="18" />
            </button>
            <button
              type="button"
              class="setting"
              role="switch"
              :aria-checked="themeStore.theme === 'dark'"
              @click="themeStore.toggleTheme()"
            >
              <span class="symbol lilac"><Moon :size="19" /></span>
              <span class="grow">{{ t('settings.themeDark') }}</span>
              <span class="toggle" aria-hidden="true"
                ><span><Check v-if="themeStore.theme === 'dark'" :size="14" /></span
              ></span>
            </button>
            <label class="setting language">
              <span class="symbol sage"><Languages :size="19" /></span>
              <span class="grow">{{ t('settings.language') }}</span>
              <select v-model="language" :aria-label="t('settings.language')">
                <option value="id" lang="id">Indonesia</option>
                <option value="en" lang="en">English</option></select
              ><ChevronDown :size="17" />
            </label>
          </div>
        </section>
        <section>
          <h2 class="profile-heading">{{ t('access.appData') }}</h2>
          <div class="settings-list">
            <button class="setting" type="button" @click="goToSplitHistory">
              <span class="symbol sage"><ReceiptText :size="19" /></span>
              <span class="grow">{{ t('profile.splitHistoryMenuTitle') }}</span
              ><ChevronRight :size="18" />
            </button>
            <details id="license" ref="licenseDetails">
              <summary class="setting">
                <span class="symbol"><KeyRound :size="19" /></span>
                <span class="grow">{{ t('license.title') }}</span>
                <span class="aside">{{ tokenStore.isLicenseActive ? 'Pro' : 'Basic' }}</span>
                <ChevronDown :size="18" />
              </summary>
              <div class="detail space-y-3">
                <p v-if="tokenStore.licenseStatus === 'checking'" role="status">
                  {{ t('license.checking') }}
                </p>
                <p v-else-if="tokenStore.licenseStatus === 'error'" role="alert">
                  {{ t('license.errorDesc') }}
                </p>
                <template v-if="tokenStore.isLicenseActive">
                  <p>{{ t('license.device') }}</p>
                  <p v-if="tokenStore.tokenState.licenseActivatedAt">
                    {{ t('license.activatedOn') }}
                    {{
                      new Date(tokenStore.tokenState.licenseActivatedAt).toLocaleDateString(
                        locale === 'id' ? 'id-ID' : 'en-GB',
                      )
                    }}
                  </p>
                  <BaseButton
                    variant="secondary"
                    class="w-full"
                    :disabled="isDeactivating"
                    @click="handleDeactivateLicense"
                    >{{ t('license.deactivate') }}</BaseButton
                  >
                </template>
                <template v-else>
                  <p>{{ t('access.proHint') }}</p>
                  <BaseButton variant="teritary" class="w-full" @click="handleOpenCheckout"
                    ><Crown :size="17" /> {{ t('license.getToken') }}</BaseButton
                  >
                  <form class="space-y-3 pt-2" @submit.prevent="handleVerifyLicense">
                    <label class="font-semibold" for="code">{{ t('access.license') }}</label>
                    <div class="flex flex-wrap items-center gap-2">
                      <input
                        id="code"
                        v-model="licenseTokenInput"
                        type="text"
                        autocomplete="off"
                        autocapitalize="characters"
                        spellcheck="false"
                        :aria-invalid="!!licenseError"
                        :aria-describedby="licenseError ? 'code-error' : undefined"
                        :placeholder="t('license.pastePlaceholder')"
                        :disabled="isVerifyingLicense"
                        @input="handleLicenseInput"
                      />
                      <BaseButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        :disabled="isVerifyingLicense"
                        @click="handlePasteLicense"
                        >{{ t('license.paste') }}</BaseButton
                      >
                    </div>
                    <p
                      v-if="licenseError"
                      id="code-error"
                      role="alert"
                      class="text-red-700 dark:text-red-300"
                    >
                      {{ licenseError }}
                    </p>
                    <BaseButton
                      type="submit"
                      class="w-full"
                      :loading="isVerifyingLicense"
                      :disabled="!licenseTokenInput.trim()"
                      >{{
                        t(isVerifyingLicense ? 'license.activating' : 'access.activate')
                      }}</BaseButton
                    >
                  </form>
                </template>
              </div>
            </details>
            <div class="setting backup-title">
              <span class="symbol lilac"><HardDrive :size="19" /></span>
              <span class="grow">{{ t('access.backups') }}</span>
              <button class="guide" type="button" @click="showImportExportGuide = true">
                {{ t('dataManagement.howItWorks') }}
              </button>
            </div>
            <div class="backup-actions">
              <button
                id="backup-export"
                type="button"
                aria-haspopup="dialog"
                @click="showExportModal = true"
              >
                <Download :size="17" />{{ t('dataManagement.export') }}
              </button>
              <button
                id="backup-import"
                type="button"
                aria-haspopup="dialog"
                @click="showImportModal = true"
              >
                <Upload :size="17" />{{ t('dataManagement.import') }}
              </button>
            </div>
            <p class="backup-note">{{ t('access.backupHint') }}</p>
          </div>
        </section>
      </div>

      <div class="space-y-5">
        <section>
          <h2 class="profile-heading">{{ t('access.app') }}</h2>
          <div class="settings-list">
            <button
              id="install-toggle"
              type="button"
              class="setting"
              :aria-expanded="isPWAInstallOpen"
              aria-controls="install-help"
              @click="isPWAInstallOpen = !isPWAInstallOpen"
            >
              <span class="symbol sage"><Smartphone :size="19" /></span>
              <span class="grow">{{ isInstalled ? t('pwa.title') : t('access.install') }}</span>
              <span v-if="isInstalled" class="aside">{{ t('access.installed') }}</span>
              <ChevronDown :size="18" />
            </button>
            <div
              v-show="isPWAInstallOpen"
              id="install-help"
              class="detail install-guide space-y-3 reveal-section"
            >
              <template v-if="isInstalled"
                ><p>{{ t('pwa.installedDesc') }}</p>
                <p>{{ t('pwa.onlineDesc') }}</p></template
              >
              <template v-else>
                <p>{{ t('pwa.installDesc') }}</p>
                <ul class="space-y-2">
                  <li v-for="n in 3" :key="n" class="flex items-center gap-2">
                    <Check :size="16" />{{ t('pwa.feature' + n) }}
                  </li>
                </ul>
                <BaseButton
                  v-if="isInstallable"
                  class="w-full"
                  :loading="isInstalling"
                  @click="handleInstall"
                  >{{ t(isInstalling ? 'pwa.installing' : 'pwa.installButton') }}</BaseButton
                >
                <template v-else>
                  <h3 class="font-semibold">{{ t('pwa.' + instructions + '.manualTitle') }}</h3>
                  <ol class="ml-5 list-decimal space-y-1">
                    <li v-for="n in 4" :key="n">
                      {{ t('pwa.' + instructions + '.manualStep' + n) }}
                    </li>
                  </ol>
                  <p>{{ t('pwa.' + instructions + '.manualNote') }}</p>
                </template>
              </template>
            </div>
          </div>
        </section>
        <section>
          <h2 class="profile-heading">{{ t('profile.help.title') }}</h2>
          <div class="settings-list">
            <a
              class="setting"
              href="https://wa.me/6287781522324"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="symbol sage"><MessageCircle :size="19" /></span
              ><span class="grow">{{ t('profile.help.whatsapp') }}</span
              ><ArrowUpRight :size="18" />
            </a>
            <a class="setting" href="mailto:fandi.bayu110@gmail.com">
              <span class="symbol"><Mail :size="19" /></span
              ><span class="grow">{{ t('profile.help.email') }}</span
              ><ArrowUpRight :size="18" />
            </a>
            <a
              class="setting"
              href="https://fanplanner.site"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="symbol lilac"><Globe :size="19" /></span
              ><span class="grow">{{ t('access.web') }}</span
              ><ArrowUpRight :size="18" />
            </a>
          </div>
        </section>
        <p class="text-center text-[13px] font-medium text-[var(--muted)]">
          Fanplanner · {{ t('settings.version') }} {{ APP_VERSION }}
        </p>
      </div>
    </div>
    <!-- Modals -->
    <ExportModal
      :is-open="showExportModal"
      @close="showExportModal = false"
      @success="handleExportSuccess"
      @error="handleExportError"
    />

    <ImportModal
      :is-open="showImportModal"
      @close="showImportModal = false"
      @success="handleExportSuccess"
      @error="handleImportError"
      @confirm="handleImportConfirm"
    />

    <ImportExportGuideSheet
      :is-open="showImportExportGuide"
      @close="showImportExportGuide = false"
    />

    <ConfirmModal
      :is-open="showImportConfirm"
      :title="t('dataManagement.importConfirmTitle')"
      :message="importMessage"
      :confirm-text="t('dataManagement.' + (preview?.summary.mode ?? 'merge'))"
      :cancel-text="t('common.cancel')"
      variant="info"
      :icon="['fas', 'circle-info']"
      @confirm="handleImportExecute"
      @close="cancelPreview()"
    />

    <!-- Deactivate License Confirmation Modal -->
    <ConfirmModal
      :is-open="showDeactivateConfirm"
      :title="t('license.deactivateConfirmTitle')"
      :message="t('license.deactivateConfirmMessage')"
      :confirm-text="t('license.deactivateConfirmButton')"
      :cancel-text="t('license.deactivateCancelButton')"
      variant="warning"
      :icon="['fas', 'unlink']"
      @confirm="confirmDeactivateLicense"
      @close="showDeactivateConfirm = false"
    />

    <!-- Avatar Picker Modal -->
    <AvatarPickerModal :is-open="showAvatarPicker" @close="showAvatarPicker = false" />

    <!-- Subscribed (crown) popup -->
    <BottomSheet
      :is-open="showSubscribedPopup"
      :title="t('profile.subscribedPopupTitle')"
      max-height="60"
      @close="showSubscribedPopup = false"
    >
      <p class="text-slate-600 dark:text-slate-300">{{ t('profile.subscribedPopupMessage') }}</p>
      <template #footer>
        <BaseButton class="w-full" @click="showSubscribedPopup = false">
          {{ t('common.close') }}
        </BaseButton>
      </template>
    </BottomSheet>

    <!-- Not subscribed (crown) popup -->
    <BottomSheet
      :is-open="showNotSubscribedPopup"
      :title="t('profile.notSubscribedPopupTitle')"
      max-height="60"
      @close="showNotSubscribedPopup = false"
    >
      <p class="text-slate-600 dark:text-slate-300">{{ t('profile.notSubscribedPopupMessage') }}</p>
      <template #footer>
        <div class="flex flex-col gap-2">
          <BaseButton class="w-full" variant="teritary" @click="handleOpenCheckout">
            <font-awesome-icon :icon="['fas', 'shopping-cart']" class="mr-2" />
            {{ t('profile.getTokenCta') }}
          </BaseButton>
          <BaseButton variant="secondary" class="w-full" @click="showNotSubscribedPopup = false">
            {{ t('common.close') }}
          </BaseButton>
        </div>
      </template>
    </BottomSheet>

    <PaymentMethodModal
      :is-open="showPaymentMethods"
      :show-activate-token-cta="false"
      @close="showPaymentMethods = false"
      @select="handlePaymentMethodSelect"
    />

    <ManualPaymentModal
      :is-open="showManualPayment"
      :method-id="selectedManualMethodId"
      @close="showManualPayment = false"
      @back="backToMethods()"
    />
  </div>
</template>
<style scoped>
.profile-page {
  max-width: 900px;
  overflow-wrap: anywhere;
}
.identity {
  padding: 20px;
  background: #33261e;
  color: #fffaf5;
  border-radius: 24px;
  box-shadow: 0 5px 14px #482b1712;
}
.identity::before {
  opacity: 0.72;
  filter: brightness(1.7);
  mask-image: linear-gradient(125deg, transparent 23%, #000 120%);
}
.person {
  display: flex;
  gap: 14px;
  align-items: center;
}
.portrait {
  position: relative;
  flex: none;
  width: 66px;
  height: 66px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #462d1e;
  background: #ebd5bd;
  border: 3px solid #fff5e4;
  box-shadow:
    0 0 0 4px #ffebd317,
    0 3px 12px #21170d42;
  transition: transform 0.22s var(--ease-out);
  font:
    740 23px 'Plus Jakarta Sans Variable',
    sans-serif;
}
.portrait:active {
  transform: scale(0.96);
}
.portrait::before {
  content: '';
  position: absolute;
  inset: 4px;
  border-radius: 50%;
  border: 1px dashed #85533066;
}
.portrait img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  position: absolute;
}
.camera {
  position: absolute;
  display: grid;
  place-items: center;
  background: white;
  color: #31251e;
  border-radius: 50%;
  bottom: -5px;
  right: -6px;
  border: 2px solid #33261e;
  min-width: 28px;
  height: 28px;
}
.plan {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  margin-bottom: -8px;
  font-weight: 600;
  font-size: 13px;
  color: #f4dcbd;
}
.edit {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  background: #fff8f0;
  border-radius: 50%;
  color: #35281e;
}
.identity .person :focus-visible:not([tabindex='-1']) {
  outline-color: #fff !important;
}
.edit-box {
  margin-top: 18px;
  padding: 16px;
  border-radius: 18px;
  color: var(--ink);
  background: var(--paper);
}
.profile-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  margin-top: 22px;
  gap: 20px;
}
.profile-heading {
  font-size: 16px;
  font-weight: 700;
  margin: 0 0 10px 4px;
}
.settings-list {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 21px;
}
.setting {
  color: var(--ink);
  font-weight: 590;
  display: flex;
  width: 100%;
  align-items: center;
  text-align: start;
  gap: 12px;
  min-height: 62px;
  padding: 8px 15px;
  font-size: 15px;
  list-style: none;
  position: relative;
  border-radius: 18px;
}
.setting::-webkit-details-marker {
  display: none;
}
.settings-list > :is(.setting, details):not(:first-child)::before {
  content: '';
  position: absolute;
  inset: 0 16px auto 62px;
  height: 1px;
  background: var(--line);
}
.settings-list > details {
  position: relative;
  scroll-margin-top: 18px;
}
.setting > * {
  min-width: 0;
}
.setting > svg,
.aside {
  color: var(--muted);
}
.aside {
  font-size: 13px;
  font-weight: 550;
  max-width: 43%;
}
.symbol {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 13px;
  background: #f6e6d6;
  color: #754625;
}
.symbol.lilac {
  background: #e9e4f2;
  color: #57476e;
}
.symbol.sage {
  background: #dbeae0;
  color: #355641;
}
.setting > svg:last-child {
  transition: transform 0.24s var(--ease-out);
}
details[open] summary > svg:last-child,
.setting[aria-expanded='true'] > svg:last-child {
  transform: rotate(180deg);
}
.settings-list :focus-visible:not([tabindex='-1']) {
  outline-offset: -3px;
}
.setting[role='switch'] .toggle {
  display: flex;
  align-items: center;
  background: #77716a;
  border-radius: 20px;
  flex: none;
  width: 48px;
  padding: 4px;
  transition: background-color 0.2s;
}
.toggle > span {
  display: grid;
  place-items: center;
  background: white;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  color: #30261d;
  transition: transform 0.24s var(--ease-out);
}
.setting[aria-checked='true'] .toggle {
  background: var(--coffee);
}
.setting[aria-checked='true'] .toggle > span {
  transform: translateX(19px);
}
.language select {
  appearance: none;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0 40px 0 45%;
  background: transparent;
  border: none;
  border-radius: 18px;
  text-align: right;
  text-align-last: right;
  font-weight: 500;
  font-size: 14px;
  color: var(--coffee);
  cursor: pointer;
}
.language option {
  background: var(--paper);
  color: var(--ink);
}
.detail,
.backup-note {
  font-size: 13px;
  line-height: 1.6;
  padding: 0 16px 16px;
  color: var(--muted);
}
.detail input {
  width: 100%;
  min-height: 48px;
  flex: 1 1 130px;
  min-width: 0;
  border: 1px solid var(--muted);
  background: var(--paper);
  color: var(--ink);
  border-radius: 14px;
  padding: 8px 12px;
}
.guide,
.backup-actions button {
  min-height: 44px;
  font-size: 13px;
  font-weight: 650;
}
.guide {
  color: var(--coffee);
  text-decoration: underline;
  text-underline-offset: 3px;
  max-width: 42%;
}
.backup-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 0 14px 10px;
}
.backup-actions button {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--subtle);
  border-radius: 16px;
  gap: 7px;
}
.backup-note {
  line-height: 1.5;
}
@media (hover: hover) {
  .setting:not(div):hover {
    background: var(--subtle);
  }
  .backup-actions button:hover {
    background: var(--line);
  }
}
@media (max-width: 359px) {
  .setting {
    gap: 8px;
    padding-inline: 12px;
    font-size: 14px;
  }
  .identity {
    padding: 16px;
  }
  .person {
    gap: 11px;
  }
  .portrait {
    width: 56px;
    height: 56px;
  }
  .symbol {
    width: 34px;
    height: 34px;
  }
  .language select {
    padding-right: 36px;
  }
}
@media (min-width: 800px) {
  .profile-grid {
    grid-template-columns: 1.13fr 1fr;
    gap: 24px;
  }
  .identity {
    padding: 26px;
  }
  .portrait {
    width: 76px;
    height: 76px;
  }
  .identity::before {
    background-size: 68% auto;
    background-position: 100% 50%;
    mask-image: linear-gradient(90deg, transparent 30%, #000);
  }
}
</style>
