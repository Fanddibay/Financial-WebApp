<script setup lang="ts">
import { computed, watch, ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToastStore } from '@/stores/toast'
import {
  Check,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  Info,
  Trash2,
  X,
  TriangleAlert,
  CircleAlert,
} from '@lucide/vue'
defineOptions({ name: 'AppToast' })
const icons = {
  success: Check,
  info: Info,
  delete: Trash2,
  warning: TriangleAlert,
  error: CircleAlert,
  'transaction-income': ArrowDownLeft,
  'transaction-expense': ArrowUpRight,
}
const store = useToastStore()
const current = computed(() => store.toasts[0])
const router = useRouter()
const { t } = useI18n()
const hovering = ref(false)
const focused = ref(false)
const hidden = ref(document.hidden)
function visibility() {
  hidden.value = document.hidden
}
function dismissOutside(e: PointerEvent) {
  const toast = current.value
  if (
    !toast ||
    !toast.duration ||
    toast.type === 'error' ||
    toast.type === 'warning' ||
    (e.target as Element).closest('.toast-item')
  )
    return
  store.removeToast(toast.id)
}
onMounted(() => {
  document.addEventListener('visibilitychange', visibility)
  document.addEventListener('pointerdown', dismissOutside, true)
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', visibility)
  document.removeEventListener('pointerdown', dismissOutside, true)
})
const paused = computed(() => hovering.value || focused.value || hidden.value || !!drag.value)
const drag = ref<{ x: number; id: number }>()
const offset = ref(0)
watch(current, () => {
  hovering.value = false
  focused.value = false
  drag.value = undefined
  offset.value = 0
})
watch(
  [paused, current],
  () => {
    const toast = current.value
    if (!toast) return
    if (paused.value) store.pause(toast.id)
    else store.resume(toast.id)
  },
  { immediate: true },
)
function start(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || (event.target as HTMLElement).closest('button'))
    return
  drag.value = { x: event.clientX, id: event.pointerId }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function move(event: PointerEvent) {
  if (drag.value?.id === event.pointerId) offset.value = event.clientX - drag.value.x
}
function end(event: PointerEvent) {
  if (drag.value?.id !== event.pointerId) return
  if (event.type === 'pointerup' && Math.abs(offset.value) > 70 && current.value)
    store.removeToast(current.value.id)
  drag.value = undefined
  offset.value = 0
}
function leave(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null))
    focused.value = false
}
function open() {
  const toast = current.value
  if (!toast?.action) return
  store.removeToast(toast.id)
  router.push(toast.action.path)
}
</script>
<template>
  <Teleport to="body">
    <div class="toast-container" aria-live="polite" aria-atomic="true">
      <Transition name="toast">
        <div
          v-if="current"
          :key="current.id"
          class="toast-item"
          :data-kind="current.type"
          :class="{ dragging: drag }"
          :style="{ translate: offset + 'px 0' }"
          @pointerenter="hovering = $event.pointerType === 'mouse'"
          @pointerleave="hovering = false"
          @focusin="focused = true"
          @focusout="leave"
          @pointerdown="start"
          @pointermove="move"
          @pointerup="end"
          @pointercancel="end"
          @lostpointercapture="end"
        >
          <span class="toast-icon" aria-hidden="true"
            ><component :is="icons[current.type]" :size="20" :stroke-width="2.4"
          /></span>
          <p class="toast-copy">{{ current.message }}</p>
          <button v-if="current.action" type="button" class="toast-link" @click="open">
            {{ current.action.label }}<ArrowRight :size="16" />
          </button>
          <button
            class="toast-close"
            type="button"
            :aria-label="t('common.close')"
            @click="store.removeToast(current.id)"
          >
            <X :size="18" />
          </button>
        </div>
      </Transition>
    </div>
  </Teleport>
</template>
<style scoped>
.toast-container {
  position: fixed;
  bottom: calc(var(--chat-bottom) + var(--chat-size) + 12px);
  inset-inline: max(12px, var(--safe-side));
  margin: auto;
  pointer-events: none;
  max-width: 410px;
  z-index: 2147483647;
}
.toast-item {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
  touch-action: pan-y;
  overflow-wrap: anywhere;
  background: #27221f;
  color: #fffaf7;
  padding: 7px 6px 7px 12px;
  box-shadow:
    0 10px 36px #1d130e33,
    0 2px 5px #25190c12;
  transition: translate 0.2s var(--ease-out);
  border: 1px solid #ffffff24;
  border-radius: 23px;
}
.toast-item.dragging {
  transition: none;
  user-select: none;
}
.toast-copy {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 560;
  line-height: 1.45;
  max-height: min(40dvh, 240px);
  overflow: auto;
  overscroll-behavior: contain;
  padding-block: 4px;
}
.toast-icon,
.toast-close,
.toast-link {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  gap: 6px;
}
.toast-icon {
  height: 38px;
  width: 38px;
  border-radius: 14px;
  color: #432c1e;
  background: #ebd5bd;
}
[data-kind='success'] .toast-icon,
[data-kind='transaction-income'] .toast-icon {
  color: #264532;
  background: #c5e5cc;
}
[data-kind='error'] .toast-icon,
[data-kind='delete'] .toast-icon {
  color: #682b26;
  background: #ffd5cd;
}
[data-kind='warning'] .toast-icon {
  background: #f9da98;
}
.toast-close {
  width: 44px;
  height: 44px;
  color: inherit;
  border-radius: 50%;
}
.toast-close:hover {
  background: #ffffff1a;
}
.toast-link {
  min-height: 44px;
  min-width: 44px;
  max-width: 29%;
  color: #f1ca9f;
  font-weight: 700;
  font-size: 13px;
}
.toast-item button:focus-visible {
  outline: 2px solid #ebd5bd !important;
  outline-offset: -2px;
}
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.17s,
    transform 0.28s var(--ease-out);
}
.toast-enter-from,
.toast-leave-to {
  transform: translateY(var(--toast-from, 14px)) scale(0.97);
  opacity: 0;
}
.toast-leave-active {
  position: absolute;
  bottom: 0;
  width: 100%;
  pointer-events: none;
}
@media (min-width: 1051px) {
  .toast-container {
    bottom: var(--chat-bottom);
    right: calc(var(--chat-edge) + var(--chat-size) + 14px);
    left: auto;
    width: 400px;
  }
}
[data-keyboard] .toast-container,
body:has([role='dialog']:not([inert])) .toast-container {
  --toast-from: -14px;
  top: calc(var(--visible-top, 0px) + var(--safe-top) + 8px);
  bottom: auto;
}
[data-keyboard] .toast-leave-active,
body:has([role='dialog']:not([inert])) .toast-leave-active {
  top: 0;
  bottom: auto;
}
</style>
