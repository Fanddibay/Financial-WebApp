<script setup lang="ts">
import { localDate } from '@/utils/localDate'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/layout/PageHeader.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useSplitStore } from '@/stores/split'
import { formatIDR } from '@/utils/currency'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useToastStore } from '@/stores/toast'
import BillAvatar from '@/components/split/BillAvatar.vue'
import SplitTicket from '@/components/split/SplitTicket.vue'
import SplitBillSheet from '@/components/split/SplitBillSheet.vue'
import SplitShare from '@/components/split/SplitShare.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import { Check, Pencil, MessageCircle, Undo2 } from '@lucide/vue'
import {
  attributedItems,
  getSplitTotal as getFinalTotal,
  settlement,
} from '@/services/splitService'
import type { Split, SplitParticipant } from '@/types/split'
import type { jsPDF as PDF } from 'jspdf'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
function goBack() {
  if (window.history.state?.back) router.back()
  else router.replace('/split-history')
}
const splitStore = useSplitStore()
const toast = useToastStore()

const splitId = computed(() => String(route.params.id || ''))
const split = computed(() => splitStore.splits.find((s) => s.id === splitId.value))
const progress = computed(() => (split.value ? settlement(split.value) : null))
const reminder = ref('')
const target = computed(() =>
  split.value?.participants.find(
    (p) => p.name === reminder.value && !p.isMe && !p.paid_at && p.amount > 0,
  ),
)
const editing = ref(false)
const personFilter = ref('')
watch(splitId, () => {
  personFilter.value = ''
  reminder.value = ''
  editing.value = false
})
const visibleItems = computed(() => {
  const rows = split.value?.items ?? []
  if (!personFilter.value) return rows
  return attributedItems(rows, split.value?.participants ?? []).filter(
    (item) => item.participant_name === personFilter.value,
  )
})
function closeEditor() {
  editing.value = false
  personFilter.value = ''
}
async function toggle(person?: SplitParticipant) {
  if (!split.value || splitStore.loading) return
  try {
    await splitStore.setPayment(split.value, person?.name, !person?.paid_at)
  } catch (err) {
    toast.error(
      t(
        err instanceof Error && err.message === 'STALE_SPLIT'
          ? 'bill.stale'
          : 'transaction.saveFailed',
      ),
    )
  }
}
function status(person: SplitParticipant, row: Split) {
  if (person.isMe) return t('split.yourPortion')
  if (!person.amount) return '–'
  return t(!row.tracking ? 'bill.untracked' : person.paid_at ? 'bill.paid' : 'bill.unpaid')
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString(locale.value === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function displayUnitPrice(item: NonNullable<Split['items']>[number]): number {
  if ((item.unit_price ?? 0) > 0) return item.unit_price as number
  const qty = Math.max(1, item.qty ?? 1)
  return Math.round(item.price / qty)
}

async function exportDetailExcel() {
  if (!split.value) {
    toast.warning(t('splitHistory.exportEmpty'))
    return
  }

  const current = split.value
  const summaryRows = [
    {
      id: current.id,
      place: current.place_name || t('split.patungan'),
      created_at: formatDate(current.created_at),
      total_bill: getFinalTotal(current),
      my_portion: current.my_portion,
      participants: current.participants.length,
      tax_percent: current.tax_percent,
      service_percent: current.service_percent,
      discount: current.discount ?? 0,
      outstanding: current.tracking ? settlement(current).due : null,
    },
  ]

  const itemRows = (current.items ?? []).map((item) => ({
    name: item.name,
    qty: item.qty ?? 1,
    unit_price: displayUnitPrice(item),
    line_total: item.price,
    assigned_to: item.shared ? t('bill.shared') : item.participant_name,
  }))

  const XLSX = await import('xlsx')
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), 'Summary')
  const people = current.participants.map((p) => ({
    name: p.isMe ? t('split.you') : p.name,
    amount: p.amount,
    discount: p.discount_share ?? 0,
    status: status(p, current),
    paid_at: p.paid_at ?? '',
  }))
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(people), 'Participants')
  if (itemRows.length)
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(itemRows), 'Items')

  const date = localDate()
  XLSX.writeFile(workbook, `split-detail-${date}.xlsx`)
  toast.success(t('splitHistory.exportSuccessExcel'))
}

async function exportDetailPdf() {
  if (!split.value) {
    toast.warning(t('splitHistory.exportEmpty'))
    return
  }

  const current = split.value
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })

  doc.setFontSize(14)
  doc.text(doc.splitTextToSize(current.place_name || t('splitHistory.detailTitle'), 500)[0], 40, 40)
  doc.setFontSize(10)
  doc.text(`${t('splitHistory.createdAt')}: ${formatDate(current.created_at)}`, 40, 58)
  doc.text(`${t('splitHistory.totalBill')}: ${formatIDR(getFinalTotal(current))}`, 40, 74)
  doc.text(`${t('splitHistory.yourPortion')}: ${formatIDR(current.my_portion)}`, 40, 90)

  if (current.discount)
    doc.text(t('bill.discountLabel') + ' ' + formatIDR(current.discount), 40, 106)
  autoTable(doc, {
    startY: current.discount ? 124 : 108,
    head: [[t('splitHistory.participants'), t('splitHistory.totalBill'), t('bill.payment')]],
    body: current.participants.map((person) => [
      person.isMe ? t('split.you') : person.name,
      formatIDR(person.amount),
      status(person, current),
    ]),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [121, 85, 60], textColor: 255, fontStyle: 'bold' },
  })

  const items = current.items ?? []
  if (items.length) {
    const finalY =
      (doc as PDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 108
    autoTable(doc, {
      startY: finalY + 16,
      head: [
        [
          t('splitHistory.items'),
          t('splitHistory.qtyShort'),
          'Unit',
          'Total',
          t('splitHistory.participants'),
        ],
      ],
      body: items.map((item) => [
        item.name,
        String(item.qty ?? 1),
        formatIDR(displayUnitPrice(item)),
        formatIDR(item.price),
        item.shared ? t('bill.shared') : item.participant_name,
      ]),
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [61, 46, 35], textColor: 255, fontStyle: 'bold' },
    })
  }

  const date = localDate()
  doc.save(`split-detail-${date}.pdf`)
  toast.success(t('splitHistory.exportSuccessPdf'))
}

onMounted(() => {
  splitStore.fetchSplits()
})
</script>

<template>
  <div class="fp-page">
    <PageHeader
      :title="split?.place_name || t('splitHistory.detailTitle')"
      :subtitle="split ? formatDate(split.created_at) : ''"
      :show-back="true"
      :on-back="goBack"
    >
      <template #right>
        <button
          v-if="
            split &&
            split.expense_id &&
            !progress?.paid &&
            (split.items?.length || (!split.tax_percent && !split.service_percent))
          "
          type="button"
          class="grid size-11 place-items-center rounded-full bg-[var(--paper)]"
          :aria-label="t('bill.edit')"
          @click="editing = true"
        >
          <Pencil :size="18" />
        </button>
      </template>
    </PageHeader>
    <div v-if="split && progress" class="detail-wrap [overflow-wrap:anywhere]">
      <div class="space-y-4">
        <SplitTicket :wide="getFinalTotal(split) >= 100000000">
          {{ t('splitHistory.totalBill') }}
          <p class="money-figure my-1">{{ formatIDR(getFinalTotal(split)) }}</p>
          <span>{{ t('split.yourPortion') }} · {{ formatIDR(split.my_portion) }}</span>
          <template #foot>
            <div class="w-full space-y-2 py-2" role="status">
              <div class="flex flex-wrap items-center justify-between gap-1">
                <span>{{
                  t(progress.status === 'open' ? 'bill.due' : 'bill.' + progress.status)
                }}</span>
                <strong v-if="progress.due" class="text-base tabular-nums">{{
                  formatIDR(progress.due)
                }}</strong>
                <Check v-if="progress.status === 'settled'" :size="18" />
              </div>
              <template v-if="split.tracking && progress.total">
                <div class="h-2 overflow-hidden rounded-full bg-white/60">
                  <div
                    class="h-full origin-left rounded-full bg-[#69472e] transition-transform duration-300"
                    :style="{ transform: 'scaleX(' + progress.paid / progress.total + ')' }"
                  />
                </div>
                <p class="text-xs">
                  {{ t('bill.progress', { paid: progress.paid, total: progress.total }) }}
                </p>
              </template>
            </div>
          </template>
        </SplitTicket>
        <section class="card">
          <h2 class="font-bold">{{ t('bill.tracking') }}</h2>
          <p class="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{{ t('bill.local') }}</p>
          <BaseButton
            v-if="!split.tracking"
            class="mt-3 w-full"
            :loading="splitStore.loading"
            @click="toggle()"
            >{{ t('bill.start') }}</BaseButton
          >
          <article v-for="(person, i) in split.participants" :key="person.name" class="collection">
            <div class="flex items-center gap-2.5">
              <BillAvatar :index="i" :name="person.isMe ? t('split.you') : person.name" />
              <div class="min-w-0 flex-1">
                <p class="text-sm font-semibold">
                  {{ person.isMe ? t('split.you') : person.name }}
                </p>
                <p
                  class="mt-0.5 text-xs font-medium text-[var(--muted)]"
                  :class="{ '!text-green-800 dark:!text-green-300': person.paid_at }"
                >
                  {{ status(person, split) }}
                </p>
              </div>
              <strong class="max-w-[53%] text-sm tabular-nums">{{
                formatIDR(person.amount)
              }}</strong>
            </div>
            <div v-if="split.tracking && !person.isMe && person.amount > 0" class="actions">
              <button
                v-if="!person.paid_at"
                type="button"
                :aria-label="t('bill.remind') + ' ' + person.name"
                @click="reminder = person.name"
              >
                <MessageCircle :size="16" />{{ t('bill.remind') }}
              </button>
              <button
                type="button"
                :class="{ mark: !person.paid_at }"
                :aria-label="t(person.paid_at ? 'bill.undo' : 'bill.mark') + ' ' + person.name"
                :disabled="splitStore.loading"
                @click="toggle(person)"
              >
                <Undo2 v-if="person.paid_at" :size="16" /><Check v-else :size="16" />{{
                  t(person.paid_at ? 'bill.undo' : 'bill.mark')
                }}
              </button>
            </div>
          </article>
          <p v-if="progress.paid" class="mt-3 text-xs leading-relaxed text-[var(--muted)]">
            {{ t('bill.locked') }}
          </p>
        </section>
      </div>
      <div class="space-y-4">
        <section class="card space-y-3">
          <h2 class="font-bold">{{ t('bill.share') }}</h2>
          <SplitShare :split="split" />
        </section>
        <section
          v-if="split.items?.length || split.service_percent || split.tax_percent"
          class="card"
        >
          <h2 class="font-bold">{{ t('splitHistory.items') }}</h2>
          <p class="my-2 text-sm text-[var(--muted)]">
            {{ t('splitHistory.taxService') }} · {{ split.tax_percent }}% +
            {{ split.service_percent }}%
          </p>
          <p v-if="split.discount" class="text-sm">
            {{ t('bill.discountLabel') }} · {{ formatIDR(split.discount) }}
          </p>
          <div v-if="split.items && split.items.length" class="mt-3 space-y-2">
            <label
              class="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted)]"
            >
              {{ t('easySplit.ordered') }}
              <select
                v-model="personFilter"
                :aria-label="t('mobile.participants')"
                class="min-h-11 max-w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] py-2 pl-3 pr-8 font-semibold text-[var(--ink)]"
              >
                <option value="">{{ t('easySplit.all') }}</option>
                <option v-for="p in split.participants" :key="p.name" :value="p.name">
                  {{ p.isMe ? t('split.you') : p.name }}
                </option>
              </select>
            </label>
            <p v-if="!visibleItems.length" role="status" class="text-sm text-[var(--muted)]">
              {{ t('splitHistory.noItems') }}
            </p>
            <div
              v-for="(item, idx) in visibleItems"
              :key="`${item.name}-${idx}`"
              class="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-700/50"
            >
              <div class="flex items-center justify-between gap-2">
                <p class="min-w-0 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {{ item.name }}
                </p>
                <p
                  class="max-w-[55%] text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200"
                >
                  {{ formatIDR(item.price) }}
                </p>
              </div>
              <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {{ t('splitHistory.qtyShort') }}: {{ item.qty ?? 1 }} ·
                {{ formatIDR(displayUnitPrice(item)) }} ·
                {{ item.shared ? t('bill.shared') : item.participant_name }}
              </p>
            </div>
          </div>

          <p v-else class="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {{ t('splitHistory.noItems') }}
          </p>
        </section>

        <div
          class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">
            {{ t('splitHistory.exportTo') }}
          </p>
          <div class="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              class="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300 dark:hover:bg-red-900/30"
              @click="exportDetailPdf"
            >
              <font-awesome-icon :icon="['fas', 'file-pdf']" class="h-4 w-4" />
              {{ t('splitHistory.exportPdf') }}
            </button>
            <button
              type="button"
              class="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/30"
              @click="exportDetailExcel"
            >
              <font-awesome-icon :icon="['fas', 'file-excel']" class="h-4 w-4" />
              {{ t('splitHistory.exportExcel') }}
            </button>
          </div>
        </div>
      </div>
      <BottomSheet
        :is-open="!!target"
        :title="t('bill.remind') + ' ' + reminder"
        @close="reminder = ''"
      >
        <SplitShare v-if="target" :person="target" :split="split" />
      </BottomSheet>
      <SplitBillSheet :is-open="editing" :existing="split" @close="closeEditor" />
    </div>
    <div class="mt-8" v-else>
      <div
        class="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 px-5 text-center dark:border-slate-700 dark:bg-slate-800/30"
      >
        <p class="font-semibold text-slate-900 dark:text-slate-100">
          {{ t('splitHistory.emptyTitle') }}
        </p>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {{ t('splitHistory.emptySubtitle') }}
        </p>
        <BaseButton class="mt-4" @click="goBack">{{ t('nav.back') }}</BaseButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-wrap {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
  max-width: 580px;
  margin-inline: auto;
  --ticket-notch: #f8f7f5;
}
:global(.dark .detail-wrap) {
  --ticket-notch: #171614;
}
.detail-wrap .card {
  container-type: inline-size;
}
.collection {
  padding: 15px 0;
  border-bottom: 1px solid var(--line);
}
.collection:last-of-type {
  border: none;
  padding-bottom: 0;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 10px;
}
.actions button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 44px;
  flex: 1 0 auto;
  padding-inline: 10px;
  background: var(--subtle);
  border-radius: 22px;
  font-size: 13px;
  font-weight: 650;
}
.actions button.mark {
  background: var(--ink);
  color: var(--paper);
}
@media (min-width: 900px) {
  .detail-wrap {
    grid-template-columns: 1fr 1fr;
    max-width: 1000px;
  }
}
</style>
