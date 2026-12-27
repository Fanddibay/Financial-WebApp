<script setup lang="ts">

interface Props {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'teritary'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  loading?: boolean
}

withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  disabled: false,
  loading: false,
})

defineSlots<{
  default(): unknown
}>()
</script>

<template>
  <button :aria-busy="loading || undefined" :disabled="disabled || loading" :class="[
    'inline-flex items-center justify-center rounded-full [overflow-wrap:anywhere] gap-1 tracking-[-.015em] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
    {
      'bg-[var(--ink)] text-[var(--paper)] hover:opacity-85 focus-visible:ring-brand/60': variant === 'primary',
      'bg-brand-light !text-[#332318] hover:bg-brand-light/80 focus-visible:ring-brand/60': variant === 'teritary',
      'bg-slate-100 text-slate-900 hover:bg-slate-200 focus-visible:ring-slate-400 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600': variant === 'secondary',
      'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-400': variant === 'danger',
      'bg-transparent text-slate-700 hover:bg-slate-100 focus-visible:ring-slate-400 dark:text-slate-300 dark:hover:bg-slate-800': variant === 'ghost',
      'min-h-11 px-4 py-1.5 text-sm': size === 'sm',
      'min-h-11 px-5 py-2.5 text-sm': size === 'md',
      'min-h-12 px-6 py-3 text-base': size === 'lg',
    },
  ]">
    <slot />
  </button>
</template>
