<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from './BaseModal.vue'
import BaseButton from './BaseButton.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()

interface Props {
  isOpen: boolean
  title?: string
  message: string
  variant?: 'error' | 'warning' | 'info' | 'success'
  icon?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'error',
  icon: undefined,
})

// Default icons for each variant
const defaultIcons = {
  error: ['fas', 'exclamation-circle'],
  warning: ['fas', 'exclamation-triangle'],
  info: ['fas', 'circle-info'],
  success: ['fas', 'check-circle'],
} as const

// Computed property to get the icon to use (props.icon or default based on variant)
const iconToUse = computed(() => {
  if (props.icon) {
    return props.icon
  }
  return defaultIcons[props.variant]
})

const emit = defineEmits<{
  close: []
}>()

function handleClose() {
  emit('close')
}
</script>

<template>
  <BaseModal :is-open="isOpen" size="sm" :title="title || t('common.notice')" @close="handleClose">
    <div class="notice" :data-kind="variant">
      <span aria-hidden="true"><FontAwesomeIcon :icon="iconToUse" /></span>
      <p>{{ message }}</p>
    </div>
    <template #footer>
      <div class="flex justify-end">
        <BaseButton class="w-full" @click="handleClose"> OK </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>
