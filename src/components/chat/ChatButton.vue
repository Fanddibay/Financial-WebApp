<script setup lang="ts">
import { useChatStore } from '@/stores/chat'
import { MessageCircleMore, X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()

const chatStore = useChatStore()

</script>

<template>
  <button class="header-control chat-button" @click="chatStore.toggleChat"
    :aria-expanded="chatStore.isOpen" :aria-label="chatStore.isOpen ? t('common.close') : t('nav.chat')" :title="t('nav.chat')">
    <component :is="chatStore.isOpen ? X : MessageCircleMore" :size="20" />
  </button>
</template>
