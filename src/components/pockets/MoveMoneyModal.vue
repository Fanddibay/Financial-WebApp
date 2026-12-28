<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ChevronRight, Wallet, Target } from '@lucide/vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import CurrencyInput from '@/components/ui/CurrencyInput.vue'
import { usePocketLimits } from '@/composables/usePocketLimits'
import { usePocketStore } from '@/stores/pocket'
import { useGoalStore } from '@/stores/goal'
import { useTransactionStore } from '@/stores/transaction'
import { useToastStore } from '@/stores/toast'
import { useTokenStore } from '@/stores/token'
import { useProfileStore } from '@/stores/profile'
import { formatIDR } from '@/utils/currency'
const props = defineProps<{
  isOpen: boolean
  pocketId: string
  pocketName: string
  availableBalance: number
  allowSource?: boolean
  preferGoals?: boolean
}>()
const emit = defineEmits<{ close: []; create: [kind: 'pocket' | 'goal'] }>()
const { t } = useI18n()
const pocketStore = usePocketStore()
const goalStore = useGoalStore()
const txStore = useTransactionStore()
const token = useTokenStore()
const profile = useProfileStore()
const toast = useToastStore()
const { getActivePockets, getActiveGoals } = usePocketLimits()
const moving = ref(false)
const from = ref('')
const to = ref('')
const amount = ref(0)
const query = ref('')
const tab = ref<'pocket' | 'goal'>('pocket')
const masked = computed(() => !profile.profile.showBalance)
const pockets = computed(() =>
  getActivePockets(pocketStore.pockets, token.isLicenseActive).map((p) => ({
    id: p.id,
    icon: p.icon,
    name: p.type === 'main' && p.name === 'Main Pocket' ? t('pocket.mainPocket') : p.name,
    balance:
      !props.allowSource && p.id === props.pocketId
        ? props.availableBalance
        : (txStore.pocketBalances[p.id] ?? 0),
  })),
)
const goals = computed(() =>
  getActiveGoals(goalStore.goalsWithBalances, token.isLicenseActive).map((g) => ({
    id: g.id,
    icon: g.icon,
    name: g.name,
    balance: g.currentBalance,
    limit: g.targetAmount,
  })),
)
const source = computed(() => pockets.value.find((p) => p.id === from.value))
const available = computed(() => source.value?.balance ?? 0)
const others = computed(() => pockets.value.filter((p) => p.id !== from.value))
const choices = computed(() => (tab.value === 'pocket' ? others.value : goals.value))
const target = computed(() => choices.value.find((p) => p.id === to.value))
const filtered = computed(() =>
  choices.value.filter((p) => p.name.toLowerCase().includes(query.value.trim().toLowerCase())),
)
const selectedGoal = computed(() =>
  tab.value === 'goal' ? goals.value.find((g) => g.id === to.value) : undefined,
)
const excessive = computed(() => amount.value > available.value)
const valid = computed(
  () =>
    !!target.value &&
    !!source.value &&
    amount.value > 0 &&
    Number.isSafeInteger(amount.value) &&
    !excessive.value,
)
function progress(balance: number, limit: number) {
  return limit > 0 ? Math.min(100, Math.max(0, Math.round((balance / limit) * 100))) : 0
}
function money(n: number) {
  return masked.value ? 'Rp ••••••' : formatIDR(n)
}
function resetTarget() {
  to.value = ''
  query.value = ''
  amount.value = 0
}
watch(
  () => props.isOpen,
  (open) => {
    if (!open) return
    goalStore.fetchGoals()
    resetTarget()
    from.value = props.pocketId
    tab.value =
      (props.preferGoals || !others.value.length) && goals.value.length ? 'goal' : 'pocket'
  },
  { immediate: true },
)
function choose(id: string) {
  to.value = id
  amount.value = 0
}
function close() {
  if (!moving.value) emit('close')
}
async function confirmMove() {
  if (moving.value || !valid.value) return
  moving.value = true
  try {
    if (tab.value === 'pocket') await txStore.createTransfer(from.value, to.value, amount.value)
    else await txStore.createTransferToGoal(from.value, to.value, amount.value)
    toast.success(t(tab.value === 'pocket' ? 'pocket.moveMoneySuccess' : 'goal.allocationSuccess'))
    emit('close')
  } catch (error) {
    toast.error(error instanceof Error ? error.message : t('common.error'))
  } finally {
    moving.value = false
  }
}

function createDestination() {
  if (moving.value) return
  close()
  emit('create', tab.value)
}
</script>
<template>
  <BottomSheet :is-open="isOpen" :title="t('pocket.moveMoneyTitle')" max-height="90" @close="close">
    <div v-if="!target" class="move-panel space-y-4">
      <div class="transfer-card engraved">
        <label v-if="allowSource && pockets.length > 1">
          <span>{{ t('pocket.moveMoneyFrom') }}</span>
          <select v-model="from" @change="resetTarget">
            <option v-for="p in pockets" :value="p.id" :key="p.id" :disabled="p.balance <= 0">
              {{ p.icon }} {{ p.name }}
            </option>
          </select>
        </label>
        <p v-else>
          {{ t('pocket.moveMoneyFrom') }} <strong>{{ source?.name || pocketName }}</strong>
        </p>
        <p>
          {{ t('pocket.balance') }} <strong>{{ money(available) }}</strong>
        </p>
      </div>
      <h3 class="text-base font-bold">{{ t('funds.destination') }}</h3>
      <SegmentControl
        v-model="tab"
        @update:model-value="resetTarget"
        :label="t('funds.destination')"
        :options="[
          { value: 'pocket', label: t('goal.tabPocket') },
          { value: 'goal', label: t('goal.tabGoal') },
        ]"
      />
      <input
        v-if="choices.length > 4"
        class="w-full rounded-2xl"
        v-model="query"
        type="search"
        :aria-label="t('common.search')"
        :placeholder="t(tab === 'goal' ? 'goal.searchGoals' : 'pocket.searchPockets')"
      />
      <div>
        <button
          v-for="p in filtered"
          :key="p.id"
          type="button"
          class="destination"
          @click="choose(p.id)"
        >
          <span aria-hidden="true">{{ p.icon }}</span
          ><span
            ><strong>{{ p.name }}</strong
            ><small
              >{{ money(p.balance)
              }}<template v-if="'limit' in p && !masked">
                / {{ formatIDR(Number(p.limit)) }}</template
              ></small
            >
            <span v-if="'limit' in p && !masked" class="target-meter"
              ><i :style="{ width: progress(p.balance, Number(p.limit)) + '%' }"
            /></span> </span
          ><ChevronRight :size="18" />
        </button>
        <p
          v-if="!filtered.length"
          role="status"
          class="py-3 text-sm text-center text-[var(--muted)]"
        >
          {{
            t(query ? 'book.noResults' : tab === 'goal' ? 'goal.noGoalsYet' : 'funds.noDestination')
          }}
        </p>
        <BaseButton
          v-if="!choices.length"
          variant="secondary"
          class="w-full"
          @click="createDestination"
          >{{ t(tab === 'goal' ? 'goal.createGoal' : 'pocket.createPocket') }}</BaseButton
        >
      </div>
    </div>
    <div v-else class="move-panel space-y-4 reveal-section">
      <div class="transfer-card engraved">
        <p>
          <Wallet :size="18" />{{ t('mobile.from') }}<strong>{{ source?.name }}</strong>
        </p>
        <ArrowDown :size="16" class="my-2" />
        <p>
          <component :is="tab === 'goal' ? Target : Wallet" :size="18" />{{ t('mobile.to')
          }}<strong>{{ target.name }}</strong>
        </p>
      </div>
      <CurrencyInput
        v-model="amount"
        :label="t('transaction.amount')"
        :error="excessive ? t('pocket.moveMoneyExceedsBalance') : undefined"
      />
      <div class="touch-choice" v-if="!masked">
        <button
          v-for="percent in [25, 50, 75, 100]"
          :key="percent"
          :aria-pressed="amount > 0 && amount === Math.floor(available * (percent / 100))"
          type="button"
          :disabled="moving || Math.floor((available * percent) / 100) === 0"
          @click="amount = Math.floor(available * (percent / 100))"
        >
          {{ percent }}%
        </button>
      </div>
      <div class="after" aria-live="polite">
        <h3 class="font-bold mb-2">{{ t(valid ? 'funds.after' : 'funds.now') }}</h3>
        <p v-for="(p, i) in [source, target]" :key="i">
          {{ p?.name }}
          <strong>{{ money((p?.balance ?? 0) + (valid ? amount * (i ? 1 : -1) : 0)) }}</strong>
        </p>
        <template v-if="selectedGoal && !masked">
          <span class="target-meter"
            ><i
              :style="{
                width:
                  progress(selectedGoal.balance + (valid ? amount : 0), selectedGoal.limit) + '%',
              }"
          /></span>
          <small>{{ t('funds.of', { target: formatIDR(selectedGoal.limit) }) }}</small>
        </template>
      </div>
      <p v-if="tab === 'goal'" class="text-sm text-[var(--muted)]">
        {{ t('goal.allocationHelper') }}
      </p>
    </div>
    <template v-if="target" #footer>
      <div class="flex gap-2">
        <BaseButton variant="secondary" :disabled="moving" @click="to = ''">{{
          t('nav.back')
        }}</BaseButton>
        <BaseButton class="flex-1" :loading="moving" :disabled="!valid" @click="confirmMove">{{
          t('pocket.moveMoneyConfirm')
        }}</BaseButton>
      </div>
    </template>
  </BottomSheet>
</template>
<style scoped>
.move-panel {
  overflow-wrap: anywhere;
}
.transfer-card {
  padding: 16px;
  border-radius: 19px;
  background: var(--subtle);
  font-size: 14px;
}
.move-panel p,
.move-panel label {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.move-panel p strong,
.transfer-card select {
  margin-left: auto;
  text-align: right;
  max-width: 100%;
  color: var(--ink);
  font-weight: 680;
  font-variant-numeric: tabular-nums;
}
.transfer-card select {
  border: 1px solid var(--line);
  border-radius: 14px;
  min-height: 44px;
  font-size: 16px;
  background-color: var(--paper);
}
.transfer-card label + p,
.transfer-card p + p,
.after p + p {
  margin-top: 12px;
}
.after {
  padding: 16px 2px 4px;
  border-top: 1px dashed var(--line);
  font-size: 14px;
}
.after p,
.transfer-card p,
.transfer-card label {
  color: var(--muted);
}
.destination {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 0;
  text-align: left;
}
.destination + .destination {
  border-top: 1px solid var(--line);
}
.destination > span:first-child {
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  background: var(--subtle);
  border-radius: 16px;
  font-size: 22px;
}
.destination > span + span {
  flex: 1;
  min-width: 0;
}
.destination small {
  display: block;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  margin-top: 3px;
}
.target-meter {
  display: block;
  height: 5px;
  border-radius: 10px;
  background: var(--line);
  margin-block: 8px 3px;
}
.target-meter i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--coffee);
  transition: width 0.28s var(--ease-out);
}
.after small {
  display: block;
  text-align: right;
  color: var(--muted);
  font-size: 12px;
}
</style>
