<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ArrowUp, ArrowUpRight, ChartNoAxesColumn, Check, Copy, Lightbulb, Palette as PaletteIcon, Sparkles, Target, Trash2, Wallet, X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useSheetDrag } from '@/composables/useSheetDrag'
import { useDialogFocus } from '@/composables/useDialogFocus'
import MinFanMark from './MinFanMark.vue'
import ThemePicker from '@/components/profile/ThemePicker.vue'
import { useMembershipStore, themeAttrs, type Palette } from '@/stores/membership'
import { useChatStore } from '@/stores/chat'
import { useTransactionStore } from '@/stores/transaction'
import { useGoalStore } from '@/stores/goal'
import { usePocketStore } from '@/stores/pocket'
import { useTokenStore } from '@/stores/token'
import { usePaymentModalStore } from '@/stores/paymentModal'
import { formatIDR } from '@/utils/currency'
import { activityReport } from '@/services/chatActivity'
import type { ChatContext, ChatMessage } from '@/types/chat'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'

const { t, locale } = useI18n()
const chat = useChatStore()
const ledger = useTransactionStore()
const goals = useGoalStore()
const pockets = usePocketStore()
const token = useTokenStore()
const payments = usePaymentModalStore()
const panel = useDialogFocus(() => chat.isOpen, () => chat.closeChat())
const dragEvents = useSheetDrag(panel, () => chat.closeChat())
const thread = ref<HTMLElement>()
const input = ref<HTMLTextAreaElement>()
const draft = ref('')
const sheet = ref<'suggestions' | 'clear' | 'limit' | 'theme'>()
const member = useMembershipStore()
const selected = ref<Palette>()
function openTheme() {
  selected.value = member.chatOverride
  sheet.value = 'theme'
}
function applyTheme() {
  if (member.applyChat(selected.value)) sheet.value = undefined
}
watch(() => member.edition, edition => {
  if (!edition && sheet.value === 'theme') sheet.value = undefined
})
const pendingConsent = ref<((allowed: boolean) => void) | null>(null)
function requestConsent() {
  if (!chat.isOpen || !panel.value?.isConnected || pendingConsent.value) return Promise.resolve(false)
  return new Promise<boolean>((resolve) => { pendingConsent.value = resolve })
}
function resolveConsent(allowed = false) {
  const resolve = pendingConsent.value
  pendingConsent.value = null
  resolve?.(allowed && chat.isOpen)
}
onBeforeUnmount(() => resolveConsent())
const promptSearch = ref('')
const suggestions = computed(() => Array.from({length:8},(_,i)=>t('chat.suggestions.question'+(i+1)))
  .filter(prompt=>prompt.toLowerCase().includes(promptSearch.value.trim().toLowerCase())))
watch(sheet,()=>{promptSearch.value = ''})
const copied = ref('')
const copyFailed = ref(false)
const count = ref(40)
const messages = computed(() => chat.messages.slice(-count.value))
const hasConversation = computed(() => chat.messages.length > 1 || chat.messages[0]?.role === 'user')
const questions = computed(() => [
  { icon: ChartNoAxesColumn, text: t('chat.month') },
  { icon: Wallet, text: t('chat.suggestions.question7') },
  { icon: Target, text: t('chat.suggestions.question2') },
])
const clock = computed(() => new Intl.DateTimeFormat(locale.value === 'id' ? 'id-ID' : 'en-GB', {
  hour: '2-digit', minute: '2-digit',
}))

async function context(message: string): Promise<ChatContext> {
  const language = locale.value === 'en' ? 'en' : 'id'
  const report = activityReport(message, ledger.transactions, language)
  if (report) return { locale: language, report }
  const { analyzeFinancialData } = await import('@/services/financialAI')
  const balances = ledger.pocketBalances
  const total = (map: Record<string, number>) => Object.values(map).reduce((a, b) => a + b, 0)
  return {
    locale: language,
    transactions: analyzeFinancialData(ledger.transactions),
    totalAssets: total(balances) + total(goals.goalDisplayBalances),
    pockets: pockets.pockets.map(p => ({
      name: p.type === 'main' && p.name === 'Main Pocket' ? t('pocket.mainPocket') : p.name,
      balance: balances[p.id] ?? 0,
    })),
    goals: goals.goalsWithBalances.map(g => ({
      name: g.name, icon: g.icon, type: g.type, annualReturnPercentage: g.annualReturnPercentage,
      currentBalance: g.currentBalance, targetAmount: g.targetAmount,
      progressPercent: g.targetAmount ? Math.min(100, Math.round(g.currentBalance * 100 / g.targetAmount)) : 0,
    })),
  }
}

function resize() {
  const el = input.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = el.scrollHeight + 'px'
}

function scrollLatest(animate = false) {
  const el = thread.value
  if (!el) return
  const last = el.querySelector<HTMLElement>('article:last-of-type')
  if (!last) return
  // Keep short replies and their actions together. Longer reports start at the title.
  const top = last.offsetHeight > el.clientHeight - 12
    ? last.offsetTop - 12
    : el.scrollHeight - el.clientHeight
  const smooth = animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' })
}

watch(thread, (el, _, onCleanup) => {
  if (!el || !window.ResizeObserver) return
  // The keyboard and multiline drafts can resize the thread while reading older messages.
  let height = el.clientHeight
  const observer = new ResizeObserver(() => {
    const atEnd = el.scrollHeight - el.scrollTop - height <= 2
    height = el.clientHeight
    if (atEnd && hasConversation.value) el.scrollTop = el.scrollHeight
  })
  observer.observe(el)
  onCleanup(() => observer.disconnect())
})

watch(() => chat.isOpen, async open => {
  sheet.value = undefined
  if (!open) return resolveConsent()
  goals.fetchGoals()
  await nextTick()
  resize()
  scrollLatest()
})
watch(() => payments.closeAllModalsTrigger, () => chat.closeChat())

async function earlier() {
  const el = thread.value
  if (!el) return
  const previousHeight = el.scrollHeight
  count.value += 40
  await nextTick()
  el.scrollTop = el.scrollHeight - previousHeight
}

async function send(question?: string) {
  const message = (question ?? draft.value).trim()
  if (!message || chat.loading) return
  if (!token.canUseChat()) {
    sheet.value = 'limit'
    return
  }
  sheet.value = undefined
  if (!question) draft.value = ''
  const response = chat.sendMessage(message, () => context(message), requestConsent)
  await nextTick()
  resize()
  scrollLatest()
  if (await response) token.recordChatMessage()
  else if (!draft.value) draft.value = message
  await nextTick()
  resize()
  scrollLatest(true)
}

function enter(event: KeyboardEvent) {
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  void send()
}

async function copy(message: ChatMessage) {
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(message.content.replace(/\*\*(.+?)\*\*/g, '$1'))
    copied.value = message.id
  } catch {
    copyFailed.value = true
  }
}

function upgrade() {
  sheet.value = undefined
  member.open = true
}
</script>

<template>
  <Transition name="minfan">
    <div v-if="chat.isOpen" class="chat-veil" @click.self="chat.closeChat">
      <section ref="panel" role="dialog" aria-modal="true" aria-labelledby="minfan-title" tabindex="-1"
        class="chat-panel flex flex-col overflow-hidden" v-bind="themeAttrs(member.chatTheme)">
        <header class="flex shrink-0 items-center gap-2 border-b border-[var(--line)] py-3 pl-5 pr-3">
          <div aria-hidden="true" class="minfan-grip touch-none cursor-grab active:cursor-grabbing" v-on="dragEvents">
            <div class="pull-bar" />
          </div>
          <span class="minfan-symbol"><MinFanMark /></span>
          <div class="min-w-0 flex-1 pl-1">
            <h2 id="minfan-title" class="text-lg font-bold leading-6">MinFan</h2>
            <p class="text-xs text-[var(--muted)]">{{ t('chat.headerSubtitle') }}</p>
          </div>
          <button v-if="member.edition" type="button" class="chat-icon theme-trigger" aria-haspopup="dialog"
            :aria-label="t('member.chatTheme')" :title="t('member.chatTheme')" @click="openTheme">
            <PaletteIcon :size="19" />
          </button>
          <button v-if="hasConversation" class="chat-icon" :aria-label="t('chat.clearHistoryTitle')" :disabled="chat.loading" @click="sheet = 'clear'"><Trash2 :size="18" /></button>
          <button class="chat-icon sheet-close" :aria-label="t('common.close')" @click="chat.closeChat"><X :size="20" /></button>
        </header>
        <div ref="thread" class="thread relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          <div v-if="!hasConversation" class="welcome-chat">
            <div class="intro">
              <h3 class="text-[24px] font-bold leading-tight">{{ t('chat.emptyTitle') }}</h3>
              <p class="mt-2 max-w-[305px] text-sm leading-5 text-[var(--muted)]">{{ t('chat.emptySubtitle') }}</p>
            </div>
            <div class="mt-6 space-y-2">
              <button v-for="q in questions" :key="q.text" class="question" @click="send(q.text)">
                <span><component :is="q.icon" :size="18" /></span>
                <span class="flex-1">{{ q.text }}</span>
                <ArrowUpRight :size="17" class="text-[var(--muted)]" />
              </button>
            </div>
          </div>
          <div v-else role="log" aria-live="polite" aria-relevant="additions" :aria-label="t('chat.headerTitle')">
            <button v-if="count < chat.messages.length" class="mx-auto block text-sm font-semibold text-[var(--coffee)]" @click="earlier">{{ t('chat.earlier') }}</button>
            <article v-for="message in messages" :key="message.id" :class="message.role">
              <div v-if="message.report && (message.report.income || message.report.spending)" class="bubble report engraved">
                <h4>{{ message.report.title }}</h4>
                <dl>
                  <div><dt>{{ t('inbox.income') }}</dt><dd>{{ formatIDR(message.report.income) }}</dd></div>
                  <div><dt>{{ t('inbox.expense') }}</dt><dd>{{ formatIDR(message.report.spending) }}</dd></div>
                  <div class="font-bold"><dt>{{ t('chat.net') }}</dt><dd>{{ formatIDR(message.report.income - message.report.spending) }}</dd></div>
                </dl>
                <template v-if="message.report.categories.length">
                  <h4>{{ t('chat.largest') }}</h4>
                  <div v-for="category in message.report.categories" :key="category.name" class="ranking">
                    <div><span>{{ category.name }}</span><span>{{ formatIDR(category.amount) }}</span></div>
                    <div class="bar"><span :style="{ width: (category.amount / message.report.spending) * 100 + '%' }"></span></div>
                  </div>
                </template>
              </div>
              <div v-else class="bubble">
                <template v-if="message.role === 'assistant'">
                  <template v-for="(part, i) in message.content.split(/(\*\*[^*\n]+\*\*)/g)" :key="i">
                    <strong v-if="i % 2">{{ part.slice(2,-2) }}</strong><template v-else>{{ part }}</template>
                  </template>
                </template>
                <template v-else>{{ message.content }}</template>
              </div>
              <div class="message-meta">
                <time v-if="Number.isFinite(Date.parse(message.timestamp))" :datetime="message.timestamp">{{ clock.format(new Date(message.timestamp)) }}</time>
                <button v-if="message.role === 'assistant'" class="chat-icon" :aria-label="t('chat.copy')" @click="copy(message)">
                  <component :is="copied === message.id ? Check : Copy" :size="15" />
                </button>
              </div>
            </article>
            <div v-if="chat.loading" role="status" class="thinking"><Sparkles :size="16" /> {{ t('chat.thinking') }}</div>
          </div>
        </div>
        <footer class="shrink-0 px-4 pt-2">
          <p v-if="chat.error || chat.historyUnavailable || copyFailed" role="alert" class="mb-2 text-sm text-[var(--coffee)]">
            {{ chat.error || t(chat.historyUnavailable ? 'chat.historyWarning' : 'chat.copyError') }}
          </p>
          <form class="composer" @submit.prevent="send()">
            <button type="button" class="chat-icon" :aria-label="t('chat.suggestionsTitle')" :disabled="chat.loading" @click="sheet = 'suggestions'"><Lightbulb :size="20" /></button>
            <textarea ref="input" v-model="draft" rows="1" enterkeyhint="send" :placeholder="t('chat.inputPlaceholder')"
              :aria-label="t('chat.inputPlaceholder')" @keydown.enter="enter" @input="resize"></textarea>
            <button class="chat-icon send" type="submit" :aria-label="t('chat.send')" :disabled="!draft.trim() || chat.loading"><ArrowUp :size="21" /></button>
          </form>
          <button v-if="!token.isLicenseActive" class="usage" aria-haspopup="dialog" @click="upgrade">
            {{ t('chat.usageLabel', { remaining: token.getRemainingUsage('chat'), max: token.MAX_BASIC_USAGE }) }}
            <strong>{{ t('chat.usageUpgrade') }}</strong>
          </button>
        </footer>
      </section>
    </div>
  </Transition>

  <BottomSheet :is-open="sheet === 'theme'" :title="t('member.chatTheme')" @close="sheet = undefined">
    <div class="theme-sample" v-bind="themeAttrs(selected ?? member.theme)">
      <MinFanMark />
      <div>
        <strong>MinFan</strong>
        <p>{{ t('chat.headerSubtitle') }}</p>
      </div>
    </div>
    <ThemePicker chat v-model="selected" @follow="selected = undefined" />
    <template #footer>
      <BaseButton class="w-full" @click="applyTheme">{{ t('member.apply') }}</BaseButton>
    </template>
  </BottomSheet>
  <ConfirmModal :is-open="!!pendingConsent" :title="t('chat.consentTitle')" :message="t('chat.consentBody')"
    :confirm-text="t('chat.sendOnce')" :cancel-text="t('chat.stayLocal')" variant="info" :icon="['fas', 'circle-info']"
    @confirm="resolveConsent(true)" @close="resolveConsent()" />
  <ConfirmModal :is-open="sheet === 'clear'" :title="t('chat.clearHistoryTitle')" :message="t('chat.clearHistoryMessage')"
    :confirm-text="t('chat.clearHistoryConfirm')" :cancel-text="t('common.cancel')" variant="danger" :icon="['fas', 'trash']"
    @confirm="chat.clearHistory(); copied = ''; copyFailed = false" @close="sheet = undefined" />
  <BottomSheet :is-open="sheet === 'limit'" :title="t('chat.basicAccountLimit')" @close="sheet = undefined">
    <p class="mb-5 text-sm text-[var(--muted)]">{{ token.getRemainingUsage('chat')
      ? t('chat.basicAccountLimitDesc', { remaining: token.getRemainingUsage('chat'), max: token.MAX_BASIC_USAGE })
      : t('chat.limitReachedMessage') }}</p>
    <BaseButton class="w-full" @click="upgrade">{{ t('chat.activateLicense') }}</BaseButton>
  </BottomSheet>
  <BottomSheet :is-open="sheet === 'suggestions'" :title="t('chat.suggestionsTitle')" @close="sheet = undefined">
    <template #headerBottom>
      <input type="search" v-model="promptSearch" :placeholder="t('mobile.filterPrompts')" :aria-label="t('mobile.filterPrompts')"
        class="w-full min-h-12 rounded-full bg-[var(--subtle)] px-4 border-[var(--line)]" />
    </template>
    <div class="space-y-2">
      <p v-if="!suggestions.length" role="status" class="py-4 text-center text-sm">{{ t('mobile.noPrompts') }}</p>
      <button v-for="prompt in suggestions" :key="prompt" class="question" @click="send(prompt)">
        <span class="flex-1">{{ prompt }}</span><ArrowUpRight :size="17" />
      </button>
    </div>
  </BottomSheet>
</template>

<style scoped>
.chat-veil {
  position: fixed; inset: 0; z-index: 49; overflow: hidden;
  background: #17100b52;
  -webkit-backdrop-filter: blur(3px);
  backdrop-filter: blur(3px);
}
.minfan-grip { display: none }
.chat-panel header {
  background: linear-gradient(110deg, color-mix(in srgb, var(--latte) 15%, var(--paper)), var(--paper) 74%);
}
.chat-panel {
  --gap: max(12px, var(--safe-side));
  --offset: max(14px, var(--safe-bottom));
  --panel-height: min(72dvh, 580px);
  position: absolute; right: max(var(--gap), var(--chat-edge)); bottom: var(--offset);
  width: min(412px, 100% - 2 * var(--gap));
  height: min(var(--panel-height), 100% - var(--safe-top) - var(--offset) - 12px);
  background: var(--paper); border-radius: 28px; outline: none;
  box-shadow: 0 20px 64px #180e083b, 0 2px 8px #180e081a, inset 0 1px #ffffff24;
  translate: 0 var(--pull, 0px);
  transition: translate .22s var(--ease-out);
}
.chat-panel[data-dragging] { transition: none; user-select: none }
.chat-panel[data-dragging] .pull-bar { background: var(--coffee); width: 54px }
.chat-icon, .question > span:first-child:not(.flex-1) {
  display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center; border-radius: 50%;
}
.minfan-symbol {
  display: grid; place-items: center; flex-shrink: 0; border-radius: 50%;
  width: 40px; height: 40px; background: var(--night, #28221d); color: var(--foil, #fffaf4);
  box-shadow: inset 0 0 0 1px #f7debc55;
}
.minfan-symbol svg { width: 23px; height: 23px }
.theme-sample {
  display: flex; gap: 14px; align-items: center; margin-bottom: 12px; border-radius: 20px;
  padding: 24px 20px; background: url('@/assets/summit.svg') no-repeat right bottom / auto 84%, var(--night);
  color: var(--foil);
}
.theme-sample strong { font-size: 19px; color: #fff }
.theme-sample p { font-size: 12px }
.chat-panel[data-edition] header {
  background: linear-gradient(115deg, var(--wash), var(--paper) 85%);
}
.chat-panel[data-edition] .theme-trigger { color: var(--coffee) }
.chat-panel[data-edition] :is(.user .bubble, .composer .send) {
  background: var(--night); color: #fffaf3; box-shadow: inset 0 0 0 1px #f7debc42;
}
.chat-panel[data-edition] .question > span:first-child { background: var(--wash) }
.welcome-chat { min-height: 100%; display: flex; flex-direction: column; justify-content: center; padding-block: 6px }
.intro { padding-inline: 2px }
.question {
  display: flex; width: 100%; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 18px;
  border: 1px solid var(--line); text-align: left; font-size: 14px; font-weight: 560; color: var(--ink);
}
.question:hover, .chat-icon:hover { background-color: var(--subtle) }
.question > span:first-child:not(.flex-1) { width: 36px; height: 36px; background: var(--subtle); color: var(--coffee) }
.chat-icon { width: 44px; height: 44px; color: var(--muted) }
.thread { overflow-anchor: none }
article { display: flex; flex-direction: column; align-items: flex-start; margin-top: 6px }
article.user { align-items: flex-end }
.bubble { font-size: 15px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; max-width: 100% }
.user .bubble { padding: 11px 16px; border-radius: 20px 20px 5px 20px; max-width: 87%; background: var(--ink); color: var(--paper) }
.assistant .bubble { background: var(--subtle); border-radius: 20px 20px 20px 5px; padding: 14px 17px }
.assistant .report { width: min(350px, 100%); white-space: normal; font-size: 14px; line-height: 1.45; font-variant-numeric: tabular-nums }
.report h4 { font-weight: 720; font-size: 16px; margin-bottom: 8px }
.report dl > div, .ranking > div { display: flex; justify-content: space-between; gap: 8px; padding-block: 2px }
.report dd, .ranking span:last-child { text-align: right }
.report dl + h4 { margin-top: 10px; border-top: 1px solid var(--line); padding-top: 10px }
.ranking:not(:last-child) { margin-bottom: 8px }
.ranking .bar { height:6px; padding:0; position: relative; display: block; margin-top: 4px; background: var(--line); border-radius: 4px; overflow: hidden }
@media (prefers-reduced-motion:no-preference) {
  .bar span { transform-origin:left; animation:fill-bar 360ms var(--ease-out) }
  @keyframes fill-bar { from {transform:scaleX(0)} }
}
.bar span { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--coffee) }
.composer textarea::placeholder { color: var(--muted); opacity: 1 }
.message-meta, .thinking, .usage { display: flex; align-items: center; gap: 6px; color: var(--muted); font-size: 12px }
.message-meta { padding: 4px 6px; min-height: 32px }
.message-meta button { margin-block: -5px }
.thinking { font-size: 14px; padding: 14px 0 }
.chat-panel footer { padding-bottom: 14px }
.chat-panel footer:has(.usage) { padding-bottom: 4px }
.composer {
  display: flex; align-items: flex-end; gap: 4px; padding: 5px; background: var(--subtle);
  border: 1px solid var(--line); border-radius: 28px; transition: border-color .16s;
}
.composer:focus-within { border-color: var(--coffee) }
.composer textarea {
  min-width: 0; flex: 1; border: none; box-shadow: none; outline: none !important; background: transparent;
  line-height: 22px; font-size: 16px; max-height: 100px; padding: 11px 0; resize: none; color: var(--ink);
}
.composer .send { background: var(--ink); color: var(--paper) }
.chat-icon:disabled { opacity: .48 }
.usage { align-items: center; justify-content: space-between; min-height: 44px; padding-inline: 12px; width: 100% }
.usage strong { color: var(--coffee) }
@media (min-width: 1051px) {
  .chat-panel { --offset: var(--chat-bottom) }
}
@media (max-width: 1050px) {
  .chat-panel {
    --panel-height: min(78dvh, clamp(466px, 63dvh, 548px));
    right: max(var(--gap), min(var(--chat-edge), 50% - 206px));
  }
  .chat-panel header { position: relative; gap: 5px; padding: 22px 12px 10px 16px }
  .minfan-grip {
    display: flex; position: absolute; inset: 0 0 auto; justify-content: center;
    align-items: center; height: 22px;
  }
  .thread { padding: 10px 16px }
  .welcome-chat h3 { font-size: 22px }
  .welcome-chat > div:last-child { margin-top: 18px }
  .welcome-chat .question { min-height: 48px; padding: 9px 12px; gap: 9px }
  .welcome-chat .question > span:first-child { width: 32px; height: 32px }
}
@media (max-width: 380px), (max-height: 700px) {
  .chat-panel header { padding-inline: 12px 8px; gap: 2px }
  .chat-panel header p { font-size: 11px }
  .minfan-symbol { width: 34px; height: 34px }
  .thread { padding: 8px 12px }
  .welcome-chat h3 { font-size: 20px }
  .welcome-chat > div:last-child { margin-top: 14px }
  .welcome-chat .question { padding: 6px 9px; gap: 8px; font-size: 13px }
  .welcome-chat .question > span:first-child { width: 30px; height: 30px }
  .chat-panel footer { padding-inline: 10px }
}
@media (max-height: 640px) and (orientation: portrait) {
  .intro p { display: none }
}
@media (min-width: 540px) and (max-height: 510px) {
  .chat-panel {
    --panel-height: 84dvh;
    width: min(620px, 100% - 2 * var(--gap));
    right: var(--gap);
  }
  .welcome-chat { display: grid; grid-template-columns: 1fr 1.25fr; align-content: center; column-gap: 16px; padding-block: 0 }
  .intro { align-self: center }
  .welcome-chat > div:last-child { grid-column: 2; grid-row: 1; margin-top: 0 }
  .welcome-chat .question { min-height: 44px; padding: 4px 8px }
  .thread { padding-block: 6px }
  .chat-panel header { padding-block: 4px }
  .minfan-grip { display: none }
  .composer { flex: 1 }
  .chat-panel footer { display: flex; align-items: center; gap: 10px; padding-block: 4px 8px }
  .usage { width: auto; gap: 12px }
}
/* iOS can shrink only the visual viewport while keeping the layout viewport intact. */
[data-keyboard] .chat-veil { top: var(--visible-top); height: var(--visible-height); bottom: auto }
[data-keyboard] .chat-panel { --offset: 6px; border-radius: 22px }
[data-keyboard] .minfan-grip, [data-keyboard] .usage { display: none }
[data-keyboard] .chat-panel header { padding-block: 4px }
[data-keyboard] .chat-panel footer { padding-block: 4px 6px }
[data-keyboard] .composer textarea { max-height: clamp(44px, var(--visible-height) - 200px, 88px) }
@media (prefers-reduced-motion: no-preference) {
  .minfan-enter-active, .minfan-leave-active { transition: opacity .2s var(--ease-out) }
  .minfan-enter-active .chat-panel, .minfan-leave-active .chat-panel { transition: transform .28s var(--ease-out) }
  .minfan-enter-from, .minfan-leave-to { opacity: 0 }
  .chat-panel { transform-origin: bottom right }
  .minfan-enter-from .chat-panel, .minfan-leave-to .chat-panel { transform: translateY(16px) scale(.97) }
  article:last-of-type, .welcome-chat { animation: reveal-card .24s var(--ease-out) }
}
</style>
