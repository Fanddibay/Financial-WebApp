<script setup lang="ts">
import type { Pocket } from '@/types/pocket'
import { MAIN_POCKET_ID } from '@/services/pocketService'
import AccountActions from '@/components/ui/AccountActions.vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

interface Props {
  isOpen: boolean
  pocket: Pocket | null
}

defineProps<Props>()

const emit = defineEmits<{
  close: []
  edit: []
  downloadJson: []
  delete: []
}>()

/** Only the user's own Main Pocket (MAIN_POCKET_ID) is non-deletable. Imported main pockets from others have different ids and can be deleted. */
const isOwnMainPocket = (p: Pocket | null) => p?.id === MAIN_POCKET_ID
</script>

<template>
  <AccountActions
    kind="pocket"
    :is-open="isOpen"
    :fixed="isOwnMainPocket(pocket)"
    :name="pocket?.name === 'Main Pocket' ? t('pocket.mainPocket') : pocket?.name"
    @edit="emit('edit')"
    @download-json="emit('downloadJson')"
    @delete="emit('delete')"
    @close="emit('close')"
  />
</template>
