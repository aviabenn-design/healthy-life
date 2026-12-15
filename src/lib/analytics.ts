/** Google Analytics 4. Set VITE_GA_ID (G-XXXXXXX) to turn it on. */
type Gtag = (...args: unknown[]) => void
declare global { interface Window { dataLayer: unknown[]; gtag?: Gtag } }

const GA_ID = import.meta.env.VITE_GA_ID as string | undefined

export function initAnalytics() {
  if (!GA_ID || window.gtag) return
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
  document.head.appendChild(s)
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() { window.dataLayer.push(arguments) } as Gtag
  window.gtag('js', new Date())
  window.gtag('config', GA_ID)
}

export function track(event: string, params: Record<string, unknown> = {}) {
  window.gtag?.('event', event, params)
}
