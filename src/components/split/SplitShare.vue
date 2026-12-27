<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, ImageDown, Share2 } from '@lucide/vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { formatIDR } from '@/utils/currency'
import { localDate } from '@/utils/localDate'
import { getSplitTotal } from '@/services/splitService'
import { useToastStore } from '@/stores/toast'
import type { Split, SplitParticipant } from '@/types/split'

const props = defineProps<{ split: Split; person?: SplitParticipant }>()
const { t, locale } = useI18n()
const toast = useToastStore()
const busy = ref(false)
const native = typeof navigator.share === 'function'
const message = computed(() => {
  const { split, person } = props
  const place = split.place_name || t('split.patungan')
  if (person)
    return t('bill.reminder', { name: person.name, amount: formatIDR(person.amount), place })
  const total = getSplitTotal(split)
  if (
    !split.participants.length ||
    split.participants.reduce((sum, p) => sum + p.amount, 0) !== total
  )
    return ''
  return [
    place +
      ' · ' +
      new Date(split.created_at).toLocaleDateString(locale.value === 'id' ? 'id-ID' : 'en-GB', {
        dateStyle: 'medium',
      }),
    t('split.totalBill') + ' ' + formatIDR(total),
    '',
    ...split.participants.map(
      (p) =>
        (p.isMe ? t('bill.me') : p.name) + ' · ' + formatIDR(p.amount) + (p.paid_at ? ' ✓' : ''),
    ),
    '',
    'Fanplanner',
  ].join('\n')
})
async function share(action: 'copy' | 'native' | 'wa' | 'image') {
  if (!message.value) {
    toast.error(t('split.shareDataIncomplete'))
    return
  }
  if (busy.value) return
  busy.value = true
  try {
    if (action === 'wa')
      window.open(
        'https://wa.me/?text=' + encodeURIComponent(message.value),
        '_blank',
        'noopener,noreferrer',
      )
    else if (action === 'native') await navigator.share({ text: message.value })
    else if (action === 'copy') {
      await navigator.clipboard.writeText(message.value)
      toast.success(t('bill.copied'))
    } else {
      const { generateSplitSummaryImage } = await import('@/utils/splitImageGenerator')
      const blob = await generateSplitSummaryImage(props.split, locale.value)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download =
        'patungan-' +
        (props.split.place_name || 'split').replace(/\s+/g, '-') +
        '-' +
        localDate() +
        '.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 15000)
    }
  } catch (err) {
    if (!(err instanceof Error && err.name === 'AbortError')) toast.error(t('bill.shareError'))
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div
    v-if="person"
    class="mb-4 whitespace-pre-line rounded-2xl bg-[var(--subtle)] p-4 text-sm leading-relaxed [overflow-wrap:anywhere]"
  >
    {{ message }}
  </div>
  <div class="bill-share" :aria-busy="busy">
    <button type="button" @click="share('wa')">
      <FontAwesomeIcon :icon="['fab', 'whatsapp']" class="text-xl" />WhatsApp
    </button>
    <button type="button" @click="share('copy')"><Copy :size="19" />{{ t('bill.copy') }}</button>
    <button v-if="!person" type="button" @click="share('image')">
      <ImageDown :size="20" />{{ t('bill.image') }}
    </button>
    <button v-if="native" type="button" @click="share('native')">
      <Share2 :size="19" />{{ t('bill.share') }}
    </button>
  </div>
</template>
<style scoped>
.bill-share {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(68px, 1fr));
  gap: 6px;
}
.bill-share button {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 7px;
  min-height: 74px;
  padding: 6px 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--coffee);
  border-radius: 17px;
  background: var(--subtle);
}
.bill-share button:first-child {
  background: #d4e7da;
  color: #234937;
}
@container (max-width: 297px) {
  .bill-share:has(button:nth-child(4)) {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
