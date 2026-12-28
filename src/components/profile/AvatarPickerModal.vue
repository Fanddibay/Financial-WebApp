<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount } from 'vue'
import { Camera, Check, Crown, LockKeyhole, Minus, Plus, RotateCcw } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useProfileStore } from '@/stores/profile'
import { useToastStore } from '@/stores/toast'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { themeAttrs, useMembershipStore } from '@/stores/membership'
import { usePaymentModalStore } from '@/stores/paymentModal'
import {
  collections,
  companionAvatar,
  portraitKey,
  readPortrait,
  jewels,
  type Companion,
} from '@/data/premiumAvatars'
import { friendAvatar, friends, tones, type Friend } from '@/data/avatarFriends'
const props = defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const profile = useProfileStore()
const toast = useToastStore()
const member = useMembershipStore()
const payment = usePaymentModalStore()
const initial = computed(() => profile.avatarUrl)
const initials = computed(() =>
  profile.profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase(),
)
const groups = ['friends', 'forest', 'ocean', 'sky'] as const
const group = ref<(typeof groups)[number]>('friends')
const exclusive = ref<Companion>()
const locked = computed(() => !!exclusive.value && !member.edition)
const palette = computed(() => (exclusive.value ? jewels : tones))
const friend = ref<Friend>()
const tone = ref(0)
const choice = ref('')
const photo = shallowRef<HTMLImageElement>()
const input = ref<HTMLInputElement>()
const loading = ref(false)
const error = ref('')
const zoom = ref(1)
const x = ref(0)
const y = ref(0)
const preview = computed(() =>
  exclusive.value
    ? companionAvatar(exclusive.value, tone.value)
    : friend.value
      ? friendAvatar(friend.value, tone.value)
      : choice.value,
)
const canSave = computed(
  () => !locked.value && !loading.value && (!!photo.value || initial.value !== preview.value),
)
let pointer: { id: number; left: number; top: number; size: number } | undefined
function stop() {
  pointer = undefined
}
let generation = 0
let objectUrl = ''
onBeforeUnmount(reset)
function reset() {
  generation++
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = ''
  stop()
  photo.value = undefined
  loading.value = false
  error.value = ''
  zoom.value = 1
  x.value = y.value = 0
  friend.value = undefined
  exclusive.value = undefined
}
watch(
  () => props.isOpen,
  (open) => {
    reset()
    if (!open) return
    const browse = member.browseExtras
    member.browseExtras = false
    group.value = browse ? 'forest' : 'friends'
    tone.value = 0
    choice.value = initial.value
    if (!initial.value) return
    const preset = readPortrait(profile.profile.avatar || '')
    if (preset && member.edition) {
      const collection = groups.find(
        (g) => g !== 'friends' && collections[g].some((v) => v === preset.id),
      )
      group.value = collection || 'forest'
      exclusive.value = preset.id
      tone.value = preset.tone
      return
    }
    restoreFriend()
  },
  { immediate: true },
)
function restoreFriend() {
  for (const id of friends) {
    const i = tones.findIndex((_, index) => friendAvatar(id, index) === initial.value)
    if (i >= 0) {
      friend.value = id
      tone.value = i
      return
    }
  }
}
function choose(url: string, id?: Friend) {
  reset()
  friend.value = id
  choice.value = url
}
async function upload(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (!file) return
  const run = ++generation
  error.value = ''
  loading.value = true
  const url = URL.createObjectURL(file)
  try {
    if (file.type && !file.type.startsWith('image/')) throw new Error()
    const img = new Image()
    img.src = url
    await img.decode()
    if (run !== generation) return
    if (!img.naturalWidth || !img.naturalHeight) throw new Error()
    reset()
    objectUrl = url
    photo.value = img
  } catch {
    if (run === generation) error.value = t('funds.avatarError')
  } finally {
    if (objectUrl !== url) URL.revokeObjectURL(url)
    if (run === generation) loading.value = false
  }
}
// Coordinates are fractions of the circular preview. Keep the crop fully inside the image.
const frame = computed(() => {
  const img = photo.value
  if (!img) return { w: 1, h: 1 }
  const factor = zoom.value / Math.min(img.naturalWidth, img.naturalHeight)
  return { w: img.naturalWidth * factor, h: img.naturalHeight * factor }
})
const clamp = (n: number, length: number) =>
  Math.min((length - 1) / 2, Math.max((1 - length) / 2, n))
function pan(dx: number, dy: number) {
  x.value = clamp(x.value + dx, frame.value.w)
  y.value = clamp(y.value + dy, frame.value.h)
}
watch(zoom, () => pan(0, 0))
function start(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  pointer = { id: e.pointerId, left: e.clientX, top: e.clientY, size: el.clientWidth }
}
function move(e: PointerEvent) {
  if (pointer?.id !== e.pointerId) return
  pan((e.clientX - pointer.left) / pointer.size, (e.clientY - pointer.top) / pointer.size)
  pointer.left = e.clientX
  pointer.top = e.clientY
}
function draw() {
  const img = photo.value
  if (!img) return exclusive.value ? portraitKey(exclusive.value, tone.value) : preview.value
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error()
  const { w, h } = frame.value
  ctx.fillStyle = '#ebd5bd'
  ctx.fillRect(0, 0, 384, 384)
  ctx.drawImage(img, (0.5 - w / 2 + x.value) * 384, (0.5 - h / 2 + y.value) * 384, w * 384, h * 384)
  return canvas.toDataURL('image/jpeg', 0.89)
}
function save() {
  if (!canSave.value) return
  try {
    const result = draw()
    if (result === 'data:,') throw new Error()
    if (!profile.updateProfile({ avatar: result })) {
      error.value = t('funds.storage')
      return
    }
    toast.success(t('funds.saved'))
    emit('close')
  } catch {
    error.value = t('funds.avatarError')
  }
}

function switchGroup(key: (typeof groups)[number]) {
  group.value = key
  // Leave a locked preview when the user returns to the free collection.
  if (key === 'friends' && locked.value) {
    choose(initial.value)
    restoreFriend()
  }
}
function pickExclusive(id: Companion, index: number) {
  if (exclusive.value !== id) tone.value = index % jewels.length
  reset()
  exclusive.value = id
}
function upgrade() {
  emit('close')
  payment.openPaymentModal()
}
function pickFriend(id: Friend, index: number) {
  if (id !== friend.value) tone.value = index % 5
  choose('', id)
}
</script>
<template>
  <BottomSheet
    :is-open="isOpen"
    :title="t('profile.avatar.title')"
    max-height="90"
    @close="emit('close')"
  >
    <div class="studio" v-bind="themeAttrs(member.theme ?? (exclusive ? 'onyx' : undefined))">
      <div class="portrait-stage engraved">
        <div
          v-if="photo"
          class="photo-frame"
          tabindex="0"
          role="group"
          :aria-label="t('funds.photoHint')"
          @pointerdown="start"
          @pointermove="move"
          @lostpointercapture="stop"
          @keydown.left.prevent="pan(-0.04, 0)"
          @keydown.right.prevent="pan(0.04, 0)"
          @keydown.up.prevent="pan(0, -0.04)"
          @keydown.down.prevent="pan(0, 0.04)"
        >
          <img
            :src="photo.src"
            alt=""
            draggable="false"
            :style="{
              width: frame.w * 100 + '%',
              height: frame.h * 100 + '%',
              left: ((1 - frame.w) / 2 + x) * 100 + '%',
              top: ((1 - frame.h) / 2 + y) * 100 + '%',
            }"
          />
        </div>
        <div class="sample" v-else>
          <img :key="preview" v-if="preview" :src="preview" alt="" /><span v-else>{{
            initials
          }}</span>
        </div>
        <input ref="input" class="hidden" type="file" accept="image/*" @change="upload" />
        <div class="photo-buttons">
          <button type="button" :disabled="loading" @click="input?.click()">
            <Camera :size="17" />{{ t('funds.photo') }}
          </button>
          <button v-if="initial || preview || photo" type="button" @click="choose('')">
            <RotateCcw :size="15" />{{ t('funds.remove') }}
          </button>
        </div>
      </div>
      <p v-if="error" role="alert" class="text-sm text-[var(--danger-ink)]">{{ error }}</p>
      <div v-if="photo">
        <label class="zoom"
          ><Minus :size="18" /><input
            v-model.number="zoom"
            type="range"
            min="1"
            max="3"
            step=".05"
            :aria-label="t('funds.zoom')" /><Plus :size="18"
        /></label>
        <p class="text-center text-sm text-[var(--muted)]">{{ t('funds.photoHint') }}</p>
      </div>
      <div
        v-if="friend || exclusive"
        class="backdrop-tones"
        role="group"
        :aria-label="t('funds.palette')"
      >
        <button
          v-for="(shade, i) in palette"
          :key="shade"
          :aria-pressed="tone === i"
          type="button"
          :aria-label="t((exclusive ? 'member.tint' : 'funds.tint') + i)"
          @click="tone = i"
        >
          <i :style="{ background: shade }"
            ><Check
              v-if="tone === i"
              :size="18"
              :color="exclusive || i === 5 ? 'white' : '#291b13'"
          /></i>
        </button>
      </div>
      <div class="collection" role="group" :aria-label="t('funds.collection')">
        <button
          type="button"
          v-for="key in groups"
          :key="key"
          :aria-pressed="group === key"
          @click="switchGroup(key)"
        >
          <span v-if="key !== 'friends'" aria-hidden="true"
            ><component :is="member.edition ? Crown : LockKeyhole" :size="13"
          /></span>
          {{ t('member.' + key) }}
          <span class="sr-only" v-if="key !== 'friends'">Premium</span>
        </button>
      </div>
      <div class="heads" :key="group">
        <template v-if="group === 'friends'">
          <button
            v-for="(id, i) in friends"
            :key="id"
            type="button"
            :aria-label="t('funds.' + id)"
            :aria-pressed="id === friend"
            @click="pickFriend(id, i)"
          >
            <img :src="friendAvatar(id, friend === id ? tone : i % 5)" alt="" /><Check
              v-if="id === friend"
              :size="20"
            />
          </button>
        </template>
        <template v-else>
          <button
            v-for="(id, i) in collections[group]"
            :key="id"
            type="button"
            :aria-pressed="exclusive === id"
            :aria-label="t('member.' + id) + (member.edition ? '' : ' · ' + t('member.preview'))"
            @click="pickExclusive(id, i)"
          >
            <img :src="companionAvatar(id, exclusive === id ? tone : i % jewels.length)" alt="" />
            <LockKeyhole v-if="!member.edition" class="padlock" :size="21" />
            <Check v-else-if="id === exclusive" :size="20" />
          </button>
        </template>
      </div>
      <p v-if="locked" role="status" class="privacy">
        <LockKeyhole :size="15" class="shrink-0" />{{ t('member.lockedHint') }}
      </p>
      <p v-else class="privacy">
        <LockKeyhole :size="15" class="shrink-0" />{{ t('funds.private') }}
      </p>
    </div>
    <template #footer>
      <div class="flex gap-2">
        <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
        <BaseButton v-if="locked" class="flex-1" @click="upgrade"
          ><Crown :size="18" /> {{ t('license.upgradeToPremium') }}</BaseButton
        >
        <BaseButton v-else :disabled="!canSave" :loading="loading" class="flex-1" @click="save">{{
          t('funds.apply')
        }}</BaseButton>
      </div>
    </template>
  </BottomSheet>
</template>
<style scoped>
.studio {
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(0, 1fr);
}
.portrait-stage {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px 20px;
  flex-wrap: wrap;
  background: linear-gradient(130deg, #f7eada, #e6c5a9);
  padding: 16px 12px;
  border-radius: 21px;
  color: #35251b;
}
.sample,
.photo-frame {
  position: relative;
  width: 105px;
  height: 105px;
  border-radius: 50%;
  overflow: hidden;
  background: #f1d8bb;
  box-shadow:
    0 0 0 4px #fffcf7,
    0 4px 13px #56331b33;
  display: grid;
  place-items: center;
  flex: none;
  font-size: 32px;
  font-weight: 730;
}
.sample img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.photo-frame {
  width: 138px;
  height: 138px;
  touch-action: none;
  user-select: none;
  cursor: move;
}
.photo-frame img {
  max-width: none;
  max-height: none;
  pointer-events: none;
  position: absolute;
}
.photo-buttons button,
.zoom,
.collection,
.backdrop-tones,
.backdrop-tones button,
.backdrop-tones i,
.privacy {
  display: flex;
  align-items: center;
  gap: 7px;
  justify-content: center;
}
.photo-buttons button {
  font-size: 13px;
  min-height: 44px;
  letter-spacing: -0.02em;
  font-weight: 650;
  width: 100%;
}
.photo-buttons button:first-child {
  background: #fffaf5;
  border-radius: 24px;
  padding: 0 15px;
}
.photo-buttons button + button {
  margin-top: 3px;
}
.collection {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--subtle);
  border-radius: 18px;
  padding: 4px;
  gap: 2px;
}
.collection button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 44px;
  color: var(--ink);
  font-size: 13px;
  letter-spacing: -0.025em;
  font-weight: 630;
  border-radius: 15px;
}
.collection button[aria-pressed='true'] {
  background: var(--ink);
  color: var(--paper);
}
.studio[data-edition] .collection button[aria-pressed='true'] {
  background: var(--night);
  color: var(--foil);
}
.studio[data-edition] .portrait-stage {
  background: var(--night);
  color: #fffaf3;
}
.studio[data-edition] .portrait-stage::before {
  filter: brightness(2.5);
  opacity: 0.45;
}
.studio[data-edition] .photo-buttons button:first-child {
  color: #302119;
  background: var(--metal);
}
.studio[data-edition] :is(.sample, .photo-frame) {
  box-shadow:
    0 0 0 2px #392513,
    0 0 0 4px #ffd993,
    0 0 0 8px #ffdf9a21;
  color: #312017;
}
.studio[data-edition] .photo-buttons :focus-visible {
  outline-color: #ffdf9a !important;
}
.studio .heads .padlock {
  color: #38291c;
  background: #ffdf9a;
  border: 1px solid var(--paper);
  padding: 4px;
}
@media (max-width: 390px) {
  .collection button {
    flex-direction: column;
    gap: 1px;
    font-size: 12px;
  }
}
.heads {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding: 4px;
}
.heads button {
  border-radius: 50%;
  position: relative;
  max-width: 88px;
  width: 100%;
  aspect-ratio: 1;
  justify-self: center;
}
.heads img {
  border-radius: inherit;
  width: 100%;
  height: 100%;
  background: var(--subtle);
}
.heads button[aria-pressed='true'],
.backdrop-tones button[aria-pressed='true'] i {
  box-shadow:
    0 0 0 2px var(--paper),
    0 0 0 4px var(--coffee);
}
.heads button svg {
  position: absolute;
  right: -2px;
  bottom: 0;
  padding: 3px;
  border-radius: 50%;
  background: var(--ink);
  color: var(--paper);
}
.privacy {
  font-size: 12px;
  color: var(--muted);
  align-items: start;
  margin-top: 3px;
}
.zoom input {
  min-height: 44px;
  accent-color: var(--coffee);
  flex: 1;
}
.backdrop-tones {
  flex-wrap: wrap;
  gap: 0;
  justify-content: space-between;
}
.backdrop-tones button {
  min-height: 44px;
  min-width: 44px;
  border-radius: 50%;
}
.backdrop-tones i {
  border-radius: 50%;
  width: 32px;
  height: 32px;
}
@media (max-width: 360px) {
  .portrait-stage {
    gap: 12px;
    padding: 14px 8px;
  }
  .sample,
  .photo-frame {
    width: 84px;
    height: 84px;
  }
  .photo-buttons button {
    font-size: 12px;
  }
  .heads {
    gap: 10px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .sample img,
  .heads {
    animation: focus-portrait 0.22s var(--ease-out);
  }
  @keyframes focus-portrait {
    from {
      opacity: 0.6;
      scale: 0.94;
    }
  }
}
</style>
