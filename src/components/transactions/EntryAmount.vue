<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { CircleX } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { readRupiah } from '@/utils/transactionEntry'
import { formatIDR } from '@/utils/currency'

const props = defineProps<{
  income: boolean
  error?: string
  locked?: boolean
  compact?: boolean
}>()
const amount = defineModel<number>({ required: true })
const { t, locale } = useI18n()
const uid = useId()
const field = ref<HTMLInputElement>()
const invalid = ref(false)
defineExpose({ invalid })
const message = computed(() => (invalid.value ? t('entry.invalidAmount') : props.error))
const steps = computed(() =>
  props.income ? [100000, 500000, 1000000, 5000000] : [10000, 25000, 50000, 100000],
)
const formatter = computed(() => new Intl.NumberFormat(locale.value === 'id' ? 'id-ID' : 'en-US'))
function display(value: number) {
  return value ? formatter.value.format(value) : ''
}
const digits = computed(() => display(amount.value))
const width = computed(() =>
  Math.max(
    1,
    digits.value.replace(/[.,]/g, '').length + (digits.value.match(/[.,]/g)?.length ?? 0) * 0.47,
  ),
)
const amountLine = ref<HTMLElement>()
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
let pulse: Animation | undefined
watch(amount, (value) => {
  if (value > 0) invalid.value = false
  if (props.compact || reducedMotion?.matches || field.value === document.activeElement) return
  pulse?.cancel()
  pulse = amountLine.value?.animate?.([{ transform: 'scale(.965)' }, { transform: 'scale(1)' }], {
    duration: 150,
    easing: 'cubic-bezier(.2,.7,.2,1)',
  })
})

function set(value: number | null) {
  if (value == null || !Number.isSafeInteger(value)) {
    invalid.value = true
    amount.value = 0
    return 0
  }
  invalid.value = false
  amount.value = value
  return value
}

function beforeInput(event: Event) {
  const input = event as InputEvent
  const el = input.target as HTMLInputElement
  if (input.inputType === 'insertText' && input.data && /[.,]/.test(input.data)) {
    input.preventDefault()
    return
  }
  // WebKit commits its precomputed selection even if it changes during beforeinput.
  // Replace the separator plus one digit explicitly on both mobile engines.
  if (!event.cancelable || el.readOnly) return
  const pos = el.selectionStart ?? 0
  if (pos !== el.selectionEnd) return
  const back = input.inputType === 'deleteContentBackward' && /[.,]/.test(el.value.charAt(pos - 1))
  const forward = input.inputType === 'deleteContentForward' && /[.,]/.test(el.value.charAt(pos))
  if (!back && !forward) return
  event.preventDefault()
  el.setRangeText('', back ? pos - 2 : pos, back ? pos : pos + 2, 'start')
  formatInput(el)
}

function formatInput(el: HTMLInputElement) {
  const cursor = el.selectionStart ?? el.value.length
  const suffix = el.value.slice(cursor).replace(/\D/g, '').length
  const raw = el.value.replace(/[,.]/g, '')
  const value = set(/^\d*$/.test(raw) ? Number(raw) : null)
  // Use this keystroke's value immediately. The parent prop updates on the next Vue tick.
  el.value = display(value)
  let pos = el.value.length
  for (let left = suffix; left && pos > 0; ) {
    if (/\d/.test(el.value.charAt(--pos))) left--
  }
  el.setSelectionRange(pos, pos)
}

function paste(event: ClipboardEvent) {
  if (props.locked) return
  set(readRupiah(event.clipboardData?.getData('text') ?? ''))
}
function clear() {
  set(0)
  if (props.compact || !window.matchMedia('(max-width: 639px)').matches) {
    nextTick(() => field.value?.focus())
  }
}
function label(n: number) {
  return n >= 1e6
    ? '+' + n / 1e6 + (locale.value === 'id' ? ' jt' : 'm')
    : '+' + n / 1000 + (locale.value === 'id' ? ' rb' : 'k')
}
</script>

<template>
  <div class="amount-wrap" :class="{ 'phone-amount': !locked && !compact }">
    <div class="amount-line" :class="{ long: width > 10 }">
      <label ref="amountLine" :for="uid" class="amount-face" :style="{ '--width': width }">
        <span aria-hidden="true">Rp</span>
        <span class="sr-only">{{ t('entry.amount') }}</span>
        <input
          ref="field"
          :id="uid"
          :value="digits"
          :readonly="locked"
          placeholder="0"
          inputmode="numeric"
          autocomplete="off"
          enterkeyhint="next"
          :aria-invalid="!!message"
          :aria-describedby="message ? uid + '-error' : undefined"
          @beforeinput="beforeInput"
          @input="formatInput($event.target as HTMLInputElement)"
          @paste.prevent="paste"
          @keydown.enter.prevent="
            field?.form?.querySelector<HTMLInputElement>('.description-input')?.focus()
          "
        />
      </label>
      <button
        v-if="amount && !locked"
        type="button"
        class="reset"
        :aria-label="t('entry.clear')"
        @click="clear"
      >
        <CircleX :size="19" />
      </button>
    </div>
    <p
      v-if="message"
      :id="uid + '-error'"
      role="alert"
      class="mb-2 text-center text-xs font-medium text-red-800 dark:text-red-300"
    >
      {{ message }}
    </p>
    <output class="sr-only" :for="uid" aria-live="polite">{{ formatIDR(amount) }}</output>
    <div v-if="!locked" class="steps">
      <button
        v-for="n in steps"
        :key="n"
        type="button"
        :aria-label="label(n)+' · '+t('entry.add', { amount: formatIDR(n) })"
        :disabled="!Number.isSafeInteger(amount + n)"
        @click="set(amount + n)"
      >
        {{ label(n) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.amount-wrap {
  container-type: inline-size;
}
.amount-line {
  display: grid;
  place-items: center;
  min-height: 82px;
  position: relative;
}
.amount-face {
  display: flex;
  gap: 0.16em;
  align-items: baseline;
  font:
    750 clamp(16px, min(13cqw, calc(114cqw / (var(--width) + 2.5))), 45px) / 1.2
      'Plus Jakarta Sans Variable',
    sans-serif;
  font-variant-numeric: tabular-nums;
}
.amount-face > span:first-child {
  font-size: 0.61em;
  letter-spacing: -0.035em;
  color: var(--coffee);
}
.amount-face input:not([type='radio']):not([type='checkbox']) {
  min-width: 0;
  min-height: 50px;
  width: calc((var(--width) + 0.25) * 1ch);
  font: inherit !important;
  padding: 0;
  border: 0;
  color: var(--ink);
  letter-spacing: -0.045em;
  background: transparent;
  box-shadow: none;
  border-radius: 6px;
  caret-color: var(--coffee);
}
.amount-face input::placeholder {
  color: var(--ink);
  opacity: 0.62;
}
.reset {
  position: absolute;
  right: -9px;
  width: 44px;
  height: 44px;
  color: var(--coffee);
  display: grid;
  place-items: center;
}
.steps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
.steps button {
  border-radius: 14px;
  min-height: 44px;
  font-size: 13px;
  font-weight: 650;
  background: color-mix(in srgb, var(--paper) 68%, transparent);
}
.steps button:hover {
  background: var(--paper);
}
.steps button:disabled {
  opacity: 0.45;
}
@container (width < 300px) {
  .steps {
    gap: 4px;
  }
  .steps button {
    font-size: 12px;
  }
  .amount-line {
    min-height: 72px;
  }
  .amount-line.long {
    justify-content: start;
  }
  .amount-line.long .amount-face input {
    width: calc(var(--width) * 0.96ch);
  }
}
@media (max-width: 639px) {
  .phone-amount .amount-line {
    min-height: calc(60px + var(--air) * 3);
  }
  .phone-amount .amount-face {
    font-size: clamp(16px, min(15cqw, calc(112cqw / (var(--width) + 2.5))), 60px);
    font-weight: 720;
    gap: 0.14em;
    line-height: 1.1;
  }
  .phone-amount .amount-face > span:first-child {
    font-size: 0.52em;
  }
  .phone-amount .steps button {
    background: color-mix(in srgb, var(--paper) 62%, transparent);
    border-radius: 24px;
    touch-action: manipulation;
    font-size: clamp(12px, 3.5vw, 14px);
  }
  .phone-amount .amount-face input::placeholder {
    opacity: 0.9;
  }
  .phone-amount .amount-line.long {
    justify-content: center;
  }
}
@media (max-width: 639px) and (max-height: 700px) {
  .phone-amount .amount-line {
    min-height: 54px;
  }
  .phone-amount .amount-face {
    font-size: clamp(16px, calc(112cqw / (var(--width) + 2.5)), 44px);
  }
}
</style>
