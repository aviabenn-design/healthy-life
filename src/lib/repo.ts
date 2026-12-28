import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AppData, Challenge, DailyLog, Meal, Profile, WeightEntry, WorkoutDone } from './types'
import { demoData } from './demo'
import { addDays, today } from './dates'

/**
 * One interface, two backends:
 *  - SupabaseRepo (the project's Supabase, or VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
 *  - LocalRepo (browser storage, demo data) when VITE_DEMO=1
 */
export interface Repo {
  kind: 'supabase' | 'local'
  load(): Promise<AppData>
  saveLog(log: DailyLog): Promise<void>
  addMeal(meal: Omit<Meal, 'id'>): Promise<Meal>
  deleteMeal(id: string): Promise<void>
  addWorkout(w: Omit<WorkoutDone, 'id'>): Promise<WorkoutDone>
  addWeight(w: Omit<WeightEntry, 'id'>): Promise<WeightEntry>
  joinChallenge(id: string): Promise<void>
  updateChallengeProgress(id: string, progress: number): Promise<void>
  saveProfile(p: Profile): Promise<void>
}

// The project URL and publishable key are public by design: they ship to every browser,
// and Row Level Security in the database decides what each signed-in user may read or write.
// Set VITE_DEMO=1 to run with local sample data instead.
const DEFAULT_URL = 'https://ptdskgmrxdfwpfzjoylc.supabase.co'
const DEFAULT_KEY = 'sb_publishable_C8BZaTGrIDldUyEZEXqBKg_Uw3reNPH'
const demo = import.meta.env.VITE_DEMO === '1'
const url = demo ? undefined : ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_URL)
const key = demo ? undefined : ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || DEFAULT_KEY)
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export const SUPABASE_URL = url

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2))

/* ---------------- Local (demo) ---------------- */
const LS_KEY = 'healthy-life-v1'

export class LocalRepo implements Repo {
  kind = 'local' as const
  private data: AppData

  constructor() {
    let saved: AppData | null = null
    try {
      saved = JSON.parse(localStorage.getItem(LS_KEY) ?? 'null')
    } catch {
      saved = null
    }
    this.data = saved ?? demoData()
  }

  private persist() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(this.data))
    } catch {
      /* storage unavailable: keep in memory */
    }
  }

  async load() {
    return structuredClone(this.data)
  }
  async saveLog(log: DailyLog) {
    this.data.logs = [...this.data.logs.filter(l => l.day !== log.day), log]
    this.persist()
  }
  async addMeal(meal: Omit<Meal, 'id'>) {
    const m = { ...meal, id: uid() }
    this.data.meals.push(m)
    this.persist()
    return m
  }
  async deleteMeal(id: string) {
    this.data.meals = this.data.meals.filter(m => m.id !== id)
    this.persist()
  }
  async addWorkout(w: Omit<WorkoutDone, 'id'>) {
    const x = { ...w, id: uid() }
    this.data.workouts.push(x)
    this.persist()
    return x
  }
  async addWeight(w: Omit<WeightEntry, 'id'>) {
    const x = { ...w, id: uid() }
    this.data.weights = [...this.data.weights.filter(e => e.day !== w.day), x]
    this.persist()
    return x
  }
  async joinChallenge(id: string) {
    if (!this.data.memberships.some(m => m.challengeId === id)) {
      this.data.memberships.push({ challengeId: id, progress: 0 })
      this.persist()
    }
  }
  async updateChallengeProgress(id: string, progress: number) {
    const m = this.data.memberships.find(x => x.challengeId === id)
    if (m) {
      m.progress = progress
      this.persist()
    }
  }
  async saveProfile(p: Profile) {
    this.data.profile = p
    this.persist()
  }
}

/* ---------------- Supabase ---------------- */
export class SupabaseRepo implements Repo {
  kind = 'supabase' as const
  private sb: SupabaseClient
  private userId: string
  constructor(sb: SupabaseClient, userId: string) {
    this.sb = sb
    this.userId = userId
  }

  async load(): Promise<AppData> {
    const since = addDays(today(), -60)
    const [p, logs, meals, workouts, weights, challenges, members, counts] = await Promise.all([
      this.sb.from('profiles').select('*').eq('id', this.userId).single(),
      this.sb.from('daily_logs').select('*').gte('day', since),
      this.sb.from('meals').select('*').gte('day', since),
      this.sb.from('workouts_done').select('*').gte('day', since),
      this.sb.from('weights').select('*').gte('day', since).order('day'),
      this.sb.from('challenges').select('*'),
      this.sb.from('challenge_members').select('*'),
      this.sb.rpc('challenge_counts'),
    ])
    for (const r of [p, logs, meals, workouts, weights, challenges, members]) if (r.error) throw r.error
    const pr = p.data
    const countOf = (id: string) => counts.data?.find((c: { challenge_id: string }) => c.challenge_id === id)?.participants ?? 0
    return {
      profile: {
        name: pr.name, kcalGoal: pr.kcal_goal, proteinGoal: pr.protein_goal, carbsGoal: pr.carbs_goal,
        fatGoal: pr.fat_goal, waterGoal: pr.water_goal, stepsGoal: pr.steps_goal, sleepGoal: Number(pr.sleep_goal),
        workoutsPerWeek: pr.workouts_per_week, weightGoal: Number(pr.weight_goal ?? 0),
        onboarded: !!pr.onboarded_at, answers: pr.onboarding ?? undefined, plan: pr.plan ?? undefined, coach: pr.coach ?? undefined,
      },
      logs: (logs.data ?? []).map(l => ({ day: l.day, steps: l.steps, water: l.water, sleep: Number(l.sleep) })),
      meals: (meals.data ?? []).map(m => ({
        id: m.id, day: m.day, slot: m.slot, name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat,
      })),
      workouts: (workouts.data ?? []).map(w => ({ id: w.id, day: w.day, workoutKey: w.workout_key, minutes: w.minutes, kcal: w.kcal })),
      weights: (weights.data ?? []).map(w => ({ id: w.id, day: w.day, kg: Number(w.kg) })),
      challenges: (challenges.data ?? []).map(
        (c): Challenge => ({ ...c, participants: countOf(c.id) }),
      ),
      memberships: (members.data ?? []).map(m => ({ challengeId: m.challenge_id, progress: m.progress })),
    }
  }

  private async check<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
    const { data, error } = await p
    if (error) throw error
    return data
  }

  async saveLog(l: DailyLog) {
    await this.check(this.sb.from('daily_logs').upsert({ user_id: this.userId, ...l }))
  }
  async addMeal(m: Omit<Meal, 'id'>) {
    const row = await this.check(this.sb.from('meals').insert({ user_id: this.userId, ...m }).select().single())
    return { ...m, id: (row as { id: string }).id }
  }
  async deleteMeal(id: string) {
    await this.check(this.sb.from('meals').delete().eq('id', id))
  }
  async addWorkout(w: Omit<WorkoutDone, 'id'>) {
    const row = await this.check(
      this.sb.from('workouts_done')
        .insert({ user_id: this.userId, day: w.day, workout_key: w.workoutKey, minutes: w.minutes, kcal: w.kcal })
        .select().single(),
    )
    return { ...w, id: (row as { id: string }).id }
  }
  async addWeight(w: Omit<WeightEntry, 'id'>) {
    const row = await this.check(this.sb.from('weights').insert({ user_id: this.userId, ...w }).select().single())
    return { ...w, id: (row as { id: string }).id }
  }
  async joinChallenge(id: string) {
    await this.check(this.sb.from('challenge_members').upsert({ challenge_id: id, user_id: this.userId }))
  }
  async updateChallengeProgress(id: string, progress: number) {
    await this.check(
      this.sb.from('challenge_members')
        .update({ progress })
        .eq('challenge_id', id)
        .eq('user_id', this.userId),
    )
  }
  async saveProfile(p: Profile) {
    await this.check(
      this.sb.from('profiles').update({
        name: p.name, kcal_goal: p.kcalGoal, protein_goal: p.proteinGoal, carbs_goal: p.carbsGoal, fat_goal: p.fatGoal,
        water_goal: p.waterGoal, steps_goal: p.stepsGoal, sleep_goal: p.sleepGoal,
        workouts_per_week: p.workoutsPerWeek, weight_goal: p.weightGoal,
        ...(p.answers ? {
          onboarding: p.answers, plan: p.plan ?? null, coach: p.coach ?? null, first_name: p.answers.firstName,
          onboarded_at: p.onboarded ? new Date().toISOString() : null,
        } : {}),
      }).eq('id', this.userId),
    )
  }
}
