import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useChatStore } from '../chat'
import { chatService } from '@/services/chatService'

vi.mock('@/services/chatService', () => ({ chatService: { sendMessage: vi.fn() } }))
const key = 'financial_tracker_chat_history'
describe('MinFan history', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })
  it('preserves earlier messages without inserting artificial greetings', () => {
    const prior = [{ id: 'old', content: 'Catatan', role: 'user', timestamp: '2026-12-01T00:00:00Z' }]
    localStorage.setItem(key, JSON.stringify(prior))
    const store = useChatStore()
    store.openChat()
    store.closeChat()
    store.toggleChat()
    expect(store.messages).toEqual(prior)
    expect(localStorage.getItem(key)).toBe(JSON.stringify(prior))
  })
  it('prevents double sends and only reports success after receiving a reply', async () => {
    const store = useChatStore()
    vi.mocked(chatService.sendMessage).mockResolvedValueOnce('Done')
    const send = store.sendMessage('Hello', async () => ({ locale: 'en' }))
    expect(store.loading).toBe(true)
    expect(await store.sendMessage('Again')).toBe(false)
    expect(await send).toBe(true)
    expect(chatService.sendMessage).toHaveBeenCalledTimes(1)
    expect(store.messages.map(m => m.content)).toEqual(['Hello', 'Done'])
    vi.mocked(chatService.sendMessage).mockRejectedValueOnce(new Error('offline'))
    expect(await store.sendMessage('Try')).toBe(false)
    expect(store.error).toBeTruthy()
    expect(store.loading).toBe(false)
    expect(store.messages.map(m => m.role)).toEqual(['user', 'assistant', 'user'])
  })
  it('preserves unreadable storage until the user explicitly clears history', async () => {
    localStorage.setItem(key, '{corrupted')
    const store = useChatStore()
    vi.mocked(chatService.sendMessage).mockResolvedValueOnce('Done')
    await store.sendMessage('Hello')
    expect(store.historyUnavailable).toBe(true)
    expect(localStorage.getItem(key)).toBe('{corrupted')
    store.clearHistory()
    expect(localStorage.getItem(key)).toBeNull()
    expect(store.historyUnavailable).toBe(false)
  })
})
