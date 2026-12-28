<script setup lang="ts">
import { computed, ref, watch, useId } from 'vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

import { useDialogFocus } from '@/composables/useDialogFocus'
import { useI18n } from 'vue-i18n'
const { locale, t } = useI18n()
const dateLocale = computed(() => (locale.value === 'id' ? 'id-ID' : 'en-US'))
const uid = useId()

interface Props {
  id?: string
  modelValue: string // ISO date string (YYYY-MM-DD)
  label?: string
  error?: string
  minDate?: string
  maxDate?: string
}

const props = withDefaults(defineProps<Props>(), {
  label: '',
  error: '',
  minDate: undefined,
  maxDate: undefined,
})

// Parse ISO date string (YYYY-MM-DD) in local timezone
// This prevents timezone offset issues when creating Date objects
function parseDateString(dateString: string): Date {
  const parts = dateString.split('-').map(Number)
  const year = parts[0] ?? new Date().getFullYear()
  const month = parts[1] ?? 1
  const day = parts[2] ?? 1
  return new Date(year, month - 1, day)
}

// Format Date object to ISO date string (YYYY-MM-DD) in local timezone
// This prevents timezone offset issues when emitting dates
function formatDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Get today's date in YYYY-MM-DD format
function getTodayDateString(): string {
  return formatDateString(new Date())
}

// Computed property to get effective maxDate (defaults to today if not provided)
const effectiveMaxDate = computed(() => {
  return props.maxDate || getTodayDateString()
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const isOpen = ref(false)
const currentMonth = ref(new Date())
const selectedDate = computed(() => (props.modelValue ? parseDateString(props.modelValue) : null))
const viewMode = ref<'calendar' | 'month' | 'year'>('calendar')
const yearPickerStart = ref(0)

// Format date for display
const displayValue = computed(() => {
  if (!props.modelValue) return ''
  const date = parseDateString(props.modelValue)
  return date.toLocaleDateString(dateLocale.value, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
})

// Calendar calculations
const year = computed(() => currentMonth.value.getFullYear())
const month = computed(() => currentMonth.value.getMonth())

const monthName = computed(() => {
  return currentMonth.value.toLocaleDateString(dateLocale.value, { month: 'long', year: 'numeric' })
})

const daysInMonth = computed(() => {
  return new Date(year.value, month.value + 1, 0).getDate()
})

const firstDayOfMonth = computed(() => {
  return new Date(year.value, month.value, 1).getDay()
})

const calendarDays = computed(() => {
  const days: (Date | null)[] = []

  // Add empty cells for days before the first day of the month
  for (let i = 0; i < firstDayOfMonth.value; i++) {
    days.push(null)
  }

  // Add all days of the month
  for (let day = 1; day <= daysInMonth.value; day++) {
    days.push(new Date(year.value, month.value, day))
  }

  return days
})

const weekDays = computed(() =>
  Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 8, i + 1).toLocaleDateString(dateLocale.value, { weekday: 'short' }),
  ),
)
const monthNames = computed(() =>
  Array.from({ length: 12 }, (_, i) =>
    new Date(2024, i, 1).toLocaleDateString(dateLocale.value, { month: 'long' }),
  ),
)

// Year picker calculations
const currentYear = computed(() => year.value)
const yearRange = computed(() => {
  const years: number[] = []
  for (let i = 0; i < 20; i++) {
    years.push(yearPickerStart.value + i)
  }
  return years
})

function previousMonth() {
  currentMonth.value = new Date(year.value, month.value - 1, 1)
}

function nextMonth() {
  currentMonth.value = new Date(year.value, month.value + 1, 1)
}

function goToToday() {
  currentMonth.value = new Date()
  selectDate(new Date())
}

function selectDate(date: Date | null) {
  if (!date) return

  // Check min/max constraints (compare date parts only, not time)
  if (props.minDate) {
    const minDate = parseDateString(props.minDate)
    minDate.setHours(0, 0, 0, 0)
    const compareDate = new Date(date)
    compareDate.setHours(0, 0, 0, 0)
    if (compareDate < minDate) return
  }
  // Use effectiveMaxDate which defaults to today
  const maxDate = parseDateString(effectiveMaxDate.value)
  maxDate.setHours(23, 59, 59, 999)
  const compareDate = new Date(date)
  compareDate.setHours(23, 59, 59, 999)
  if (compareDate > maxDate) return

  // Format date in local timezone instead of using toISOString (which converts to UTC)
  const dateStr = formatDateString(date)
  emit('update:modelValue', dateStr)
  isOpen.value = false
}

function isSelected(date: Date | null): boolean {
  if (!date || !selectedDate.value) return false
  return (
    date.getDate() === selectedDate.value.getDate() &&
    date.getMonth() === selectedDate.value.getMonth() &&
    date.getFullYear() === selectedDate.value.getFullYear()
  )
}

function isToday(date: Date | null): boolean {
  if (!date) return false
  const today = new Date()
  return (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  )
}

function isDisabled(date: Date | null): boolean {
  if (!date) return true

  // Compare date parts only, not time
  if (props.minDate) {
    const minDate = parseDateString(props.minDate)
    minDate.setHours(0, 0, 0, 0)
    const compareDate = new Date(date)
    compareDate.setHours(0, 0, 0, 0)
    if (compareDate < minDate) return true
  }
  // Use effectiveMaxDate which defaults to today
  const maxDate = parseDateString(effectiveMaxDate.value)
  maxDate.setHours(23, 59, 59, 999)
  const compareDate = new Date(date)
  compareDate.setHours(23, 59, 59, 999)
  if (compareDate > maxDate) return true
  return false
}

// Sync current month with selected date
watch(
  () => props.modelValue,
  (newValue) => {
    if (newValue && !isOpen.value) {
      currentMonth.value = parseDateString(newValue)
    }
  },
)

function toggleCalendar() {
  isOpen.value = !isOpen.value
  viewMode.value = 'calendar'
  if (isOpen.value) {
    if (props.modelValue) {
      currentMonth.value = parseDateString(props.modelValue)
    }
    yearPickerStart.value = Math.floor(currentYear.value / 10) * 10 - 10
  }
}

function showMonthPicker() {
  viewMode.value = 'month'
}

function showYearPicker() {
  viewMode.value = 'year'
  yearPickerStart.value = Math.floor(currentYear.value / 10) * 10 - 10
}

function selectMonth(monthIndex: number) {
  currentMonth.value = new Date(year.value, monthIndex, 1)
  viewMode.value = 'calendar'
}

function selectYear(selectedYear: number) {
  currentMonth.value = new Date(selectedYear, month.value, 1)
  viewMode.value = 'month'
}

function previousYearRange() {
  yearPickerStart.value -= 20
}

function nextYearRange() {
  yearPickerStart.value += 20
}

function isCurrentMonth(monthIndex: number): boolean {
  const today = new Date()
  return monthIndex === today.getMonth() && year.value === today.getFullYear()
}

function isCurrentYear(yr: number): boolean {
  return yr === new Date().getFullYear()
}

function isSelectedMonth(monthIndex: number): boolean {
  if (!selectedDate.value) return false
  return (
    monthIndex === selectedDate.value.getMonth() && year.value === selectedDate.value.getFullYear()
  )
}

function isSelectedYear(yr: number): boolean {
  if (!selectedDate.value) return false
  return yr === selectedDate.value.getFullYear()
}

function handleOutsideClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (!target.closest('.datepicker-container')) {
    isOpen.value = false
  }
}

const dialog = useDialogFocus(
  () => isOpen.value,
  () => {
    isOpen.value = false
  },
)
</script>

<template>
  <div class="datepicker-container relative space-y-1.5">
    <label
      v-if="label"
      :for="id || uid"
      class="block text-sm font-medium text-slate-700 dark:text-slate-300"
    >
      {{ label }}
    </label>

    <!-- Input Field -->
    <div class="relative">
      <input
        :id="id || uid"
        :aria-invalid="!!error"
        :aria-describedby="error ? uid + '-error' : undefined"
        :value="displayValue"
        readonly
        @click="toggleCalendar"
        @keydown.enter="toggleCalendar"
        :class="[
          'w-full cursor-pointer min-h-12 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 pr-10 text-slate-900 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100',
          error ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : '',
        ]"
        :placeholder="t('transaction.date')"
        aria-haspopup="dialog"
      />
      <button
        type="button"
        :aria-label="label || t('transaction.date')"
        :aria-expanded="isOpen"
        @click="toggleCalendar"
        class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
      >
        <font-awesome-icon :icon="['fas', 'calendar']" />
      </button>
    </div>

    <!-- Calendar Popup -->
    <Teleport to="body">
      <Transition
        enter-active-class="transition-opacity duration-200"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition-opacity duration-200"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div v-if="isOpen" class="dialog-overlay fixed inset-0 z-[250]" @click="handleOutsideClick">
          <div
            ref="dialog"
            role="dialog"
            aria-modal="true"
            tabindex="-1"
            :aria-label="label || t('transaction.date')"
            class="calendar absolute left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800"
            style="
              width: min(96vw, 370px);
              max-height: min(90dvh, calc(100dvh - var(--safe-top) - var(--safe-bottom)));
              overflow-y: auto;
            "
            @click.stop
          >
            <!-- Calendar Header -->
            <div
              class="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700"
            >
              <button
                v-if="viewMode === 'calendar'"
                type="button"
                :aria-label="t('common.previous')"
                @click="previousMonth"
                class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--paper)] text-[var(--coffee)] transition hover:bg-[var(--line)]"
              >
                <font-awesome-icon :icon="['fas', 'chevron-left']" class="h-4 w-4" />
              </button>
              <button
                v-else-if="viewMode === 'month'"
                type="button"
                :aria-label="t('nav.back')"
                @click="viewMode = 'calendar'"
                class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--paper)] text-[var(--coffee)] transition hover:bg-[var(--line)]"
              >
                <font-awesome-icon :icon="['fas', 'chevron-left']" class="h-4 w-4" />
              </button>
              <button
                v-else
                type="button"
                :aria-label="t('common.previous')"
                @click="previousYearRange"
                class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--paper)] text-[var(--coffee)] transition hover:bg-[var(--line)]"
              >
                <font-awesome-icon :icon="['fas', 'chevron-left']" class="h-4 w-4" />
              </button>

              <div class="flex items-center gap-2">
                <!-- Calendar View -->
                <div v-if="viewMode === 'calendar'" class="flex items-center gap-2">
                  <button
                    type="button"
                    @click="showMonthPicker"
                    class="font-semibold text-slate-900 transition hover:text-brand dark:text-slate-100"
                  >
                    {{ monthName }}
                  </button>
                </div>

                <!-- Month View -->
                <div v-else-if="viewMode === 'month'" class="flex items-center gap-2">
                  <button
                    type="button"
                    @click="showYearPicker"
                    class="font-semibold text-slate-900 transition hover:text-brand dark:text-slate-100"
                  >
                    {{ year }}
                  </button>
                </div>

                <!-- Year View -->
                <div v-else class="flex items-center gap-2">
                  <h3 class="font-semibold text-slate-900 dark:text-slate-100">
                    {{ yearPickerStart }} - {{ yearPickerStart + 19 }}
                  </h3>
                </div>
              </div>

              <button
                v-if="viewMode === 'calendar'"
                type="button"
                :aria-label="t('common.next')"
                @click="nextMonth"
                class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--paper)] text-[var(--coffee)] transition hover:bg-[var(--line)]"
              >
                <font-awesome-icon :icon="['fas', 'chevron-right']" class="h-4 w-4" />
              </button>
              <button
                v-else-if="viewMode === 'month'"
                type="button"
                :aria-label="t('nav.back')"
                @click="viewMode = 'calendar'"
                tabindex="-1"
                disabled
                aria-hidden="true"
                class="h-11 w-11 invisible"
              >
                <font-awesome-icon :icon="['fas', 'chevron-right']" class="h-4 w-4" />
              </button>
              <button
                v-else
                type="button"
                :aria-label="t('common.next')"
                @click="nextYearRange"
                class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--paper)] text-[var(--coffee)] transition hover:bg-[var(--line)]"
              >
                <font-awesome-icon :icon="['fas', 'chevron-right']" class="h-4 w-4" />
              </button>
            </div>

            <!-- Calendar View -->
            <div v-if="viewMode === 'calendar'">
              <!-- Week Days Header -->
              <div
                class="grid grid-cols-7 border-b border-slate-200 px-2 py-2 dark:border-slate-700"
              >
                <div
                  v-for="day in weekDays"
                  :key="day"
                  class="text-center text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  {{ day }}
                </div>
              </div>

              <!-- Calendar Days -->
              <div class="grid grid-cols-7 gap-y-0.5 p-2">
                <button
                  v-for="(date, index) in calendarDays"
                  :key="index"
                  type="button"
                  @click="selectDate(date)"
                  :aria-hidden="!date || undefined"
                  :aria-label="date?.toLocaleDateString(dateLocale, { dateStyle: 'full' })"
                  :aria-pressed="isSelected(date)"
                  :aria-current="isToday(date) ? 'date' : undefined"
                  :disabled="isDisabled(date)"
                  :class="[
                    'mx-auto flex w-full max-w-11 min-h-11 items-center justify-center rounded-full text-sm transition',
                    date
                      ? isSelected(date)
                        ? 'bg-brand text-white'
                        : isToday(date)
                          ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                          : isDisabled(date)
                            ? 'cursor-not-allowed text-slate-300 dark:text-slate-600'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
                      : 'cursor-default',
                  ]"
                >
                  {{ date ? date.getDate() : '' }}
                </button>
              </div>
            </div>

            <!-- Month Picker View -->
            <div v-else-if="viewMode === 'month'" class="grid grid-cols-3 gap-2 p-4">
              <button
                v-for="(monthName, monthIndex) in monthNames"
                :key="monthIndex"
                type="button"
                @click="selectMonth(monthIndex)"
                :class="[
                  'min-h-11 rounded-xl px-1 py-2 text-sm font-medium transition',
                  isSelectedMonth(monthIndex)
                    ? 'bg-brand text-white'
                    : isCurrentMonth(monthIndex)
                      ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700',
                ]"
              >
                {{ monthName }}
              </button>
            </div>

            <!-- Year Picker View -->
            <div v-else class="grid grid-cols-4 gap-2 p-4">
              <button
                v-for="yr in yearRange"
                :key="yr"
                type="button"
                @click="selectYear(yr)"
                :class="[
                  'min-h-11 rounded-xl px-1 py-2 text-sm font-medium transition',
                  isSelectedYear(yr)
                    ? 'bg-brand text-white'
                    : isCurrentYear(yr)
                      ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700',
                ]"
              >
                {{ yr }}
              </button>
            </div>
            <div class="flex gap-2 border-t border-[var(--line)] p-3">
              <button
                type="button"
                class="min-h-11 flex-1 rounded-full bg-[var(--subtle)] text-sm font-semibold"
                @click="isOpen = false"
              >
                {{ t('common.close') }}
              </button>
              <button
                type="button"
                class="min-h-11 flex-1 rounded-full bg-[var(--ink)] text-[var(--paper)] text-sm font-semibold disabled:opacity-50"
                @click="goToToday"
                :disabled="isDisabled(new Date())"
              >
                {{ t('transactions.today') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <p
      v-if="error"
      :id="uid + '-error'"
      role="alert"
      class="text-sm text-red-600 dark:text-red-400"
    >
      {{ error }}
    </p>
  </div>
</template>
