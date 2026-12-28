import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  companionAvatar,
  companions,
  jewels,
  portraitKey,
  readPortrait,
} from '@/data/premiumAvatars'
import { friendAvatar } from '@/data/avatarFriends'
import { licenseService } from '@/services/licenseService'
import { useProfileStore, AVATAR_STORAGE_KEY } from '../profile'
import { useMembershipStore, editionKey, chatEditionKey, themeAttrs } from '../membership'
import { useTokenStore } from '../token'

describe('membership appearance', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })
  async function activate() {
    const token = useTokenStore()
    vi.spyOn(licenseService, 'activateLicense').mockResolvedValue({
      success: true,
      data: {
        token: 'test-only',
        device_id: token.getOrCreateDeviceId(),
        status: 'active',
        activated_at: null,
      },
    })
    expect((await token.activateLicense('test-only')).success).toBe(true)
  }
  it('supports all exclusive portraits offline using unique keys and valid SVG', () => {
    const unique = new Set()
    for (const id of companions) {
      for (const [index] of jewels.entries()) {
        const key = portraitKey(id, index)
        const image = companionAvatar(id, index)
        expect(readPortrait(key)).toEqual({ id, tone: index })
        const svg = new DOMParser().parseFromString(
          decodeURIComponent(image.split(',')[1]!),
          'image/svg+xml',
        )
        expect(svg.documentElement.tagName).toBe('svg')
        expect(svg.querySelector('script,foreignObject,image,parsererror')).toBeNull()
        unique.add(image)
      }
    }
    expect(unique.size).toBe(144)
    for (const value of [
      'fanplanner:portrait:lion:-1',
      'fanplanner:portrait:lion:0:',
      'fanplanner:portrait:lion:6',
      'fanplanner:portrait:constructor:0',
    ])
      expect(readPortrait(value)).toBeUndefined()
  })
  it('blocks paid writes on Basic, without overwriting a photo or existing profile data', () => {
    const profile = useProfileStore()
    profile.updateProfile({ name: 'Ayu', avatar: 'data:image/jpeg;base64,example' })
    const before = localStorage.getItem('financial_tracker_profile')
    expect(profile.updateProfile({ avatar: portraitKey('whale', 0) })).toBe(false)
    expect(profile.avatarUrl).toBe('data:image/jpeg;base64,example')
    expect(useMembershipStore().apply('jade')).toBe(false)
    expect(localStorage.getItem(editionKey)).toBeNull()
    expect(localStorage.getItem('financial_tracker_profile')).toBe(before)
  })
  it('hides retired human presets without deleting local data and keeps original friends', () => {
    const legacy =
      'data:image/svg+xml,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>')
    localStorage.setItem(AVATAR_STORAGE_KEY, legacy)
    const profile = useProfileStore()
    expect(profile.avatarUrl).toBe('')
    expect(localStorage.getItem(AVATAR_STORAGE_KEY)).toBe(legacy)
    const cat = friendAvatar('cat', 5)
    expect(profile.updateProfile({ avatar: cat })).toBe(true)
    expect(profile.avatarUrl).toBe(cat)
  })
  it('loses Premium on confirmed revocation, not during an outage, and recovers on activation', async () => {
    const profile = useProfileStore()
    const member = useMembershipStore()
    const token = useTokenStore()
    await activate()
    expect(member.edition).toBe('onyx')
    expect(member.apply('merlot')).toBe(true)
    const preset = portraitKey('lion', 3)
    expect(profile.updateProfile({ avatar: preset })).toBe(true)
    const check = vi.spyOn(licenseService, 'checkLicenseStatus')
    check.mockResolvedValueOnce({ success: false, code: 'PENDING', error: 'offline' })
    await token.checkLicenseStatus()
    expect(member.edition).toBe('merlot')
    expect(profile.avatarUrl).toBe(companionAvatar('lion', 3))
    check.mockResolvedValueOnce({ success: false, code: 'INACTIVE', error: 'inactive' })
    await token.checkLicenseStatus()
    expect(member.edition).toBeUndefined()
    expect(profile.avatarUrl).toBe('')
    expect(localStorage.getItem(AVATAR_STORAGE_KEY)).toBe(preset)
    expect(member.apply('onyx')).toBe(false)
    await activate()
    expect(member.edition).toBe('merlot')
    expect(profile.avatarUrl).toBe(companionAvatar('lion', 3))
  })
  it('rechecks an offline account once the browser reconnects', async () => {
    await activate()
    const member = useMembershipStore()
    const token = useTokenStore()
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const check = vi.spyOn(licenseService, 'checkLicenseStatus').mockResolvedValue({
      success: false,
      code: 'INACTIVE',
      error: 'inactive',
    })
    await token.checkLicenseStatus()
    expect(check).not.toHaveBeenCalled()
    expect(member.edition).toBe('onyx')
    online.mockReturnValue(true)
    await token.checkLicenseStatus()
    expect(check).toHaveBeenCalledOnce()
    expect(member.edition).toBeUndefined()
  })
  it('does not switch the saved theme on storage failure', async () => {
    await activate()
    const member = useMembershipStore()
    expect(member.apply('jade')).toBe(true)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('quota')
    })
    expect(member.apply('merlot')).toBe(false)
    expect(member.edition).toBe('jade')
    expect(localStorage.getItem(editionKey)).toBe('jade')
  })

  it('validates colors and ignores invalid or unpaid custom preferences', async () => {
    localStorage.setItem(editionKey, 'var(--ink)')
    localStorage.setItem(chatEditionKey, '#ababab;background:url(x)')
    const member = useMembershipStore()
    expect(member.apply('#abcdef')).toBe(false)
    expect(member.applyChat('jade')).toBe(false)
    expect(member.chatTheme).toBeUndefined()
    await activate()
    expect(member.theme).toBe('onyx')
    expect(member.chatTheme).toBe('onyx')
    expect(member.apply('#123')).toBe(false)
    expect(member.applyChat('#ABCDZ1')).toBe(false)
    expect(themeAttrs('#fffaaa;')).toEqual({})
  })
  it('persists custom and independent chat colors, and restores inheritance', async () => {
    await activate()
    const member = useMembershipStore()
    expect(member.apply('#7654FF')).toBe(true)
    expect(member.edition).toBe('custom')
    expect(member.chatTheme).toBe('#7654FF')
    expect(member.applyChat('#F9A1D0')).toBe(true)
    expect(member.apply('merlot')).toBe(true)
    member.reload()
    expect(member.chatTheme).toBe('#F9A1D0')
    expect(member.theme).toBe('merlot')
    expect(member.applyChat()).toBe(true)
    expect(localStorage.getItem(chatEditionKey)).toBeNull()
    expect(member.chatTheme).toBe('merlot')
  })
})
