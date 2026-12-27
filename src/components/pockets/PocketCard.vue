<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { Pocket } from '@/types/pocket'
import { formatIDR } from '@/utils/currency'
import { DEFAULT_POCKET_COLOR, isDarkColor } from '@/utils/pocketColors'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

interface Props {
  pocket: Pocket
  balance: number
  hideBalance?: boolean
  /** When true, pocket is read-only (Basic >2); shows lock, reduced opacity, tap opens disabled modal. */
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { hideBalance: false, disabled: false })
const emit = defineEmits<{ 'disabled-click': [] }>()
const router = useRouter()
const { t } = useI18n()

const darkBg = computed(() => props.pocket.color && isDarkColor(props.pocket.color))
/** Punya warna custom: teks mengikuti contrast pocket, bukan theme app. */
const hasCustomColor = computed(() => !!props.pocket.color && !props.disabled)

const typeLabel = computed(() => {
  const type = props.pocket.type
  const key = type === 'main' ? 'typeMain' : type === 'spending' ? 'typeSpending' : type === 'saving' ? 'typeSaving' : 'typeInvestment'
  return t(`pocket.${key}`)
})

const baseClasses = computed(() => {
  const color = props.pocket.color
  const classes = 'flex flex-col items-stretch gap-5 rounded-[20px] border p-3 sm:p-5 transition '
  if (props.disabled) {
    return classes + 'cursor-not-allowed opacity-60 border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/30'
  }
  return classes + (color ? 'hover:shadow-md hover:border-black/20' : 'border-slate-200 bg-white hover:border-brand/40 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-brand/40')
})

const cardStyle = computed(() => {
  if (props.disabled || !props.pocket.color) return undefined
  const color = props.pocket.color === DEFAULT_POCKET_COLOR ? '#efddcb' : props.pocket.color
  return { backgroundColor: color, borderColor: color }
})

function handleClick() {
  if (props.disabled) {
    emit('disabled-click')
    return
  }
  router.push(`/pockets/${props.pocket.id}`)
}
</script>

<template>
  <button
    type="button"
    class="wallet-tile engraved w-full min-w-0 text-left [overflow-wrap:anywhere]"
    :class="baseClasses"
    :style="cardStyle"
    :aria-disabled="disabled"
    @click="handleClick"
  >
    <!-- Top row: icon (left), kategori pocket (right) -->
    <div class="flex items-start justify-between gap-2">
      <div
        class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl"
        :class="pocket.color && !disabled ? (darkBg ? 'bg-white/20' : 'bg-white/80 shadow-sm') : 'bg-slate-100 dark:bg-slate-700'"
      >
        {{ pocket.icon }}
        <span
          v-if="disabled"
          class="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-600 text-white dark:bg-slate-500"
        >
          <font-awesome-icon :icon="['fas', 'lock']" class="h-2.5 w-2.5" />
        </span>
      </div>
      <span
        class="min-w-0 truncate text-xs font-medium"
        :class="hasCustomColor ? (darkBg ? 'text-white/90' : 'text-slate-800') : 'text-slate-600 dark:text-slate-400'"
      >
        {{ typeLabel }}
      </span>
    </div>
    <!-- Nama pocket + saldo -->
    <div class="min-w-0 space-y-0.5">
      <p
        class="line-clamp-2 text-base font-bold leading-snug"
        :class="hasCustomColor ? (darkBg ? 'text-white' : 'text-slate-900') : 'text-slate-900 dark:text-slate-100'"
      >
        {{ pocket.type === 'main' && pocket.name === 'Main Pocket' ? t('pocket.mainPocket') : pocket.name }}
      </p>
      <p
        class="text-sm"
        :class="hasCustomColor ? (darkBg ? 'text-white/90' : 'text-slate-700') : 'text-slate-600 dark:text-slate-400'"
      >
        {{ hideBalance ? '••••••••' : formatIDR(balance) }}
      </p>
    </div>
  </button>
</template>
