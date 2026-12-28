<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronDown, Palette, Smile } from '@lucide/vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import IconPicker from './IconPicker.vue'
import PocketColorPicker from './PocketColorPicker.vue'
import { DEFAULT_POCKET_COLOR, luminance } from '@/utils/pocketColors'
const name = defineModel<string>('name', { required: true })
const icon = defineModel<string>('icon', { required: true })
const color = defineModel<string>('color', { required: true })
defineProps<{ error?: string }>()
const { t } = useI18n()
const more = ref(false)
const tones = [DEFAULT_POCKET_COLOR, '#c4d3bc', '#b9d3e5', '#e4c1c0', '#cfc5ea', '#52392c']
function shade(c: string) {
  return c === DEFAULT_POCKET_COLOR ? '#ebd5bd' : c
}
</script>
<template>
  <div class="space-y-4">
    <div class="pocket-preview engraved" :style="{ backgroundColor: shade(color) }">
      <span aria-hidden="true">{{ icon }}</span>
      <strong :style="{ color: luminance(shade(color)) > 0.18 ? '#130c07' : 'white' }">{{
        name.trim() || t('pocket.pocketName')
      }}</strong>
    </div>
    <BaseInput
      v-model="name"
      :label="t('pocket.pocketName')"
      :placeholder="t('pocket.pocketNamePlaceholder')"
      :error="error"
      autocomplete="off"
    />
    <slot />
    <fieldset>
      <legend><Smile :size="17" />{{ t('pocket.icon') }}</legend>
      <IconPicker v-model="icon" />
    </fieldset>
    <fieldset>
      <legend><Palette :size="17" />{{ t('pocket.cardColor') }}</legend>
      <div class="tones">
        <button
          v-for="(c, i) in tones"
          :key="c"
          type="button"
          :aria-label="t('funds.tint' + i)"
          :aria-pressed="color === c"
          @click="color = c"
        >
          <i :style="{ backgroundColor: shade(c) }"
            ><Check
              v-if="color === c"
              :size="20"
              :stroke-width="3"
              :color="i === 5 ? 'white' : '#322219'"
          /></i>
        </button>
      </div>
      <button class="more" type="button" :aria-expanded="more" @click="more = !more">
        {{ t('funds.moreColors') }}<ChevronDown :size="16" />
      </button>
      <PocketColorPicker v-if="more" v-model="color" />
    </fieldset>
  </div>
</template>
<style scoped>
.pocket-preview {
  display: flex;
  align-items: center;
  gap: 12px;
  border-radius: 20px;
  padding: 14px;
  transition: background-color 0.2s;
}
.pocket-preview span {
  display: grid;
  place-items: center;
  width: 49px;
  height: 49px;
  border-radius: 16px;
  background: #ffffffe8;
  font-size: 26px;
  flex: none;
}
.pocket-preview strong {
  min-width: 0;
  font-size: 16px;
  overflow-wrap: anywhere;
  line-height: 1.4;
  font-weight: 720;
}
legend,
.more {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 640;
}
legend {
  margin-bottom: 8px;
}
.more {
  color: var(--coffee);
  font-size: 13px;
  min-height: 44px;
  margin-left: auto;
}
.more[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.tones {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(44px, 1fr));
}
.tones button {
  display: grid;
  place-items: center;
  border-radius: 50%;
  min-height: 44px;
}
.tones i {
  width: 35px;
  height: 35px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 1px solid #38251520;
}
.tones button[aria-pressed='true'] i {
  box-shadow:
    0 0 0 2px var(--paper),
    0 0 0 4px var(--ink);
}
</style>
