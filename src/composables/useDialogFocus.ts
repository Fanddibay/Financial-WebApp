import { nextTick, ref, watch } from 'vue'

// The calendar and confirmation dialogs can open above an existing sheet.
const dialogs: HTMLElement[] = []
const controls =
  'button:enabled, input:enabled, textarea:enabled, select:enabled, a[href], summary, [tabindex="0"]'

let rootTrigger: Element | null = null

function isolateDialog() {
  const top = dialogs[dialogs.length - 1]
  const shell = document.querySelector<HTMLElement>('.app-shell')
  if (shell) shell.inert = !!top && !shell.contains(top)
  for (const dialog of dialogs) dialog.inert = dialog !== top
}

export function useDialogFocus(isOpen: () => boolean, close: () => void) {
  const dialog = ref<HTMLElement>()
  watch(
    isOpen,
    async (open, _, onCleanup) => {
      if (!open) return
      const trigger = document.activeElement
      let cancelled = false
      onCleanup(() => {
        cancelled = true
      })
      await nextTick()
      const panel = dialog.value
      if (!panel || cancelled) return
      if (!dialogs.length) rootTrigger = trigger
      dialogs.push(panel)
      isolateDialog()
      if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true })

      function handleKey(event: KeyboardEvent) {
        if (
          event.defaultPrevented ||
          event.isComposing ||
          dialogs[dialogs.length - 1] !== panel ||
          !panel
        )
          return
        if (event.key === 'Escape') {
          event.preventDefault()
          close()
          return
        }
        if (event.key !== 'Tab') return
        const fields = Array.from(panel.querySelectorAll<HTMLElement>(controls)).filter(
          (el) => el.tabIndex >= 0 && !el.closest('[inert]') && el.getClientRects().length,
        )
        const current = fields.indexOf(document.activeElement as HTMLElement)
        if (current < 0 || (event.shiftKey ? current === 0 : current === fields.length - 1)) {
          event.preventDefault()
          const target = fields[event.shiftKey ? fields.length - 1 : 0] ?? panel
          target.focus()
        }
      }
      document.addEventListener('keydown', handleKey)
      onCleanup(() => {
        document.removeEventListener('keydown', handleKey)
        const wasTop = dialogs[dialogs.length - 1] === panel
        dialogs.splice(dialogs.indexOf(panel), 1)
        panel.inert = true
        isolateDialog()
        const restore = dialogs.length ? trigger : rootTrigger
        if (!dialogs.length) rootTrigger = null
        if (!wasTop) return
        const top = dialogs[dialogs.length - 1]
        if (
          restore instanceof HTMLElement &&
          restore.isConnected &&
          (!top || top.contains(restore))
        ) {
          restore.focus({ preventScroll: true })
        } else top?.focus({ preventScroll: true })
      })
    },
    { immediate: true },
  )
  return dialog
}
