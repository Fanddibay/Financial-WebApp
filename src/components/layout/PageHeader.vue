<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ArrowLeft } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  title: string
  subtitle?: string
  showBack?: boolean
  onBack?: () => void
}>()

defineSlots<{
  right?(): unknown
}>()

const { t } = useI18n()
const router = useRouter()

function goBack() {
  if (props.onBack) return props.onBack()
  if (window.history.state?.back) router.back()
  else router.push('/')
}
</script>

<template>
  <header class="page-heading">
    <div class="flex items-center gap-2 sm:gap-3">
      <button v-if="showBack" type="button"
        class="flex h-11 w-11 shrink-0 border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        :aria-label="t('nav.back')" @click="goBack">
        <ArrowLeft :size="21" />
      </button>
      <div class="min-w-0 flex-1">
        <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">
          {{ title }}
        </h1>
        <p v-if="subtitle" class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {{ subtitle }}
        </p>
      </div>
      <div v-if="$slots.right" class="flex shrink-0 items-center gap-2">
        <slot name="right" />
      </div>
    </div>
  </header>
</template>
