<script setup lang="ts">
import { Delete } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const amount = defineModel<number>({ required: true })
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'backspace']

function nextAmount(key: string) {
  if (key === 'backspace') return Math.trunc(amount.value / 10)
  return Number(String(amount.value) + key)
}
</script>

<template>
  <div class="keypad" role="group" :aria-label="t('entry.keypad')">
    <button
      v-for="key in keys"
      :key="key"
      type="button"
      :aria-label="key === 'backspace' ? t('entry.backspace') : undefined"
      :disabled="!Number.isSafeInteger(nextAmount(key))"
      @click="amount = nextAmount(key)"
    >
      <Delete v-if="key === 'backspace'" :size="23" />
      <span v-else-if="key === '000'">000</span>
      <template v-else>{{ key }}</template>
    </button>
  </div>
</template>

<style scoped>
.keypad {
  display: none;
}
@media (max-width: 639px) {
  .keypad {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px 8px;
    padding: calc(6px + var(--air)) var(--page-edge) 0;
    position: relative;
    isolation: isolate;
    background: var(--paper);
    animation: pad-in 320ms var(--ease-out);
  }
  .keypad::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: var(--subtle);
    border-radius: 26px 26px 0 0;
  }
  .keypad button {
    display: grid;
    place-items: center;
    min-height: calc(44px + var(--air));
    border-radius: 16px;
    background: var(--paper);
    box-shadow: 0 1px 1px #3b241617;
    font-size: 24px;
    font-weight: 550;
    font-variant-numeric: tabular-nums;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    transition:
      scale 120ms var(--ease-out),
      background-color 160ms;
  }
  .keypad button span {
    font-size: 18px;
    letter-spacing: 0.015em;
  }
  .keypad button:disabled {
    opacity: 0.4;
  }
  .keypad button:enabled:active {
    background: var(--latte);
    color: #482d1a;
    scale: 0.94;
    transition-duration: 45ms;
  }
  :global([data-keyboard] .transaction-form .keypad) {
    display: none;
  }
  @keyframes pad-in {
    from {
      transform: translateY(14px);
      opacity: 0.5;
    }
  }
}
@media (max-width: 639px) and (max-height: 700px) {
  .keypad {
    row-gap: 4px;
    padding-top: 4px;
  }
}
</style>
