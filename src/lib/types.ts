import type { Answers } from './onboarding'

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface Profile {
  name: string
  kcalGoal: number
  proteinGoal: number
  carbsGoal: number
  fatGoal: number
  waterGoal: number // glasses (250ml)
  stepsGoal: number
  sleepGoal: number // hours
  workoutsPerWeek: number
  weightGoal: number
  onboarded?: boolean
  answers?: Answers // the onboarding questionnaire
  plan?: WorkoutPlan[] // the personal weekly plan, in order
  coach?: CoachNotes // what the AI wrote for this person after the questionnaire
}

export interface CoachNotes {
  source: 'ai' | 'rules'
  summary: string
  nutritionTips: string[]
  sampleDay: { meal: string; items: string; kcal: number }[]
  createdAt: string
}

export interface Meal {
  id: string
  day: string // YYYY-MM-DD
  slot: MealSlot
  name: string
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export interface DailyLog {
  day: string
  steps: number
  water: number // glasses
  sleep: number // hours
}

export interface WorkoutDone {
  id: string
  day: string
  workoutKey: string
  minutes: number
  kcal: number
}

export interface WeightEntry {
  id: string
  day: string
  kg: number
}

export interface Challenge {
  id: string
  emoji: string
  title: string
  subtitle: string
  target: number
  points: number
  participants: number
}

export interface ChallengeMember {
  challengeId: string
  progress: number
}

export interface AppData {
  profile: Profile
  logs: DailyLog[]
  meals: Meal[]
  workouts: WorkoutDone[]
  weights: WeightEntry[]
  challenges: Challenge[]
  memberships: ChallengeMember[]
}

export interface Exercise {
  name: string
  sets: string
}

export interface WorkoutPlan {
  key: string
  emoji: string
  title: string
  minutes: number
  level: string
  exercises: Exercise[]
}
