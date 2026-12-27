<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { useThemeStore } from '@/stores/theme'
import { Bar, Line, Doughnut } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js'
import { formatIDR } from '@/utils/currency'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Tooltip,
  Legend
)

type ChartType = 'bar' | 'line' | 'doughnut'

interface Props {
  transactionsByCategory: Array<{ category: string; total: number; count: number }>
  chartType?: ChartType
}

const props = withDefaults(defineProps<Props>(), {
  chartType: 'bar',
})

const theme = useThemeStore()
const muted = computed(() => theme.theme === 'dark' ? '#c5bfb8' : '#69635d')
const colors = ['#976847', '#edc9a6', '#4f5148', '#d59673', '#a8aa93', '#9b817c', '#e8bb7d', '#78604f']

const {t} = useI18n()
const summary = computed(() => [t('transaction.categoryLabel'), ...props.transactionsByCategory.map(row => row.category + ' ' + formatIDR(row.total))].join('. '))
const chartData = computed(() => {
  const labels = props.transactionsByCategory.map((item) => item.category)
  const data = props.transactionsByCategory.map((item) => item.total)

  if (props.chartType === 'doughnut') {
    return {
      labels,
      datasets: [
        {
          label: 'Amount (IDR)',
          data,
          backgroundColor: colors.slice(0, labels.length),
          borderWidth: 0,
          hoverBorderWidth: 4,
          hoverBorderColor: '#ffffff',
          hoverOffset: 8,
        },
      ],
    }
  }

  return {
    labels,
    datasets: [
      {
        label: 'Amount (IDR)',
        data,
        backgroundColor: props.chartType === 'bar' ? theme.theme === 'dark' ? '#e9c09f' : '#876047' : 'rgba(154, 104, 63, 0.1)',
        borderColor: props.chartType === 'line' ? theme.theme === 'dark' ? '#e9c09f' : '#876047' : undefined,
        borderWidth: props.chartType === 'line' ? 3 : undefined,
        pointBackgroundColor: props.chartType === 'line' ? theme.theme === 'dark' ? '#e9c09f' : '#876047' : undefined,
        pointBorderColor: props.chartType === 'line' ? '#ffffff' : undefined,
        pointBorderWidth: props.chartType === 'line' ? 2 : undefined,
        pointRadius: props.chartType === 'line' ? 5 : undefined,
        pointHoverRadius: props.chartType === 'line' ? 7 : undefined,
        fill: props.chartType === 'line' ? true : undefined,
        borderRadius: props.chartType === 'bar' ? 8 : undefined,
        tension: props.chartType === 'line' ? 0.4 : undefined,
      },
    ],
  }
})

const chartOptions = computed(() => {
  const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
        display: props.chartType === 'doughnut',
        position: 'bottom' as const,
        labels: {
          color: muted.value,
          padding: 15,
          usePointStyle: true,
          font: {
            size: 12,
          },
        },
    },
    tooltip: {
      callbacks: {
          label: (context: { parsed: number | { y?: number | null } }) => {
            const value = props.chartType === 'doughnut' 
              ? (typeof context.parsed === 'number' ? context.parsed : 0)
              : (typeof context.parsed === 'object' && context.parsed?.y != null ? context.parsed.y : 0)
            if (value === null || value === undefined) return ''
            
            const formatted = formatIDR(value)
            if (props.chartType === 'doughnut') {
              const total = props.transactionsByCategory.reduce((sum, item) => sum + item.total, 0)
              const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0'
              return `${formatted} (${percentage}%)`
            }
            return formatted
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
    animation: {
      duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 320,
      easing: 'easeOutQuart' as const,
    },
  }

  if (props.chartType !== 'doughnut') {
    return { ...baseOptions, scales: {
    y: {
      beginAtZero: true,
      ticks: {
        color: muted.value,
        callback: (value: string | number) => {
          const numValue = typeof value === 'string' ? parseFloat(value) : value
          return formatIDR(numValue)
        },
      },
        grid: {
          color: 'rgba(148, 163, 184, 0.1)',
        },
      },
      x: {
        ticks: { color: muted.value },
        grid: {
          display: false,
    },
  },
}
    }
  }
  return { ...baseOptions, cutout:'60%' }
})
</script>

<template>
  <div :class="[
    'transition-all duration-300',
    chartType === 'doughnut' ? 'h-80' : 'h-64'
  ]">
    <Bar v-if="chartType === 'bar'" :aria-label="summary" :data="chartData" :options="chartOptions" />
    <Line v-else-if="chartType === 'line'" :aria-label="summary" :data="chartData" :options="chartOptions" />
    <Doughnut v-else-if="chartType === 'doughnut'" :aria-label="summary" :data="chartData" :options="chartOptions" />
  </div>
</template>

