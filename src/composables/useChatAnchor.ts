import { ref, watch, type Ref } from 'vue'

// The artwork can tuck into the margin. The 44px touch area never shrinks.
const full = { size: 44, offset: 0 }
const compact = { size: 36, offset: 2 }
const slim = { size: 28, offset: 6 }
const rest = { x: 0, y: 0, icon: full }

// Measure only the bottom right of the visible page. Card backgrounds are safe,
// but the numbers, text and actions inside them must remain legible.
function obstacles(parent: Element, left: number, top: number, bottom: number) {
  const boxes: DOMRect[] = []
  const actions: DOMRect[] = []
  const range = document.createRange()
  const near = (r: DOMRect) =>
    r.width && r.height && r.right > left && r.bottom > top && r.top < bottom
  function visit(el: Element) {
    for (const child of el.childNodes) {
      if (child instanceof Text && child.data.trim()) {
        range.selectNodeContents(child)
        for (const rect of range.getClientRects()) if (near(rect)) boxes.push(rect)
      } else if (child instanceof Element) {
        const rect = child.getBoundingClientRect()
        if (!near(rect)) continue
        if (
          child.matches(
            'svg, img, canvas, input, select, textarea, progress, meter, :focus-visible',
          )
        ) {
          boxes.push(rect)
          continue
        }
        if (child.matches('button, a, summary, [role="button"]')) {
          // Keep the tap point clear, including the transparent part of MinFan's hit area.
          actions.push(rect)
        }
        visit(child)
      }
    }
  }
  visit(parent)
  return { boxes, actions }
}

function measure(main: HTMLElement, button: HTMLButtonElement) {
  const size = button.offsetHeight
  const style = getComputedStyle(button)
  if (!size || style.getPropertyValue('--float-over-content') !== '1') return rest

  // Always start at the CSS anchor, never the last animated position.
  const edge = parseFloat(style.right)
  const left = document.documentElement.clientWidth - edge - size
  const top =
    main.getBoundingClientRect().bottom - parseFloat(style.getPropertyValue('--chat-gap')) - size
  const limit = Math.min(112, main.clientHeight / 4)
  const { boxes, actions } = obstacles(main, left - 54, top - limit - 3, top + size + 3)

  function clear(x: number, y: number, icon: typeof full) {
    const l = left + x
    const t = top + y
    // The tap target stays 44px even when the artwork shrinks.
    if (
      actions.some((r) => {
        const cx = r.x + r.width / 2
        const cy = r.y + r.height / 2
        return cx >= l - 1 && cx <= l + size + 1 && cy >= t - 1 && cy <= t + size + 1
      })
    )
      return false
    const trim = (size - icon.size) / 2
    const start = l + trim + icon.offset
    return boxes.every(
      (r) =>
        r.right <= start ||
        r.left >= start + icon.size ||
        r.bottom <= t + trim ||
        r.top >= t + size - trim,
    )
  }

  // Search in bands so a short move towards the edge beats a long jump up.
  for (let band = 0; band <= limit; band += 24) {
    for (const icon of [full, compact]) {
      for (const x of [0, edge - 4, edge - 2, edge]) {
        for (let y = -band; y > -band - 24 && y >= -limit; y -= 4) {
          if (clear(x, y, icon)) return { x, y, icon }
        }
      }
    }
  }
  // Tuck into the gutter of a dense list before trying the space beside a menu column.
  if (clear(edge, 0, slim)) return { x: edge, y: 0, icon: slim }
  for (const x of [-30, -50]) {
    for (let y = 0; y >= -limit; y -= 4) {
      if (clear(x, y, compact)) return { x, y, icon: compact }
    }
  }
  return { x: edge, y: 0, icon: slim }
}

export function useChatAnchor(
  content: () => HTMLElement | undefined,
  launcher: Ref<HTMLButtonElement | undefined>,
) {
  const fit = ref(rest)
  watch(
    [content, launcher],
    ([main, button], _, onCleanup) => {
      if (!main || !button) return
      let frame = 0
      let idle = 0

      const update = () => {
        if (frame || idle) return
        frame = requestAnimationFrame(() => {
          frame = 0
          if (!main.closest('[inert]')) fit.value = measure(main, button)
        })
      }
      // Position immediately at scrollend. Older browsers use the idle timer.
      const settle = () => {
        window.clearTimeout(idle)
        idle = 0
        update()
      }
      const scroll = () => {
        cancelAnimationFrame(frame)
        frame = 0
        window.clearTimeout(idle)
        idle = window.setTimeout(settle, 90)
      }
      const resize = new ResizeObserver(update)
      resize.observe(main)
      // A page can reflow after the viewport has settled (fonts, charts, async data).
      let page = main.firstElementChild
      if (page) resize.observe(page)
      const changes = new MutationObserver(() => {
        if (main.firstElementChild !== page) {
          if (page) resize.unobserve(page)
          page = main.firstElementChild
          if (page) resize.observe(page)
        }
        update()
      })
      changes.observe(main, {
        childList: true,
        characterData: true,
        subtree: true,
        attributeFilter: ['open', 'aria-expanded', 'aria-selected'],
      })
      if (main.parentElement)
        changes.observe(main.parentElement, { attributes: true, attributeFilter: ['inert'] })
      main.addEventListener('scroll', scroll, { passive: true })
      main.addEventListener('scrollend', settle)
      main.addEventListener('animationend', update)
      main.addEventListener('focusin', update)
      onCleanup(() => {
        resize.disconnect()
        changes.disconnect()
        main.removeEventListener('scroll', scroll)
        main.removeEventListener('scrollend', settle)
        main.removeEventListener('animationend', update)
        main.removeEventListener('focusin', update)
        cancelAnimationFrame(frame)
        window.clearTimeout(idle)
      })
    },
    { flush: 'post' },
  )
  return fit
}
