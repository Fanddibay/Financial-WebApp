<script setup lang="ts">
import { computed } from 'vue'
import { useProfileStore } from '@/stores/profile'
import { useTransactionStore } from '@/stores/transaction'
import type { Split } from '@/types/split'
import { Tag, Wallet } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import type { Pocket } from '@/types/pocket'
import { formatIDR } from '@/utils/currency'

const { t } = useI18n()
const place = defineModel<string>('place', { required: true })
const pocketId = defineModel<string>('pocketId', { required: true })
const props = defineProps<{ pockets: Pocket[]; share: number; previous?: Split }>()
const profile = useProfileStore()
const transactions = useTransactionStore()
const projected = computed(() => {
  const balance = transactions.pocketBalances[pocketId.value] ?? 0
  // An edit replaces the old charge. Only add it back in its original pocket.
  const previous = props.previous
  const replaced =
    previous?.expense_id && previous.pocket_id === pocketId.value ? previous.my_portion : 0
  return balance + replaced - props.share
})
</script>
<template>
  <div class="space-y-3">
    <label class="place"
      ><Tag :size="18" /><input
        v-model="place"
        type="text"
        maxlength="100"
        :aria-label="t('bill.optional')"
        :placeholder="t('bill.optional')"
    /></label>
    <label class="wallet">
      <Wallet :size="19" /><span>{{ t('pocket.selectPocket') }}</span>
      <select v-model="pocketId" :aria-label="t('pocket.selectPocket')">
        <option v-for="p in pockets" :key="p.id" :value="p.id">
          {{ p.icon }}
          {{ p.type === 'main' && p.name === 'Main Pocket' ? t('pocket.mainPocket') : p.name }}
        </option>
      </select>
    </label>
    <p
      v-if="!pockets.some((p) => p.id === pocketId)"
      role="alert"
      class="text-sm text-[var(--coffee)]"
    >
      {{ t('bill.unavailable') }}
    </p>
    <div
      v-else-if="projected < 0"
      role="status"
      aria-atomic="true"
      class="overdraft rounded-2xl bg-[var(--subtle)] px-4 py-3 text-sm"
    >
      <p
        class="flex flex-wrap items-baseline justify-between gap-x-2 font-semibold text-[var(--ink)]"
      >
        {{ t(profile.profile.showBalance ? 'bill.balanceAfter' : 'bill.negative') }}
        <strong
          v-if="profile.profile.showBalance"
          class="text-base tabular-nums text-[var(--coffee)]"
        >
          −{{ formatIDR(-projected) }}
        </strong>
      </p>
      <p class="mt-1 text-[var(--muted)]">{{ t('bill.offset') }}</p>
    </div>
    <p v-else class="text-sm text-[var(--muted)]">{{ t('bill.post') }}</p>
  </div>
</template>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .overdraft {
    animation: show-balance 160ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  @keyframes show-balance {
    from {
      opacity: 0;
      transform: translateY(3px);
    }
  }
}
.place,
.wallet {
  background: var(--subtle);
  padding: 3px 14px;
  border-radius: 16px;
  color: var(--muted);
  display: flex;
  align-items: center;
  gap: 10px;
}
.place input,
.wallet select {
  width: 0;
  min-width: 0;
  flex: 1;
  border: 0;
  background-color: transparent;
  font-size: 16px;
  color: var(--ink);
  min-height: 44px;
}
.place:focus-within {
  outline: 2px solid var(--coffee);
  outline-offset: 1px;
}
.place input:focus-visible {
  outline: 0 !important;
  box-shadow: none;
}
.wallet {
  flex-wrap: wrap;
  font-size: 14px;
  font-weight: 600;
  gap: 6px;
}
.wallet select {
  min-width: min(100%, 145px);
  max-width: 100%;
  text-align: right;
}
</style>
