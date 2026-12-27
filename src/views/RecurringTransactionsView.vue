<script setup lang="ts">
import { CalendarClock } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import RecurringFormSheet from '@/components/recurring/RecurringFormSheet.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import { useRecurringStore } from '@/stores/recurring'
import { usePocketStore } from '@/stores/pocket'
import { useToastStore } from '@/stores/toast'
import { formatIDR } from '@/utils/currency'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import type { RecurringTransaction } from '@/types/recurring'

const { t, locale } = useI18n()
const recurringStore = useRecurringStore()
const pocketStore = usePocketStore()
const toast = useToastStore()

const showFormSheet = ref(false)
const editingId = ref<string | null>(null)
const showDeleteConfirm = ref(false)
const deletingId = ref<string | null>(null)

const items = computed(() => recurringStore.items)
const status = ref('all')
const sortedItems = computed(() => items.value.filter(item =>
  status.value === 'all' || item.is_active === (status.value === 'active')
).sort((a, b) => Number(b.is_active) - Number(a.is_active) ||
  getNextDate(a).localeCompare(getNextDate(b))))

function getFrequencyLabel(item: RecurringTransaction): string {
  switch (item.frequency) {
    case 'daily':
      return t('recurring.frequencyDaily')
    case 'weekly':
      return t('recurring.frequencyWeekly')
    case 'monthly':
      return t('recurring.frequencyMonthly')
    case 'custom':
      return t('recurring.frequencyCustomEvery', { days: item.custom_interval_days ?? 7 })
    default:
      return ''
  }
}

function getNextDate(item: RecurringTransaction): string {
  return recurringStore.getNextScheduledDate(item)
}

function pocketName(id: string): string {
  const pocket = pocketStore.getPocketById(id)
  return pocket?.type === 'main' && pocket.name === 'Main Pocket' ? t('pocket.mainPocket') : pocket?.name ?? '-'
}

function openCreate() {
  status.value = 'all'
  editingId.value = null
  showFormSheet.value = true
}

function openEdit(id: string) {
  editingId.value = id
  showFormSheet.value = true
}

function handleSaved() {
  toast.success(editingId.value ? t('recurring.editSuccess') : t('recurring.createSuccess'))
}

function confirmDelete(id: string) {
  deletingId.value = id
  showDeleteConfirm.value = true
}

async function doDelete() {
  if (!deletingId.value) return
  recurringStore.deleteRecurring(deletingId.value)
  toast.success(t('recurring.deleteSuccess'))
  deletingId.value = null
  showDeleteConfirm.value = false
}

function toggleActive(item: RecurringTransaction) {
  const nextActive = !item.is_active
  recurringStore.updateRecurring(item.id, { is_active: nextActive })
  toast.success(nextActive ? t('recurring.toggleActive') : t('recurring.togglePaused'))
}

function formatDisplayDate(d: string): string {
  return new Date(d.slice(0,10) + 'T12:00:00').toLocaleDateString(locale.value, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

onMounted(() => {
  recurringStore.fetchRecurrings()
  pocketStore.fetchPockets()
})
</script>

<template>
  <div class="fp-page">
    <PageHeader
      :title="t('recurring.title')"
      :subtitle="t('recurring.subtitle')"
      :show-back="true"
    >
      <template #right>
        <BaseButton v-if="items.length" :aria-label="t('recurring.createButton')" variant="primary" size="sm" @click="openCreate">
          <font-awesome-icon :icon="['fas', 'plus']" class="min-[420px]:mr-1.5 size-4" />
          <span class="hidden min-[420px]:inline">{{ t('recurring.createButton') }}</span>
        </BaseButton>
      </template>
    </PageHeader>

    <SegmentControl v-if="items.length" v-model="status" :label="t('recurring.title')"
      :options="['all','active','paused'].map(value => ({value, label:t('mobile.'+value)}))" />
    <div class="mt-4">
      <div v-if="sortedItems.length" class="space-y-3">
        <div
          v-for="item in sortedItems"
          :key="item.id"
          class="card scheduled-item reveal-section flex items-center gap-2"
        >
          <div class="min-w-0 flex-1">
            <p class="[overflow-wrap:anywhere] font-semibold text-slate-900 dark:text-slate-100">
              {{ item.name }}
            </p>
            <p
              :class="[
                'mt-0.5 text-sm font-semibold tabular-nums',
                item.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300',
              ]"
            >
              {{ item.type === 'income' ? '+' : '−' }}{{ formatIDR(item.amount) }}
            </p>
            <p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {{ getFrequencyLabel(item) }} · {{ pocketName(item.pocket_id) }}
            </p>
            <p class="next-date">
              <CalendarClock :size="15" class="shrink-0" /> <span class="sr-only">{{ t('recurring.nextScheduled') }}</span>
              {{ item.is_active ? formatDisplayDate(getNextDate(item)) : t('mobile.paused') }}
            </p>
          </div>
          <div class="flex shrink-0 flex-col items-end gap-2">
            <button
              type="button"
              :class="[
                'relative items-center inline-flex h-8 w-14 shrink-0 rounded-full border-2 transition',
                item.is_active
                  ? 'border-brand bg-brand'
                  : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700',
              ]"
              role="switch" :aria-checked="item.is_active" :aria-label="t('mobile.active') + ' · ' + item.name"
              @click="toggleActive(item)"
            >
              <span
                :class="[
                  'inline-block h-6 w-6 rounded-full bg-white shadow transition',
                  item.is_active ? 'translate-x-6' : 'translate-x-1',
                ]"
              />
            </button>
            <div class="flex gap-1">
              <button
                type="button"
                class="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                :aria-label="t('common.edit')"
                @click="openEdit(item.id)"
              >
                <font-awesome-icon :icon="['fas', 'edit']" class="h-4 w-4" />
              </button>
              <button
                type="button"
                class="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-slate-700 dark:hover:text-red-400"
                :aria-label="t('common.delete')"
                @click="confirmDelete(item.id)"
              >
                <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <p v-else-if="items.length" class="card text-center" role="status">{{ t('mobile.noRoutine') }}</p>
      <div
        v-else
        class="flex flex-col items-center card py-12 text-center"
      >
        <span
          class="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand-light text-brand-dark"
          aria-hidden="true"
        >
          <CalendarClock :size="28" />
        </span>
        <h3 class="font-semibold text-slate-900 dark:text-slate-100">
          {{ t('recurring.emptyTitle') }}
        </h3>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {{ t('recurring.emptySubtitle') }}
        </p>
        <BaseButton variant="primary" class="mt-6" @click="openCreate">
          <font-awesome-icon :icon="['fas', 'plus']" class="mr-2 h-4 w-4" />
          {{ t('recurring.createButton') }}
        </BaseButton>
      </div>
    </div>
  </div>

  <RecurringFormSheet
    :is-open="showFormSheet"
    :editing-id="editingId"
    @close="showFormSheet = false; editingId = null"
    @saved="handleSaved"
  />

  <ConfirmModal
    :is-open="showDeleteConfirm"
    :title="t('common.delete')"
    :message="t('recurring.deleteConfirm')"
    :confirm-text="t('common.delete')"
    variant="danger"
    @close="showDeleteConfirm = false; deletingId = null"
    @confirm="doDelete"
  />
</template>

<style scoped>
.scheduled-item { overflow-wrap: anywhere }
.scheduled-item button:not([role=switch]) { width:44px; height:44px; border-radius:50%; background:var(--subtle) }
.scheduled-item [role=switch]::before { content:''; position:absolute; inset:-8px 0 }
.next-date { display:inline-flex; gap:6px; align-items:center; margin-top:12px; background:var(--subtle); border-radius:14px; padding:6px 10px; font-size:13px; font-weight:570 }
</style>
