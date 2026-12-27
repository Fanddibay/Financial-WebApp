import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { useKeyboardViewport } from '../useKeyboardViewport'

it('fits the focused input above the keyboard without overriding pinch zoom', () => {
  const root = document.documentElement
  const viewport = Object.assign(new EventTarget(), { height: 380, offsetTop: 14, scale: 1 })
  let frame: FrameRequestCallback
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('innerHeight', 844)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frame = cb; return 1 })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const wrapper = mount({
    setup() {
      useKeyboardViewport()
      return () => h('input')
    },
  }, { attachTo: document.body })
  function resize() {
    viewport.dispatchEvent(new Event('resize'))
    frame(0)
  }
  try {
    resize()
    expect(root.hasAttribute('data-keyboard')).toBe(false)
    const field = wrapper.get('input').element
    field.scrollIntoView = vi.fn()
    field.focus()
    resize()
    expect(root.style.getPropertyValue('--visible-height')).toBe('380px')
    expect(root.style.getPropertyValue('--visible-top')).toBe('14px')
    expect(field.scrollIntoView).toHaveBeenCalledOnce()
    viewport.scale = 1.5
    resize()
    expect(root.hasAttribute('data-keyboard')).toBe(false)
    viewport.scale = 1
    resize()
    expect(root.hasAttribute('data-keyboard')).toBe(true)
    field.blur()
    resize()
    expect(root.style.getPropertyValue('--visible-height')).toBe('')
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})
