<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronRight, Crown, LockKeyhole } from '@lucide/vue'
import PlanComparison from './PlanComparison.vue'
import ThemePicker from './ThemePicker.vue'
import { themeAttrs, useMembershipStore, type Palette } from '@/stores/membership'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { useProfileStore } from '@/stores/profile'
import { companionAvatar, companions } from '@/data/premiumAvatars'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
const member = useMembershipStore()
const profile = useProfileStore()
const payment = usePaymentModalStore()
const { t } = useI18n()
const selected = ref<Palette>('onyx')
const preview = computed(() => themeAttrs(selected.value))
watch(
  () => [member.open, member.theme],
  () => {
    selected.value = member.theme ?? 'onyx'
  },
)
function proceed() {
  if (!member.edition) {
    member.open = false
    payment.openPaymentModal()
    return
  }
  if (member.theme === selected.value || member.apply(selected.value)) member.open = false
}
function portraits() {
  member.open = false
  member.browseExtras = true
  member.picker = true
}
function revealComparison(event: Event) {
  const details = event.currentTarget as HTMLDetailsElement
  if (details.open) details.scrollIntoView({ block: 'nearest' })
}
</script>
<template>
  <BottomSheet
    :is-open="member.open"
    title="Fanplanner Premium"
    max-height="90"
    @close="member.open = false"
  >
    <div class="membership" :class="{ offer: !member.edition }" v-bind="preview">
      <div class="pass-card">
        <div :key="preview['data-edition']" class="summit-art" aria-hidden="true"></div>
        <div class="pass-stamp">
          <Crown :size="17" aria-hidden="true" />Premium
          <span v-if="!member.edition">· {{ t('member.' + preview['data-edition']) }}</span>
        </div>
        <strong>{{ member.edition ? profile.profile.name : t('member.headline') }}</strong>
        <p v-if="member.edition"><Check :size="16" />{{ t('member.active') }}</p>
      </div>
      <PlanComparison v-if="!member.edition" />
      <ThemePicker v-model="selected" />
      <p class="theme-hint">{{ t(member.edition ? 'member.themeHint' : 'member.colors') }}</p>
      <button type="button" class="collection-link" @click="portraits">
        <span class="fan" aria-hidden="true">
          <img
            v-for="(id, i) in ['lion', 'axolotl', 'luna'] as const"
            :key="id"
            alt=""
            :src="companionAvatar(id, i)"
          />
        </span>
        <span class="grow text-left">{{
          t('member.avatarCount', { count: companions.length })
        }}</span>
        <component :is="member.edition ? ChevronRight : LockKeyhole" :size="17" />
      </button>
      <details v-if="member.edition" @toggle="revealComparison">
        <summary>{{ t('member.compare') }}</summary>
        <PlanComparison />
      </details>
    </div>
    <template #footer>
      <BaseButton class="w-full" @click="proceed">
        <Crown v-if="!member.edition" :size="18" />
        {{
          t(
            !member.edition
              ? 'license.upgradeToPremium'
              : selected === member.theme
                ? 'common.close'
                : 'member.apply',
          )
        }}
      </BaseButton>
    </template>
  </BottomSheet>
</template>
<style scoped>
.membership {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.pass-card {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  min-height: 158px;
  border-radius: 22px;
  padding: 21px;
  color: #fffaf3;
  background: var(--night);
  box-shadow:
    inset 0 0 0 1px #f2c77350,
    0 6px 15px #2d1a0917;
}
.pass-card strong {
  font:
    700 22px/1.3 'Plus Jakarta Sans Variable',
    sans-serif;
  letter-spacing: -0.04em;
  margin: 21px 0 5px;
  max-width: 65%;
  overflow-wrap: anywhere;
}
.offer {
  gap: 12px;
}
.offer .pass-card {
  min-height: 90px;
  padding: 15px 18px;
}
.offer .pass-card strong {
  max-width: 90%;
  margin: 10px 0 0;
  text-wrap: balance;
}
.offer .summit-art {
  width: min(43%, 156px);
  mask-image: linear-gradient(to right, transparent, #000 85%);
}
.pass-stamp,
.pass-card p {
  display: flex;
  gap: 6px;
  align-items: center;
  color: var(--foil);
}
.pass-stamp {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  font-weight: 700;
}
.pass-card p {
  font-size: 13px;
}
.collection-link {
  display: flex;
  gap: 12px;
  align-items: center;
  font-size: 14px;
  font-weight: 650;
  border-top: 1px solid var(--line);
  padding-top: 11px;
  overflow-wrap: anywhere;
}
.fan {
  display: flex;
  padding-left: 10px;
}
.fan img {
  width: 39px;
  height: 39px;
  margin-left: -11px;
  border: 2px solid var(--paper);
  border-radius: 100%;
}
summary {
  padding-block: 12px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 650;
  border-top: 1px solid var(--line);
}
.theme-hint {
  margin-top: -6px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--muted);
}
</style>
