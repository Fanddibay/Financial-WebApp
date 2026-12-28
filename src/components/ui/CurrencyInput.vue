<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Calculator } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import EntryAmount from '@/components/transactions/EntryAmount.vue'
import EntryKeypad from '@/components/transactions/EntryKeypad.vue'
import { readRupiah } from '@/utils/transactionEntry'
import BottomSheet from './BottomSheet.vue'
import BaseButton from './BaseButton.vue'

const props = defineProps<{ id?: string; label?: string; error?: string; income?: boolean }>()
const value = defineModel<number>({ required: true })
const { t, locale } = useI18n()
const uid = useId()
const inputId = computed(() => props.id || uid)
const open = ref(false)
const draft = ref(0)
const invalid = ref(false)
const errorText = computed(() => (invalid.value ? t('entry.invalidAmount') : props.error))
const formatter = computed(() => new Intl.NumberFormat(locale.value === 'id' ? 'id-ID' : 'en-US'))
function display(n: number) {
  return n ? formatter.value.format(n) : ''
}
function apply(n: number | null) {
  invalid.value = n == null || n < 0 || !Number.isSafeInteger(n)
  value.value = invalid.value ? 0 : (n ?? 0)
}
function edit(event: Event) {
  const el = event.target as HTMLInputElement
  const suffix = el.value.slice(el.selectionStart ?? el.value.length).replace(/\D/g, '').length
  const raw = el.value.replace(/[,.]/g, '')
  const n = /^\d*$/.test(raw) ? Number(raw) : null
  apply(n)
  el.value = display(invalid.value ? 0 : (n ?? 0))
  let i = el.value.length
  for (let left = suffix; left && i > 0; ) if (/\d/.test(el.value.charAt(--i))) left--
  el.setSelectionRange(i, i)
}
function start() {
  draft.value = value.value
  open.value = true
}
function commit() {
  apply(draft.value)
  open.value = false
}
</script>

<template>
  <div class="cash-input min-w-0 space-y-1.5">
    <label v-if="label" :for="inputId" class="block text-sm font-semibold">{{ label }}</label>
    <div class="field">
      <span aria-hidden="true">Rp</span>
      <input
        :id="inputId"
        :value="display(value)"
        :aria-label="label || t('entry.amount')"
        :aria-invalid="!!errorText"
        :aria-describedby="errorText ? uid + '-error' : undefined"
        type="text"
        inputmode="numeric"
        enterkeyhint="done"
        placeholder="0"
        autocomplete="off"
        @input="edit"
        @paste.prevent="apply(readRupiah($event.clipboardData?.getData('text') ?? ''))"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <button type="button" aria-haspopup="dialog" :aria-label="t('entry.keypad')" @click="start">
        <Calculator :size="19" />
      </button>
    </div>
    <p
      v-if="errorText"
      :id="uid + '-error'"
      role="alert"
      class="text-sm text-red-700 dark:text-red-300"
    >
      {{ errorText }}
    </p>
    <BottomSheet
      v-if="open"
      :is-open="open"
      :title="label || t('mobile.amount')"
      :overlay-z-index="260"
      max-height="90"
      @close="open = false"
    >
      <div class="amount-editor">
        <EntryAmount v-model="draft" :income="!!income" />
        <EntryKeypad v-model="draft" />
      </div>
      <template #footer>
        <BaseButton :disabled="!draft" class="w-full" @click="commit">{{
          t('mobile.done')
        }}</BaseButton>
      </template>
    </BottomSheet>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding-inline: 12px 3px;
  border: 1px solid var(--line);
  background: var(--subtle);
  border-radius: 16px;
  color: var(--coffee);
  font-weight: 650;
}
.field input:not([type='checkbox']) {
  background: transparent;
  border: 0;
  padding: 0;
  box-shadow: none;
  color: var(--ink);
  flex: 1;
  width: 0;
  min-width: 0;
  min-height: 50px;
  font-size: clamp(16px, 4.8vw, 21px) !important;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.025em;
}
.field:focus-within {
  border-color: var(--coffee);
}
.field:has(input:focus-visible) {
  outline: 2px solid var(--coffee);
  outline-offset: 2px;
}
.field:has(input:focus-visible) input:focus-visible {
  outline: none !important;
}
.field button {
  display: grid;
  place-items: center;
  min-width: 44px;
  min-height: 44px;
  border-radius: 13px;
}
.field button:active {
  background: var(--paper);
}
.amount-editor {
  --air: 6px;
  --page-edge: 0px;
}
.amount-editor :deep(.amount-wrap) {
  padding: 0 10px 12px;
  border-radius: 20px;
  background: color-mix(in srgb, var(--latte) 42%, var(--paper));
}
.amount-editor :deep(.keypad) {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding-top: 12px;
}
.amount-editor :deep(.keypad)::before {
  content: none;
}
.amount-editor :deep(.keypad button) {
  min-height: 48px;
  display: grid;
  place-items: center;
  border-radius: 15px;
  background: var(--subtle);
  font-weight: 600;
  font-size: 21px;
}
.amount-editor :deep(.keypad button:active) {
  background: var(--latte);
  color: #36251b;
}
@media (min-width: 640px) {
  .amount-editor :deep(.keypad button:disabled) {
    opacity: 0.4;
  }
}
:global([data-keyboard] .amount-editor .keypad) {
  display: none;
}
</style>
