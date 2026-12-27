<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from '@lucide/vue'
import { formatIDR } from '@/utils/currency'
import { attributedItems } from '@/services/splitService'
import type { SplitParticipant, SplitItem } from '@/types/split'
import BillAvatar from './BillAvatar.vue'
import SplitTicket from './SplitTicket.vue'

const { t } = useI18n()
const props = defineProps<{
  people: SplitParticipant[]
  items?: SplitItem[]
  place: string
  total: number
}>()
const free = computed(() =>
  props.people
    .filter((p) => !p.amount)
    .map((p) => (p.isMe ? t('split.you') : p.name))
    .join(', '),
)
const rows = computed(() => attributedItems(props.items ?? [], props.people))
</script>
<template>
  <div class="space-y-3 [overflow-wrap:anywhere]">
    <SplitTicket :wide="total >= 100000000">
      <p>{{ place || t('split.totalBill') }}</p>
      <p class="money-figure mt-1">{{ formatIDR(total) }}</p>
      <template #foot>
        <span class="py-2">{{ t('split.yourPortion') }}</span>
        <strong class="text-base tabular-nums">{{
          formatIDR(people.find((p) => p.isMe)?.amount ?? 0)
        }}</strong>
      </template>
    </SplitTicket>
    <p v-if="free" class="text-sm text-[var(--coffee)]">{{ t('bill.free', { names: free }) }}</p>
    <div v-for="(person, i) in people" :key="person.name" class="person-row">
      <BillAvatar :index="i" :name="person.isMe ? t('split.you') : person.name" />
      <strong class="min-w-0 flex-1">{{ person.isMe ? t('split.you') : person.name }}</strong>
      <strong class="max-w-[60%] tabular-nums">{{ formatIDR(person.amount) }}</strong>
      <details v-if="items?.length" class="group w-full">
        <summary
          class="flex min-h-11 cursor-pointer list-none items-center justify-between text-[var(--coffee)]"
        >
          {{ t('splitHistory.items')
          }}<ChevronDown :size="18" class="transition-transform group-open:rotate-180" />
        </summary>
        <div class="space-y-2 pb-2 text-[var(--muted)]">
          <div
            v-for="(item, j) in rows.filter((row) => row.participant_name === person.name)"
            :key="j"
            class="flex justify-between gap-3"
          >
            <span
              >{{ item.shared ? t('bill.shared') : (item.qty ?? 1) + '×' }} · {{ item.name }}</span
            >
            <span>{{ formatIDR(item.price) }}</span>
          </div>
          <div
            v-for="[label, n] in [
              [t('split.subtotal'), person.subtotal],
              [t('split.taxLabel'), person.tax_share],
              [t('split.serviceLabel'), person.service_share],
              [t('bill.discountLabel'), -(person.discount_share ?? 0)],
            ]"
            :key="String(label)"
            class="flex justify-between gap-3"
          >
            <template v-if="n"
              ><span>{{ label }}</span
              ><span>{{ formatIDR(Number(n)) }}</span></template
            >
          </div>
        </div>
      </details>
    </div>
  </div>
</template>
<style scoped>
.person-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 10px;
  border-bottom: 1px solid var(--line);
  padding-bottom: 10px;
  font-size: 14px;
}
summary::-webkit-details-marker {
  display: none;
}
</style>
