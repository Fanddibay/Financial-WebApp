<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight, Pencil, FileDown, Trash2, Archive } from '@lucide/vue'
import BottomSheet from './BottomSheet.vue'
defineProps<{ isOpen: boolean; kind: 'pocket' | 'goal'; name?: string; fixed?: boolean }>()
const emit = defineEmits<{ close: []; edit: []; downloadJson: []; delete: [] }>()
const { t } = useI18n()
const actions = [
  { id: 'Edit', icon: Pencil, run: () => emit('edit') },
  { id: 'DownloadJson', icon: FileDown, run: () => emit('downloadJson') },
  { id: 'Delete', icon: Trash2, run: () => emit('delete') },
]

function runAction(run: () => void) {
  run()
  emit('close')
}
</script>
<template>
  <BottomSheet
    :is-open="isOpen"
    :title="name || t(kind + '.actionMenuTitle')"
    @close="emit('close')"
  >
    <div class="account-actions">
      <template v-for="action in actions" :key="action.id">
        <button
          v-if="!fixed || action.id === 'DownloadJson'"
          type="button"
          :class="{ remove: action.id === 'Delete' }"
          @click="runAction(action.run)"
        >
          <span class="mark"
            ><component
              :is="kind === 'goal' && action.id === 'Delete' ? Archive : action.icon"
              :size="20"
          /></span>
          <span class="flex-1 min-w-0"
            >{{ t(kind + '.action' + action.id)
            }}<small>{{ t(kind + '.action' + action.id + 'Subtitle') }}</small></span
          >
          <ChevronRight :size="18" />
        </button>
      </template>
    </div>
  </BottomSheet>
</template>
<style scoped>
.account-actions button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 12px;
  text-align: left;
  font-size: 15px;
  font-weight: 660;
  padding: 15px 0;
  overflow-wrap: anywhere;
}
.account-actions button:first-child {
  padding-top: 4px;
}
.account-actions button + button {
  border-top: 1px solid var(--line);
}
.account-actions button:hover .mark {
  background: var(--latte);
  color: #38251a;
}
.mark {
  display: grid;
  place-items: center;
  background: var(--subtle);
  border-radius: 15px;
  flex: none;
  width: 45px;
  height: 45px;
  color: var(--coffee);
}
small {
  font-size: 13px;
  font-weight: 460;
  color: var(--muted);
  display: block;
  margin-top: 2px;
}
.remove,
.remove .mark {
  color: var(--danger-ink);
}
</style>
