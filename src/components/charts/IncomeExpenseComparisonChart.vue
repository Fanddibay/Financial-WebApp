<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatIDR } from '@/utils/currency'
import { dateCaption, type reportColumns } from '@/utils/reportRange'
const { locale, t } = useI18n()
const props = defineProps<{
  columns: ReturnType<typeof reportColumns>
  focus: 'income' | 'expense' | 'all'
  line: boolean
  hiddenAmounts: boolean
}>()
const selected = defineModel<number>({ required: true })
const series = computed(() => {
  const keys = ['totalIncome', 'totalExpenses'] as const
  return keys.filter(
    (key) => props.focus === 'all' || (key === 'totalIncome') === (props.focus === 'income'),
  )
})
const peak = computed(() =>
  Math.max(1, ...props.columns.flatMap((c) => series.value.map((key) => c[key]))),
)
const top = (value: number) => 97 - (value / peak.value) * 90
const width = computed(() => 100 / props.columns.length)
function x(i: number) {
  return width.value * (i + 0.5)
}
function points(key: (typeof series.value)[number]) {
  return props.columns.map((c, i) => x(i) + ',' + top(c[key])).join(' ')
}
const labels = computed(() => {
  const full = props.columns.map((c) => new Date(c.start + 'T12:00:00'))
  const unit = (date: Date, style: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(locale.value === 'id' ? 'id-ID' : 'en-GB', style)
  const days = full.map((d) => String(d.getDate()))
  const months = full.map((d) => unit(d, { month: 'short' }))
  const span = +full[full.length - 1]! - +full[0]!
  if (span > 250 * 86400000) {
    return full.map((d, i) => months[i] + ' ' + String(d.getFullYear()).slice(-2))
  }
  if (span >= 31 * 86400000 || new Set(days).size !== days.length)
    return full.map((d, i) => days[i] + ' ' + months[i])
  return props.columns.map((item, i) =>
    item.start === item.end ? days[i] : days[i] + '–' + Number(item.end.slice(-2)),
  )
})
function title(i: number) {
  const item = props.columns[i]!
  const date = dateCaption(item, locale.value)
  if (props.hiddenAmounts) return date
  return [
    date,
    ...series.value.map(
      (key) =>
        t(key === 'totalIncome' ? 'transaction.incomeLabel' : 'transaction.expenseLabel') +
        ' ' +
        formatIDR(item[key]),
    ),
  ].join(', ')
}
</script>
<template>
  <div
    class="plot"
    role="group"
    :aria-label="t('dashboard.comparisonTitle')"
    :class="{ drawing: line }"
  >
    <div class="rules" aria-hidden="true"><i /><i /><i /></div>
    <svg
      v-if="line"
      class="lines"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        v-for="key in series"
        :key="key"
        :class="key"
        :points="points(key)"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <button
      v-for="(item, i) in columns"
      :key="item.start"
      type="button"
      :title="title(i)"
      :aria-label="title(i)"
      :aria-pressed="selected === i"
      :disabled="columns.length === 1"
      @click="selected = selected === i ? -1 : i"
    >
      <span class="pair" aria-hidden="true">
        <i
          v-for="key in series"
          :key="key"
          :class="key"
          :style="
            line
              ? { top: top(item[key]) + '%' }
              : { height: (item[key] / peak) * 90 + '%', minHeight: item[key] ? '4px' : '0' }
          "
        />
      </span>
      <span class="tick" :class="{ dated: labels[i]?.includes(' ') }" aria-hidden="true">{{
        labels[i]
      }}</span>
    </button>
  </div>
</template>
<style scoped>
.plot {
  position: relative;
  display: flex;
  isolation: isolate;
  height: 166px;
  --axis: 34px;
  --gap: 3px;
  margin: 10px -5px 6px;
}
.rules,
.lines {
  position: absolute;
  inset: 0 0 var(--axis);
  width: 100%;
  height: calc(100% - var(--axis));
  pointer-events: none;
  z-index: -1;
}
.rules {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 9px 0 4px;
}
.rules i {
  border-top: 1px dashed var(--chart-grid);
}
.rules i:last-child {
  border-top-style: solid;
}
.totalIncome {
  --tone: var(--chart-in);
}
.totalExpenses {
  --tone: var(--chart-out);
}
.lines polyline {
  fill: none;
  stroke: var(--tone);
  stroke-width: 2.7;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.plot button {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  position: relative;
  border-radius: 12px;
  align-items: center;
  color: var(--chart-muted);
  transition: background 0.16s;
}
.plot button:disabled {
  opacity: 1;
  cursor: default;
}
.plot button[aria-pressed='true'] {
  background: var(--chart-hover);
  color: inherit;
}
.plot button[aria-pressed='true'] .tick {
  font-weight: 800;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.pair {
  height: calc(100% - var(--axis));
  width: 100%;
  position: relative;
  display: flex;
  align-items: end;
  justify-content: center;
  gap: var(--gap);
}
.pair i {
  display: block;
  position: relative;
  bottom: 3%;
  background: var(--tone);
  width: min(26%, 17px);
  border-radius: 6px 6px 2px 2px;
  transition:
    height 300ms var(--ease-out),
    top 300ms var(--ease-out);
}
.pair i:only-child {
  width: min(45%, 30px);
}
.drawing .pair i {
  position: absolute;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 10px;
  height: 10px;
  border-radius: 100%;
  border: 2px solid var(--chart-paper);
}
.tick {
  font-size: 12px;
  text-align: center;
  line-height: 1.18;
  font-weight: 620;
  margin-top: 5px;
  max-width: 100%;
  overflow-wrap: anywhere;
  letter-spacing: -0.02em;
}
@media (hover: hover) {
  .plot button:not(:disabled):hover {
    background: var(--chart-hover);
  }
}
@media (max-width: 430px) {
  .tick.dated {
    max-width: 4ch;
  }
}
@media (max-width: 370px) {
  .plot {
    height: 148px;
  }
  .tick {
    font-size: 11px;
  }
}
@media (min-width: 840px) {
  .plot {
    height: 230px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .pair i {
    transform-origin: bottom;
    animation: grow 0.32s var(--ease-out);
  }
  .drawing .pair i,
  .lines {
    animation: ink 0.26s var(--ease-out);
  }
  @keyframes grow {
    from {
      transform: scaleY(0.08);
    }
  }
  @keyframes ink {
    from {
      opacity: 0;
    }
  }
}
</style>
