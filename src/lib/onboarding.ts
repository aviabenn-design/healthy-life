/**
 * Onboarding: the questionnaire's answers, and how they turn into personal targets
 * (calories, macros, water, steps, sleep) and a weekly workout plan.
 */
import type { Profile, WorkoutPlan } from './types'
import { LIBRARY, type Equip, type Exercise, type Limit, type Pattern } from './exercises'

export type Sex = 'female' | 'male' | 'other'
export type Goal = 'lose' | 'gain' | 'muscle' | 'fitness' | 'health'
export type Job = 'sitting' | 'mixed' | 'standing' | 'physical'
export type Level = 'beginner' | 'intermediate' | 'advanced'
export type Place = 'gym' | 'home-weights' | 'home' | 'outdoor'
export type Pref = 'strength' | 'cardio' | 'hiit' | 'mobility'
export type Condition = 'pregnancy' | 'heart' | 'diabetes' | 'other'
export type Diet = 'regular' | 'vegetarian' | 'vegan' | 'lowcarb' | 'keto'
export type Busy = 'steady' | 'changing' | 'very'

export interface Answers {
  firstName: string
  sex: Sex
  birthYear: number
  heightCm: number
  weightKg: number
  goal: Goal
  targetWeightKg: number | null
  job: Job
  stepsNow: number // rough daily estimate
  level: Level
  days: number // training days a week
  minutes: number // per session
  place: Place
  prefs: Pref[]
  limits: Limit[]
  limitNote?: string // free text about an injury, for the AI coach
  conditions: Condition[]
  diet: Diet
  allergies: string[]
  mealsPerDay: number
  sleepNow: number
  waterNow: number // glasses
  busy: Busy
  social: 'solo' | 'friends' | 'both'
}

export const DEFAULT_ANSWERS: Answers = {
  firstName: '', sex: 'female', birthYear: 2000, heightCm: 165, weightKg: 65,
  goal: 'health', targetWeightKg: null, job: 'sitting', stepsNow: 5000,
  level: 'beginner', days: 3, minutes: 40, place: 'gym', prefs: ['strength'],
  limits: [], conditions: [], diet: 'regular', allergies: [], mealsPerDay: 3,
  sleepNow: 7, waterNow: 5, busy: 'changing', social: 'both',
}

export interface Targets {
  kcal: number
  protein: number
  carbs: number
  fat: number
  waterGlasses: number
  steps: number
  sleep: number
  workoutsPerWeek: number
  weightGoal: number
  bmr: number
  tdee: number
  notes: string[] // shown on the summary: why something was adjusted
}

const round = (x: number, step = 1) => Math.round(x / step) * step
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function ageOf(a: Answers, now = new Date()) {
  return now.getFullYear() - a.birthYear
}

export function calcTargets(a: Answers, now = new Date()): Targets {
  const notes: string[] = []
  const age = ageOf(a, now)
  const bmi = a.weightKg / (a.heightCm / 100) ** 2

  // 1. Basal metabolic rate, Mifflin–St Jeor
  const sexTerm = a.sex === 'male' ? 5 : a.sex === 'female' ? -161 : -78
  const bmr = 10 * a.weightKg + 6.25 * a.heightCm - 5 * age + sexTerm

  // 2. Daily energy use: job activity plus training days
  const base = { sitting: 1.2, mixed: 1.3, standing: 1.35, physical: 1.5 }[a.job]
  const factor = Math.min(1.9, base + 0.05 * a.days)
  const tdee = bmr * factor

  // 3. Adjust for the goal, safely
  let goal = a.goal
  const pregnant = a.conditions.includes('pregnancy')
  if (goal === 'lose' && (age < 18 || pregnant || bmi < 18.5)) {
    goal = 'health'
    notes.push(
      pregnant ? 'בהריון לא מתכננים גירעון קלורי. היעד הוא שמירה על אנרגיה מאוזנת, בתיאום עם הרופא/ה.'
        : age < 18 ? 'מתחת לגיל 18 לא בונים גירעון קלורי. היעד הוא תזונה מאוזנת ופעילות.'
          : 'ה־BMI כבר נמוך, אז במקום ירידה במשקל היעד הוא שמירה ובריאות.',
    )
  }
  if (goal === 'gain' && bmi >= 25) {
    notes.push('ה־BMI שלך כבר בטווח הגבוה. אם המטרה היא כוח וגוף חטוב, "בניית שריר" עשויה להתאים יותר.')
  }
  if (bmi < 17) {
    notes.push('המשקל נמוך מהטווח התקין. מומלץ להיעזר ברופא/ה או בדיאטנ/ית כדי לעלות במשקל בצורה בריאה.')
  }
  let kcal = tdee
  // Weight gain: a steady surplus of about 300-500 kcal (roughly 0.25-0.5 kg a week)
  if (goal === 'gain') kcal = tdee + clamp(tdee * 0.15, 300, 500)
  if (goal === 'lose') kcal = tdee - Math.min(500, tdee * 0.2)
  if (goal === 'muscle') kcal = tdee * 1.1
  const floor = a.sex === 'male' ? 1600 : 1400
  if (kcal < floor) {
    kcal = floor
    notes.push(`יעד הקלוריות לא יורד מתחת ל־${floor} קק״ל ביום, כדי לשמור על אנרגיה ובריאות.`)
  }
  kcal = round(kcal, 10)

  // 4. Macros
  const proteinPerKg = goal === 'muscle' ? 2.0 : goal === 'gain' ? 1.8 : goal === 'lose' ? 1.8 : 1.6
  const protein = round(Math.min(200, proteinPerKg * a.weightKg))
  let fat: number, carbs: number
  if (a.diet === 'keto') {
    carbs = 40
    fat = round((kcal - protein * 4 - carbs * 4) / 9)
  } else {
    const fatShare = a.diet === 'lowcarb' ? 0.4 : 0.28
    fat = round((kcal * fatShare) / 9)
    carbs = round(Math.max(50, (kcal - protein * 4 - fat * 9) / 4))
  }

  // 5. Water: 35 ml per kg, plus about 0.5 l on a training day
  const ml = 35 * a.weightKg + (500 * a.days) / 7
  const waterGlasses = clamp(round(ml / 250), 6, 16)

  // 6. Steps: a reachable step up from today
  let steps = clamp(round(a.stepsNow + 2000, 500), 5000, 12000)
  if (goal === 'lose') steps = Math.max(steps, 8000)
  // When gaining, don't push extra steps that burn the surplus
  if (goal === 'gain') steps = clamp(round(a.stepsNow + 1000, 500), 5000, 9000)

  // 7. Sleep
  const sleep = age < 18 ? 8.5 : 8

  if (a.conditions.some(c => c !== 'pregnancy') || pregnant) {
    notes.push('סימנת מצב רפואי: מומלץ לעבור על התוכנית עם רופא/ה לפני שמתחילים.')
  }

  return {
    kcal, protein, carbs, fat, waterGlasses, steps, sleep,
    workoutsPerWeek: a.days,
    weightGoal: a.targetWeightKg ?? a.weightKg,
    bmr: round(bmr), tdee: round(tdee), notes,
  }
}

export function applyTargets(p: Profile, a: Answers, t: Targets, plan: WorkoutPlan[]): Profile {
  return {
    ...p,
    name: a.firstName || p.name,
    kcalGoal: t.kcal, proteinGoal: t.protein, carbsGoal: t.carbs, fatGoal: t.fat,
    waterGoal: t.waterGlasses, stepsGoal: t.steps, sleepGoal: t.sleep,
    workoutsPerWeek: t.workoutsPerWeek, weightGoal: t.weightGoal,
    plan, answers: a, onboarded: true,
  }
}

/* ---------------- Workout plan ---------------- */

const equipFor: Record<Place, Equip> = { gym: 'gym', 'home-weights': 'dumbbells', home: 'none', outdoor: 'none' }

interface Template { key: string; emoji: string; title: string; patterns: Pattern[] }

const FULL_A: Template = { key: 'full-a', emoji: '💪', title: 'כל הגוף A', patterns: ['squat', 'pushH', 'pullH', 'glute', 'pushV', 'core', 'arms'] }
const FULL_B: Template = { key: 'full-b', emoji: '🔥', title: 'כל הגוף B', patterns: ['hinge', 'pullV', 'lunge', 'pushH', 'core', 'glute', 'arms'] }
const FULL_C: Template = { key: 'full-c', emoji: '⚡', title: 'כל הגוף C', patterns: ['lunge', 'pushV', 'pullH', 'squat', 'core', 'hinge', 'arms'] }
const UPPER: Template = { key: 'upper', emoji: '💪', title: 'פלג גוף עליון', patterns: ['pushH', 'pullH', 'pushV', 'pullV', 'arms', 'arms', 'core'] }
const LOWER: Template = { key: 'lower', emoji: '🍑', title: 'רגליים וישבן', patterns: ['squat', 'hinge', 'lunge', 'glute', 'glute', 'core', 'squat'] }
const PUSH: Template = { key: 'push', emoji: '🏋️', title: 'דחיפה: חזה, כתפיים ויד אחורית', patterns: ['pushH', 'pushV', 'pushH', 'pushV', 'arms', 'core', 'pushH'] }
const PULL: Template = { key: 'pull', emoji: '🧗', title: 'משיכה: גב ויד קדמית', patterns: ['pullV', 'pullH', 'pullV', 'pullH', 'arms', 'core', 'hinge'] }
const HIIT: Template = { key: 'hiit', emoji: '🔥', title: 'HIIT + בטן', patterns: ['hiit', 'hiit', 'core', 'hiit', 'hiit', 'core', 'hiit'] }
const CARDIO: Template = { key: 'cardio', emoji: '🏃', title: 'אירובי וסיבולת', patterns: ['cardio', 'core', 'cardio', 'mobility'] }
const MOBILITY: Template = { key: 'mobility', emoji: '🧘', title: 'גמישות ומוביליטי', patterns: ['mobility', 'mobility', 'core', 'mobility', 'mobility', 'mobility'] }

function weekTemplates(a: Answers): Template[] {
  const d = clamp(a.days, 1, 6)
  const likes = (p: Pref) => a.prefs.includes(p)
  const strength = a.goal === 'muscle' || a.goal === 'gain' || likes('strength') || (!likes('cardio') && !likes('hiit') && !likes('mobility'))
  let week: Template[]
  if (!strength) week = [FULL_A, CARDIO, FULL_B, CARDIO, FULL_C, MOBILITY].slice(0, d)
  else if (d <= 1) week = [FULL_A]
  else if (d === 2) week = [FULL_A, FULL_B]
  else if (d === 3) week = a.goal === 'muscle' && a.level !== 'beginner' ? [PUSH, PULL, LOWER] : [FULL_A, FULL_B, FULL_C]
  else if (d === 4) week = [UPPER, LOWER, UPPER, LOWER]
  else if (d === 5) week = [PUSH, PULL, LOWER, UPPER, LOWER]
  else week = [PUSH, PULL, LOWER, PUSH, PULL, LOWER]

  // Swap one strength day for conditioning when the goal or the person asks for it
  const wantsHiit = likes('hiit') || a.goal === 'lose'
  const wantsCardio = likes('cardio') || a.goal === 'fitness'
  // (weight gain keeps the week strength-based: no extra conditioning days unless asked)
  const safeHiit = !a.conditions.includes('pregnancy') && !a.conditions.includes('heart')
  if (strength && d >= 3 && (wantsHiit || wantsCardio)) {
    week[week.length - 1] = wantsHiit && safeHiit ? HIIT : CARDIO
  }
  if (strength && d >= 4 && likes('mobility')) week[week.length - 2] = MOBILITY
  if (!safeHiit) week = week.map(t => (t.key === 'hiit' ? CARDIO : t))
  return week
}

function setsFor(a: Answers, ex: Exercise, minutes: number) {
  if (ex.timed) {
    if (ex.pattern === 'cardio') return `${Math.max(10, Math.round((minutes * 0.6) / 5) * 5)} דק׳`
    if (ex.pattern === 'mobility') return '60 שנ׳'
    return a.level === 'advanced' ? '45 שנ׳' : a.level === 'intermediate' ? '40 שנ׳' : '30 שנ׳'
  }
  return a.level === 'advanced' ? '4×8' : a.level === 'intermediate' ? '4×10' : '3×12'
}

/** Every exercise this person may be given: right equipment, nothing that hurts a sore area,
 *  no jumping when the plan must be gentle. The AI may only pick from this list. */
export function allowedExercises(a: Answers): { name: string; pattern: Pattern; timed: boolean }[] {
  const equip = equipFor[a.place]
  const gentle = a.conditions.includes('pregnancy') || a.conditions.includes('heart')
  return LIBRARY
    .filter(e => e.equip.includes(equip) && !(e.avoid ?? []).some(l => a.limits.includes(l)) && !(gentle && e.impact))
    .map(e => ({ name: e.name, pattern: e.pattern, timed: !!e.timed }))
}

export function buildPlan(a: Answers): WorkoutPlan[] {
  const equip = equipFor[a.place]
  const gentle = a.conditions.includes('pregnancy') || a.conditions.includes('heart')
  const count = a.minutes <= 20 ? 4 : a.minutes <= 30 ? 5 : a.minutes <= 45 ? 6 : 7
  const used = new Set<string>()
  const levelName = { beginner: 'מתחילים', intermediate: 'בינוני', advanced: 'מתקדם' }[a.level]

  // Exercises already given to an earlier session of the same kind, so a repeat day gets variety
  const seenByKind = new Map<string, Set<string>>()
  let seen = new Set<string>()
  const pick = (pattern: Pattern, i: number): Exercise | undefined => {
    const ok = LIBRARY.filter(e =>
      e.pattern === pattern && e.equip.includes(equip) &&
      !(e.avoid ?? []).some(l => a.limits.includes(l)) && !(gentle && e.impact))
    if (!ok.length) return undefined
    return ok.find(e => !used.has(e.name) && !seen.has(e.name)) ?? ok.find(e => !used.has(e.name)) ?? ok[i % ok.length]
  }

  const keys = new Map<string, number>()
  return weekTemplates(a).map(t => {
    const n = (keys.get(t.key) ?? 0) + 1
    keys.set(t.key, n)
    used.clear()
    seen = seenByKind.get(t.key) ?? new Set<string>()
    seenByKind.set(t.key, seen)
    const exercises: { name: string; sets: string }[] = []
    t.patterns.forEach((p, i) => {
      if (exercises.length >= count) return
      const ex = pick(p, i)
      if (!ex || used.has(ex.name)) return
      used.add(ex.name)
      seen.add(ex.name)
      exercises.push({ name: ex.name, sets: setsFor(a, ex, a.minutes) })
    })
    return {
      key: n > 1 ? `${t.key}-${n}` : t.key,
      emoji: t.emoji,
      title: n > 1 ? `${t.title} (${n})` : t.title,
      minutes: a.minutes,
      level: t.key === 'hiit' ? 'עצים' : levelName,
      exercises,
    }
  })
}

/** A short session for days with little time. */
export function quickSession(a: Answers | undefined): WorkoutPlan {
  const base = a ?? DEFAULT_ANSWERS
  const plan = buildPlan({ ...base, days: 3, minutes: 20, prefs: ['hiit'], goal: 'lose' })
  const s = plan.find(p => p.key === 'hiit' || p.key === 'cardio') ?? plan[0]
  return { ...s, key: 'quick', title: s.key === 'hiit' ? 'HIIT קצר' : 'אימון קצר', minutes: 20 }
}
