<script setup lang="ts">
import type { TransactionSummary } from '@/types/transaction'
import { ArrowDownLeft, ArrowUpRight, ArrowRight, ChartColumn, ChartLine, X } from '@lucide/vue'
import { formatIDR } from '@/utils/currency'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
const props = defineProps<{
  summary: TransactionSummary
  caption: string
  selected: boolean
  hiddenAmounts: boolean
  entries: number
  hasChart: boolean
}>()
const focus = defineModel<'all' | 'income' | 'expense'>('focus', { required: true })
const line = defineModel<boolean>('line', { required: true })
defineEmits<{ clear: []; history: [] }>()
function amount(value: number) {
  return props.hiddenAmounts ? 'Rp ••••••' : (value < 0 ? '−' : '') + formatIDR(Math.abs(value))
}
</script>
<template>
  <section class="statement" :aria-label="t('book.flow')">
    <div class="flex flex-wrap items-center justify-between gap-x-1">
      <button
        v-if="selected"
        type="button"
        class="range reset"
        @click="$emit('clear')"
        :aria-label="t('book.clearColumn') + ' · ' + caption"
      >
        {{ caption }}<X :size="16" />
      </button>
      <p v-else class="range">{{ caption }}</p>
      <button
        v-if="hasChart"
        class="chart-switch"
        type="button"
        @click="line = !line"
        :aria-label="t(line ? 'dashboard.barChart' : 'dashboard.lineChart')"
        :title="t(line ? 'dashboard.barChart' : 'dashboard.lineChart')"
      >
        <component :is="line ? ChartColumn : ChartLine" :size="20" />
      </button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <p
        class="money-figure"
        :key="summary.balance"
        :class="{
          'money-reveal': !hiddenAmounts,
          'long-balance': !hiddenAmounts && Math.abs(summary.balance) >= 1_000_000_000_000,
        }"
      >
        {{ amount(summary.balance) }}
      </p>
      <p class="net-note">{{ t('mobile.balanceNote') }}</p>
    </div>
    <slot />
    <div
      class="flows"
      :class="{
        stacked:
          !hiddenAmounts && Math.max(summary.totalIncome, summary.totalExpenses) >= 1_000_000_000,
      }"
      role="group"
      :aria-label="t('book.zoomGraph')"
    >
      <button
        v-for="direction in ['income', 'expense'] as const"
        :key="direction"
        type="button"
        :aria-pressed="focus === direction"
        :title="t(focus === direction ? 'book.compare' : 'book.zoomGraph')"
        @click="focus = focus === direction ? 'all' : direction"
      >
        <span class="legend">
          <component :is="direction === 'income' ? ArrowDownLeft : ArrowUpRight" :size="15" />
          {{ t(direction === 'income' ? 'transaction.incomeLabel' : 'transaction.expenseLabel') }}
          <X v-if="focus === direction" class="unfocus" :size="14" />
        </span>
        <strong>{{
          amount(direction === 'income' ? summary.totalIncome : summary.totalExpenses)
        }}</strong>
        <span>{{
          t('mobile.entries', {
            count: direction === 'income' ? summary.incomeCount : summary.expenseCount,
          })
        }}</span>
      </button>
    </div>
    <button type="button" v-if="entries" class="open-list" @click="$emit('history')">
      {{
        t(
          focus === 'all'
            ? 'mobile.linked'
            : focus === 'income'
              ? 'book.incomeHistory'
              : 'book.expenseHistory',
        )
      }}
      <ArrowRight :size="18" />
    </button>
  </section>
</template>
<style scoped>
.statement {
  container-type: inline-size;
  --chart-paper: #f7eadd;
  --chart-in: #30221a;
  --chart-out: #ab5d30;
  --chart-grid: #7c593a45;
  --chart-muted: #674e3c;
  --chart-hover: #7c421017;
  border-radius: 26px;
  padding: 12px clamp(16px, 4.8vw, 26px) 6px;
  background: linear-gradient(134deg, #f9eddf, #edd3b9);
  color: #2d2018;
  overflow-wrap: anywhere;
  position: relative;
  isolation: isolate;
}
.dark .statement {
  --chart-paper: #362b23;
  --chart-in: #fff5df;
  --chart-out: #eb9e64;
  --chart-grid: #e8cfb13d;
  --chart-muted: #e1cdbb;
  --chart-hover: #ffe2bf14;
  color: #fff5ed;
  background: linear-gradient(130deg, #403329, #2a241f);
}
.statement::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 50%;
  height: 44%;
  background: url('../../assets/lines.svg') center/cover;
  mask-image: linear-gradient(225deg, #000, transparent 62%);
  opacity: 0.34;
  pointer-events: none;
  z-index: -1;
  border-radius: 0 26px;
}
.range,
.chart-switch,
.open-list,
.legend {
  display: flex;
  align-items: center;
  gap: 6px;
}
.range {
  font-size: 13px;
  font-weight: 670;
  min-height: 44px;
  color: var(--chart-muted);
}
.reset {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.chart-switch {
  border-radius: 50%;
  width: 44px;
  height: 44px;
  justify-content: center;
  background: var(--chart-hover);
}
.money-figure {
  font-size: clamp(25px, 7.5vw, 36px);
  letter-spacing: -0.05em;
}
.money-figure.long-balance {
  font-size: clamp(17px, 7cqi, 32px);
}
.net-note {
  color: var(--chart-muted);
  font-size: 13px;
  margin-top: 4px;
}
.flows button {
  text-align: left;
  min-width: 0;
  border-radius: 14px;
  padding: 8px 6px;
  background: color-mix(in srgb, var(--chart-paper) 48%, transparent);
  transition: background 0.16s;
}
.flows.stacked {
  grid-template-columns: minmax(0, 1fr);
}
.flows.stacked button {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  padding-inline: 10px;
  column-gap: 4px;
}
.flows.stacked strong {
  grid-row: 2;
  grid-column: 1 / -1;
  font-size: clamp(14px, 5cqi, 20px);
}
.flows.stacked button > span:last-child {
  grid-row: 1;
  grid-column: 2;
}
.flows button[aria-pressed='true'] {
  background: var(--chart-hover);
  box-shadow: inset 0 0 0 1px var(--chart-muted);
}
.legend {
  flex-wrap: wrap;
}
.legend .unfocus {
  margin-left: auto;
}
.flows {
  display: grid;
  margin-inline: -6px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  color: var(--chart-muted);
  font-size: 12px;
  padding-bottom: 8px;
  margin-top: 8px;
}
.flows > button + button {
  border-left: 0;
  padding-left: 10px;
}
.legend {
  font-weight: 580;
}
.legend svg:first-child {
  border-radius: 50%;
  background: var(--chart-in);
  color: var(--chart-paper);
  stroke-width: 2.6;
  padding: 1px;
}
.flows > button + button .legend svg:first-child {
  background: var(--chart-out);
}
.flows strong {
  display: block;
  font-weight: 750;
  font-size: clamp(14px, 4.3vw, 21px);
  letter-spacing: -0.036em;
  font-variant-numeric: tabular-nums;
  color: var(--chart-in);
  margin: 4px 0 2px;
}
.open-list {
  font-size: 14px;
  min-height: 48px;
  border-top: 1px dashed var(--chart-grid);
  width: 100%;
  justify-content: space-between;
  font-weight: 660;
}
@media (max-width: 350px) {
  .flows > button + button {
    padding-left: 8px;
  }
  .legend {
    gap: 4px;
  }
}
</style>
