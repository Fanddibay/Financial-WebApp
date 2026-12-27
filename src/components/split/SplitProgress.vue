<script setup lang="ts">
import { useI18n } from 'vue-i18n'
defineProps<{ now: number; total: number }>()
const { t } = useI18n()
</script>
<template>
  <div class="flex items-center gap-3 text-xs font-semibold text-[var(--muted)]">
    <span class="sr-only">{{ t('easySplit.step', { now, total }) }}</span>
    <div aria-hidden="true" class="h-1 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
      <div
        class="h-full origin-left rounded-full bg-[var(--coffee)] motion-safe:transition-transform motion-safe:duration-300"
        :style="{ transform: 'scaleX(' + now / total + ')' }"
      />
    </div>
    <span aria-hidden="true" class="tabular-nums">{{ now }} / {{ total }}</span>
  </div>
</template>
