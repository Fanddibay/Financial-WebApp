<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter, useRoute } from 'vue-router'
import {
  Camera,
  ChevronRight,
  ArrowLeft,
  ReceiptText,
  Equal,
  ListOrdered,
  History,
  Images,
  X,
  Plus,
  ArrowRight,
  Check,
  UsersRound,
  UserRoundPlus,
  Trash2,
  Info,
  Pencil,
} from '@lucide/vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import CurrencyInput from '@/components/ui/CurrencyInput.vue'
import SplitBillChoiceSheet from './SplitBillChoiceSheet.vue'
import SplitFriends from './SplitFriends.vue'
import SplitProgress from './SplitProgress.vue'
import { useTransactionStore } from '@/stores/transaction'
import { useSplitStore } from '@/stores/split'
import { usePocketStore } from '@/stores/pocket'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { useTokenStore } from '@/stores/token'
import { useToastStore } from '@/stores/toast'
import { formatIDR } from '@/utils/currency'
import {
  computeItemizedParticipantShares,
  computeFinalTotal,
  computeParticipantAmounts,
  getSplitTotal,
  getMyPortion,
  type BillDraft,
} from '@/services/splitService'
import type { Split, SplitMode, SplitItem, SplitParticipant } from '@/types/split'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import BillPosting from './BillPosting.vue'
import BillReview from './BillReview.vue'
import SplitShare from './SplitShare.vue'
import BillFees from './BillFees.vue'
import SplitTicket from './SplitTicket.vue'
import BillAvatar from './BillAvatar.vue'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const props = defineProps<{ isOpen: boolean; existing?: Split }>()
const emit = defineEmits<{ close: [] }>()
const store = useSplitStore()
const pocketStore = usePocketStore()
const token = useTokenStore()
const toast = useToastStore()
const { getActivePockets } = usePocketLimits()
const pockets = computed(() => getActivePockets(pocketStore.pockets, token.isLicenseActive))
const pocketId = ref(MAIN_POCKET_ID)
const transactions = useTransactionStore()
const pocket = computed(() => pockets.value.find((p) => p.id === pocketId.value))
const usage = computed(() => token.getSplitBillUsageInfo())
const limitInfo = ref(false)

let key = 0
function line(item?: SplitItem) {
  const qty = item?.qty ?? 1
  return {
    id: ++key,
    name: item?.name ?? '',
    qty,
    unit: item?.unit_price ?? Math.round((item?.price ?? 0) / qty),
    shared: item?.shared ?? false,
  }
}
function member(name = '', isMe = false, amount = 0, items: SplitItem[] = []) {
  return { id: ++key, name, isMe, amount, items: items.map(line) }
}
type Person = ReturnType<typeof member>
const people = ref<Person[]>([])
const activeLine = ref<number>()
function needsInput(item: ReturnType<typeof line>) {
  return !item.name.trim() || !item.unit || !Number.isSafeInteger(item.qty) || item.qty < 1
}
function editLine(id: number) {
  activeLine.value = id
  nextTick(() => content.value?.querySelector<HTMLInputElement>('#line-' + id)?.focus())
}
const place = ref('')
const total = ref(0)
const tax = ref(0)
const service = ref(0)
const equalFees = ref(false)
const exempt = ref(false)
const discount = ref(0)
const mode = ref<SplitMode>('equal')
const choosing = ref(false)
const step = ref<'form' | 'portions' | 'review' | 'done'>('form')
const prior = ref<Split>()
const saved = ref<Split>()
const content = ref<HTMLElement>()
const pending = ref<'close' | 'history' | 'upload' | 'camera'>()
const initial = ref('')
const title = computed(() => {
  if (step.value === 'done') return t('bill.saved')
  if (step.value === 'review') return t('bill.review')
  if (step.value === 'portions') return t(byItem.value ? 'easySplit.perItem' : 'bill.custom')
  return t(prior.value ? 'bill.edit' : 'split.entryTitle')
})
const steps = computed(() => (mode.value === 'equal' ? 2 : 3))
const canChoose = computed(
  () => !prior.value || (prior.value.mode !== 'items' && !prior.value.items?.length),
)
const byItem = computed(() => mode.value === 'items')
const custom = computed(() => mode.value === 'custom')
const names = computed(() =>
  people.value.map((p) => ({ name: p.name.trim(), isMe: p.isMe, amount: p.amount })),
)
const recent = computed(() => {
  const seen = new Set(names.value.map((p) => p.name.toLowerCase()))
  const result: string[] = []
  for (const row of [...store.splits].reverse())
    for (const p of row.participants) {
      const name = p.name.trim()
      if (p.isMe || !name || seen.has(name.toLowerCase())) continue
      seen.add(name.toLowerCase())
      result.push(name)
      if (result.length === 4) return result
    }
  return result
})
const repeated = computed(() => {
  const labels = names.value.map((p) => p.name.toLowerCase()).filter(Boolean)
  return labels.length !== new Set(labels).size
})
const items = computed<SplitItem[]>(() =>
  people.value.flatMap((p) =>
    p.items.map((i) => ({
      name: i.name.trim(),
      qty: i.qty,
      unit_price: i.unit,
      price: i.qty * i.unit,
      shared: i.shared,
      participant_name: p.name.trim(),
    })),
  ),
)
const subtotal = computed(() =>
  byItem.value ? items.value.reduce((sum, i) => sum + i.price, 0) : total.value,
)
const finalTotal = computed(() =>
  byItem.value
    ? computeFinalTotal(subtotal.value, tax.value, service.value) - discount.value
    : total.value,
)
const left = computed(() => total.value - people.value.reduce((sum, p) => sum + p.amount, 0))
const shares = computed<SplitParticipant[]>(() => {
  if (byItem.value)
    return computeItemizedParticipantShares(
      items.value,
      names.value,
      tax.value,
      service.value,
      exempt.value,
      equalFees.value,
      discount.value,
    )
  if (custom.value) return names.value
  return computeParticipantAmounts(total.value, names.value, false, total.value, 0, 0)
})
const validNames = computed(
  () => names.value.length >= 2 && !repeated.value && names.value.every((p) => p.name),
)
const ready = computed(() => validNames.value && (byItem.value || total.value > 0))
const validInput = computed(
  () =>
    ready.value &&
    subtotal.value > 0 &&
    Number.isSafeInteger(subtotal.value) &&
    (!byItem.value ||
      items.value.every(
        (i) => i.name && Number.isSafeInteger(i.qty) && (i.qty ?? 0) > 0 && i.price > 0,
      )) &&
    (!custom.value || left.value === 0),
)
const validFees = computed(
  () =>
    !byItem.value ||
    ([tax.value, service.value].every(
      (rate) => Number.isFinite(rate) && rate >= 0 && rate <= 100,
    ) &&
      Number.isSafeInteger(finalTotal.value) &&
      finalTotal.value > 0),
)
const personal = computed(() => getMyPortion(shares.value))
const caption = computed(() => {
  if (step.value === 'form') {
    if (repeated.value) return t('easySplit.needName')
    if (!byItem.value && !total.value) return t('easySplit.enterTotal')
    if (!validNames.value) return t('easySplit.enterName')
    if (mode.value === 'equal') return t('split.yourPortion')
    return t('easySplit.personCount', { count: people.value.length })
  }
  if (byItem.value) {
    if (!validInput.value) return t('easySplit.complete')
    return t(validFees.value ? 'split.finalTotal' : 'easySplit.note')
  }
  return !left.value
    ? t('easySplit.customDone')
    : t(left.value > 0 ? 'bill.left' : 'bill.over', { amount: formatIDR(Math.abs(left.value)) })
})
const action = computed(() => {
  if (step.value === 'form' && mode.value !== 'equal')
    return t(byItem.value ? 'easySplit.perItem' : 'bill.custom')
  return t('bill.review')
})
function advance() {
  if (step.value === 'form' && ready.value && mode.value !== 'equal') {
    if (byItem.value && !items.value.length && people.value[0]) {
      const first = line()
      people.value[0].items.push(first)
      activeLine.value = first.id
    }
    step.value = 'portions'
  } else if (validInput.value && validFees.value) step.value = 'review'
}
function snapshot() {
  return JSON.stringify([
    people.value,
    place.value,
    total.value,
    tax.value,
    service.value,
    exempt.value,
    equalFees.value,
    discount.value,
    mode.value,
    pocketId.value,
  ])
}
function reset(existing?: Split) {
  activeLine.value = undefined
  prior.value = existing
  step.value = 'form'
  mode.value = existing?.mode ?? (existing?.items?.length ? 'items' : 'equal')
  saved.value = undefined
  place.value = existing?.place_name ?? ''
  people.value = existing?.participants.map((p) =>
    member(
      p.name,
      !!p.isMe,
      p.amount,
      existing.items?.filter((i) => i.participant_name === p.name),
    ),
  ) ?? [member(t('split.you'), true), member()]
  total.value = existing?.total_bill ?? 0
  tax.value = existing?.tax_percent ?? 0
  service.value = existing?.service_percent ?? 0
  equalFees.value = existing?.split_tax_service_equally ?? false
  exempt.value = existing?.exclude_service_for_me ?? false
  discount.value = existing?.discount ?? 0
  pocketId.value = existing?.pocket_id ?? MAIN_POCKET_ID
  initial.value = snapshot()
}
watch(
  () => props.isOpen,
  (open) => {
    if (!open) {
      choosing.value = false
      pending.value = undefined
      limitInfo.value = false
      return
    }
    store.fetchSplits()
    pocketStore.fetchPockets()
    void transactions.fetchTransactions()
    reset(props.existing)
  },
  { immediate: true },
)
watch(step, async () => {
  await nextTick()
  const body = content.value?.closest('.sheet-body')
  if (body) body.scrollTop = 0
  content.value?.focus({ preventScroll: true })
})
function setMode(value: SplitMode) {
  mode.value = value
  choosing.value = false
}
function add(name = '') {
  const empty = people.value.find((p) => !p.name.trim())
  const person = empty ?? member()
  if (!empty) people.value.push(person)
  person.name = name
  if (!name)
    nextTick(() => content.value?.querySelector<HTMLInputElement>('#friend-' + person.id)?.focus())
}
function addItem(person: Person) {
  const unfinished = person.items.find(needsInput)
  if (unfinished) return editLine(unfinished.id)
  const item = line()
  person.items.push(item)
  editLine(item.id)
}
function remove(person: Person) {
  if (person.isMe) return
  if (person.items.some((i) => i.name.trim() || i.unit)) {
    toast.warning(t('easySplit.removeOrder'))
    return
  }
  people.value = people.value.filter((p) => p.id !== person.id)
}
function leave(action: NonNullable<typeof pending.value>, confirm = false) {
  if (store.loading) return
  if (!confirm && step.value !== 'done' && snapshot() !== initial.value) {
    pending.value = action
    return
  }
  pending.value = undefined
  emit('close')
  if (action === 'history') router.push('/split-history')
  if (action === 'camera' || action === 'upload')
    router.push({ path: '/receipt-scan', query: { mode: action } })
}
function back() {
  if (step.value === 'review' && mode.value !== 'equal') step.value = 'portions'
  else step.value = 'form'
}
function track() {
  if (!saved.value) return
  emit('close')
  if (route.params.id !== saved.value.id)
    router.push({ name: 'split-history-detail', params: { id: saved.value.id } })
}
async function submit() {
  if (
    step.value !== 'review' ||
    !validInput.value ||
    !validFees.value ||
    store.loading ||
    !pocket.value
  )
    return
  if (!prior.value && !token.canUseSplitBill()) {
    limitInfo.value = true
    return
  }
  const draft: BillDraft = {
    mode: mode.value,
    place_name: place.value.trim(),
    pocket_id: pocket.value.id,
    participants: names.value,
    total_bill: subtotal.value,
    items: byItem.value ? items.value : undefined,
    tax_percent: byItem.value ? tax.value : 0,
    service_percent: byItem.value ? service.value : 0,
    split_tax_service_equally: equalFees.value,
    exclude_service_for_me: byItem.value && exempt.value,
    discount: byItem.value ? discount.value : 0,
  }
  try {
    saved.value = await store.saveBill(draft, prior.value)
    step.value = 'done'
    if (!prior.value) token.recordSplitBillUse()
  } catch (err) {
    const message = err instanceof Error ? err.message : ''
    toast.error(
      t(
        message === 'STALE_SPLIT'
          ? 'bill.stale'
          : message === 'SPLIT_PAID'
            ? 'bill.locked'
            : 'transaction.saveFailed',
      ),
    )
  }
}
</script>

<template>
  <BottomSheet :is-open="isOpen" :title="title" max-height="90" @close="leave('close')">
    <template #headerBottom v-if="step !== 'done'">
      <SplitProgress :now="step === 'form' ? 1 : step === 'portions' ? 2 : steps" :total="steps" />
    </template>
    <template #header-actions>
      <button
        v-if="!token.isLicenseActive && !prior && step === 'review'"
        type="button"
        class="limit"
        :aria-label="t('easySplit.quota') + ' · ' + t('split.basicLimitStatus', usage)"
        @click="limitInfo = true"
      >
        <Info :size="15" />{{ t('easySplit.quota') }}
      </button>
      <button
        v-if="route.name !== 'split-history' && !prior && step === 'form'"
        type="button"
        class="text-action history"
        :aria-label="t('splitHistory.title')"
        @click="leave('history')"
      >
        <History :size="17" />{{ t('nav.transactions') }}
      </button>
    </template>
    <div
      :key="step"
      ref="content"
      tabindex="-1"
      class="split-body reveal-section space-y-4"
      :aria-label="title"
      role="group"
    >
      <template v-if="step === 'form'">
        <SplitTicket :wide="subtotal >= 10000000">
          <template #art><SplitFriends /></template>
          <template v-if="byItem">
            {{ t('easySplit.autoTotal') }}
            <p v-if="subtotal" class="money-figure">{{ formatIDR(subtotal) }}</p>
            <span v-else class="mt-1 text-sm font-normal">{{ t('easySplit.items') }}</span>
          </template>
          <CurrencyInput
            v-else
            v-model="total"
            :label="t('split.totalBill')"
            class="big-money"
            :class="{ compact: total >= 1000000 }"
          />
          <template #foot>
            <button
              type="button"
              v-if="canChoose"
              class="choose-method"
              aria-haspopup="dialog"
              @click="choosing = true"
            >
              <span class="sr-only">{{ t('bill.mode') }} </span>
              <component :is="byItem ? ReceiptText : custom ? ListOrdered : Equal" :size="19" />
              <span class="flex-1 text-left">{{ t('bill.' + mode) }}</span>
              <span class="inline-flex items-center gap-1 text-[13px]"
                >{{ t('easySplit.method') }}<ChevronRight :size="16"
              /></span>
            </button>
            <span v-else class="py-2">{{ t('bill.items') }}</span>
          </template>
        </SplitTicket>
        <section>
          <div class="flex flex-wrap items-center justify-between gap-x-2">
            <h3 class="font-bold">{{ t('easySplit.people') }}</h3>
            <button type="button" class="text-action" @click="add()">
              <UserRoundPlus :size="17" />{{ t('bill.add') }}
            </button>
          </div>
          <div v-if="recent.length" class="recent">
            <button v-for="name in recent" :key="name" type="button" @click="add(name)">
              <Plus :size="15" /><span class="truncate">{{ name }}</span>
            </button>
          </div>
          <div v-for="(person, i) in people" :key="person.id" class="profile reveal-section">
            <BillAvatar :index="i" :name="person.isMe ? t('split.you') : person.name" />
            <strong v-if="person.isMe" class="flex-1">{{ t('split.you') }}</strong>
            <input
              v-else
              :id="'friend-' + person.id"
              v-model="person.name"
              :aria-label="t('split.participantName') + ' ' + (i + 1)"
              type="text"
              maxlength="60"
              autocomplete="off"
              enterkeyhint="done"
              :placeholder="t('bill.friend')"
              :aria-invalid="repeated || undefined"
              @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            />
            <span
              v-if="mode === 'equal' && total"
              class="share"
              :class="{ large: total >= 100000000 }"
              >{{ formatIDR(shares[i]?.amount ?? 0) }}</span
            >
            <button
              v-if="!person.isMe"
              type="button"
              class="round"
              :aria-label="t('common.delete') + ' ' + (person.name || t('split.participantName'))"
              @click="remove(person)"
            >
              <X :size="17" />
            </button>
          </div>
          <p v-if="repeated" role="alert" class="pt-2 text-sm text-red-700 dark:text-red-300">
            {{ t('mobile.uniqueNames') }}
          </p>
          <p v-else-if="people.length < 2" role="status" class="text-sm text-[var(--muted)]">
            {{ t('mobile.secondPerson') }}
          </p>
          <p
            v-else-if="mode === 'equal' && total % people.length"
            class="mt-2 text-[13px] text-[var(--muted)]"
          >
            {{ t('easySplit.equalHint') }}
          </p>
        </section>
        <div v-if="!prior" class="receipt-shortcuts">
          <span class="text-[var(--muted)]">{{ t('easySplit.receipt') }}</span>
          <button
            type="button"
            class="scan"
            :aria-label="t('easySplit.photo') + ' · ' + t('bill.receipt')"
            @click="leave('camera')"
          >
            <Camera :size="18" />{{ t('easySplit.photo') }}
          </button>
          <button type="button" class="scan" @click="leave('upload')">
            <Images :size="18" />{{ t('bill.gallery') }}
          </button>
        </div>
        <p v-if="!prior && !usage.canUse" class="text-sm text-[var(--coffee)]" role="status">
          {{ t('split.basicLimitWait', { days: usage.daysRemaining }) }}
        </p>
      </template>
      <template v-else-if="step === 'portions'">
        <div v-if="custom" class="rounded-2xl bg-[var(--subtle)] p-4">
          <div class="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
            {{ t('split.totalBill')
            }}<strong class="text-lg tabular-nums">{{ formatIDR(total) }}</strong>
          </div>
          <p class="mt-1 text-sm text-[var(--muted)]">{{ t('easySplit.enterCustom') }}</p>
        </div>
        <p v-else class="text-sm text-[var(--muted)]">{{ t('easySplit.addItems') }}</p>
        <section>
          <article v-for="(person, i) in people" :key="person.id" class="split-person">
            <div class="profile">
              <BillAvatar :index="i" :name="person.isMe ? t('split.you') : person.name" />
              <strong class="min-w-0 flex-1">{{
                person.isMe ? t('split.you') : person.name
              }}</strong>
              <span v-if="byItem" class="share">{{ formatIDR(shares[i]?.subtotal ?? 0) }}</span>
            </div>
            <div v-if="custom" class="custom-amount">
              <CurrencyInput
                v-model="person.amount"
                :label="t('bill.perPerson', { name: person.name || i + 1 })"
              />
              <button
                v-if="left > 0"
                :aria-label="t('bill.fill') + ' · ' + person.name"
                class="text-action"
                type="button"
                @click="person.amount += left"
              >
                {{ t('bill.fill') }}
              </button>
            </div>
            <template v-if="byItem">
              <template v-for="item in person.items" :key="item.id">
                <button
                  v-if="activeLine !== item.id && !needsInput(item)"
                  class="order-summary"
                  type="button"
                  @click="editLine(item.id)"
                >
                  <span class="min-w-0 flex-1 text-left">
                    <strong>{{ item.qty }}× {{ item.name }}</strong>
                    <span v-if="item.shared" class="block text-xs text-[var(--coffee)]">{{
                      t('bill.shared')
                    }}</span>
                  </span>
                  <span class="max-w-[44%] tabular-nums">{{
                    formatIDR(item.unit * item.qty)
                  }}</span>
                  <Pencil :size="15" class="shrink-0 text-[var(--coffee)]" />
                  <span class="sr-only">{{ t('easySplit.editItem', { name: item.name }) }}</span>
                </button>
                <div v-else class="line reveal-section">
                  <div class="flex items-center gap-2">
                    <input
                      :id="'line-' + item.id"
                      v-model="item.name"
                      type="text"
                      maxlength="100"
                      class="line-name"
                      :placeholder="t('split.itemNamePlaceholder')"
                      :aria-label="t('receiptScan.itemName')"
                    />
                    <button
                      type="button"
                      class="round"
                      :aria-label="
                        t('common.delete') + ' ' + (item.name || t('receiptScan.itemName'))
                      "
                      @click="person.items = person.items.filter((row) => row.id !== item.id)"
                    >
                      <Trash2 :size="17" />
                    </button>
                  </div>
                  <CurrencyInput v-model="item.unit" :label="t('mobile.unitPrice')" />
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="qty-step">
                      <button
                        type="button"
                        :aria-label="t('mobile.reduce')"
                        :disabled="item.qty <= 1"
                        @click="item.qty--"
                      >
                        −
                      </button>
                      <input
                        v-model.number="item.qty"
                        type="number"
                        inputmode="numeric"
                        min="1"
                        step="1"
                        :aria-label="t('mobile.qty')"
                      />
                      <button
                        type="button"
                        :aria-label="t('mobile.add')"
                        @click="item.qty = Number(item.qty) + 1"
                      >
                        +
                      </button>
                    </div>
                    <strong class="text-sm">{{ formatIDR(item.qty * item.unit) }}</strong>
                  </div>
                  <button
                    type="button"
                    class="shared"
                    :aria-pressed="item.shared"
                    @click="item.shared = !item.shared"
                  >
                    <UsersRound :size="17" />{{ t('bill.allShare')
                    }}<Check v-if="item.shared" :size="17" />
                  </button>
                </div>
              </template>
              <button type="button" class="text-action w-full" @click="addItem(person)">
                <Plus :size="16" />{{ t('split.addItem') }}
              </button>
            </template>
          </article>
        </section>
        <p
          v-if="
            byItem &&
            (!Number.isSafeInteger(subtotal) ||
              items.some((i) => !Number.isSafeInteger(i.qty) || (i.qty ?? 0) < 1))
          "
          class="text-sm text-red-700 dark:text-red-300"
          role="alert"
        >
          {{ t('bill.invalid') }}
        </p>
        <BillFees
          v-if="byItem"
          v-model:tax="tax"
          v-model:service="service"
          v-model:equal="equalFees"
          v-model:exempt="exempt"
          v-model:discount="discount"
          :subtotal="subtotal"
        />
      </template>
      <template v-else-if="step === 'review'">
        <BillReview
          :people="shares"
          :place="place"
          :total="finalTotal"
          :items="byItem ? items : undefined"
        />
        <BillPosting
          v-model:place="place"
          v-model:pocket-id="pocketId"
          :pockets="pockets"
          :share="personal"
          :previous="prior"
        />
      </template>
      <template v-else-if="saved">
        <BillReview
          :people="saved.participants"
          :place="saved.place_name"
          :total="getSplitTotal(saved)"
          :items="saved.items"
        />
        <h3 class="text-sm font-bold">{{ t('easySplit.startShare') }}</h3>
        <SplitShare :split="saved" />
        <button type="button" class="text-action w-full" @click="reset(saved)">
          <Pencil :size="16" />{{ t('bill.edit') }}
        </button>
      </template>
    </div>
    <template #footer>
      <div v-if="step === 'form' || step === 'portions'" class="bill-next">
        <button
          v-if="step === 'portions'"
          type="button"
          :aria-label="t('nav.back')"
          class="round"
          @click="back"
        >
          <ArrowLeft :size="18" />
        </button>
        <div class="min-w-0 text-[13px] font-semibold [overflow-wrap:anywhere]" role="status">
          <span
            :class="
              step === 'portions' && custom && left < 0
                ? 'text-red-700 dark:text-red-300'
                : 'text-[var(--muted)]'
            "
            >{{ caption }}</span
          >
          <p
            v-if="
              (step === 'form' && ready && mode === 'equal') ||
              (step === 'portions' && byItem && validFees)
            "
            class="text-base font-bold tabular-nums"
          >
            {{ formatIDR(byItem ? finalTotal : personal) }}
          </p>
        </div>
        <BaseButton
          :disabled="step === 'form' ? !ready : !validInput || !validFees"
          @click="advance"
        >
          {{ action }}<ArrowRight class="ml-1 shrink-0" :size="17" />
        </BaseButton>
      </div>
      <div v-else-if="step === 'done'" class="bill-next">
        <BaseButton variant="ghost" @click="leave('close')">{{ t('split.done') }}</BaseButton>
        <BaseButton @click="track">{{ t('bill.track') }}</BaseButton>
      </div>
      <div v-else class="bill-next">
        <BaseButton variant="ghost" :disabled="store.loading" @click="back">{{
          t('nav.back')
        }}</BaseButton>
        <BaseButton
          :loading="store.loading"
          :disabled="!pocket || !validFees || !validInput"
          @click="submit"
          >{{ t('bill.save') }}</BaseButton
        >
      </div>
    </template>
  </BottomSheet>
  <SplitBillChoiceSheet
    :is-open="choosing"
    :mode="mode"
    :allow-items="!prior"
    @choose="setMode"
    @close="choosing = false"
  />
  <BottomSheet
    :is-open="!!pending"
    :title="t('bill.abandon')"
    :overlay-z-index="220"
    @close="pending = undefined"
  >
    <p class="mb-4 text-sm">{{ t('bill.abandonHint') }}</p>
    <div class="grid grid-cols-2 gap-2">
      <BaseButton variant="secondary" @click="pending = undefined">{{ t('bill.back') }}</BaseButton>
      <BaseButton variant="danger" @click="pending && leave(pending, true)">{{
        t('bill.leave')
      }}</BaseButton>
    </div>
  </BottomSheet>
  <BottomSheet
    :is-open="limitInfo"
    :title="t('split.basicLimitTitle')"
    :overlay-z-index="220"
    @close="limitInfo = false"
  >
    <div class="space-y-3 text-sm">
      <p>{{ t('split.basicLimitDesc') }}</p>
      <p>{{ t('split.basicLimitStatus', usage) }}</p>
      <p v-if="!usage.canUse">{{ t('split.basicLimitWait', { days: usage.daysRemaining }) }}</p>
      <BaseButton class="w-full" @click="limitInfo = false">{{ t('split.done') }}</BaseButton>
    </div>
  </BottomSheet>
</template>

<style scoped>
@media (max-height: 760px) and (max-width: 420px) {
  .split-body > :not([hidden]) ~ :not([hidden]) {
    margin-top: 10px;
  }
  .split-person {
    padding-block: 5px;
  }
}
.split-body {
  container-type: inline-size;
  overflow-wrap: anywhere;
  color: var(--ink);
}
.limit,
.round,
.text-action,
.scan,
.recent button,
.shared {
  min-height: 44px;
  min-width: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 22px;
  font-weight: 650;
  font-size: 13px;
  color: var(--coffee);
}
.round {
  flex: none;
  background: var(--subtle);
  color: var(--muted);
}
.limit {
  padding: 0 10px;
  background: var(--subtle);
}
.receipt-shortcuts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  padding: 4px 8px 4px 14px;
  background: var(--subtle);
  border-radius: 18px;
  font-size: 13px;
  font-weight: 600;
}
.receipt-shortcuts > span {
  margin-right: auto;
}
.scan,
.history {
  padding-inline: 9px;
}
.scan:hover,
.history:hover {
  background: var(--paper);
}
.choose-method {
  width: 100%;
  display: flex;
  gap: 9px;
  align-items: center;
  min-height: 44px;
  font-size: 14px;
  border-radius: 12px;
  padding-inline: 2px;
}
.choose-method:focus-visible,
.choose-method:hover {
  background: #fff4;
}
.big-money :deep(.field) {
  padding: 0;
  background: none;
  border: 0;
  color: #492c1d;
  gap: 4px;
  margin: 0;
}
.big-money :deep(.field input:not([type='checkbox'])) {
  font:
    760 clamp(22px, 8.2cqw, 35px) 'Plus Jakarta Sans Variable',
    sans-serif !important;
  letter-spacing: -0.045em;
  min-width: 0;
  color: #302016;
}
.big-money :deep(.field input::placeholder) {
  color: #432c1d;
}
.big-money :deep(.field button) {
  background: #fff8;
  border-radius: 50%;
}
.big-money :deep(.field > span) {
  font-size: 19px;
}
.big-money.compact :deep(.field input:not([type='checkbox'])) {
  font-size: clamp(16px, 5.5cqw, 24px) !important;
}
.split-body :deep(.field:has(input:focus-visible)),
.qty-step:focus-within {
  outline: 2px solid var(--coffee);
  outline-offset: 1px;
}
.split-body :deep(.big-money .field:has(input:focus-visible)) {
  outline-color: #624936;
}
.split-body :deep(.field input:focus-visible),
.qty-step input:focus-visible {
  outline: 0 !important;
  box-shadow: none;
}
.split-body :deep(.big-money .field) {
  border-radius: 12px;
}
.profile {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 14px;
  min-height: 44px;
}
.profile input {
  width: 0;
  flex: 1;
  font-size: 16px;
  min-height: 44px;
  color: var(--ink);
  border: 0;
  min-width: 0;
  padding: 0 10px;
  background: var(--subtle);
  border-radius: 12px;
}
.profile + .profile {
  margin-top: 10px;
}
.profile .round {
  background: transparent;
  margin-right: -8px;
}
.profile .large {
  font-size: 12px;
  letter-spacing: -0.025em;
}
.profile:has(input:focus) .share {
  display: none;
}
.recent {
  display: flex;
  gap: 6px;
  overflow: auto;
  scrollbar-width: none;
  padding: 4px;
}
.recent button {
  flex: none;
  max-width: 75%;
  padding: 0 12px;
  background: var(--subtle);
}
.share {
  max-width: 45%;
  overflow-wrap: anywhere;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.split-person {
  padding: 9px 0;
  border-bottom: 1px solid var(--line);
}
.split-person:last-of-type {
  border: none;
  padding-bottom: 0;
}
.custom-amount {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-top: 6px;
}
.custom-amount .cash-input {
  flex: 1;
}
.custom-amount :deep(label) {
  position: absolute;
  clip-path: inset(50%);
  height: 1px;
  width: 1px;
}
.custom-amount :deep(.field) {
  margin: 0;
}
.order-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 48px;
  padding: 10px 14px;
  background: var(--subtle);
  border-radius: 16px;
  font-size: 14px;
  margin-top: 8px;
}
.line {
  background: var(--subtle);
  border-radius: 20px;
  padding: 12px;
  display: grid;
  gap: 10px;
  margin-top: 10px;
}
.line-name,
.line :deep(.field) {
  background: var(--paper);
  border: 1px solid var(--line);
}
.line-name {
  width: 0;
  flex: 1;
  min-width: 0;
  min-height: 48px;
  border-radius: 16px;
  padding: 8px 12px;
}
.qty-step {
  display: flex;
  align-items: center;
  background: var(--paper);
  border-radius: 18px;
}
.qty-step input {
  border: none;
  border-radius: 14px;
  padding: 0;
  width: 49px;
  min-height: 44px;
  text-align: center;
  background: transparent;
  appearance: textfield;
  font-weight: 600;
}
.qty-step input::-webkit-inner-spin-button {
  appearance: none;
}
.qty-step button {
  min-height: 44px;
  min-width: 44px;
  font-size: 20px;
  color: var(--coffee);
}
.qty-step button:disabled {
  opacity: 0.4;
}
.shared {
  background: var(--paper);
  padding-inline: 12px;
  justify-self: start;
}
.shared[aria-pressed='true'] {
  background: var(--ink);
  color: var(--paper);
}
.bill-next {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: space-between;
}
.bill-next button {
  min-height: 48px;
  padding-inline: 12px;
}
.bill-next .round {
  padding: 0;
}
.bill-next button:last-child {
  flex: 1 0 45%;
  max-width: 66%;
}
@container (max-width:315px) {
  .profile {
    gap: 5px;
  }
  .profile .bill-avatar {
    width: 30px;
    height: 30px;
  }
  .scan {
    padding-inline: 6px;
  }
  .profile .share {
    font-size: 13px;
    max-width: 36%;
  }
  .big-money :deep(.field input:not([type='checkbox'])) {
    font-size: 19px !important;
  }
  .big-money.compact :deep(.field input:not([type='checkbox'])) {
    font-size: 16px !important;
  }
}
</style>
