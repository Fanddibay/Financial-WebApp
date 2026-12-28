<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { Pocket } from '@/types/pocket'
import WalletRow from '@/components/pockets/WalletRow.vue'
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

const typeLabel = computed(() => {
  const type = props.pocket.type
  const key =
    type === 'main'
      ? 'typeMain'
      : type === 'spending'
        ? 'typeSpending'
        : type === 'saving'
          ? 'typeSaving'
          : 'typeInvestment'
  return t(`pocket.${key}`)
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
  <WalletRow
    :name="
      pocket.type === 'main' && pocket.name === 'Main Pocket' ? t('pocket.mainPocket') : pocket.name
    "
    :icon="pocket.icon"
    :color="pocket.color"
    :label="typeLabel"
    :amount="balance"
    :locked="disabled"
    :masked="hideBalance"
    @click="handleClick"
  />
</template>
