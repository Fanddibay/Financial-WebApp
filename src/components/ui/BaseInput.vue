<script setup lang="ts">
import { ref, useId } from 'vue'
import { Eye, EyeOff } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
const reveal = ref(false)
const uid = useId()

interface Props {
  id?: string
  label?: string
  error?: string
  modelValue: string | number
  type?: string
  placeholder?: string
  revealable?: boolean
  disabled?: boolean
  autocomplete?: string
  ariaLabel?: string
}

withDefaults(defineProps<Props>(), {
  type: 'text',
  placeholder: '',
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number]
}>()

function handleInput(e: Event) {
  const target = e.target as HTMLInputElement
  emit('update:modelValue', target.value)
}
</script>

<template>
  <div class="space-y-1.5">
    <label
      v-if="label"
      :for="id || uid"
      class="block text-sm font-medium text-slate-700 dark:text-slate-300"
    >
      {{ label }}
    </label>
    <div class="relative">
      <input
        :id="id || uid"
        :aria-invalid="!!error"
        :aria-describedby="error ? uid + '-error' : undefined"
        :disabled="disabled"
        :autocomplete="autocomplete"
        :aria-label="ariaLabel"
        :value="modelValue"
        :type="revealable && reveal ? 'text' : type"
        :placeholder="placeholder"
        class="w-full min-h-12 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-slate-900 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
        :class="{
          '!pr-12': revealable,
          'border-red-500 focus:border-red-500 focus:ring-red-500/20': error,
        }"
        @input="handleInput"
      />
      <button
        v-if="revealable"
        type="button"
        :disabled="disabled"
        :aria-controls="id || uid"
        class="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-[var(--coffee)]"
        :aria-label="t(reveal ? 'common.hide' : 'common.show') + ' ' + label"
        @click="reveal = !reveal"
      >
        <component :is="reveal ? EyeOff : Eye" :size="18" />
      </button>
    </div>
    <p
      v-if="error"
      :id="uid + '-error'"
      role="alert"
      class="text-sm text-red-600 dark:text-red-400"
    >
      {{ error }}
    </p>
  </div>
</template>
