import { supabase } from './repo'

export interface AdminStats {
  totalUsers: number
  newUsers: number
  dau: number
  wau: number
  mau: number
  workoutsTotal: number
  mealsLogged: number
  dailyLogsCount: number
  challengeJoins: number
  challengeCompleted: number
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
  last_active_day: string | null
  workouts_count: number
  challenges_count: number
  status: string
}

export async function checkIsAdmin(): Promise<boolean> {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('is_admin')
  if (error) return false
  return Boolean(data)
}

export async function fetchAdminStats(daysBack = 30): Promise<AdminStats> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.rpc('admin_dashboard_stats', { days_back: daysBack })
  if (error) throw error
  return data as AdminStats
}

export async function fetchAdminUsers(searchText = ''): Promise<AdminUserRow[]> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.rpc('admin_users_summary', { search_text: searchText })
  if (error) throw error
  return (data ?? []) as AdminUserRow[]
}
