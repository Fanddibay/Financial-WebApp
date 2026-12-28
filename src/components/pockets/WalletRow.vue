<script setup lang="ts">
import { ChevronRight, LockKeyhole } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { DEFAULT_POCKET_COLOR } from '@/utils/pocketColors'
import { formatIDR } from '@/utils/currency'
defineProps<{
  name: string
  icon: string
  color?: string
  label?: string
  amount: number
  target?: number
  masked: boolean
  locked?: boolean
  progress?: number
}>()
const { t } = useI18n()
</script>
<template>
  <button type="button" class="wallet-tile" :aria-haspopup="locked ? 'dialog' : undefined">
    <span
      class="mini-wallet"
      :class="{ jar: target !== undefined }"
      :style="{ '--tint': color && color !== DEFAULT_POCKET_COLOR ? color : '#e8bd95' }"
      aria-hidden="true"
      ><span>{{ icon }}</span></span
    >
    <span class="row-info" :class="{ long: !masked && Math.abs(amount) >= 1000000000 }">
      <span class="row-name">{{ name }}</span>
      <span class="row-amount" :class="{ negative: !masked && amount < 0 }">{{
        masked ? 'Rp ••••••' : formatIDR(amount)
      }}</span>
      <span class="row-sub">{{
        label || (masked ? '' : t('funds.of', { target: formatIDR(target ?? 0) }))
      }}</span>
      <span v-if="progress !== undefined && !masked" class="percent">{{ progress }}%</span>
      <span v-if="progress !== undefined && !masked" class="meter"
        ><i :style="{ width: progress + '%' }"
      /></span>
    </span>
    <LockKeyhole v-if="locked" :size="18" :aria-label="t('funds.locked')" role="img" /><ChevronRight
      v-else
      :size="18"
      aria-hidden="true"
    />
  </button>
</template>
<style scoped>
.wallet-tile {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 14px;
  text-align: left;
  padding: 18px 0;
  color: var(--muted);
  min-width: 0;
  container-type: inline-size;
}
.wallet-tile + .wallet-tile {
  border-top: 1px solid var(--line);
}
.mini-wallet {
  height: 44px;
  width: 50px;
  flex-shrink: 0;
  background: var(--tint);
  border-radius: 9px 11px 12px 12px;
  position: relative;
  display: grid;
  place-items: center;
  box-shadow:
    inset 0 0 0 1px #30190924,
    0 2px 2px #5233150d;
  isolation: isolate;
  margin-top: 4px;
}
.mini-wallet:before {
  content: '';
  position: absolute;
  inset: -5px 5px 9px 0;
  background: color-mix(in srgb, var(--tint) 73%, #2c1910);
  transform: skewY(-8deg);
  border-radius: 9px;
  z-index: -2;
}
.mini-wallet:after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  z-index: -1;
  background: linear-gradient(135deg, #ffffff36, transparent), var(--tint);
  box-shadow: inset 0 0 0 1px #30190924;
}
.mini-wallet span {
  font-size: 22px;
  line-height: 1.3;
  filter: drop-shadow(0 2px 2px #341c111a);
}
.jar {
  border-radius: 13px 13px 16px 16px;
}
.jar:before {
  inset: -6px 8px 15px;
  transform: none;
}
.row-info {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.row-name,
.row-amount {
  color: var(--ink);
  font-weight: 680;
  line-height: 1.3;
  letter-spacing: -0.03em;
  font-size: 15px;
}
.row-name {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.row-amount {
  font-variant-numeric: tabular-nums;
  text-align: right;
  max-width: 100%;
}
.negative {
  color: #a03925;
}
.dark .negative {
  color: #ffae97;
}
.row-sub,
.percent {
  font-size: 12px;
  line-height: 1.4;
}
.percent {
  text-align: right;
  font-weight: 600;
}
.meter {
  grid-column: 1/-1;
  background: var(--line);
  height: 6px;
  margin-top: 4px;
  border-radius: 9px;
  overflow: hidden;
}
.meter i {
  display: block;
  background: var(--coffee);
  height: 100%;
  border-radius: inherit;
  transition: width 0.3s var(--ease-out);
}
.row-info.long {
  grid-template-columns: minmax(0, 1fr);
}
.long .row-amount,
.long .percent {
  text-align: left;
}
@container (max-width:305px) {
  .row-info {
    grid-template-columns: minmax(0, 1fr);
  }
  .row-amount {
    text-align: left;
  }
  .row-sub,
  .percent {
    grid-column: 1;
  }
  .percent {
    text-align: left;
  }
}
@media (max-width: 360px) {
  .wallet-tile {
    gap: 10px;
  }
  .mini-wallet {
    width: 44px;
    height: 40px;
  }
}
@media (hover: hover) {
  .wallet-tile:hover .row-name {
    color: var(--coffee);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}
</style>
