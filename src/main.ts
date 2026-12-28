import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { listenForPWAInstall } from '@/composables/usePWAInstall'

import App from './App.vue'
import router from './router'
import { installFontAwesome } from './plugins/fontawesome'
import { useThemeStore } from './stores/theme'
import i18n from './i18n'
import {
  syncCacheToLocalStorage,
  requestPersistentStorage,
  startPwaSyncToCache,
} from './utils/pwaDataSync'
import { useMembershipStore, editionKey, chatEditionKey } from './stores/membership'
import { useProfileStore, AVATAR_STORAGE_KEY } from './stores/profile'
import { usePlannerStore } from './stores/planner'
import { useTransactionStore } from './stores/transaction'
import { useToastStore } from './stores/toast'
import { useTokenStore } from './stores/token'
import { usePocketStore } from './stores/pocket'
import { transactionService } from './services/transactionService'
import { useGoalStore } from './stores/goal'
import { useSplitStore } from './stores/split'
import { useRecurringStore } from './stores/recurring'
import { keys } from './services/storage'
import { MAIN_POCKET_ID } from './services/pocketService'

async function bootstrap() {
  const stopInstallListener = listenForPWAInstall()
  // PWA standalone: restore data + license from Cache (shared with Safari) before any store reads
  const syncResult = await syncCacheToLocalStorage()
  if (syncResult.fullRestore) {
    window.location.reload()
    return
  }
  await requestPersistentStorage()

  const app = createApp(App)
  app.onUnmount(stopInstallListener)
  const pinia = createPinia()
  app.use(pinia)
  app.use(router)
  app.use(i18n)
  installFontAwesome(app)

  // Initialize theme before mounting
  const themeStore = useThemeStore()
  themeStore.initTheme()

  // Initialize token store to ensure device UUID is generated on first load
  const tokenStore = useTokenStore()
  window.addEventListener('online', tokenStore.checkLicenseStatus)

  const pocketStore = usePocketStore()
  const transactions = useTransactionStore()
  try {
    pocketStore.init()
    await transactionService.migratePocketIds(MAIN_POCKET_ID)
    await transactions.fetchTransactions()
  } catch {
    useToastStore().error('Data lokal belum dapat dibaca. Data asli dipertahankan.')
  }
  window.addEventListener('storage', (event) => {
    try {
      tokenStore.onStorageChange(event)
      if (event.key === editionKey || event.key === chatEditionKey || !event.key) {
        useMembershipStore().reload()
      }
      if (event.key === AVATAR_STORAGE_KEY || !event.key) useProfileStore().reloadAvatar()
      if (event.key === keys.plans || !event.key) usePlannerStore().refresh()
      if (event.key === keys.transactions) void transactions.fetchTransactions()
      if (event.key === keys.pockets) pocketStore.fetchPockets()
      if (event.key === keys.goals || event.key === keys.activity) useGoalStore().fetchGoals()
      if (event.key === keys.splits) useSplitStore().fetchSplits()
      if (event.key === keys.recurring) useRecurringStore().fetchRecurrings()
    } catch {
      useToastStore().error('Data di tab lain belum dapat dibaca. Muat ulang untuk mencoba lagi.')
    }
  })

  app.mount('#app')
  startPwaSyncToCache()
}

bootstrap()
