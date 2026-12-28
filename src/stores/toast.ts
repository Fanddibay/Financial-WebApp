import { defineStore } from 'pinia'
import { onScopeDispose, ref } from 'vue'

export type ToastType =
  | 'success'
  | 'error'
  | 'warning'
  | 'info'
  | 'delete'
  | 'transaction-income'
  | 'transaction-expense'

export interface ToastAction {
  label: string
  path: string
}

export interface Toast {
  id: string
  message: string
  type: ToastType
  duration?: number
  action?: ToastAction
}

export const useToastStore = defineStore('toast', () => {
  const toasts = ref<Toast[]>([])

  // Start each timeout when its message reaches the front of the queue.
  let timer: ReturnType<typeof setTimeout> | undefined
  let started = 0
  let remaining = 0
  function resume(id: string) {
    if (timer !== undefined || toasts.value[0]?.id !== id || remaining <= 0) return
    started = Date.now()
    timer = setTimeout(() => removeToast(id), remaining)
  }
  function pause(id: string) {
    if (timer === undefined || toasts.value[0]?.id !== id) return
    clearTimeout(timer)
    timer = undefined
    remaining = Math.max(1, remaining - (Date.now() - started))
  }
  function startNext() {
    clearTimeout(timer)
    timer = undefined
    const next = toasts.value[0]
    if (!next) return
    remaining = next.duration ?? 3000
    resume(next.id)
  }
  onScopeDispose(() => clearTimeout(timer))
  function showToast(
    message: string,
    type: ToastType = 'info',
    duration: number = 3000,
    action?: ToastAction,
  ) {
    const last = toasts.value[toasts.value.length - 1]
    if (
      last &&
      last.type === type &&
      last.message === message &&
      last.action?.path === action?.path &&
      last.action?.label === action?.label
    ) {
      if (toasts.value.length === 1 && timer !== undefined) startNext()
      return last.id
    }
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
    const toast: Toast = {
      id,
      message,
      type,
      duration: duration > 0 && action ? Math.max(6000, duration) : duration,
      action,
    }

    toasts.value.push(toast)

    if (toasts.value.length === 1) startNext()
    return id
  }

  function removeToast(id: string) {
    const index = toasts.value.findIndex((t) => t.id === id)
    if (index !== -1) {
      toasts.value.splice(index, 1)
      if (index === 0) startNext()
    }
  }

  function clearAll() {
    toasts.value = []
    startNext()
  }

  // Convenience methods
  function success(message: string, duration?: number) {
    return showToast(message, 'success', duration)
  }

  function error(message: string, duration?: number) {
    return showToast(message, 'error', duration)
  }

  function warning(message: string, duration?: number) {
    return showToast(message, 'warning', duration)
  }

  function info(message: string, duration?: number) {
    return showToast(message, 'info', duration)
  }

  function deleteToast(message: string, duration?: number) {
    return showToast(message, 'delete', duration ?? 3000)
  }

  function transactionAdded(
    message: string,
    variant: 'income' | 'expense',
    duration = 4000,
    action?: ToastAction,
  ) {
    const type: ToastType = variant === 'income' ? 'transaction-income' : 'transaction-expense'
    return showToast(message, type, duration, action)
  }

  return {
    toasts,
    showToast,
    pause,
    resume,
    removeToast,
    clearAll,
    success,
    error,
    warning,
    info,
    deleteToast,
    transactionAdded,
  }
})
