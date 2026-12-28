<script setup lang="ts">
import { ref } from 'vue'
import { useChatAnchor } from '@/composables/useChatAnchor'
import { useChatStore } from '@/stores/chat'
import MinFanMark from './MinFanMark.vue'
import { useMembershipStore, themeAttrs } from '@/stores/membership'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const chatStore = useChatStore()
const member = useMembershipStore()
const props = defineProps<{ content?: HTMLElement }>()
const launcher = ref<HTMLButtonElement>()
const anchor = useChatAnchor(() => props.content, launcher)
</script>

<template>
  <button
    type="button"
    ref="launcher"
    class="chat-button"
    :style="{ '--shift-x': anchor.x + 'px', '--shift-y': anchor.y + 'px' }"
    v-bind="themeAttrs(member.chatTheme)"
    aria-haspopup="dialog"
    :aria-expanded="chatStore.isOpen"
    :aria-label="t('nav.chat')"
    @click="chatStore.toggleChat"
  >
    <MinFanMark
      :style="{ '--icon-scale': anchor.icon.size / 44, '--icon-x': anchor.icon.offset + 'px' }"
    />
  </button>
</template>
