import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useProfileStore } from '../profile'

describe('device avatar', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })
  it('keeps the previous picture when the device cannot store a replacement', () => {
    const store = useProfileStore()
    store.updateProfile({ avatar: 'old' })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('Quota exceeded')
    })
    expect(store.updateProfile({ avatar: 'new' })).toBe(false)
    expect(store.profile.avatar).toBe('old')
    store.reloadProfile()
    expect(store.profile.avatar).toBe('old')
  })
  it('keeps the avatar out of exported profile settings and restores initials', () => {
    const store = useProfileStore()
    store.updateProfile({ name: 'Dara', avatar: 'picture' })
    expect(JSON.parse(localStorage.getItem('financial_tracker_profile')!)).not.toHaveProperty(
      'avatar',
    )
    store.updateProfile({ avatar: '' })
    store.reloadProfile()
    expect(store.profile.name).toBe('Dara')
    expect(store.profile.avatar).toBe('')
    expect(localStorage.getItem('financial_tracker_avatar')).toBeNull()
  })
})
