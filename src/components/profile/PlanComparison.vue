<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Crown, Infinity as InfinityIcon } from '@lucide/vue'
import { useTokenStore } from '@/stores/token'
import { MAX_GOALS_BASIC, MAX_POCKETS_BASIC } from '@/composables/usePocketLimits'

const { t } = useI18n()
const token = useTokenStore()
const daily = (count: number) => t('member.perDay', { count })
const limits = computed(
  () =>
    [
      ['member.manual', daily(token.MAX_MANUAL_FORM_BASIC)],
      ['transaction.scanReceipt', daily(token.MAX_BASIC_USAGE)],
      ['transaction.textInput', daily(token.MAX_BASIC_USAGE)],
      ['member.messages', daily(token.MAX_BASIC_USAGE)],
      [
        'split.quickAction',
        t('member.perDays', {
          count: token.SPLIT_BILL_LIMIT_BASIC,
          days: token.SPLIT_BILL_COOLDOWN_DAYS,
        }),
      ],
      ['nav.pockets', MAX_POCKETS_BASIC],
      ['nav.goals', MAX_GOALS_BASIC],
    ] as const,
)
</script>

<template>
  <table class="plan-comparison">
    <caption class="sr-only">
      {{
        t('member.compare')
      }}
    </caption>
    <thead>
      <tr>
        <th scope="col">{{ t('member.features') }}</th>
        <th scope="col">Basic</th>
        <th scope="col" class="premium"><Crown :size="15" aria-hidden="true" />Premium</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="([feature, limit], index) in limits" :key="feature">
        <th scope="row">{{ t(feature) }}</th>
        <td>{{ limit }}</td>
        <td v-if="index === 0" class="premium" :rowspan="limits.length">
          <InfinityIcon :size="34" :stroke-width="1.7" aria-hidden="true" />
          {{ t('member.unlimited') }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.plan-comparison {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 13px;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}
th,
td {
  text-align: center;
  padding: 5px 3px;
  vertical-align: middle;
}
th:first-child {
  text-align: left;
  padding-left: 0;
}
thead th {
  padding-block: 9px;
  font-weight: 700;
}
tbody th {
  font-weight: 500;
}
tbody td:not(.premium) {
  color: var(--muted);
}
tbody :is(th, td):not(.premium) {
  border-top: 1px solid var(--line);
}
.premium {
  width: 30%;
  color: var(--coffee);
  background: var(--wash);
  font-weight: 700;
  transition:
    background-color 0.2s,
    color 0.2s;
}
th.premium {
  border-radius: 14px 14px 0 0;
}
th.premium svg {
  display: inline;
  margin-right: 4px;
  vertical-align: -2px;
}
td.premium {
  border-radius: 0 0 14px 14px;
}
td.premium svg {
  margin: 0 auto 3px;
}
@media (max-width: 360px) {
  .plan-comparison {
    font-size: 12px;
  }
  th.premium svg {
    display: none;
  }
}
</style>
