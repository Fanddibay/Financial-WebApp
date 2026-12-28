<script setup lang="ts">
import { Trash2 } from '@lucide/vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { usePlanner } from '@/composables/usePlanner'
defineProps<{ edit: boolean; disabled: boolean }>()
defineEmits<{ remove: []; cancel: []; save: [] }>()
const { t, planner } = usePlanner()
</script>
<template>
  <div class="plan-buttons">
    <button
      v-if="edit"
      type="button"
      class="discard"
      :aria-label="t('common.delete')"
      :disabled="planner.busy"
      @click="$emit('remove')"
    >
      <Trash2 :size="19" />
    </button>
    <BaseButton v-else variant="secondary" :disabled="planner.busy" @click="$emit('cancel')">{{
      t('common.cancel')
    }}</BaseButton>
    <BaseButton
      :disabled="disabled || planner.unreadable"
      :loading="planner.busy"
      @click="$emit('save')"
      >{{ t('common.save') }}</BaseButton
    >
  </div>
</template>
