<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronDown, Percent } from '@lucide/vue'
import CurrencyInput from '@/components/ui/CurrencyInput.vue'
import { formatIDR } from '@/utils/currency'
import { computeFinalTotal } from '@/services/splitService'

const { t } = useI18n()
const props = defineProps<{ subtotal: number }>()
const tax = defineModel<number>('tax', { required: true })
const service = defineModel<number>('service', { required: true })
const equal = defineModel<boolean>('equal', { required: true })
const exempt = defineModel<boolean>('exempt', { required: true })
const discount = defineModel<number>('discount', { required: true })
const expanded = ref(!!(tax.value || service.value || discount.value))
const gross = computed(() => computeFinalTotal(props.subtotal, tax.value, service.value))
const ratesOk = computed(() =>
  [tax.value, service.value].every((rate) => Number.isFinite(rate) && rate >= 0 && rate <= 100),
)
const panel = ref<HTMLElement>()
async function toggleFees() {
  expanded.value = !expanded.value
  if (!expanded.value) return
  await nextTick()
  panel.value?.scrollIntoView({
    block: 'nearest',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
function clearFees() {
  tax.value = 0
  service.value = 0
}
</script>
<template>
  <div ref="panel" class="fees">
    <button class="fees-toggle" type="button" :aria-expanded="expanded" @click="toggleFees">
      <Percent :size="17" />
      <span class="min-w-0 flex-1 text-left"
        >{{ t('easySplit.expenses') }}
        <span
          v-if="!expanded && ratesOk && gross > discount && (tax || service || discount)"
          class="mt-1 block text-xs font-medium"
        >
          {{ t('split.finalTotal') }} · {{ formatIDR(gross - discount) }}
        </span>
      </span>
      <ChevronDown
        class="motion-safe:transition-transform"
        :class="{ 'rotate-180': expanded }"
        :size="17"
      />
    </button>
    <p
      v-if="!expanded && (!ratesOk || (discount > 0 && gross <= discount))"
      class="mt-2 text-sm text-red-700 dark:text-red-300"
      role="alert"
    >
      {{ t('easySplit.feeError') }}
    </p>
    <div v-if="expanded" class="reveal-section mt-2 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-x-3 text-sm">
        <strong>{{ t('split.subtotal') }} · {{ formatIDR(subtotal) }}</strong>
        <button
          type="button"
          class="min-h-11 font-semibold text-[var(--coffee)] underline"
          @click="clearFees"
        >
          {{ t('bill.zeroFees') }}
        </button>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <label
          >{{ t('split.taxPercent')
          }}<input
            v-model.number="tax"
            type="number"
            inputmode="decimal"
            min="0"
            max="100"
            step="any"
        /></label>
        <label
          >{{ t('split.servicePercent')
          }}<input
            v-model.number="service"
            type="number"
            inputmode="decimal"
            min="0"
            max="100"
            step="any"
        /></label>
      </div>
      <p v-if="!ratesOk" role="alert" class="text-sm text-red-700 dark:text-red-300">
        {{ t('mobile.validRates') }}
      </p>
      <div v-if="tax || service">
        <label class="flex min-h-11 items-center gap-3"
          ><input v-model="equal" type="checkbox" class="size-5 shrink-0" />{{
            t('split.splitTaxServiceEqually')
          }}</label
        >
        <label v-if="service" class="flex min-h-11 items-center gap-3"
          ><input v-model="exempt" type="checkbox" class="size-5 shrink-0" />{{
            t('bill.exempt')
          }}</label
        >
      </div>
      <CurrencyInput
        v-model="discount"
        :label="t('bill.discount')"
        :error="discount > 0 && gross <= discount ? t('bill.invalidDiscount') : undefined"
      />
      <p class="text-xs leading-relaxed text-[var(--muted)]">{{ t('bill.discountHelp') }}</p>
      <div
        v-if="ratesOk && gross > discount"
        class="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--subtle)] p-4 text-sm font-semibold"
      >
        <span class="inline-flex items-center gap-1"
          ><Check :size="17" />{{ t('split.finalTotal') }}</span
        >
        <span class="text-lg tabular-nums">{{ formatIDR(gross - discount) }}</span>
      </div>
    </div>
  </div>
</template>
<style scoped>
.fees-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  min-height: 48px;
  color: var(--coffee);
  background: var(--subtle);
  border-radius: 16px;
  font-size: 14px;
  font-weight: 650;
}

.fees input[type='checkbox'] {
  border-radius: 6px;
  color: var(--coffee);
  border: 1px solid var(--muted);
  background-color: var(--paper);
}
.fees input[type='checkbox']:checked {
  background-color: #79553c;
  border-color: #79553c;
}
.fees input[type='number']::-webkit-inner-spin-button {
  appearance: none;
}
.fees label {
  font-size: 14px;
  font-weight: 600;
}
.fees input[type='number'] {
  width: 100%;
  display: block;
  background: var(--subtle);
  border-radius: 15px;
  padding: 12px;
  margin-top: 6px;
  border: 1px solid var(--line);
}
</style>
