<script setup lang="ts">
import { X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useDialogFocus } from '@/composables/useDialogFocus'

const { t } = useI18n()

interface Props {
  isOpen: boolean
  title?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  size: 'md',
})

const emit = defineEmits<{
  close: []
}>()

defineSlots<{
  default(): unknown
  header?(): unknown
  headerBottom?(): unknown
  footer?(): unknown
}>()

const dialog = useDialogFocus(
  () => props.isOpen,
  () => emit('close'),
)

function handleBackdropClick(e: MouseEvent) {
  if (e.target === e.currentTarget) {
    emit('close')
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay">
      <div
        v-if="isOpen"
        class="dialog-overlay fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
        @click="handleBackdropClick"
      >
        <div
          v-if="isOpen"
          ref="dialog"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-label="title || undefined"
          :class="[
            'framed-modal dialog-paper w-full flex flex-col',
            {
              'max-w-sm': size === 'sm',
              'max-w-md': size === 'md',
              'max-w-lg': size === 'lg',
              'max-w-2xl': size === 'xl',
            },
          ]"
          @click.stop
        >
          <div
            v-if="title || $slots.header || $slots.headerBottom"
            class="sheet-header shrink-0 p-5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <slot name="header">
                  <h2 v-if="title" class="text-xl font-semibold text-slate-900 dark:text-slate-100">
                    {{ title }}
                  </h2>
                </slot>
              </div>
              <button
                type="button"
                class="sheet-close"
                :aria-label="t('common.close')"
                @click="emit('close')"
              >
                <X :size="18" />
              </button>
            </div>
            <div v-if="$slots.headerBottom" class="mt-3">
              <slot name="headerBottom" />
            </div>
          </div>
          <div class="sheet-body p-5 overflow-y-auto overscroll-contain min-h-0">
            <slot />
          </div>
          <div v-if="$slots.footer" class="sheet-footer px-5 py-4 shrink-0">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
