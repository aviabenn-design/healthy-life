/**
 * Adaptive Lifestyle Engine (מנוע התאמה דינמי)
 *
 * 1. Collects the user's data: sleep, steps, water, nutrition and workouts.
 * 2. Compares it to the personal goals over a 7-day moving average and
 *    computes a weighted Lifestyle Score (0–100).
 * 3. Adapts today's plan with simple, explainable rules, and builds
 *    Smart Challenges from the user's own averages.
 */
import type { AppData, DailyLog, Meal, Profile, WorkoutPlan } from './types'
import { addDays, weekStart } from './dates'
import { PLAN, WORKOUTS } from './demo'
import { quickSession } from './onboarding'

/** The user's weekly plan: their own from the questionnaire, else the sample plan. */
export function planOf(data: AppData): WorkoutPlan[] {
  return data.profile.plan?.length ? data.profile.plan : PLAN.map(k => WORKOUTS.find(w => w.key === k)!)
}

/** Every workout the user can start: the plan plus a short session. */
export function allWorkouts(data: AppData): WorkoutPlan[] {
  const plan = planOf(data)
  const quick = data.profile.plan?.length ? quickSession(data.profile.answers) : WORKOUTS.find(w => w.key === 'hiit')!
  return plan.some(w => w.key === quick.key) ? plan : [...plan, quick]
}

export function findWorkout(data: AppData, key: string): WorkoutPlan | undefined {
  return allWorkouts(data).find(w => w.key === key)
}

export const WEIGHTS = { fitness: 0.3, nutrition: 0.3, water: 0.2, sleep: 0.2 }

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export function logFor(data: AppData, day: string): DailyLog {
  return data.logs.find(l => l.day === day) ?? { day, steps: 0, water: 0, sleep: 0 }
}

export function totals(meals: Meal[]) {
  return meals.reduce(
    (t, m) => ({ kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  )
}

export function mealsOn(data: AppData, day: string) {
  return data.meals.filter(m => m.day === day)
}

export function workoutsThisWeek(data: AppData, day: string) {
  const start = weekStart(day)
  return data.workouts.filter(w => w.day >= start && w.day <= day)
}

/** The 7 days ending at `day`, oldest first. */
export function last7(day: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(day, i - 6))
}

/** Each part is 0..1 for a single day. */
export function scoreParts(data: AppData, day: string) {
  const p = data.profile
  const log = logFor(data, day)
  const done = workoutsThisWeek(data, day).length
  const fitness = 0.5 * clamp(done / p.workoutsPerWeek) + 0.5 * clamp(log.steps / p.stepsGoal)

  const t = totals(mealsOn(data, day))
  // Within ±10% of the calorie goal scores full; protein is half the nutrition score.
  const kcalOff = Math.abs(t.kcal - p.kcalGoal) / p.kcalGoal
  const kcalScore = t.kcal === 0 ? 0 : clamp(1 - Math.max(0, kcalOff - 0.1) * 2)
  const nutrition = 0.5 * kcalScore + 0.5 * clamp(t.protein / p.proteinGoal)

  const water = clamp(log.water / p.waterGoal)
  const sleep = clamp(log.sleep / p.sleepGoal)
  return { fitness, nutrition, water, sleep }
}

export function lifestyleScore(data: AppData, day: string): number {
  const s = scoreParts(data, day)
  return Math.round(
    100 * (WEIGHTS.fitness * s.fitness + WEIGHTS.nutrition * s.nutrition + WEIGHTS.water * s.water + WEIGHTS.sleep * s.sleep),
  )
}

/** 7-day moving averages, used to compare the user to their own habits. */
export function weekAverages(data: AppData, day: string) {
  const days = last7(day)
  const logs = days.map(d => logFor(data, d))
  const stepLogs = logs.filter(l => l.steps > 0)
  return {
    steps: Math.round(avg(stepLogs.map(l => l.steps))),
    stepsDays: stepLogs.length,
    sleep: +avg(logs.filter(l => l.sleep > 0).map(l => l.sleep)).toFixed(1),
    water: +avg(logs.filter(l => l.water > 0).map(l => l.water)).toFixed(1),
    kcal: Math.round(avg(days.map(d => totals(mealsOn(data, d)).kcal).filter(k => k > 0))),
    score: Math.round(avg(days.map(d => lifestyleScore(data, d)))),
  }
}

export interface Adaptation {
  title: string
  message: string
  proteinBonus: number
  workoutMinutes: number | null
  workoutKey: string | null
}

/** The next workout in the user's weekly plan that hasn't been done this week. */
export function nextWorkout(data: AppData, day: string) {
  const done = new Set(workoutsThisWeek(data, day).map(w => w.workoutKey))
  const plan = planOf(data)
  return plan.find(w => !done.has(w.key)) ?? plan[0]
}

/**
 * Daily adaptation rules. Each rule is small and explainable, so the user
 * always sees *why* the plan changed.
 */
export function adaptToday(data: AppData, day: string, busyDay = false): Adaptation {
  const p = data.profile
  const log = logFor(data, day)
  const avg7 = weekAverages(data, addDays(day, -1))
  const next = nextWorkout(data, day)
  const remainingWorkouts = Math.max(0, p.workoutsPerWeek - workoutsThisWeek(data, day).length)
  const reasons: string[] = []
  const changes: string[] = []
  let proteinBonus = 0
  let workoutMinutes: number | null = next.minutes

  const shortSleep = log.sleep > 0 && log.sleep < p.sleepGoal - 0.5
  if (shortSleep) reasons.push(`ישנת ${log.sleep} שעות`)
  if (busyDay) reasons.push('יש לך יום עמוס ביומן')

  if (shortSleep || busyDay) {
    proteinBonus = 150
    workoutMinutes = Math.min(next.minutes, 30)
    changes.push(`הוספנו ${proteinBonus} קק״ל חלבון ליעד`)
    changes.push(`קיצרנו את אימון ה״${next.title}״ ל־${workoutMinutes} דקות`)
  }

  if (avg7.stepsDays >= 3 && avg7.steps > 0 && avg7.steps < p.stepsGoal * 0.75) {
    const adaptedSteps = Math.min(p.stepsGoal, Math.max(3000, avg7.steps + 1000))
    if (adaptedSteps < p.stepsGoal) {
      changes.push(`הורדנו זמנית את יעד הצעדים להיום מ־${p.stepsGoal.toLocaleString('he-IL')} ל־${adaptedSteps.toLocaleString('he-IL')} (קצת מעל הממוצע שלך ב־${avg7.stepsDays} הימים האחרונים) כדי שיהיה ריאלי להשלים`)
    }
  }

  if (remainingWorkouts === 0) {
    workoutMinutes = null
    changes.length = 0
    changes.push('השלמת את כל האימונים של השבוע. היום הוא יום מנוחה פעילה')
  }

  const title = changes.length ? 'המנוע האדפטיבי התאים לך את היום' : 'הכל לפי התוכנית'
  const message = changes.length
    ? `${reasons.length ? reasons.join(' ו') + '. ' : ''}${changes.join(' ו')}.`
    : `ממשיכים כרגיל: ${next.title}, ${next.minutes} דקות.`
  return { title, message, proteinBonus, workoutMinutes, workoutKey: workoutMinutes ? next.key : null }
}

/** Adjust a workout's exercises for a shorter duration without mutating the original plan. */
export function adjustWorkoutForMinutes(plan: WorkoutPlan, minutes: number): WorkoutPlan {
  if (minutes >= plan.minutes) return plan
  const exercises = plan.exercises.map(ex => {
    // Leave timed exercises (seconds/minutes) intact
    if (/(שנ׳|שנ'|דק׳|דק'|sec|min)/i.test(ex.sets)) return ex
    const match = ex.sets.match(/^(\d+)\s*([×x])\s*(.+)$/i)
    if (!match) return ex
    const currentSets = Number(match[1])
    if (!Number.isFinite(currentSets) || currentSets <= 2) return ex
    const sep = match[2]
    const reps = match[3]
    const nextSets = Math.max(2, currentSets - 1)
    return { ...ex, sets: `${nextSets}${sep}${reps}` }
  })
  return { ...plan, minutes, exercises }
}

/** Pick a workout that fits the time the user has today. */
export function workoutForMinutes(data: AppData, day: string, minutes: number) {
  const next = nextWorkout(data, day)
  if (minutes >= next.minutes) return { plan: next, minutes: next.minutes, note: 'האימון המלא לפי התוכנית' }
  if (minutes <= 25) {
    const quick = allWorkouts(data).at(-1)!
    return { plan: adjustWorkoutForMinutes(quick, 20), minutes: 20, note: 'אין הרבה זמן, אז עברנו לאימון קצר ועצים' }
  }
  return { plan: adjustWorkoutForMinutes(next, minutes), minutes, note: `קיצרנו ל־${minutes} דקות: פחות סטים, אותם תרגילים` }
}

/** Compute challenge progress from actual user records, deduplicated by day/workout and capped at target. */
export function computeChallengeProgress(data: AppData, day: string, challengeId: string, target: number): number {
  const days = last7(day)
  let raw = 0
  switch (challengeId) {
    case 'steps10k':
      raw = days.filter(d => logFor(data, d).steps >= 10000).length
      break
    case 'water8':
      raw = days.filter(d => logFor(data, d).water >= 8).length
      break
    case 'smart-steps': {
      const avgSteps = weekAverages(data, day).steps || data.profile.answers?.stepsNow || 0
      const goal = avgSteps + 1000
      raw = days.filter(d => logFor(data, d).steps >= Math.min(goal, data.profile.stepsGoal)).length
      break
    }
    case 'smart-workouts': {
      const uniqueDays = new Set(workoutsThisWeek(data, day).map(w => `${w.day}:${w.workoutKey}`))
      raw = uniqueDays.size
      break
    }
    case 'smart-sleep':
      raw = days.filter(d => logFor(data, d).sleep >= 7.5).length
      break
    case 'smart-protein':
      raw = days.filter(d => {
        const breakfastProtein = mealsOn(data, d)
          .filter(m => m.slot === 'breakfast')
          .reduce((sum, m) => sum + m.protein, 0)
        return breakfastProtein >= 25
      }).length
      break
    default: {
      const existing = data.memberships.find(m => m.challengeId === challengeId)
      raw = existing?.progress ?? 0
    }
  }
  return Math.max(0, Math.min(target, raw))
}

export interface SmartChallenge {
  id: string
  emoji: string
  title: string
  subtitle: string
}

/** Challenges built from the user's own numbers, a small step above their average. */
export function smartChallenges(data: AppData, day: string): SmartChallenge[] {
  const p: Profile = data.profile
  const a = weekAverages(data, day)
  const base = data.profile.answers
  if (!a.steps && base) a.steps = base.stepsNow
  if (!a.sleep && base) a.sleep = base.sleepNow
  const done = workoutsThisWeek(data, day).length
  const goodSleepNights = last7(day).filter(d => logFor(data, d).sleep >= 7.5).length
  const out: SmartChallenge[] = []
  if (a.steps < p.stepsGoal) {
    out.push({
      id: 'smart-steps', emoji: '🚶', title: '+1,000 צעדים ביום',
      subtitle: `הממוצע שלך ${a.steps.toLocaleString('he-IL')} – יעד השבוע ${(a.steps + 1000).toLocaleString('he-IL')}`,
    })
  }
  if (done < p.workoutsPerWeek) {
    out.push({
      id: 'smart-workouts', emoji: '🏋️', title: `${p.workoutsPerWeek} אימונים השבוע`,
      subtitle: `השלמת ${done} מתוך ${p.workoutsPerWeek} – עוד ${p.workoutsPerWeek - done === 1 ? 'אחד' : p.workoutsPerWeek - done}`,
    })
  }
  if (a.sleep < 7.5) {
    out.push({ id: 'smart-sleep', emoji: '🌙', title: 'שינה של 7.5+ שעות', subtitle: `${goodSleepNights} לילות מתוך 7` })
  }
  out.push({ id: 'smart-protein', emoji: '🥚', title: 'ארוחת בוקר עשירה בחלבון', subtitle: '25 גרם חלבון לפחות, 5 ימים' })
  return out
}
