<script setup lang="ts">
import { localDate } from '@/utils/localDate'
import { useThemeStore } from '@/stores/theme'
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip, Title,
} from 'chart.js'
import type { Transaction } from '@/types/transaction'
import { useI18n } from 'vue-i18n'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Title)

interface Props {
  transactions: Transaction[]
}

const props = defineProps<Props>()
const { locale, t } = useI18n()
const theme = useThemeStore()
const dark = computed(() => theme.theme === 'dark')
const today = (new Date().getDay() + 6) % 7

// Week starts Monday (0) .. Sunday (6)
const dayLabels = computed(() => {
  const formatter = new Intl.DateTimeFormat(locale.value === 'id' ? 'id-ID' : 'en-US', {
    weekday: 'short',
  })
  const labels: string[] = []
  // Monday = 1 in getDay(); we want Mon first
  const monday = new Date(2024, 0, 1) // Jan 1 2024 is Monday
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday)
    d.setDate(d.getDate() + i)
    labels.push(formatter.format(d))
  }
  return labels
})

function getMondayOfWeek(d: Date): Date {
  const date = new Date(d)
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  date.setDate(date.getDate() + diff)
  date.setHours(0, 0, 0, 0)
  return date
}

function dateToKey(date: Date): string {
  return localDate(date)
}

const countsByDay = computed(() => {
  const counts = [0, 0, 0, 0, 0, 0, 0]
  const today = new Date()
  const monday = getMondayOfWeek(today)
  const weekStart = dateToKey(monday)

  const sunday = new Date(monday)
  sunday.setDate(sunday.getDate() + 6)
  const weekEnd = dateToKey(sunday)

  props.transactions.forEach((t) => {
    const txDate = t.date.slice(0, 10)
    if (txDate < weekStart || txDate > weekEnd) return
    const d = new Date(txDate + 'T00:00:00')
    const dayIndex = (d.getDay() + 6) % 7
    counts[dayIndex] = (counts[dayIndex] ?? 0) + 1
  })

  return counts
})

const total = computed(() => countsByDay.value.reduce((sum, count) => sum + count, 0))
const label = computed(() => `${total.value} ${t('nav.activity', total.value)}`)
const summary = computed(() => dayLabels.value.map((day, i) => `${day} ${countsByDay.value[i]}`).join(', '))
const chartData = computed(() => ({
  labels: dayLabels.value,
  datasets: [{
    data: countsByDay.value,
    backgroundColor: countsByDay.value.map((_, i) => i === today
      ? (dark.value ? '#fff7ef' : '#25211e')
      : (dark.value ? '#b58f71' : '#dbb796')),
    hoverBackgroundColor: dark.value ? '#e7c7aa' : '#866045',
    maxBarThickness: 33,
    borderRadius: 8,
    barPercentage: 0.78,
    categoryPercentage: 0.85,
  }],
}))

const chartOptions = computed(() => {
  const ink = dark.value ? '#fff8f2' : '#231f1c'
  const muted = dark.value ? '#c5bfb8' : '#716b64'
  const ticks = { color: muted, padding: 6, font: { family: 'Inter Variable', size: 12 } }
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 320 },
    plugins: {
      legend: { display: false },
      title: {
        display: true, text: label.value, align: 'start' as const, color: ink,
        padding: { top: 0, bottom: 18 },
        font: { family: 'Plus Jakarta Sans Variable', size: 23, weight: 700 },
      },
      tooltip: {
        displayColors: false,
        callbacks: {
          label: ({ parsed }: { parsed: { y: number | null } }) =>
            `${parsed.y ?? 0} ${t('nav.activity', parsed.y ?? 0)}`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true, suggestedMax: 3,
        border: { display: false, dash: [4, 4] },
        ticks: { ...ticks, precision: 0, maxTicksLimit: 5 },
        grid: { color: dark.value ? '#45413b' : '#ebe6df', drawTicks: false },
      },
      x: {
        ticks: { ...ticks, color: dayLabels.value.map((_, i) => i === today ? ink : muted) },
        grid: { display: false }, border: { display: false },
      },
    },
  }
})
</script>

<template>
  <div class="relative h-[202px] min-w-0 flex-1">
    <Bar :data="chartData" :options="chartOptions" :aria-label="label + '. ' + summary" />
  </div>
</template>
