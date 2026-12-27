<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ChevronLeft, Download, Eye, EyeOff, ChartNoAxesColumn } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useProfileStore } from '@/stores/profile'
const props = defineProps<{ report?: boolean; count: number; busy?: boolean }>()
defineEmits<{ download: [] }>()
const { t } = useI18n()
const profile = useProfileStore()
const router = useRouter()
const returnToReport = !props.report && router.options.history.state.back === '/dashboard'
</script>
<template>
  <header class="ledger-head">
    <h1>{{ t(report ? 'dashboard.title' : 'nav.transactions') }}</h1>
    <button
      type="button"
      v-if="returnToReport"
      class="to-report"
      :aria-label="t('book.backReport')"
      @click="router.back()"
    >
      <ChevronLeft :size="18" /><span>{{ t('dashboard.title') }}</span>
    </button>
    <RouterLink
      v-else-if="!report"
      class="to-report"
      to="/dashboard"
      :aria-label="t('dashboard.title')"
    >
      <ChartNoAxesColumn :size="18" /><span>{{ t('dashboard.title') }}</span>
    </RouterLink>
    <button
      type="button"
      class="toggle-amounts"
      :aria-label="t(profile.profile.showBalance ? 'home.hideBalance' : 'home.showBalance')"
      @click="profile.updateProfile({ showBalance: !profile.profile.showBalance })"
    >
      <component :is="profile.profile.showBalance ? Eye : EyeOff" :size="19" />
    </button>
    <button
      type="button"
      :disabled="!props.count || busy"
      :aria-label="report ? t('book.downloadReport') : t('transactions.exportFile')"
      :title="report ? t('book.downloadReport') : t('transactions.exportFile')"
      @click="$emit('download')"
    >
      <Download :size="18" /><span class="download-label">{{ t('dashboard.export') }}</span>
    </button>
  </header>
</template>
<style scoped>
.ledger-head {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 18px;
}
h1 {
  margin-right: auto;
  font-size: clamp(23px, 6vw, 32px);
  font-weight: 760;
  line-height: 1.2;
  letter-spacing: -0.048em;
}
.ledger-head :is(a, button) {
  border-radius: 24px;
  border: 1px solid var(--line);
  background: var(--paper);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  font-size: 13px;
  font-weight: 650;
  gap: 6px;
}
.ledger-head .to-report {
  padding-inline: 13px;
  color: var(--coffee);
  background: color-mix(in srgb, var(--latte) 25%, var(--paper));
  border-color: transparent;
}
.ledger-head button:disabled {
  opacity: 0.45;
}
@media (max-width: 560px) {
  .download-label {
    display: none;
  }
}
@media (min-width: 561px) {
  .ledger-head button:last-child {
    padding-inline: 16px;
  }
}
@media (max-width: 359px) {
  .ledger-head {
    gap: 5px;
  }
  .ledger-head .to-report {
    padding-inline: 8px;
    font-size: 12px;
    gap: 3px;
  }
}
@media (max-width: 309px) {
  .to-report span {
    display: none;
  }
}
</style>
