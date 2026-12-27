<script setup lang="ts" generic="T extends string">
import { computed } from 'vue'

const props = defineProps<{ label: string; options: { value: T; label: string }[] }>()
const model = defineModel<T>({ required: true })
const index = computed(() => props.options.findIndex((option) => option.value === model.value))
</script>

<template>
  <div
    class="segments"
    role="group"
    :aria-label="label"
    :style="{ '--count': options.length, '--index': index }"
  >
    <button
      v-for="choice in options"
      :key="choice.value"
      type="button"
      :aria-pressed="choice.value === model"
      @click="model = choice.value"
    >
      {{ choice.label }}
    </button>
  </div>
</template>

<style scoped>
.segments {
  --pad: 4px;
  display: grid;
  grid-template-columns: repeat(var(--count), minmax(0, 1fr));
  position: relative;
  isolation: isolate;
  padding: var(--pad);
  background: var(--subtle);
  border-radius: 28px;
}
.segments::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: var(--pad) auto var(--pad) var(--pad);
  width: calc((100% - 2 * var(--pad)) / var(--count));
  background: var(--ink);
  border-radius: 26px;
  transform: translateX(calc(100% * var(--index)));
  transition: transform 280ms var(--ease-out);
}
.segments button {
  padding: 7px 3px;
  min-height: 44px;
  font-size: clamp(12px, 3.3vw, 14px);
  font-weight: 610;
  border-radius: 24px;
  line-height: 1.2;
  overflow-wrap: anywhere;
  color: var(--muted);
}
.segments button[aria-pressed='true'] {
  color: var(--paper);
}
</style>
