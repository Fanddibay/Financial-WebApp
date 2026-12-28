<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BottomSheet from './BottomSheet.vue'
import BaseButton from './BaseButton.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()

interface Props {
  isOpen: boolean
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning' | 'info'
  icon?: string[]
}

withDefaults(defineProps<Props>(), {
  variant: 'danger',
  icon: () => ['fas', 'exclamation-triangle'],
})

const emit = defineEmits<{
  confirm: []
  cancel: []
  close: []
}>()

function handleConfirm() {
  emit('confirm')
  emit('close')
}

function handleCancel() {
  emit('cancel')
  emit('close')
}
</script>

<template>
  <BottomSheet
    :is-open="isOpen"
    :title="title || t('common.confirm')"
    max-height="85"
    @close="handleCancel"
  >
    <div class="notice" :data-kind="variant">
      <span aria-hidden="true"><FontAwesomeIcon :icon="icon" /></span>
      <p>{{ message }}</p>
    </div>
    <template #footer>
      <div class="flex gap-3">
        <BaseButton variant="secondary" class="flex-1" @click="handleCancel">
          {{ cancelText || t('common.cancel') }}
        </BaseButton>
        <BaseButton
          :variant="variant === 'danger' ? 'danger' : 'primary'"
          class="flex-1"
          @click="handleConfirm"
        >
          {{ confirmText || t('common.confirm') }}
        </BaseButton>
      </div>
    </template>
  </BottomSheet>
</template>
