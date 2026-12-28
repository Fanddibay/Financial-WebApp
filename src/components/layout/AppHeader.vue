<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Crown, UserRound } from '@lucide/vue'
import { useMembershipStore } from '@/stores/membership'
import { useProfileStore } from '@/stores/profile'
import NotificationHistorySheet from '@/components/notifications/NotificationHistorySheet.vue'
import { useI18n } from 'vue-i18n'
import { useGreeting } from '@/composables/useGreeting'

const route = useRoute()
const member = useMembershipStore()
const profileStore = useProfileStore()
const { t, locale } = useI18n()
const { greeting } = useGreeting()

const showDate = computed(() => {
  const routesWithDate = ['dashboard']
  return routesWithDate.includes(route.name as string)
})

// Only show greeting when route is resolved and we're not on home (avoids flash on refresh)
const showGreeting = computed(() => {
  const name = route.name
  return name != null && name !== 'home'
})

const currentDate = computed(() => {
  return new Date().toLocaleDateString(locale.value === 'id' ? 'id-ID' : 'en-GB', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
})

const displayName = computed(() => {
  return profileStore.profile.name || t('home.guest')
})

const initials = computed(() =>
  displayName.value
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase(),
)
const avatarUrl = computed(() => profileStore.avatarUrl)
</script>

<template>
  <header class="app-header">
    <div class="frame mx-auto flex flex-col">
      <div class="flex items-center justify-between">
        <div class="flex min-w-0 flex-1 items-center gap-3">
          <router-link to="/">
            <div class="wordmark flex items-center gap-2">
              <img src="/fanplanner.svg" alt="" width="35" height="35" /><span
                >Fanplanner<small v-if="member.edition" class="wordmark-tier">Premium</small></span
              >
            </div>
          </router-link>
        </div>
        <div class="header-tools flex shrink-0 items-center">
          <NotificationHistorySheet />
          <button
            type="button"
            class="header-control"
            :class="{ subscribed: !!member.edition }"
            :aria-label="member.edition ? t('member.personalize') : t('nav.subscription')"
            aria-haspopup="dialog"
            :title="t('nav.subscription')"
            @click="member.open = true"
          >
            <Crown :size="19" />
          </button>
          <div v-if="showGreeting" class="sr-only" aria-hidden="true">
            <h5 class="text-xs font-medium text-slate-900 dark:text-slate-100">
              {{ greeting }}, <br />
              {{ displayName }}
            </h5>
            <p v-if="showDate" class="text-xs text-slate-500 dark:text-slate-400">
              {{ currentDate }}
            </p>
          </div>
          <router-link
            to="/profile"
            class="header-avatar"
            :aria-label="
              avatarUrl || displayName === 'User'
                ? t('nav.profile')
                : t('nav.profile') + ' · ' + initials
            "
          >
            <span class="flex h-full w-full items-center justify-center">
              <img v-if="avatarUrl" :src="avatarUrl" alt="" class="h-full w-full object-cover" />
              <UserRound v-else-if="!displayName || displayName === 'User'" :size="20" />
              <template v-else>{{ initials }}</template>
            </span>
          </router-link>
        </div>
      </div>
    </div>
  </header>
</template>
