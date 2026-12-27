<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToastStore } from '@/stores/toast'
import type { ToastType } from '@/stores/toast'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

defineOptions({ name: 'AppToast' })

const router = useRouter()
const { t } = useI18n()
const toastStore = useToastStore()

const toasts = computed(() => toastStore.toasts)

function handleAction(toast: { id: string; action?: { label: string; path: string } }) {
  if (!toast.action) return
  toastStore.removeToast(toast.id)
  router.push(toast.action.path)
}

const boxStyles: Record<ToastType, string> = {
  success:
    'bg-green-50 text-green-800 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800',
  'transaction-income':
    'bg-green-50 text-green-800 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800',
  error:
    'bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800',
  delete:
    'bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800',
  'transaction-expense':
    'bg-red-50 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800',
  warning:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800',
  info: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800',
}

const iconStyles: Record<ToastType, string> = {
  success: 'text-green-700 dark:text-green-400',
  'transaction-income': 'text-green-700 dark:text-green-400',
  error: 'text-red-600 dark:text-red-400',
  delete: 'text-red-600 dark:text-red-400',
  'transaction-expense': 'text-red-600 dark:text-red-400',
  warning: 'text-amber-700 dark:text-amber-400',
  info: 'text-blue-600 dark:text-blue-400',
}

const btnStyles: Record<ToastType, string> = {
  success: 'text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30',
  'transaction-income': 'text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30',
  error: 'text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30',
  delete: 'text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30',
  'transaction-expense': 'text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30',
  warning: 'text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30',
  info: 'text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30',
}

function toastIcon(type: ToastType): 'check-circle' | 'exclamation-triangle' | 'exclamation-circle' | 'info-circle' | 'trash' {
  if (type === 'delete') return 'trash'
  if (type === 'success' || type === 'transaction-income' || type === 'transaction-expense') return 'check-circle'
  if (type === 'error') return 'exclamation-triangle'
  if (type === 'warning') return 'exclamation-circle'
  return 'info-circle'
}
</script>

<template>
  <Teleport to="body">
    <div
      aria-live="polite"
      class="toast-container pointer-events-none fixed mx-auto flex max-w-md flex-col items-stretch gap-2">
      <TransitionGroup name="toast" tag="div" class="flex flex-col items-stretch gap-2">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          :class="[
            'toast-item pointer-events-auto rounded-xl border shadow-lg overflow-hidden',
            'flex flex-col gap-3',
            'min-w-0 w-full',
            'px-4 py-3',
            boxStyles[toast.type] ?? boxStyles.info,
          ]">
          <div class="flex items-start gap-3 min-w-0">
            <span
              :class="['flex h-6 w-6 shrink-0 items-center justify-center text-base', iconStyles[toast.type] ?? iconStyles.info]">
              <font-awesome-icon :icon="['fas', toastIcon(toast.type)]" class="h-4 w-4" />
            </span>
            <p class="text-sm font-medium leading-snug flex-1 min-w-0 pt-0.5 break-words">
              {{ toast.message }}
            </p>
            <button
              type="button"
              :aria-label="t('common.close')"
              @click="toastStore.removeToast(toast.id)"
              :class="['flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition', btnStyles[toast.type] ?? btnStyles.info]">
              <font-awesome-icon :icon="['fas', 'times']" class="h-4 w-4" />
            </button>
          </div>
          <div v-if="toast.action" class="flex shrink-0 w-full -mb-0.5">
            <button
              type="button"
              @click.stop="handleAction(toast)"
              :class="[
                'w-full min-h-11 rounded-lg py-1.5 px-3 text-sm font-medium transition',
                (toast.type === 'transaction-income' || toast.type === 'success')
                  ? 'bg-green-700 text-white hover:bg-green-800'
                  : (toast.type === 'transaction-expense' || toast.type === 'error' || toast.type === 'delete')
                    ? 'bg-red-700 text-white hover:bg-red-800'
                    : 'bg-slate-700 text-white hover:bg-slate-800',
              ]">
              {{ toast.action.label }}
            </button>
          </div>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-container {
  z-index: 2147483647;
  inset-inline: max(16px, var(--safe-side));
  bottom: calc(84px + max(10px, var(--safe-bottom)));
}
@media (min-width: 1051px) {
  .toast-container { bottom: 24px }
}
[data-keyboard] .toast-container {
  bottom: calc(100dvh - var(--visible-top) - var(--visible-height) + 8px);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity .18s, transform .26s var(--ease-out);
}

.toast-enter-from {
  opacity: 0;
  transform: translateY(12px) scale(.98);
}

.toast-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(.98);
}

.toast-move {
  transition: transform 0.3s ease;
}
</style>
