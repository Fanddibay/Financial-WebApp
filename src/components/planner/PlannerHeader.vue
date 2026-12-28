<script setup lang="ts">
import { Eye, EyeOff, Plus } from '@lucide/vue'
import PageHeader from '@/components/layout/PageHeader.vue'
import { usePlanner } from '@/composables/usePlanner'
import './planner.css'
defineProps<{ title: string; action: string }>()
defineEmits<{ add: [] }>()
const { t, profile, visible, planner } = usePlanner()
</script>
<template>
  <PageHeader :title="title" show-back>
    <template #right>
      <button
        class="plan-icon"
        :aria-label="t(visible ? 'home.hideBalance' : 'home.showBalance')"
        type="button"
        @click="profile.updateProfile({ showBalance: !visible })"
      >
        <component :is="visible ? Eye : EyeOff" :size="20" />
      </button>
      <button
        class="plan-icon plan-add"
        type="button"
        :disabled="planner.unreadable"
        :aria-label="action"
        @click="$emit('add')"
      >
        <Plus :size="21" />
      </button>
    </template>
  </PageHeader>
  <p v-if="planner.unreadable" role="alert" class="plan-danger">{{ t('plan.unreadable') }}</p>
</template>
