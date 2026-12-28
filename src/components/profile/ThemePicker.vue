<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Pipette, Link2 } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { editions, themeAttrs, useMembershipStore, type Palette } from '@/stores/membership'

const props = defineProps<{ modelValue?: Palette; chat?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [Palette]; follow: [] }>()
const { t } = useI18n()
const tones = ['#427BFF', '#A35CEA', '#C54D72', '#CF722A', '#00A98F'] as const
const appColor = useMembershipStore().theme
const custom = ref<Palette>(props.chat && appColor?.startsWith('#') ? appColor : tones[0])
const selected = computed(() => themeAttrs(props.modelValue)['data-edition'])
watch(
  () => props.modelValue,
  (value) => {
    if (value?.startsWith('#')) custom.value = value
  },
  { immediate: true },
)
function pickColor(event: Event) {
  const color = (event.target as HTMLInputElement).value.toUpperCase()
  if (/^#[0-9A-F]{6}$/.test(color)) emit('update:modelValue', color as Palette)
}
</script>

<template>
  <div class="theme-picker" v-bind="themeAttrs(modelValue)">
    <button
      v-if="chat"
      type="button"
      class="follow"
      :aria-pressed="!modelValue"
      @click="emit('follow')"
    >
      <Link2 :size="18" />{{ t('member.matchApp') }}
      <Check v-if="!modelValue" class="ml-auto" :size="18" />
    </button>
    <h3 v-else>{{ t('member.style') }}</h3>
    <div class="editions" role="group" :aria-label="t(chat ? 'member.chatTheme' : 'member.style')">
      <button
        v-for="id in editions"
        :key="id"
        :data-edition="id"
        type="button"
        :aria-pressed="selected === id"
        @click="emit('update:modelValue', id)"
      >
        <span class="swatch"><Check v-if="selected === id" :size="18" /></span>
        {{ t('member.' + id) }}
      </button>
      <button
        type="button"
        class="custom"
        :aria-pressed="selected === 'custom'"
        @click="emit('update:modelValue', custom)"
      >
        <span class="swatch"><Pipette :size="20" /></span>
        {{ t('member.custom') }}
      </button>
    </div>
    <div v-if="selected === 'custom'" class="tones" role="group" :aria-label="t('member.tone')">
      <button
        v-for="color in tones"
        :key="color"
        type="button"
        :style="{ '--tone': color }"
        :aria-label="t('member.tone') + ' ' + color"
        :aria-pressed="color === custom"
        @click="emit('update:modelValue', color)"
      />
      <label class="own-tone" :title="t('member.chooseColor')">
        <Pipette :size="16" />{{ custom }}
        <input
          type="color"
          :aria-label="t('member.chooseColor')"
          :value="custom"
          @input="pickColor"
        />
      </label>
    </div>
  </div>
</template>

<style scoped>
.theme-picker {
  display: grid;
  gap: 12px;
}
h3 {
  font-size: 16px;
  font-weight: 710;
}
.follow {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 44px;
  width: 100%;
  font-size: 14px;
  font-weight: 600;
  text-align: left;
}
.editions {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.editions button {
  font-size: 12px;
  font-weight: 600;
  display: grid;
  gap: 8px;
  border-radius: 12px;
}
.swatch {
  display: block;
  aspect-ratio: 1.42;
  border-radius: 12px;
  position: relative;
  background:
    url('@/assets/summit.svg') no-repeat right bottom / auto 100%,
    var(--night);
}
button:not(.custom) .swatch svg {
  position: absolute;
  left: 5px;
  top: 5px;
  background: #ffdf9c;
  color: #281607;
  border-radius: 50%;
  padding: 3px;
}
.custom .swatch {
  display: grid;
  place-items: center;
  color: white;
  background: linear-gradient(125deg, #1b756d, #374b86 39%, #803f60 72%, #a76725);
}
.custom[aria-pressed='true'] .swatch {
  background: var(--night);
  color: var(--foil);
}
.editions button[aria-pressed='true'] .swatch {
  box-shadow:
    0 0 0 2px var(--paper),
    0 0 0 4px var(--coffee);
}
.tones {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  row-gap: 6px;
}
.tones button {
  flex: 1;
  min-width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
}
.tones button::before {
  content: '';
  border-radius: 100%;
  width: 27px;
  height: 27px;
  background: var(--tone);
}
.tones button[aria-pressed='true']::before {
  box-shadow:
    0 0 0 2px var(--paper),
    0 0 0 4px var(--ink);
}
.own-tone {
  flex: 1;
  min-width: 106px;
  min-height: 44px;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--subtle);
  border-radius: 14px;
  font:
    600 13px ui-monospace,
    monospace;
}
.own-tone input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
  opacity: 0;
}
.own-tone:focus-within {
  outline: 3px solid var(--coffee);
  outline-offset: 2px;
}
@media (max-width: 375px) {
  .tones button:nth-child(5) {
    display: none;
  }
}
@media (max-width: 335px) {
  .tones button:nth-child(4) {
    display: none;
  }
}
</style>
