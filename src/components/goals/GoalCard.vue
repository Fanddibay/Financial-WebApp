<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { Goal } from '@/types/goal'
import WalletRow from '@/components/pockets/WalletRow.vue'

interface Props {
  goal: Goal
  currentBalance: number
  hideBalance?: boolean
  /** When true, goal is locked (Basic >1); shows lock, reduced opacity, tap opens disabled modal. */
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { hideBalance: false, disabled: false })
const emit = defineEmits<{ 'disabled-click': [] }>()
const router = useRouter()

const progressPercent = computed(() => {
  if (props.goal.targetAmount === 0) return 0
  return Math.max(
    0,
    Math.min(100, Math.round((props.currentBalance / props.goal.targetAmount) * 100)),
  )
})

function handleClick() {
  if (props.disabled) {
    emit('disabled-click')
    return
  }
  router.push(`/goals/${props.goal.id}`)
}
</script>

<template>
  <WalletRow
    :name="goal.name"
    :icon="goal.icon"
    :color="goal.color"
    :amount="currentBalance"
    :target="goal.targetAmount"
    :progress="progressPercent"
    :masked="hideBalance"
    :locked="disabled"
    @click="handleClick"
  />
</template>
