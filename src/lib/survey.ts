import { supabase } from './repo'

export const SURVEY_ROUND = 'v1'
const LS_VISITS = 'bari-survey-visits'
const LS_DONE = `bari-survey-done-${SURVEY_ROUND}`
const LS_LATER = `bari-survey-later-${SURVEY_ROUND}`

export interface SurveyPayload {
  satisfaction: number
  easeOfUse: number
  existingFeatures: Record<string, number | 'unused'>
  futureFeatures: Record<string, number>
  feedbackText: string
}

export function bumpVisitCount(): number {
  try {
    const next = (Number(localStorage.getItem(LS_VISITS)) || 0) + 1
    localStorage.setItem(LS_VISITS, String(next))
    return next
  } catch {
    return 1
  }
}

export function shouldAutoPromptSurvey(): boolean {
  try {
    if (localStorage.getItem(LS_DONE) === '1') return false
    if (localStorage.getItem(LS_LATER) === '1') return false
    const visits = Number(localStorage.getItem(LS_VISITS)) || 0
    return visits >= 3
  } catch {
    return false
  }
}

export function markSurveyLater() {
  try {
    localStorage.setItem(LS_LATER, '1')
  } catch {
    /* ignore */
  }
}

export function markSurveyDone() {
  try {
    localStorage.setItem(LS_DONE, '1')
    localStorage.removeItem(LS_LATER)
  } catch {
    /* ignore */
  }
}

export async function hasSubmittedSurvey(): Promise<boolean> {
  try {
    if (localStorage.getItem(LS_DONE) === '1') return true
  } catch {
    /* ignore */
  }
  if (!supabase) return false
  const { data: userData } = await supabase.auth.getUser()
  const uid = userData.user?.id
  if (!uid) return false
  const { data, error } = await supabase
    .from('user_surveys')
    .select('id')
    .eq('user_id', uid)
    .eq('survey_round', SURVEY_ROUND)
    .maybeSingle()
  if (!error && data?.id) {
    markSurveyDone()
    return true
  }
  return false
}

export async function submitSurvey(payload: SurveyPayload): Promise<'saved' | 'duplicate'> {
  if (!supabase) {
    markSurveyDone()
    return 'saved'
  }
  const { data: userData } = await supabase.auth.getUser()
  const uid = userData.user?.id
  if (!uid) throw new Error('Not signed in')

  const { error } = await supabase.from('user_surveys').insert({
    user_id: uid,
    survey_round: SURVEY_ROUND,
    satisfaction: payload.satisfaction,
    ease_of_use: payload.easeOfUse,
    existing_features: payload.existingFeatures,
    future_features: payload.futureFeatures,
    feedback_text: payload.feedbackText.trim().slice(0, 1000) || null,
  })
  if (error) {
    if (String((error as { code?: string }).code ?? '') === '23505') {
      markSurveyDone()
      return 'duplicate'
    }
    throw error
  }
  markSurveyDone()
  return 'saved'
}
