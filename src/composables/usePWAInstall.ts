import { computed, ref, shallowRef } from 'vue'
import { syncLocalStorageToCache } from '@/utils/pwaDataSync'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const deferredPrompt = shallowRef<BeforeInstallPromptEvent>()
const isInstalled = ref(false)
const isInstalling = ref(false)
const isInstallable = computed(() => !isInstalled.value && !!deferredPrompt.value)

// A browser can offer installation before the lazy-loaded profile page exists.
export function listenForPWAInstall() {
  const standalone = window.matchMedia('(display-mode: standalone)')
  const inApp = () => standalone.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone
  isInstalled.value = inApp()

  function installed() {
    isInstalled.value = true
    deferredPrompt.value = undefined
  }

  function capture(event: Event) {
    if (inApp()) return
    event.preventDefault()
    isInstalled.value = false
    deferredPrompt.value = event as BeforeInstallPromptEvent
    void syncLocalStorageToCache()
  }

  function checkDisplayMode() {
    if (inApp()) installed()
  }

  window.addEventListener('beforeinstallprompt', capture)
  window.addEventListener('appinstalled', installed)
  standalone.addEventListener('change', checkDisplayMode)
  return () => {
    window.removeEventListener('beforeinstallprompt', capture)
    window.removeEventListener('appinstalled', installed)
    standalone.removeEventListener('change', checkDisplayMode)
    deferredPrompt.value = undefined
  }
}

async function install() {
  const prompt = deferredPrompt.value
  if (!prompt || isInstalling.value) return false
  isInstalling.value = true
  try {
    // Prompt within the click gesture. Each browser event is single-use.
    void syncLocalStorageToCache()
    await prompt.prompt()
    const choice = await prompt.userChoice
    return choice.outcome === 'accepted'
  } catch {
    return false
  } finally {
    if (deferredPrompt.value === prompt) deferredPrompt.value = undefined
    isInstalling.value = false
  }
}

export function usePWAInstall() {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const instructions = apple ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : 'desktop'
  return { isInstallable, isInstalled, isInstalling, install, instructions }
}
