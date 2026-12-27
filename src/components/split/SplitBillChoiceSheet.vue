<script setup lang="ts">
import { Check, Equal, ListOrdered, ReceiptText } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import type { SplitMode } from '@/types/split'
import BottomSheet from '@/components/ui/BottomSheet.vue'

const { t } = useI18n()
defineProps<{ isOpen: boolean; mode: SplitMode; allowItems: boolean }>()
const emit = defineEmits<{ close: []; choose: [mode: SplitMode] }>()
const choices = [
  { value: 'equal', icon: Equal },
  { value: 'custom', icon: ListOrdered },
  { value: 'items', icon: ReceiptText },
] as const
</script>
<template>
  <BottomSheet
    :is-open="isOpen"
    :title="t('bill.mode')"
    :overlay-z-index="220"
    @close="emit('close')"
  >
    <div class="grid gap-2">
      <template v-for="{ value, icon } in choices" :key="value">
        <button
          v-if="allowItems || value !== 'items'"
          type="button"
          class="split-option"
          :aria-pressed="mode === value"
          @click="emit('choose', value)"
        >
          <span class="option-symbol"><component :is="icon" :size="21" /></span>
          <span class="min-w-0 flex-1">
            <strong class="block text-base">{{ t('bill.' + value) }}</strong>
            <span class="mt-0.5 block text-sm leading-snug text-[var(--muted)]">{{
              t('easySplit.' + value)
            }}</span>
          </span>
          <Check v-if="mode === value" :size="20" class="shrink-0" />
        </button>
      </template>
    </div>
  </BottomSheet>
</template>
<style scoped>
.split-option {
  display: flex;
  align-items: center;
  text-align: left;
  gap: 12px;
  padding: 14px;
  border-radius: 20px;
  color: var(--ink);
  border: 1px solid var(--line);
}
.split-option[aria-pressed='true'] {
  border-color: var(--coffee);
  background: var(--subtle);
}
.option-symbol {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 16px;
  background: var(--latte);
  color: #412b1d;
}
.split-option:nth-child(2) .option-symbol {
  background: #c6dcd2;
}
.split-option:nth-child(3) .option-symbol {
  background: #f1cfbf;
}
</style>
