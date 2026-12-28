import { watch, type Ref } from 'vue'

export function useSheetDrag(dialog: Ref<HTMLElement | undefined>, dismissPanel: () => void) {
  // Capture only the handle. Scrolling content or selecting text never dismisses the sheet.
  let drag: { id: number; start: number } | undefined
  function startDrag(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !dialog.value) return
    const handle = event.currentTarget as HTMLElement
    handle.setPointerCapture(event.pointerId)
    drag = { id: event.pointerId, start: event.clientY }
    dialog.value.dataset.dragging = ''
  }

  function moveDrag(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId || !dialog.value) return
    const distance = Math.max(0, event.clientY - drag.start)
    dialog.value.style.setProperty('--pull', distance + 'px')
  }

  function resetDrag() {
    drag = undefined
    if (!dialog.value) return
    delete dialog.value.dataset.dragging
    dialog.value.style.removeProperty('--pull')
  }

  function endDrag(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return
    const dismiss = event.type === 'pointerup' && event.clientY - drag.start > 80
    resetDrag()
    if (dismiss) dismissPanel()
  }

  watch(dialog, resetDrag)
  return {
    pointerdown: startDrag,
    pointermove: moveDrag,
    pointerup: endDrag,
    pointercancel: endDrag,
    lostpointercapture: endDrag,
  }
}
