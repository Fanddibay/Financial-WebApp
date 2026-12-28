<script setup lang="ts">
import { scrollPageToTop } from '@/composables/usePageMotion'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { House, Wallet, Clock3, CircleUserRound, ChartColumn, Plus } from '@lucide/vue'
import AddTransactionModal from '@/components/transactions/AddTransactionModal.vue'
import { useI18n } from 'vue-i18n'
import { usePaymentModalStore } from '@/stores/paymentModal'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const paymentModalStore = usePaymentModalStore()

// On wide screens the avatar gives direct access to the profile.
const wideScreen = window.matchMedia?.('(min-width: 1051px)')
const isWide = ref(wideScreen?.matches ?? false)
function updateLayout(event: MediaQueryListEvent) {
  isWide.value = event.matches
}
wideScreen?.addEventListener('change', updateLayout)
onBeforeUnmount(() => wideScreen?.removeEventListener('change', updateLayout))
const lastTab = computed(() => isWide.value ? 'dashboard' : 'profile')

const showAddModal = ref(false)
watch(() => paymentModalStore.closeAllModalsTrigger, () => {
  showAddModal.value = false
})

const activeTab = computed(() => {
  const currentPath = route.path

  if (currentPath === '/') return 'home'
  if (currentPath === '/dashboard') return 'dashboard'
  if (currentPath.startsWith('/pockets') || currentPath.startsWith('/goals')) return 'pockets'
  if (currentPath.startsWith('/transactions')) return 'transactions'
  if (currentPath === '/profile' || currentPath.startsWith('/split-history')) return 'profile'
  return ''
})

function navigate(path: string) {
  if (route.fullPath === path) {
    scrollPageToTop()
    return
  }
  router.push(path)
}

function openAddModal() {
  showAddModal.value = true
  // Fetch while the chooser opens, before the user selects manual entry.
  void import('@/views/TransactionFormView.vue').catch(() => {})
}
</script>

<template>
  <nav class="app-nav" :data-tab="activeTab" :aria-label="t('nav.main')">
    <div class="flex items-center">
      <!-- Home Button -->
      <button :aria-current="activeTab === 'home' ? 'page' : undefined" @click="navigate('/')">
        <House :size="20" />
        <span>{{ t('nav.home') }}</span>
      </button>

      <!-- Pockets Button -->
      <button :aria-current="activeTab === 'pockets' ? 'page' : undefined" @click="navigate('/pockets')">
        <Wallet :size="20" />
        <span>{{ t('nav.pockets') }}</span>
      </button>

      <div class="nav-create">
        <button type="button" aria-haspopup="dialog" :aria-expanded="showAddModal"
          :aria-label="t('nav.add')" :title="t('nav.add')" @click="openAddModal">
          <Plus aria-hidden="true" :size="22" /><span>{{ t('nav.add') }}</span>
        </button>
      </div>

      <!-- Transactions Button -->
      <button :aria-current="activeTab === 'transactions' ? 'page' : undefined" @click="navigate('/transactions')">
        <Clock3 :size="20" />
        <span>{{ t('nav.transactions') }}</span>
      </button>

      <button :aria-current="activeTab === lastTab ? 'page' : undefined" @click="navigate('/' + lastTab)">
        <component :is="isWide ? ChartColumn : CircleUserRound" :size="20" />
        <span>{{ t(isWide ? 'nav.report' : 'nav.profile') }}</span>
      </button>
    </div>

    <AddTransactionModal :is-open="showAddModal" @close="showAddModal = false" />
  </nav>
</template>
