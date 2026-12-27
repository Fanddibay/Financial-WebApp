<script setup lang="ts">
import type { TransactionSummary } from '@/types/transaction'
import { ArrowDownLeft, ArrowUpRight } from '@lucide/vue'
import { formatIDR } from '@/utils/currency'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
defineProps<{ summary: TransactionSummary }>()
</script>

<template>
  <section class="summary engraved" aria-live="polite">
    <p class="text-sm font-semibold">{{ t('mobile.balanceNote') }}</p>
    <p :key="summary.balance" class="money-figure money-reveal mt-1" :class="{negative: summary.balance < 0}">
      {{ formatIDR(summary.balance) }}
    </p>
    <div class="flows">
      <div>
        <p><ArrowDownLeft :size="16" />{{ t('transaction.incomeLabel') }}</p>
        <strong>{{ formatIDR(summary.totalIncome) }}</strong>
        {{ t('mobile.entries',{count:summary.incomeCount}) }}
      </div>
      <div>
        <p><ArrowUpRight :size="16" />{{ t('transaction.expenseLabel') }}</p>
        <strong>{{ formatIDR(summary.totalExpenses) }}</strong>
        {{ t('mobile.entries',{count:summary.expenseCount}) }}
      </div>
    </div>
  </section>
</template>

<style scoped>
.summary { padding:clamp(18px,5vw,28px); border-radius:24px; background:linear-gradient(120deg,#f7eadc,#ebcfb2); color:#281b12 }
.negative { color:#922c1f }
.flows { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin-top:18px;color:#624732;font-size:12px;gap:10px }
.flows p {display:flex;align-items:center;gap:4px;font-weight:600}
.flows > div+div {border-left:1px solid #654a3645;padding-left:clamp(10px,3vw,26px)}
.flows strong {display:block;margin-block:3px;font-size:clamp(14px,4vw,21px);font-variant-numeric:tabular-nums;color:#281b12;letter-spacing:-.03em;overflow-wrap:anywhere}
</style>
