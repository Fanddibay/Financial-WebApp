<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ShieldCheck } from '@lucide/vue'
const { t } = useI18n()
defineProps<{ image?: string | null; progress?: number; loading?: boolean }>()
</script>

<template>
  <div class="scan-guide">
    <div class="lens engraved" :class="{ scanning: progress != null }" aria-hidden="true">
      <div class="frame-marks">
        <img v-if="image" :src="image" alt="" />
        <svg
          v-else
          viewBox="0 0 192 134"
          fill="none"
          stroke="#483121"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <ellipse cx="93" cy="122" rx="58" ry="6" fill="#694326" opacity=".15" stroke="none" />
          <g transform="rotate(9 112 61)">
            <path d="M77 9h67v98l-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5-11-5Z" fill="#a5bcae" />
            <path d="M85 25h49M85 35h49M85 45h34M85 77h49M85 88h49" stroke="#556f61" />
          </g>
          <g transform="rotate(-9 91 68)">
            <path d="M50 12h78v103l-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5-8-5Z" fill="#fffbf4" />
            <path
              d="M61 24h15v5a7.5 7.5 0 0 1-15 0zm15 1h2a3 3 0 0 1 0 6h-2M61 37h17"
              fill="#e4ba91"
            />
            <path d="M87 26h29m-29 6h19" stroke-width="3" />
            <path d="M60 44h57m-57 35h57" stroke-dasharray="3 3" />
            <path d="M60 53h27m-27 8h19m-19 9h25m19-17h13m-13 8h13m-13 9h13" />
            <path d="M61 89h22m12 0h21" stroke-width="3" />
            <path d="M61 99h54" stroke-dasharray="1 3 2 4" stroke-width="5" />
          </g>
          <path d="M26 40v14m-7-7h14m124-10v7m-4-3h8m-128 55v6m-3-3h6" />
          <circle cx="140" cy="92" r="18" fill="#443022" />
          <path d="m132 92 5 5 11-11" stroke="#fff5eb" stroke-width="3.5" />
        </svg>
        <i />
      </div>
    </div>
    <div v-if="progress != null" class="space-y-2">
      <div class="flex justify-between gap-2 text-sm font-semibold">
        <span role="status">{{ t(loading ? 'access.preparing' : 'access.reading') }}</span>
        <span>{{ progress }}%</span>
      </div>
      <progress class="w-full" max="100" :value="progress" :aria-label="t('access.reading')" />
    </div>
    <div v-else class="space-y-2 text-center">
      <p class="font-semibold">{{ t('access.receiptTips') }}</p>
      <p class="flex items-center justify-center gap-1.5 text-[13px] text-[var(--muted)]">
        <ShieldCheck :size="16" />{{ t('access.privacy') }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.scan-guide {
  display: grid;
  gap: 17px;
  color: var(--ink);
  line-height: 1.5;
  text-wrap: balance;
}
.lens {
  background: var(--latte);
  position: relative;
  height: clamp(150px, 26dvh, 235px);
  display: grid;
  place-items: center;
  border-radius: 23px;
}
.lens::before {
  opacity: 0.25;
  mask-image: none;
}
.frame-marks {
  position: absolute;
  inset: 10% 12%;
  display: grid;
  place-items: center;
  --edge: linear-gradient(#734a30, #734a30);
  background:
    var(--edge) left top,
    var(--edge) left bottom,
    var(--edge) right top,
    var(--edge) right bottom,
    var(--edge) left top,
    var(--edge) left bottom,
    var(--edge) right top,
    var(--edge) right bottom;
  background-size:
    20px 2px,
    20px 2px,
    20px 2px,
    20px 2px,
    2px 20px,
    2px 20px,
    2px 20px,
    2px 20px;
  background-repeat: no-repeat;
}
.frame-marks svg,
.frame-marks img {
  position: absolute;
  width: 94%;
  height: 100%;
  object-fit: contain;
}
.frame-marks i {
  position: absolute;
  width: 98%;
  height: 2px;
  background: #803c22;
  top: 5%;
  opacity: 0;
  box-shadow: 0 2px 8px #7b5431;
  animation: sweep 1.2s var(--ease-out) 0.24s;
}
.scanning i {
  animation: sweep 1.4s ease-in-out infinite alternate;
}
progress {
  accent-color: var(--coffee);
  height: 9px;
  border-radius: 10px;
  overflow: hidden;
}
progress::-webkit-progress-bar {
  background: var(--subtle);
}
progress::-webkit-progress-value {
  background: var(--coffee);
  transition: width 0.16s;
}
@keyframes sweep {
  0%,
  100% {
    opacity: 0;
  }
  25%,
  70% {
    opacity: 0.85;
  }
  100% {
    top: 94%;
  }
}
@media (max-height: 480px) {
  .lens {
    height: 104px;
  }
  .scan-guide {
    gap: 8px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .frame-marks i {
    display: none;
  }
}
</style>
