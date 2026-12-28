import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ChatMessage, ChatContext } from '@/types/chat'
import { chatService } from '@/services/chatService'
import { newId } from '@/services/storage'
import i18n from '@/i18n'

const STORAGE_KEY = 'financial_tracker_chat_history'

export const useChatStore = defineStore('chat', () => {
  const messages = ref<ChatMessage[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const isOpen = ref(false)
  const historyUnavailable = ref(false)

  try {
    const history: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(history) || !history.every(item =>
      item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string'
    )) throw new Error('Invalid history')
    for (const message of history) {
      if (message.report && (!Number.isFinite(message.report.income) || !Number.isFinite(message.report.spending)
        || !Array.isArray(message.report.categories) || !message.report.categories.every((c: unknown) =>
          c && typeof c === 'object' && 'amount' in c && Number.isFinite(c.amount)
        ))) delete message.report
    }
    messages.value = history
  } catch {
    // Preserve unreadable history instead of overwriting it with a new conversation.
    historyUnavailable.value = true
  }

  function addMessage(role: ChatMessage['role'], content: string, report?: ChatMessage['report']) {
    messages.value.push({ id: newId(), role, content, report, timestamp: new Date().toISOString() })
    if (historyUnavailable.value) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.value))
    } catch {
      historyUnavailable.value = true
    }
  }

  async function sendMessage(
    content: string,
    context?: ChatContext | (() => Promise<ChatContext>),
    requestConsent?: () => Promise<boolean>,
  ) {
    const message = content.trim()
    if (!message || loading.value) return false
    loading.value = true
    error.value = null
    addMessage('user', message)
    try {
      const data = typeof context === 'function' ? await context() : context
      const response = await chatService.sendMessage(message, data, requestConsent)
      addMessage('assistant', response, data?.report)
      return true
    } catch {
      error.value = i18n.global.t('chat.sendFailed')
      return false
    } finally {
      loading.value = false
    }
  }

  function clearHistory() {
    if (loading.value) return
    try {
      localStorage.removeItem(STORAGE_KEY)
      messages.value = []
      error.value = null
      historyUnavailable.value = false
    } catch {
      historyUnavailable.value = true
    }
  }

  return {
    messages, loading, error, isOpen, historyUnavailable, sendMessage, clearHistory,
    toggleChat() { isOpen.value = !isOpen.value },
    openChat() { isOpen.value = true },
    closeChat() { isOpen.value = false },
  }
})
