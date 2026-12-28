<script setup lang="ts">
import { useChatStore } from '@/stores/chat'
import MinFanMark from './MinFanMark.vue'
import { useMembershipStore, themeAttrs } from '@/stores/membership'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const chatStore = useChatStore()
const member = useMembershipStore()
</script>

<template>
  <button
    type="button"
    class="chat-button"
    v-bind="themeAttrs(member.chatTheme)"
    aria-haspopup="dialog"
    :aria-expanded="chatStore.isOpen"
    :aria-label="t('nav.chat')"
    :title="t('nav.chat')"
    @click="chatStore.toggleChat"
  >
    <MinFanMark />
    <span>MinFan</span>
  </button>
</template>
