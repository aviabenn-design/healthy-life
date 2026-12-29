/**
 * Product Analytics & GA4 wrapper.
 * - Sends events to Google Analytics 4 when VITE_GA_ID is set.
 * - Also records non-sensitive product events to Supabase `public.analytics_events`
 *   when signed in, with lightweight duplicate suppression.
 */
import { supabase } from './repo'

type Gtag = (...args: unknown[]) => void
declare global { interface Window { dataLayer: unknown[]; gtag?: Gtag } }

const GA_ID = import.meta.env.VITE_GA_ID as string | undefined
const RECENT_EVENTS = new Map<string, number>()

const CATEGORY_MAP: Record<string, string> = {
  login: 'auth',
  session_start: 'auth',
  session_end: 'auth',
  screen_view: 'app',
  feature_used: 'app',
  ai_open: 'app',
  workout_start: 'workout',
  workout_completed: 'workout',
  workout_plan_generated: 'workout',
  workout_plan_viewed: 'workout',
  workout_plan_modified: 'workout',
  workout_plan_accepted: 'workout',
  nutrition_plan_generated: 'nutrition',
  nutrition_plan_viewed: 'nutrition',
  nutrition_plan_modified: 'nutrition',
  nutrition_plan_accepted: 'nutrition',
  preferences_updated: 'personalization',
  plan_adjustment_requested: 'personalization',
  plan_feedback_submitted: 'personalization',
}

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

  if (!supabase) return
  // Deduplicate identical events fired within 2 seconds (e.g. double-taps or re-renders)
  const key = `${event}:${JSON.stringify(params)}`
  const now = Date.now()
  const last = RECENT_EVENTS.get(key) ?? 0
  if (now - last < 2000) return
  RECENT_EVENTS.set(key, now)

  const category = CATEGORY_MAP[event] ?? 'app'
  void supabase.auth.getUser().then(({ data }) => {
    const uid = data.user?.id
    if (!uid || !supabase) return
    void supabase.from('analytics_events').insert({
      user_id: uid,
      event_type: event,
      event_category: category,
      metadata: params,
    })
  }).catch(() => undefined)
}
