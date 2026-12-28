<script setup lang="ts">
import { useDialogFocus } from '@/composables/useDialogFocus'
import { useSheetDrag } from '@/composables/useSheetDrag'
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

const dialog = useDialogFocus(
  () => props.isOpen,
  () => emit('close'),
)

function handleBackdropClick(e: MouseEvent) {
  if (e.target === e.currentTarget) emit('close')
}

const dragEvents = useSheetDrag(dialog, () => emit('close'))
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay">
      <div
        v-if="isOpen"
        class="dialog-overlay sheet-overlay fixed inset-0 flex flex-col justify-end"
        :style="{ zIndex: props.overlayZIndex }"
        @click="handleBackdropClick"
      >
        <div
          ref="dialog"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-label="title || undefined"
          class="sheet dialog-paper flex flex-col"
          :style="{ '--limit': maxHeight + 'vh' }"
          @click.stop
        >
          <!-- Handle bar (swipe-down to dismiss) -->
          <div
            aria-hidden="true"
            class="sheet-handle flex shrink-0 cursor-grab touch-none justify-center py-3 active:cursor-grabbing"
            v-on="dragEvents"
          >
            <div class="pull-bar" />
          </div>

          <!-- Header -->
          <div
            v-if="title || subtitle || $slots.headerBottom"
            class="sheet-header shrink-0 px-5 pb-4 pt-1"
          >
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
                <button
                  type="button"
                  class="sheet-close"
                  :aria-label="t('common.close')"
                  @click="emit('close')"
                >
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
          <div v-if="$slots.footer" class="sheet-footer shrink-0 px-5 py-4">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
