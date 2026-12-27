<script setup lang="ts">
import { localDate } from '@/utils/localDate'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/layout/PageHeader.vue'
import SplitBillSheet from '@/components/split/SplitBillSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useSplitStore } from '@/stores/split'
import { useToastStore } from '@/stores/toast'
import { formatIDR } from '@/utils/currency'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { getSplitTotal as getFinalTotal, settlement } from '@/services/splitService'
import { ChevronRight, Plus, Search, X } from '@lucide/vue'
import SplitTicket from '@/components/split/SplitTicket.vue'
import BillAvatar from '@/components/split/BillAvatar.vue'

const { t, locale } = useI18n()
const router = useRouter()
const splitStore = useSplitStore()
const toast = useToastStore()

const creating = ref(false)
const showExportDropdown = ref(false)
const exportDropdownRef = ref<HTMLElement | null>(null)

const sortedSplits = computed(() =>
  [...splitStore.splits].sort((a, b) => b.created_at.localeCompare(a.created_at)),
)
const hasSplitsToExport = computed(() => sortedSplits.value.length > 0)

const query = ref('')
const filter = ref('all')
const filters = computed(() =>
  ['all', 'open', 'settled', 'untracked'].map((value) => ({
    value,
    label: t(value === 'all' ? 'mobile.all' : 'bill.' + value),
  })),
)
const rows = computed(() =>
  sortedSplits.value.map((split) => ({ split, progress: settlement(split) })),
)
const due = computed(() => rows.value.reduce((s, row) => s + row.progress.due, 0))
const visible = computed(() =>
  rows.value.filter(
    ({ split, progress }) =>
      (filter.value === 'all' || progress.status === filter.value) &&
      [split.place_name || t('split.patungan'), ...split.participants.map((p) => p.name)].some(
        (label) => label.toLowerCase().includes(query.value.trim().toLowerCase()),
      ),
  ),
)

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString(locale.value === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function openDetail(id: string) {
  router.push({ name: 'split-history-detail', params: { id } })
}

function getExportRows() {
  return sortedSplits.value.map((split) => ({
    id: split.id,
    place: split.place_name || t('split.patungan'),
    created_at: formatDate(split.created_at),
    participants: split.participants.length,
    my_portion: split.my_portion,
    total_bill: getFinalTotal(split),
    outstanding: split.tracking ? settlement(split).due : null,
    discount: split.discount ?? 0,
    tax_percent: split.tax_percent,
    service_percent: split.service_percent,
    participant_names: split.participants.map((p) => (p.isMe ? t('split.you') : p.name)).join(', '),
  }))
}

async function exportExcel() {
  showExportDropdown.value = false
  const rows = getExportRows()
  if (!rows.length) {
    toast.warning(t('splitHistory.exportEmpty'))
    return
  }

  const XLSX = await import('xlsx')
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'SplitHistory')
  const date = localDate()
  XLSX.writeFile(workbook, `split-history-${date}.xlsx`)
  toast.success(t('splitHistory.exportSuccessExcel'))
}

async function exportPdf() {
  showExportDropdown.value = false
  const rows = getExportRows()
  if (!rows.length) {
    toast.warning(t('splitHistory.exportEmpty'))
    return
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
  doc.setFontSize(14)
  doc.text(t('splitHistory.title'), 40, 40)

  autoTable(doc, {
    startY: 56,
    head: [['Place', 'Created', 'Participants', 'Your Portion', 'Total']],
    body: rows.map((r) => [
      String(r.place),
      String(r.created_at),
      String(r.participants),
      formatIDR(Number(r.my_portion) || 0),
      formatIDR(Number(r.total_bill) || 0),
    ]),
    styles: {
      fontSize: 9,
      cellPadding: 6,
    },
    headStyles: {
      fillColor: [121, 85, 60],
      textColor: 255,
      fontStyle: 'bold',
    },
  })

  const date = localDate()
  doc.save(`split-history-${date}.pdf`)
  toast.success(t('splitHistory.exportSuccessPdf'))
}

function closeExportDropdown(e?: MouseEvent) {
  if (e && exportDropdownRef.value && exportDropdownRef.value.contains(e.target as Node)) return
  showExportDropdown.value = false
}

onMounted(() => {
  splitStore.fetchSplits()
  document.addEventListener('click', closeExportDropdown)
})

onUnmounted(() => {
  document.removeEventListener('click', closeExportDropdown)
})
</script>

<template>
  <div class="fp-page space-y-4">
    <PageHeader :title="t('splitHistory.title')" :show-back="true">
      <template #right v-if="sortedSplits.length">
        <div ref="exportDropdownRef" class="relative">
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            :class="{
              'ring-2 ring-brand ring-offset-2 dark:ring-offset-slate-900': showExportDropdown,
            }"
            :disabled="!hasSplitsToExport"
            :title="t('transactions.exportFile')"
            @click.stop="showExportDropdown = !showExportDropdown"
          >
            {{ t('transactions.exportFile') }}
            <font-awesome-icon
              :icon="['fas', showExportDropdown ? 'chevron-up' : 'chevron-down']"
              class="h-3 w-3 text-slate-400"
            />
          </button>

          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 scale-95"
            enter-to-class="opacity-100 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 scale-100"
            leave-to-class="opacity-0 scale-95"
          >
            <div
              v-if="showExportDropdown"
              class="absolute right-0 top-full z-50 mt-1.5 min-w-[140px] rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-slate-800"
            >
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/50"
                :disabled="!hasSplitsToExport"
                @click.stop="exportExcel"
              >
                <font-awesome-icon
                  :icon="['fas', 'file-excel']"
                  class="h-4 w-4 text-green-600 dark:text-green-400"
                />
                {{ t('transactions.exportExcel') }}
              </button>
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/50"
                :disabled="!hasSplitsToExport"
                @click.stop="exportPdf"
              >
                <font-awesome-icon
                  :icon="['fas', 'file-pdf']"
                  class="h-4 w-4 text-red-600 dark:text-red-400"
                />
                {{ t('transactions.exportPDF') }}
              </button>
            </div>
          </Transition>
        </div>
      </template>
    </PageHeader>

    <div v-if="sortedSplits.length" class="bill-list space-y-4">
      <SplitTicket :wide="due >= 100000000">
        {{ t('bill.due') }}
        <p class="money-figure">{{ formatIDR(due) }}</p>
        <template #foot>
          <button
            type="button"
            class="flex min-h-11 w-full items-center justify-center gap-2 text-sm font-bold"
            @click="creating = true"
          >
            <Plus :size="18" />{{ t('mobile.startSplit') }}
          </button>
        </template>
      </SplitTicket>
      <div class="find">
        <Search :size="19" />
        <input
          v-model="query"
          type="text"
          :aria-label="t('bill.find')"
          :placeholder="t('bill.find')"
        />
        <button
          v-if="query"
          class="grid size-11 place-items-center"
          :aria-label="t('common.delete')"
          @click="query = ''"
        >
          <X :size="18" />
        </button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-2">
        <h2 class="font-semibold" aria-live="polite">
          {{ t('easySplit.countBills', { count: visible.length }) }}
        </h2>
        <label class="flex items-center gap-2 text-sm text-[var(--muted)]">
          {{ t('easySplit.filter') }}
          <select v-model="filter" :aria-label="t('bill.tracking')" class="status-filter">
            <option v-for="option in filters" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </div>
      <p v-if="!visible.length" class="p-6 text-center text-sm text-[var(--muted)]" role="status">
        {{ t('bill.none') }}
      </p>
      <button
        v-for="{ split, progress } in visible"
        :key="split.id"
        type="button"
        class="bill-row card w-full text-left reveal-section"
        @click="openDetail(split.id)"
      >
        <span class="flex w-full items-start justify-between gap-2">
          <span class="min-w-0"
            ><strong class="block truncate">{{ split.place_name || t('split.patungan') }}</strong
            ><span class="text-xs text-[var(--muted)]">{{
              formatDate(split.created_at)
            }}</span></span
          >
          <span class="state" :class="progress.status">{{ t('bill.' + progress.status) }}</span>
        </span>
        <span class="my-3 flex w-full flex-wrap items-center justify-between gap-2">
          <span class="flex items-center">
            <BillAvatar
              v-for="(person, i) in split.participants.slice(0, 3)"
              :key="person.name"
              :name="person.name"
              :index="i"
            />
            <span v-if="split.participants.length > 3" class="ml-1 text-xs"
              >+{{ split.participants.length - 3 }}</span
            >
          </span>
          <strong class="text-lg tabular-nums">{{ formatIDR(getFinalTotal(split)) }}</strong>
        </span>
        <span
          class="flex w-full items-center justify-between gap-2 border-t border-dashed border-[var(--line)] pt-3 text-[13px] text-[var(--muted)]"
        >
          <span
            >{{ t('split.yourPortion') }} · {{ formatIDR(split.my_portion)
            }}<span v-if="progress.due" class="mt-1 block font-semibold text-[var(--coffee)]"
              >{{ t('bill.due') }} · {{ formatIDR(progress.due) }}</span
            ></span
          >
          <ChevronRight :size="18" />
        </span>
      </button>
    </div>
    <div
      v-else
      class="mt-8 flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-12 px-6 text-center dark:border-slate-700 dark:bg-slate-800/30"
    >
      <span class="empty-receipt" aria-hidden="true"></span>
      <h3 class="font-semibold text-slate-900 dark:text-slate-100">
        {{ t('splitHistory.emptyTitle') }}
      </h3>
      <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {{ t('splitHistory.emptySubtitle') }}
      </p>
      <BaseButton class="mt-5" @click="creating = true">{{ t('mobile.startSplit') }}</BaseButton>
    </div>
    <SplitBillSheet :is-open="creating" @close="creating = false" />
  </div>
</template>

<style scoped>
.bill-list {
  max-width: 580px;
  margin-inline: auto;
  --ticket-notch: #f8f7f5;
}
:global(.dark .bill-list) {
  --ticket-notch: #171614;
}
.find {
  display: flex;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 16px;
  align-items: center;
  padding: 2px 6px 2px 14px;
  gap: 10px;
  color: var(--muted);
}
.find:focus-within {
  outline: 2px solid var(--coffee);
}
.find input:focus-visible {
  outline: 0 !important;
  box-shadow: none;
}
.find input {
  border: 0;
  padding: 0;
  min-width: 0;
  flex: 1;
  width: 0;
  background: transparent;
  color: var(--ink);
  min-height: 44px;
}
.status-filter {
  min-height: 44px;
  padding: 6px 32px 6px 12px;
  border: 1px solid var(--line);
  background-color: var(--paper);
  color: var(--ink);
  border-radius: 14px;
  font-weight: 600;
}
.bill-row {
  display: block;
  overflow-wrap: anywhere;
}
.bill-row .bill-avatar {
  border: 2px solid var(--paper);
}
.bill-row .bill-avatar + .bill-avatar {
  margin-left: -8px;
}
.state {
  background: var(--subtle);
  font-size: 12px;
  font-weight: 650;
  padding: 5px 10px;
  border-radius: 18px;
  flex: none;
}
.state.open {
  background: #f4e4d1;
  color: #784d2d;
}
.state.settled {
  background: #d4e7da;
  color: #234937;
}
</style>
