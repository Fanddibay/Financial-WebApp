import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { mount } from '@vue/test-utils'
import { pageMotion, usePageMotion } from '../usePageMotion'

describe('page motion', () => {
  it('follows the order of tabs and opens forms vertically', () => {
    expect(pageMotion('home', 'transactions', false)).toBe('next')
    expect(pageMotion('profile', 'pockets', false)).toBe('previous')
    expect(pageMotion('pocket-detail', 'transaction-new', false)).toBe('rise')
    expect(pageMotion('transaction-edit', 'transactions', true)).toBe('return')
    expect(pageMotion('goal-detail', 'pockets', true)).toBe('previous')
  })

  it('restores visits in both directions, without inheriting scroll on a fresh push', async () => {
    const history = createWebHistory()
    const router = createRouter({
      history,
      routes: [
        { path: '/', name: 'home', component: {} },
        { path: '/profile', name: 'profile', component: {} },
      ],
    })
    await router.push('/')
    const wrapper = mount({
      setup() {
        const { content } = usePageMotion()
        return () => h('main', { ref: content })
      },
    }, { global: { plugins: [router] } })
    const main = wrapper.get('main').element
    try {
      main.scrollTop = 500
      await router.push('/profile')
      await nextTick()
      expect(main.scrollTop).toBe(0)
      main.scrollTop = 82
      router.back()
      await vi.waitFor(() => expect(main.scrollTop).toBe(500))
      router.forward()
      await vi.waitFor(() => expect(main.scrollTop).toBe(82))
      router.back()
      await vi.waitFor(() => expect(main.scrollTop).toBe(500))
      await router.push('/profile')
      await nextTick()
      expect(main.scrollTop).toBe(0)
    } finally {
      wrapper.unmount()
      history.destroy()
    }
  })
})
