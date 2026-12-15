import type { AppData, WorkoutPlan } from './types'
import { addDays, today } from './dates'

export const WORKOUTS: WorkoutPlan[] = [
  {
    key: 'glutes-quads', emoji: '🍑', title: 'ישבן + קוואד', minutes: 40, level: 'בינוני',
    exercises: [
      { name: 'סקוואט עם מוט', sets: '4×10' },
      { name: 'לאנג׳ הליכה', sets: '3×12' },
      { name: 'היפ טראסט', sets: '4×10' },
      { name: 'לחיצת רגליים', sets: '3×12' },
      { name: 'פשיטת ברכיים', sets: '3×15' },
    ],
  },
  {
    key: 'glutes-hams', emoji: '🦵', title: 'ישבן + המסטרינג', minutes: 40, level: 'בינוני',
    exercises: [
      { name: 'דדליפט רומני', sets: '4×10' },
      { name: 'היפ טראסט', sets: '4×12' },
      { name: 'כפיפת ברכיים', sets: '3×12' },
      { name: 'גוד מורנינג', sets: '3×10' },
      { name: 'קיקבק בכבל', sets: '3×15' },
    ],
  },
  {
    key: 'upper', emoji: '💪', title: 'אפר', minutes: 40, level: 'קל-בינוני',
    exercises: [
      { name: 'פולי עליון', sets: '4×10' },
      { name: 'חתירה בכבל', sets: '3×12' },
      { name: 'לחיצת כתפיים', sets: '3×10' },
      { name: 'הרחקה לצדדים', sets: '3×15' },
      { name: 'פשיטת מרפק', sets: '3×12' },
      { name: 'כפיפת מרפק', sets: '3×12' },
    ],
  },
  {
    key: 'hiit', emoji: '🔥', title: 'HIIT + בטן', minutes: 25, level: 'מתקדם',
    exercises: [
      { name: 'ברפי', sets: '40 שנ׳' },
      { name: 'מטפס הרים', sets: '40 שנ׳' },
      { name: 'קפיצות סקוואט', sets: '40 שנ׳' },
      { name: 'פלאנק', sets: '45 שנ׳' },
      { name: 'הרמות רגליים', sets: '3×15' },
    ],
  },
]

/** The user's weekly plan, in order. */
export const PLAN = ['glutes-quads', 'glutes-hams', 'upper']

export const FOODS = [
  { name: 'שיבולת שועל עם בננה', kcal: 320, protein: 10, carbs: 58, fat: 6 },
  { name: 'חזה עוף, אורז וסלט', kcal: 560, protein: 45, carbs: 60, fat: 12 },
  { name: 'יוגורט חלבון', kcal: 140, protein: 20, carbs: 8, fat: 3 },
  { name: 'סלמון עם בטטה', kcal: 520, protein: 38, carbs: 40, fat: 20 },
  { name: 'קוטג׳ 5% עם ירקות', kcal: 220, protein: 22, carbs: 10, fat: 10 },
  { name: 'חביתה משתי ביצים', kcal: 200, protein: 13, carbs: 2, fat: 15 },
  { name: 'טוסט טונה', kcal: 350, protein: 28, carbs: 35, fat: 10 },
  { name: 'סלט קינואה ועדשים', kcal: 410, protein: 18, carbs: 55, fat: 12 },
  { name: 'תפוח', kcal: 80, protein: 0, carbs: 21, fat: 0 },
  { name: 'חופן שקדים', kcal: 170, protein: 6, carbs: 6, fat: 15 },
  { name: 'שייק חלבון ובננה', kcal: 260, protein: 27, carbs: 30, fat: 3 },
  { name: 'פסטה ברוטב עגבניות', kcal: 480, protein: 15, carbs: 85, fat: 8 },
]

export function demoData(): AppData {
  const t = today()
  const d = (n: number) => addDays(t, n)
  const sleep = [7.4, 6.9, 7.8, 7.1, 6.8, 7.6, 7.2]
  const steps = [7200, 5900, 8100, 6400, 7600, 6300, 6240]
  const water = [7, 6, 8, 5, 8, 6, 5]
  return {
    profile: {
      name: 'שיר', kcalGoal: 2226, proteinGoal: 140, carbsGoal: 240, fatGoal: 70,
      waterGoal: 8, stepsGoal: 10000, sleepGoal: 8, workoutsPerWeek: 3, weightGoal: 68,
    },
    logs: sleep.map((s, i) => ({ day: d(i - 6), sleep: s, steps: steps[i], water: water[i] })),
    meals: [
      { id: 'm1', day: t, slot: 'breakfast', name: 'שיבולת שועל עם בננה', kcal: 320, protein: 10, carbs: 58, fat: 6 },
      { id: 'm2', day: t, slot: 'lunch', name: 'חזה עוף, אורז וסלט', kcal: 560, protein: 45, carbs: 60, fat: 12 },
      { id: 'm3', day: t, slot: 'snack', name: 'יוגורט חלבון', kcal: 140, protein: 20, carbs: 8, fat: 3 },
      ...[1, 2, 3, 4, 5, 6].map(n => ({
        id: 'h' + n, day: d(-n), slot: 'lunch' as const, name: 'ארוחה', kcal: 1900 + (n % 3) * 150,
        protein: 110 + n * 4, carbs: 210, fat: 60,
      })),
    ],
    workouts: [
      { id: 'w1', day: d(-4), workoutKey: 'glutes-quads', minutes: 40, kcal: 300 },
      { id: 'w2', day: d(-2), workoutKey: 'glutes-hams', minutes: 40, kcal: 320 },
    ],
    weights: Array.from({ length: 31 }, (_, i) => ({
      id: 'k' + i, day: d(i - 30), kg: +(74.6 - (1.9 * i) / 30 + Math.sin(i / 2) * 0.15).toFixed(1),
    })),
    challenges: [
      { id: 'steps10k', emoji: '👟', title: '10K צעדים ביום', subtitle: '7 ימים ברצף', target: 7, points: 150, participants: 128 },
      { id: 'water8', emoji: '💧', title: '8 כוסות מים', subtitle: 'שבוע של שתייה מלאה', target: 7, points: 100, participants: 342 },
      { id: 'smart-steps', emoji: '🚶', title: '+1,000 צעדים ביום', subtitle: 'אתגר חכם לפי הממוצע שלך', target: 7, points: 120, participants: 0 },
      { id: 'smart-workouts', emoji: '🏋️', title: 'כל האימונים השבוע', subtitle: 'אתגר חכם לפי התוכנית שלך', target: 3, points: 120, participants: 0 },
      { id: 'smart-sleep', emoji: '🌙', title: 'שינה של 7.5+ שעות', subtitle: 'אתגר חכם לפי השינה שלך', target: 7, points: 100, participants: 0 },
      { id: 'smart-protein', emoji: '🥚', title: 'ארוחת בוקר עשירה בחלבון', subtitle: '25 גרם חלבון לפחות, 5 ימים', target: 5, points: 80, participants: 0 },
    ],
    memberships: [
      { challengeId: 'steps10k', progress: 4 },
      { challengeId: 'water8', progress: 5 },
    ],
  }
}
