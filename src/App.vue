<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { useKeyboardViewport } from '@/composables/useKeyboardViewport'
import { usePageMotion } from '@/composables/usePageMotion'
import AppHeader from '@/components/layout/AppHeader.vue'
import { useRecurringStore } from '@/stores/recurring'
import { usePlannerStore } from '@/stores/planner'
import { useToastStore } from '@/stores/toast'
import { useI18n } from 'vue-i18n'
import BottomNav from '@/components/navigation/BottomNav.vue'
import AdminBottomNav from '@/components/admin/AdminBottomNav.vue'
import ChatWindow from '@/components/chat/ChatWindow.vue'
import ChatButton from '@/components/chat/ChatButton.vue'
import Toast from '@/components/ui/Toast.vue'
import PaymentMethodModal from '@/components/profile/PaymentMethodModal.vue'
import ManualPaymentModal from '@/components/profile/ManualPaymentModal.vue'
import { usePaymentModalStore } from '@/stores/paymentModal'

import { themeAttrs, useMembershipStore } from '@/stores/membership'
import MembershipSheet from '@/components/profile/MembershipSheet.vue'
import '@/assets/navigation.css'
import '@/assets/membership.css'
import AvatarPickerModal from '@/components/profile/AvatarPickerModal.vue'

const member = useMembershipStore()
const route = useRoute()
useKeyboardViewport()
const { content, motion } = usePageMotion()
const paymentModalStore = usePaymentModalStore()
const recurringStore = useRecurringStore()
const toast = useToastStore()
const { t, locale } = useI18n()
// Includes modals teleported outside the app shell.
watch(locale, value => { document.documentElement.lang = value }, { immediate: true })

async function processRecurring() {
  if (route.path.startsWith('/admin')) return
  usePlannerStore().refresh()
  try {
    const result = await recurringStore.processDueItems((name) => {
      toast.success(t('recurring.generatedToast', { name }), 4000)
    })
    if (result.skipped.length) toast.warning(t('recurring.skippedToast',{ names:result.skipped.join(', ') }))
  } catch {
    toast.error(t('common.error'))
  }
}

let rollover: ReturnType<typeof setTimeout>
function scheduleRollover() {
  clearTimeout(rollover)
  const tomorrow = new Date()
  tomorrow.setHours(24,0,0,50)
  rollover = setTimeout(() => {
    if (document.visibilityState === 'visible') void processRecurring()
    scheduleRollover()
  },tomorrow.getTime()-Date.now())
}

function onVisibilityChange() {
  scheduleRollover()
  if (document.visibilityState === 'visible') processRecurring()
}

onMounted(() => {
  processRecurring()
  scheduleRollover()
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  clearTimeout(rollover)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})

// Hide header and nav for admin routes (but show admin nav on main admin pages)
const isAdminRoute = computed(() => route.path.startsWith('/admin'))
const showAppHeader = computed(() => !isAdminRoute.value)
const showAdminNav = computed(() => {
  const path = route.path
  return path.startsWith('/admin') && path !== '/admin/login' && path !== '/admin/access-denied'
})
</script>

<template>
  <div :lang="locale" :data-screen="route.name" v-bind="themeAttrs(isAdminRoute ? undefined : member.theme)" class="app-shell flex h-dvh flex-col overflow-hidden bg-slate-50 text-slate-900 transition-colors dark:bg-slate-900 dark:text-slate-100">
    <a href="#main-content" class="skip-link" @click.prevent="content?.focus()">{{ t('access.skip') }}</a>
    <AppHeader v-if="showAppHeader" class="shrink-0" />
    <main ref="content" id="main-content" tabindex="-1" :data-motion="isAdminRoute ? undefined : motion" class="min-h-0 flex-1 overflow-y-auto">
      <RouterView />
    </main>

    <ChatButton v-if="!isAdminRoute" :content="content" />
    <BottomNav v-if="!isAdminRoute" />
    <AdminBottomNav v-if="showAdminNav" />

    <!-- Chat Components - hidden on admin routes -->
    <Teleport to="body">
      <ChatWindow v-if="!isAdminRoute" />
    </Teleport>

    <!-- Toast Notifications -->
    <Toast />

    <MembershipSheet v-if="!isAdminRoute" />
    <AvatarPickerModal v-if="!isAdminRoute" :is-open="member.picker" @close="member.picker = false" />

    <!-- Global Payment Modals (Upgrade to Pro from anywhere) -->
    <PaymentMethodModal
      :is-open="paymentModalStore.showPaymentMethodModal"
      @close="paymentModalStore.closePaymentModal()"
      @select="paymentModalStore.onPaymentMethodSelect"
    />
    <ManualPaymentModal
      :is-open="paymentModalStore.showManualPaymentModal"
      :method-id="paymentModalStore.selectedManualMethodId"
      @close="paymentModalStore.closeManualPayment()"
      @back="paymentModalStore.backFromManualToMethod()"
    />
  </div>
</template>
