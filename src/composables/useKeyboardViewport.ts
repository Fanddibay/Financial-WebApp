import { onBeforeUnmount } from 'vue'

// On mobile the keyboard can shrink only the visual viewport, leaving 100dvh
// and fixed dialogs underneath it. Keep pinch zoom and native panning intact.
export function useKeyboardViewport() {
  const viewport = window.visualViewport
  if (!viewport) return
  const root = document.documentElement
  let frame = 0

  function reset() {
    root.removeAttribute('data-keyboard')
    root.style.removeProperty('--visible-height')
    root.style.removeProperty('--visible-top')
  }

  const update = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const field = document.activeElement
      const editing = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
      if (!editing || viewport.scale !== 1 || window.innerHeight - viewport.height < 100) {
        if (root.hasAttribute('data-keyboard')) reset()
        return
      }
      const height = Math.round(viewport.height) + 'px'
      const resized = root.style.getPropertyValue('--visible-height') !== height
      root.setAttribute('data-keyboard', '')
      root.style.setProperty('--visible-height', height)
      root.style.setProperty('--visible-top', Math.round(viewport.offsetTop) + 'px')
      if (resized) field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }

  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  document.addEventListener('focusin', update)
  document.addEventListener('focusout', update)
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    viewport.removeEventListener('resize', update)
    viewport.removeEventListener('scroll', update)
    document.removeEventListener('focusin', update)
    document.removeEventListener('focusout', update)
    reset()
  })
}
