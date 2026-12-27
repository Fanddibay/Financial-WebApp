<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import { Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js'
import { formatIDR } from '@/utils/currency'

ChartJS.register(
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend
)

interface DateData {
  date: string
  total: number
  count: number
}

interface Props {
  incomeData: DateData[]
  expenseData: DateData[]
}

const props = defineProps<Props>()

const { locale, t } = useI18n()
const theme = useThemeStore()
const muted = computed(() => theme.theme === 'dark' ? '#c5bfb8' : '#69635d')
const incomeColor = computed(() => theme.theme === 'dark' ? '#f9f4ee' : '#2a2724')
const expenseColor = '#ba855a'
const incomeColorLight = 'rgba(121, 108, 95, 0.08)'
const expenseColorLight = 'rgba(197, 146, 100, 0.1)'

// Get all unique dates and sort them
const allDates = computed(() => {
  const dateSet = new Set<string>()
  props.incomeData.forEach(item => dateSet.add(item.date))
  props.expenseData.forEach(item => dateSet.add(item.date))
  const dates = Array.from(dateSet).sort()
  // If no dates, return empty array (chart will handle empty state)
  return dates
})

// Format date for display (e.g., "Jan 15" or "2024-01-15")
const formatDateLabel = (dateStr: string) => {
  const date = new Date(dateStr.slice(0,10)+'T00:00:00')
  const month = date.toLocaleDateString(locale.value === 'id' ? 'id-ID' : 'en-GB', { month: 'short' })
  const day = date.getDate()
  return `${day} ${month}`
}

// Create data arrays aligned to allDates
const incomeChartData = computed(() => {
  const dataMap = new Map(props.incomeData.map(item => [item.date, item.total]))
  return allDates.value.map(date => dataMap.get(date) || 0)
})

const expenseChartData = computed(() => {
  const dataMap = new Map(props.expenseData.map(item => [item.date, item.total]))
  return allDates.value.map(date => dataMap.get(date) || 0)
})

const summary = computed(() => [t('transaction.incomeLabel') + ' / ' + t('transaction.expenseLabel'),
  ...allDates.value.map((date,index) => formatDateLabel(date)+' · '+formatIDR(incomeChartData.value[index] ?? 0)+' / '+formatIDR(expenseChartData.value[index] ?? 0))].join('. '))

const chartData = computed(() => {
  const labels = allDates.value.length > 0 
    ? allDates.value.map(formatDateLabel)
    : []
  
  return {
    labels,
    datasets: [
      {
        label: t('transaction.incomeLabel'),
        data: incomeChartData.value,
        borderColor: incomeColor.value,
        backgroundColor: incomeColorLight,
        borderWidth: 3,
        pointBackgroundColor: incomeColor.value,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 7,
        fill: true,
        cubicInterpolationMode: 'monotone' as const,
      },
      {
        label: t('transaction.expenseLabel'),
        data: expenseChartData.value,
        borderColor: expenseColor,
        backgroundColor: expenseColorLight,
        borderWidth: 3,
        pointBackgroundColor: expenseColor,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 7,
        fill: true,
        cubicInterpolationMode: 'monotone' as const,
      },
    ],
  }
})

const chartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: true,
      position: 'top' as const,
      labels: {
        usePointStyle: true,
        padding: 15,
        font: {
          size: 12,
          weight: 500,
        },
        color: muted.value,
      },
    },
    tooltip: {
      callbacks: {
        label: (context: { parsed: { y?: number | null }; dataset: { label?: string } }) => {
          const value = context.parsed.y
          if (value === null || value === undefined) return ''
          return `${context.dataset.label}: ${formatIDR(value)}`
        },
      },
      padding: 12,
      backgroundColor: 'rgba(0, 0, 0, 0.85)',
      titleColor: '#fff',
      bodyColor: '#fff',
      borderColor: 'rgba(255, 255, 255, 0.1)',
      borderWidth: 1,
      cornerRadius: 8,
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        callback: (value: string | number) => {
          const numValue = typeof value === 'string' ? parseFloat(value) : value
          return formatIDR(numValue)
        },
        color: muted.value,
        font: {
          size: 11,
        },
      },
      grid: {
        color: 'rgba(148, 163, 184, 0.1)',
        drawBorder: false,
      },
    },
    x: {
      ticks: {
        color: muted.value,
        font: {
          size: 11,
        },
        maxRotation: 45,
        minRotation: 0,
      },
      grid: {
        display: false,
      },
    },
  },
  animation: {
    duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 320,
    easing: 'easeOutQuart' as const,
  },
}))
</script>

<template>
  <div class="h-64">
    <Line :aria-label="summary" :data="chartData" :options="chartOptions" />
  </div>
</template>

