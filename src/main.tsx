import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

// Look for a new version every time the app opens or comes back to the front, so updates arrive without waiting.
registerSW({
  immediate: true,
  onOfflineReady() { window.dispatchEvent(new Event('sikawise-offline-ready')) },
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}) }
    check()
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  },
})
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
