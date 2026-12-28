<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Pocket } from '@/types/pocket'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PocketFields from './PocketFields.vue'
import { DEFAULT_POCKET_COLOR } from '@/utils/pocketColors'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

interface Props {
  isOpen: boolean
  pocket: Pocket | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  close: []
  saved: [data: { name: string; icon: string; color: string }]
}>()

const name = ref('')
const icon = ref('💰')
const color = ref(DEFAULT_POCKET_COLOR)
const error = ref('')

watch(
  () => [props.isOpen, props.pocket] as const,
  ([open, p]) => {
    if (open && p) {
      name.value = p.name
      icon.value = p.icon || '💰'
      color.value = p.color || DEFAULT_POCKET_COLOR
      error.value = ''
    }
  },
  { immediate: true },
)

function submit() {
  const trimmed = name.value.trim()
  if (!trimmed) {
    error.value = t('pocket.pocketNameRequired')
    return
  }
  error.value = ''
  emit('saved', { name: trimmed, icon: icon.value, color: color.value })
  emit('close')
}

function handleClose() {
  error.value = ''
  emit('close')
}
</script>

<template>
  <BottomSheet
    :is-open="isOpen"
    :title="t('pocket.editTitle')"
    max-height="90"
    @close="handleClose"
  >
    <PocketFields
      v-model:name="name"
      v-model:icon="icon"
      v-model:color="color"
      :error="error"
      @update:name="error = ''"
    >
    </PocketFields>
    <template #footer>
      <div class="flex justify-end gap-2">
        <BaseButton variant="secondary" @click="handleClose">
          {{ t('common.cancel') }}
        </BaseButton>
        <BaseButton @click="submit">
          {{ t('common.save') }}
        </BaseButton>
      </div>
    </template>
  </BottomSheet>
</template>
