<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarDays, ChevronDown } from '@lucide/vue'
import { usePlanner } from '@/composables/usePlanner'
import BottomSheet from '@/components/ui/BottomSheet.vue'

const { planner, t, language } = usePlanner()
const month = defineModel<string>({ required: true })
defineEmits<{ today: [] }>()

const open = ref(false)
const year = ref(Number(month.value.slice(0, 4)))
const title = computed(() =>
  new Date(month.value + '-01T12:00:00').toLocaleDateString(language.value, {
    month: 'long',
    year: 'numeric',
  }),
)
// Keep the native list short on phones. Selecting a year recentres its range.
const years = computed(() => {
  const first = Math.max(1000, year.value - 10)
  const last = Math.min(9999, year.value + 10)
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
})
const months = computed(() =>
  Array.from({ length: 12 }, (_, i) => {
    const date = new Date(year.value, i, 1)
    return {
      key: year.value + '-' + String(i + 1).padStart(2, '0'),
      short: date.toLocaleDateString(language.value, { month: 'short' }),
      label: date.toLocaleDateString(language.value, { month: 'long', year: 'numeric' }),
    }
  }),
)

function browse() {
  year.value = Number(month.value.slice(0, 4))
  open.value = true
}

function choose(value: string) {
  month.value = value
  open.value = false
}
</script>

<template>
  <div class="calendar-period">
    <button
      type="button"
      class="period-trigger"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="browse"
    >
      <span class="sr-only">{{ t('book.monthLabel') }} </span>
      <span aria-live="polite">{{ title }}</span>
      <ChevronDown :size="18" aria-hidden="true" />
    </button>
    <button type="button" class="today-button" @click="$emit('today')">
      <CalendarDays :size="16" aria-hidden="true" />{{ t('plan.today') }}
    </button>
  </div>
  <BottomSheet :is-open="open" :title="t('book.monthLabel')" @close="open = false">
    <div class="year-choice">
      <label>
        {{ t('plan.year') }}
        <select v-model.number="year">
          <option v-for="value in years" :key="value" :value="value">{{ value }}</option>
        </select>
      </label>
      <button type="button" class="plan-link" @click="choose(planner.month)">
        {{ t('plan.thisMonth') }}
      </button>
    </div>
    <div class="month-grid">
      <button
        v-for="item in months"
        :key="item.key"
        type="button"
        :aria-label="item.label"
        :aria-pressed="item.key === month"
        :aria-current="item.key === planner.month ? 'date' : undefined"
        @click="choose(item.key)"
      >
        {{ item.short }}
      </button>
    </div>
  </BottomSheet>
</template>

<style scoped>
.calendar-period,
.year-choice,
.year-choice label,
.period-trigger,
.today-button {
  display: flex;
  align-items: center;
  gap: 6px;
}
.calendar-period,
.year-choice {
  justify-content: space-between;
  flex-wrap: wrap;
}
.period-trigger {
  font:
    750 clamp(17px, 5.8cqi, 24px) / 1.2 'Plus Jakarta Sans Variable',
    sans-serif;
  letter-spacing: -0.045em;
  text-align: left;
  border-radius: 9px;
}
.period-trigger svg {
  stroke-width: 2.3;
  transition: transform 0.18s var(--ease-out);
}
.period-trigger[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.today-button {
  position: relative;
  padding-inline: 10px;
  font-size: 12px;
  font-weight: 675;
  border-radius: 18px;
  white-space: nowrap;
}
.today-button::before {
  content: '';
  position: absolute;
  inset: 5px 0;
  border: 1px solid currentColor;
  opacity: 0.3;
  border-radius: inherit;
}
@container (width < 305px) {
  .today-button svg {
    display: none;
  }
}
.year-choice {
  margin-bottom: 16px;
  font-size: 14px;
  font-weight: 600;
}
.year-choice select {
  min-height: 44px;
  padding: 0 10px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--paper);
  color: var(--ink);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.month-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.month-grid button {
  min-height: 48px;
  border-radius: 16px;
  background: var(--subtle);
  font-weight: 620;
  font-size: 15px;
}
.month-grid button[aria-current] {
  box-shadow: inset 0 0 0 1px var(--coffee);
}
.month-grid button[aria-pressed='true'] {
  background: var(--ink);
  color: var(--paper);
  box-shadow: none;
}
@media (min-width: 450px) {
  .month-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
