<script setup lang="ts">
import { computed } from 'vue'
import { Check, TriangleAlert } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import type { ReceiptAmounts } from '@/utils/receiptAmounts'
import { formatIDR } from '@/utils/currency'

const props = defineProps<{ result: ReceiptAmounts }>()
const { t } = useI18n()
const explanation = computed(() => {
  const { source, conflict, checkedCash, checkedItems } = props.result
  if (conflict) return 'conflict'
  if (source === 'change') return 'fallback'
  if (source !== 'printed') return 'uncertain'
  if (checkedCash) return checkedItems ? 'both' : 'cashMatch'
  return checkedItems ? 'items' : 'uncertain'
})
</script>
<template>
  <div v-if="result.detectedAmount" class="receipt-check">
    <template v-if="result.discount && result.gross">
      <p>
        {{ t('scanCheck.gross') }}<span>{{ formatIDR(result.gross) }}</span>
      </p>
      <p>
        {{ t('scanCheck.discount') }}<span>−{{ formatIDR(result.discount) }}</span>
      </p>
    </template>
    <p class="font-semibold text-[var(--ink)]">
      {{ t(result.source === 'printed' ? 'scanCheck.paid' : 'scanCheck.estimate') }}
      <strong class="text-base">{{ formatIDR(result.detectedAmount) }}</strong>
    </p>
    <div v-if="result.cash && result.change != null" class="mt-1 text-xs leading-5">
      {{ t('scanCheck.cash') }} {{ formatIDR(result.cash) }} · {{ t('scanCheck.back') }}
      {{ formatIDR(result.change) }}
    </div>
    <div class="mt-2 flex items-start gap-1.5 font-semibold text-[var(--coffee)]">
      <component
        :is="result.confidenceLevel === 'high' ? Check : TriangleAlert"
        :size="16"
        class="mt-0.5 shrink-0"
      />
      <span>{{ t('scanCheck.' + explanation) }}</span>
    </div>
    <div v-if="result.discount" class="mt-1">
      {{ t(result.billDiscount ? 'scanCheck.deduct' : 'scanCheck.after') }}
    </div>
  </div>
</template>
<style scoped>
.receipt-check {
  font-size: 13px;
  color: var(--muted);
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
.receipt-check p {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 12px;
  padding-block: 2px;
}
</style>
