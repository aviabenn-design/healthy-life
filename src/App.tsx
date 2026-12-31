import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { LocalRepo, SupabaseRepo, supabase, type Repo } from './lib/repo'
import { StoreProvider, useStore } from './lib/store'
import { TabBar, type Tab } from './components/ui'
import { Home } from './screens/Home'
import { Workouts, WorkoutPlayer } from './screens/Workouts'
import { Food } from './screens/Food'
import { Metrics } from './screens/Metrics'
import { Challenges } from './screens/Challenges'
import { AiSheet } from './screens/AiSheet'
import { useAiReady } from './lib/ai'
import { ProfileSheet } from './screens/Profile'
import { AdminDashboard } from './screens/AdminDashboard'
import { UsabilitySurveySheet } from './screens/UsabilitySurveySheet'
import { checkIsAdmin } from './lib/admin'
import { bumpVisitCount, hasSubmittedSurvey, shouldAutoPromptSurvey } from './lib/survey'
import { Auth } from './screens/Auth'
import { Onboarding } from './screens/Onboarding'
import { track } from './lib/analytics'
import { acceptPendingInvite, captureInviteFromUrl } from './lib/friends'

captureInviteFromUrl()

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const repo: Repo | null = useMemo(() => {
    if (!supabase) return new LocalRepo()
    return session ? new SupabaseRepo(supabase, session.user.id) : null
  }, [session])

  if (!ready) return <div className="center-msg">טוען…</div>
  if (!repo) return <Auth />
  return (
    <StoreProvider repo={repo} key={session?.user.id ?? 'local'}>
      <Shell />
    </StoreProvider>
  )
}

function Shell() {
  const { toast, repo, showToast, data } = useStore()
  const aiReady = useAiReady()
  // Demo mode can preview the questionnaire with ?onboarding=1
  const [onboarding, setOnboarding] = useState(
    () => (repo.kind === 'supabase' && !data.profile.onboarded) || new URLSearchParams(location.search).has('onboarding'),
  )
  useEffect(() => {
    if (repo.kind !== 'supabase') return
    acceptPendingInvite().then(name => { if (name) showToast(`את ו${name} חברים עכשיו 🎉`) })
  }, [repo, showToast])
  const [tab, setTab] = useState<Tab>('home')
  const [workout, setWorkout] = useState<{ key: string; minutes: number } | null>(null)
  const [ai, setAi] = useState<null | { scan: boolean }>(null)
  const [profile, setProfile] = useState(false)
  const [surveyOpen, setSurveyOpen] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [showAdmin, setShowAdmin] = useState(false)

  useEffect(() => {
    bumpVisitCount()
    if (!shouldAutoPromptSurvey()) return
    hasSubmittedSurvey().then(done => {
      if (!done) setSurveyOpen(true)
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (repo.kind !== 'supabase') return
    track('session_start', { source: 'app_open' })
    checkIsAdmin().then(setIsAdmin).catch(() => setIsAdmin(false))
  }, [repo])

  const go = (t: Tab) => { setTab(t); window.scrollTo({ top: 0 }); track('screen_view', { screen_name: t }) }
  const start = (key: string, minutes: number) => { setWorkout({ key, minutes }); track('workout_start', { workout: key }) }

  if (onboarding) {
    return (
      <div className="shell">
        <Onboarding onDone={() => { setOnboarding(false); setTab('home'); window.scrollTo({ top: 0 }) }}
          onCancel={data.profile.onboarded ? () => setOnboarding(false) : undefined} />
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    )
  }

  if (showAdmin && isAdmin) {
    return (
      <div className="shell" style={{ maxWidth: 960 }}>
        <AdminDashboard onClose={() => setShowAdmin(false)} />
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    )
  }

  return (
    <div className="shell">
      {repo.kind === 'local' && <div className="demo-banner" style={{ margin: '8px 16px 0' }}>מצב דמו: הנתונים נשמרים רק בדפדפן הזה</div>}
      {tab === 'home' && <Home go={go} onStartWorkout={start} onProfile={() => setProfile(true)} />}
      {tab === 'work' && <Workouts onStart={start} />}
      {tab === 'food' && <Food aiReady={aiReady} onScan={() => setAi({ scan: true })} />}
      {tab === 'metrics' && <Metrics />}
      {tab === 'chal' && <Challenges />}

      <button className={`ai-fab ${aiReady ? '' : 'off'}`} onClick={() => { setAi({ scan: false }); track('ai_open') }}>
        ✨ עוזר AI{!aiReady && <span className="fab-soon">בקרוב</span>}
      </button>
      <TabBar tab={tab} onTab={go} />

      {workout && <WorkoutPlayer workoutKey={workout.key} minutes={workout.minutes} onClose={() => setWorkout(null)} />}
      {ai && <AiSheet ready={aiReady} startWithScan={ai.scan} onClose={() => setAi(null)} />}
      {profile && <ProfileSheet onClose={() => setProfile(false)} onRedoQuestionnaire={() => { setProfile(false); setOnboarding(true) }} isAdmin={isAdmin} onOpenAdmin={() => { setProfile(false); setShowAdmin(true) }} onOpenSurvey={() => { setProfile(false); setSurveyOpen(true) }} />}
      {surveyOpen && <UsabilitySurveySheet onClose={() => setSurveyOpen(false)} onSubmitted={showToast} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
