<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { shiftMonth } from '@/services/planner'
import { usePlanner } from '@/composables/usePlanner'
const month = defineModel<string>({ required: true })
const { t, language, planner } = usePlanner()
</script>
<template>
  <div class="plan-month">
    <button
      class="plan-icon"
      type="button"
      :aria-label="t('plan.lastMonth')"
      @click="month = shiftMonth(month, -1)"
    >
      <ChevronLeft :size="19" />
    </button>
    <button
      type="button"
      class="month-jump"
      @click="month = planner.month"
    >
      <span aria-live="polite">{{
        new Date(month + '-01T12:00:00').toLocaleDateString(language, {
          month: 'long',
          year: 'numeric',
        })
      }}</span>
      <small v-if="month !== planner.month">{{ t('plan.thisMonth') }}</small>
    </button>
    <button
      class="plan-icon"
      type="button"
      :aria-label="t('plan.nextMonth')"
      @click="month = shiftMonth(month, 1)"
    >
      <ChevronRight :size="19" />
    </button>
  </div>
</template>
