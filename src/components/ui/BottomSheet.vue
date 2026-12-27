<script setup lang="ts">
import { useDialogFocus } from '@/composables/useDialogFocus'
import { watch } from 'vue'
import { X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

interface Props {
  isOpen: boolean
  title?: string
  /** Optional subtitle shown below title */
  subtitle?: string
  /** Max height: '60' for 60vh, '70' for 70vh, '85' for 85vh, '90' for 90vh (default 85) */
  maxHeight?: '60' | '70' | '85' | '90'
  /** Overlay z-index (default 50). Use higher value (e.g. 200) for modals that must appear above others. */
  overlayZIndex?: number
}

const props = withDefaults(defineProps<Props>(), { maxHeight: '85', overlayZIndex: 50 })
const { t } = useI18n()

const emit = defineEmits<{
  close: []
}>()

defineSlots<{
  default(): unknown
  headerBottom?(): unknown
  'header-actions'?(): unknown
  footer?(): unknown
}>()

const dialog = useDialogFocus(() => props.isOpen, () => emit('close'))

function handleBackdropClick(e: MouseEvent) {
  if (e.target === e.currentTarget) emit('close')
}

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
  if (dismiss) emit('close')
}

watch(() => props.isOpen, resetDrag)
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay">
      <div v-if="isOpen" class="dialog-overlay sheet-overlay fixed inset-0 flex flex-col justify-end" :style="{ zIndex: props.overlayZIndex }" @click="handleBackdropClick">
        <Transition enter-active-class="transition-transform duration-[240ms] ease-[cubic-bezier(0.32,0.72,0,1)]"
          enter-from-class="translate-y-full" enter-to-class="translate-y-0"
          leave-active-class="transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          leave-from-class="translate-y-0" leave-to-class="translate-y-full">
          <div v-show="isOpen" ref="dialog" role="dialog" aria-modal="true" tabindex="-1" :aria-label="title || undefined"
            class="sheet flex flex-col rounded-t-[26px] bg-white shadow-xl dark:bg-slate-800"
            :style="{ '--limit': maxHeight + 'vh' }" @click.stop>
            <!-- Handle bar (swipe-down to dismiss) -->
            <div class="flex shrink-0 cursor-grab touch-none justify-center py-3 active:cursor-grabbing"
              @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="endDrag"
              @pointercancel="endDrag" @lostpointercapture="endDrag">
              <div class="h-1 w-12 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>

            <!-- Header -->
            <div v-if="title || subtitle || $slots.headerBottom"
              class="sheet-header shrink-0 border-b border-slate-200 px-5 pb-4 pt-1 dark:border-slate-700">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <h2 v-if="title" class="text-xl font-semibold text-slate-900 dark:text-slate-100">
                    {{ title }}
                  </h2>
                  <p v-if="subtitle" class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                    {{ subtitle }}
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <slot name="header-actions" />
                  <button type="button"
                    class="sheet-close flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 p-2 text-slate-600 dark:bg-slate-700 dark:text-slate-200 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                    :aria-label="t('common.close')" @click="emit('close')">
                    <X :size="18" />
                  </button>
                </div>
              </div>
              <div v-if="$slots.headerBottom" class="mt-3">
                <slot name="headerBottom" />
              </div>
            </div>

            <!-- Body -->
            <div class="sheet-body min-h-0 flex-auto overflow-y-auto overscroll-contain p-5">
              <slot />
            </div>

            <!-- Footer -->
            <div v-if="$slots.footer" class="sheet-footer shrink-0 border-t border-slate-200 px-5 py-4 dark:border-slate-700">
              <slot name="footer" />
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
