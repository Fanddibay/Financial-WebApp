import { nextTick, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'

const tabs = ['home', 'pockets', 'transactions', 'dashboard', 'profile']
const forms = ['transaction-new', 'transaction-edit', 'receipt-scan']

export function pageMotion(from: string, to: string, back: boolean) {
  if (forms.includes(to)) return 'rise'
  if (forms.includes(from)) return 'return'
  if (tabs.includes(from) && tabs.includes(to)) {
    return tabs.indexOf(to) > tabs.indexOf(from) ? 'next' : 'previous'
  }
  return back ? 'previous' : 'next'
}

export function scrollPageToTop() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.querySelector('.app-shell > main')?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
}

// RouterView renders into a persistent scroll container, not the browser window.
// Back and Forward restore a visit. A new push to the same URL starts at the top.
export function usePageMotion() {
  const router = useRouter()
  const content = ref<HTMLElement>()
  const motion = ref('rise')
  const positions = new Map<number, number>()
  const history = router.options.history
  let position = Number(history.state.position)
  const restoration = window.history.scrollRestoration
  window.history.scrollRestoration = 'manual'

  let traversing = false
  const stopListening = history.listen(() => { traversing = true })
  const remove = router.afterEach((to, from, failure) => {
    const restore = traversing
    traversing = false
    if (failure) return
    const previous = position
    position = Number(history.state.position)
    if (!content.value || !from.name || to.path === from.path) return

    const top = restore ? positions.get(position) ?? 0 : 0
    positions.delete(position)
    if (position !== previous) positions.set(previous, content.value.scrollTop)
    if (positions.size > 50) positions.delete(positions.keys().next().value!)

    motion.value = pageMotion(String(from.name), String(to.name), position < previous)
    nextTick(() => {
      if (content.value && router.currentRoute.value === to) content.value.scrollTop = top
    })
  })

  onBeforeUnmount(() => {
    remove()
    stopListening()
    window.history.scrollRestoration = restoration
  })
  return { content, motion }
}
