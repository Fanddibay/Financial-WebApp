<script setup lang="ts">
import { useId } from 'vue'
const uid = useId()

interface Props {
    id?: string
    label?: string
    ariaLabel?: string
    error?: string
    modelValue: string
    options: Array<{ value: string; label: string }>
}

defineProps<Props>()

const emit = defineEmits<{
    'update:modelValue': [value: string]
}>()

function handleChange(e: Event) {
    const target = e.target as HTMLSelectElement
    emit('update:modelValue', target.value)
}
</script>

<template>
    <div class="space-y-1.5">
        <label v-if="label" :for="id || uid" class="block text-sm font-medium text-slate-700 dark:text-slate-300">
            {{ label }}
        </label>
        <select :aria-label="ariaLabel" :id="id || uid" :aria-invalid="!!error" :aria-describedby="error ? uid + '-error' : undefined" :value="modelValue"
            class="w-full min-h-12 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-4 text-base text-slate-900 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            :class="{ 'border-red-500 focus:border-red-500 focus:ring-red-500/20': error }" @change="handleChange">
            <option v-for="option in options" :key="option.value" :value="option.value">
                {{ option.label }}
            </option>
        </select>
        <p v-if="error" :id="uid + '-error'" role="alert" class="text-xs text-red-600 dark:text-red-400">{{ error }}</p>
    </div>
</template>
