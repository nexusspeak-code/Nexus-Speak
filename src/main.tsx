import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App.tsx'

// Never run a PWA Service Worker inside the native Android APK WebView:
// Live Auto-Update fetches fresh builds directly from Vercel without SW cache lag.
const isAndroidApk =
  typeof window !== 'undefined' &&
  (Boolean((window as any).AndroidAuthBridge) ||
    Boolean((window as any).AndroidSpeechBridge) ||
    window.location.protocol === 'file:' ||
    window.location.hostname === 'appassets.androidplatform.net')

if ('serviceWorker' in navigator && isAndroidApk) {
  navigator.serviceWorker
    .getRegistrations?.()
    .then((regs) => {
      regs.forEach((reg) => {
        void reg.unregister()
      })
    })
    .catch(() => {})
} else if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        console.log('NexusSpeak PWA Service Worker active:', reg.scope)
      })
      .catch((err) => {
        console.warn('PWA registration error:', err)
      })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
