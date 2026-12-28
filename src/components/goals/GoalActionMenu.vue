<script setup lang="ts">
import type { Goal } from '@/types/goal'
import AccountActions from '@/components/ui/AccountActions.vue'

interface Props {
  isOpen: boolean
  goal: Goal | null
}

defineProps<Props>()

const emit = defineEmits<{
  close: []
  edit: []
  downloadJson: []
  delete: []
}>()
</script>

<template>
  <AccountActions
    kind="goal"
    :is-open="isOpen"
    :name="goal?.name"
    @edit="emit('edit')"
    @download-json="emit('downloadJson')"
    @delete="emit('delete')"
    @close="emit('close')"
  />
</template>
