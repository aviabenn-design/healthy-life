import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { AppData, DailyLog, Meal, Profile } from './types'
import type { Repo } from './repo'
import { computeChallengeProgress, findWorkout, logFor } from './engine'
import { today } from './dates'
import { track } from './analytics'

interface Store {
  data: AppData
  day: string
  repo: Repo
  toast: string | null
  showToast(msg: string): void
  updateLog(patch: Partial<Omit<DailyLog, 'day'>>): Promise<void>
  addMeal(m: Omit<Meal, 'id' | 'day'>): Promise<void>
  deleteMeal(id: string): Promise<void>
  finishWorkout(key: string, minutes: number): Promise<void>
  addWeight(kg: number): Promise<void>
  joinChallenge(id: string): Promise<void>
  saveProfile(p: Profile): Promise<void>
  completeOnboarding(p: Profile, weightKg: number): Promise<void>
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const day = today()

  useEffect(() => {
    repo.load().then(setData).catch(e => setError(String(e?.message ?? e)))
    // Steps and sleep can arrive from the phone in the background: refresh when the app comes back
    const onShow = () => { if (document.visibilityState === 'visible') repo.load().then(setData).catch(() => undefined) }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [repo])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(t => (t === msg ? null : t)), 2400)
  }, [])

  const guard = useCallback(
    async (fn: () => Promise<void>) => {
      try {
        await fn()
      } catch (e) {
        showToast('השמירה נכשלה, נסי שוב')
        console.error(e)
      }
    },
    [showToast],
  )

  const syncChallenges = useCallback(async (nextData: AppData) => {
    const updates: { challengeId: string; progress: number }[] = []
    for (const m of nextData.memberships) {
      const ch = nextData.challenges.find(c => c.id === m.challengeId)
      if (!ch) continue
      const progress = computeChallengeProgress(nextData, day, ch.id, ch.target)
      if (progress !== m.progress) updates.push({ challengeId: ch.id, progress })
    }
    if (!updates.length) return
    setData(d => d && {
      ...d,
      memberships: d.memberships.map(m => {
        const u = updates.find(x => x.challengeId === m.challengeId)
        return u ? { ...m, progress: u.progress } : m
      }),
    })
    await Promise.all(updates.map(u => repo.updateChallengeProgress(u.challengeId, u.progress).catch(() => undefined)))
  }, [day, repo])

  if (error) return <div className="center-msg">לא הצלחנו לטעון את הנתונים: {error}</div>
  if (!data) return <div className="center-msg">טוען…</div>

  const store: Store = {
    data, day, repo, toast, showToast,
    updateLog: patch =>
      guard(async () => {
        const next = { ...logFor(data, day), ...patch, day }
        const nextData = { ...data, logs: [...data.logs.filter(l => l.day !== day), next] }
        setData(d => d && { ...d, logs: [...d.logs.filter(l => l.day !== day), next] })
        await repo.saveLog(next)
        await syncChallenges(nextData)
      }),
    addMeal: m =>
      guard(async () => {
        const saved = await repo.addMeal({ ...m, day })
        const nextData = { ...data, meals: [...data.meals, saved] }
        setData(d => d && { ...d, meals: [...d.meals, saved] })
        showToast(`נוסף: ${m.name}`)
        await syncChallenges(nextData)
      }),
    deleteMeal: id =>
      guard(async () => {
        const nextData = { ...data, meals: data.meals.filter(x => x.id !== id) }
        setData(d => d && { ...d, meals: d.meals.filter(x => x.id !== id) })
        await repo.deleteMeal(id)
        await syncChallenges(nextData)
      }),
    finishWorkout: (key, minutes) =>
      guard(async () => {
        const kcal = Math.round(minutes * 7.5)
        const saved = await repo.addWorkout({ day, workoutKey: key, minutes, kcal })
        const nextData = { ...data, workouts: [...data.workouts, saved] }
        setData(d => d && { ...d, workouts: [...d.workouts, saved] })
        track('workout_completed', { workout: key, minutes })
        showToast(`כל הכבוד! ${findWorkout(data, key)?.title ?? 'האימון'} נשמר 💪`)
        await syncChallenges(nextData)
      }),
    addWeight: kg =>
      guard(async () => {
        const saved = await repo.addWeight({ day, kg })
        setData(d => d && { ...d, weights: [...d.weights.filter(w => w.day !== day), saved] })
        showToast('השקילה נשמרה')
      }),
    joinChallenge: id =>
      guard(async () => {
        await repo.joinChallenge(id)
        const ch = data.challenges.find(c => c.id === id)
        const progress = ch ? computeChallengeProgress(data, day, ch.id, ch.target) : 0
        setData(d => d && (d.memberships.some(m => m.challengeId === id) ? d : { ...d, memberships: [...d.memberships, { challengeId: id, progress }] }))
        if (progress > 0) await repo.updateChallengeProgress(id, progress).catch(() => undefined)
        showToast('הצטרפת לאתגר 🎯')
      }),
    completeOnboarding: (p, weightKg) =>
      guard(async () => {
        await repo.saveProfile(p)
        const w = await repo.addWeight({ day, kg: weightKg })
        setData(d => d && { ...d, profile: p, weights: [...d.weights.filter(x => x.day !== day), w] })
        track('workout_plan_generated', { daysPerWeek: p.workoutsPerWeek })
        if (p.coach) track('nutrition_plan_generated', { source: p.coach.source })
      }),
    saveProfile: p =>
      guard(async () => {
        setData(d => d && { ...d, profile: p })
        await repo.saveProfile(p)
        track('preferences_updated', { screen: 'profile' })
        showToast('הפרופיל עודכן')
      }),
  }
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside provider')
  return s
}
