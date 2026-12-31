import { supabase } from './repo'

export interface AdminStats {
  rangeStart?: string
  rangeEnd?: string
  hasEventTracking?: boolean
  totalUsers: number
  newUsers: number
  prevNewUsers?: number
  dau: number
  wau: number
  mau: number
  returningUsers?: number
  inactiveUsers?: number
  totalSessions?: number
  prevSessions?: number
  workoutsTotal: number
  prevWorkouts?: number
  mealsLogged: number
  dailyLogsCount: number
  challengeJoins: number
  challengeCompleted: number
  workoutPlansGenerated?: number
  workoutPlansViewed?: number
  workoutPlansModified?: number
  workoutPlansAccepted?: number
  nutritionPlansGenerated?: number
  nutritionPlansViewed?: number
  nutritionPlansModified?: number
  nutritionPlansAccepted?: number
  preferencesUpdated?: number
  planAdjustments?: number
  feedbackSubmitted?: number
  adjustmentCategories?: { category: string; cnt: number }[]
  popularChallenges: {
    id: string
    emoji: string
    title: string
    target: number
    participants: number
    completed: number
  }[]
  activitySeries: { day: string; active_users: number; workouts: number }[]
  registrationsSeries: { day: string; registrations: number }[]
}

export interface AdminUserRow {
  user_id: string
  created_at: string
  last_login_at?: string | null
  last_active_day: string | null
  sessions_count?: number
  workout_plans_count?: number
  nutrition_plans_count?: number
  workouts_count: number
  adjustments_count?: number
  challenges_count: number
  status: string
}

export interface AdminUserActivity {
  userId: string
  createdAt: string
  hasWorkoutPlan: boolean
  hasNutritionPlan: boolean
  workoutsCount: number
  challengesCount: number
  timeline: {
    ts: string
    type: string
    category: string
    meta?: Record<string, unknown>
  }[]
}

export async function checkIsAdmin(): Promise<boolean> {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('is_admin')
  if (error) return false
  return Boolean(data)
}

export async function fetchAdminStats(daysBack = 30, startDate?: string, endDate?: string): Promise<AdminStats> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.rpc('admin_dashboard_stats', {
    days_back: daysBack,
    start_date: startDate || null,
    end_date: endDate || null,
  })
  if (!error) return data as AdminStats
  // Fallback if analytics_and_admin_v2.sql hasn't been executed in Supabase yet
  if (String(error.message ?? '').includes('schema cache')) {
    const legacy = await supabase.rpc('admin_dashboard_stats', { days_back: daysBack })
    if (legacy.error) throw legacy.error
    return { ...(legacy.data as AdminStats), hasEventTracking: false }
  }
  throw error
}

export async function fetchAdminUsers(searchText = ''): Promise<AdminUserRow[]> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.rpc('admin_users_summary', { search_text: searchText })
  if (error) throw error
  return (data ?? []) as AdminUserRow[]
}

export interface AdminSurveySummary {
  round: string
  totalResponses: number
  avgSatisfaction: number | null
  avgEaseOfUse: number | null
}

export async function fetchAdminSurveySummary(round = 'v1'): Promise<AdminSurveySummary | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('admin_survey_summary', { p_round: round })
  if (error) return null
  return (data ?? null) as AdminSurveySummary | null
}

export async function fetchAdminUserActivity(userPrefix: string): Promise<AdminUserActivity | null> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.rpc('admin_user_activity', { target_user_prefix: userPrefix })
  if (error) throw error
  return (data ?? null) as AdminUserActivity | null
}
