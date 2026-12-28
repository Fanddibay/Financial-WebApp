<script setup lang="ts">
import { ref, computed } from 'vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PocketFields from './PocketFields.vue'
import SegmentControl from '@/components/ui/SegmentControl.vue'
import { POCKET_TYPE_OPTIONS } from '@/utils/pocketIcons'
import { DEFAULT_POCKET_COLOR } from '@/utils/pocketColors'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

interface Props {
  isOpen: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  close: []
  created: [data: { name: string; icon: string; type: 'spending' | 'saving'; color?: string }]
}>()

const name = ref('')
const icon = ref('💰')
const type = ref<'spending' | 'saving'>('spending')
const color = ref(DEFAULT_POCKET_COLOR)
const error = ref('')

const typeOptions = computed(() =>
  POCKET_TYPE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) })),
)

function reset() {
  name.value = ''
  icon.value = '💰'
  type.value = 'spending'
  color.value = DEFAULT_POCKET_COLOR
  error.value = ''
}

function handleClose() {
  reset()
  emit('close')
}

function submit() {
  const trimmed = name.value.trim()
  if (!trimmed) {
    error.value = t('pocket.pocketNameRequired')
    return
  }
  error.value = ''
  emit('created', { name: trimmed, icon: icon.value, type: type.value, color: color.value })
  reset()
  emit('close')
}
</script>

<template>
  <BottomSheet
    :is-open="isOpen"
    :title="t('pocket.createTitle')"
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
      <div>
        <p class="mb-2 text-sm font-semibold">{{ t('pocket.pocketType') }}</p>
        <SegmentControl v-model="type" :label="t('pocket.pocketType')" :options="typeOptions" />
      </div>
    </PocketFields>
    <template #footer>
      <div class="flex justify-end gap-2">
        <BaseButton variant="secondary" @click="handleClose">
          {{ t('common.cancel') }}
        </BaseButton>
        <BaseButton @click="submit">
          {{ t('pocket.createPocket') }}
        </BaseButton>
      </div>
    </template>
  </BottomSheet>
</template>
