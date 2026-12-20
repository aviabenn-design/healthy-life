/** Calls to the app's AI (the ai-coach Edge Function, which talks to Claude). */
import { useEffect, useState } from 'react'
import { supabase } from './repo'
import { allowedExercises, type Answers, type Targets } from './onboarding'
import type { CoachNotes, WorkoutPlan } from './types'

export type AiStatus = 'connected' | 'not_connected' | 'offline'

let statusCache: Promise<AiStatus> | null = null
/** Whether the AI is connected (the API key is set on the server). Checked once per session. */
export function aiStatus(): Promise<AiStatus> {
  if (!supabase) return Promise.resolve('offline')
  statusCache ??= supabase.functions.invoke('ai-coach', { body: { mode: 'status' } })
    .then(({ data }) => (data?.connected ? 'connected' : 'not_connected') as AiStatus)
    .catch(() => 'offline' as AiStatus)
  return statusCache
}

/** True once the AI is connected (it switches on by itself when the API key is added on the server).
 *  The demo build (no server) keeps its sample answers, so it counts as available. */
export function useAiReady(): boolean {
  const [ready, setReady] = useState(!supabase)
  useEffect(() => { aiStatus().then(s => setReady(s === 'connected' || !supabase)) }, [])
  return ready
}

/** Asks the AI to write the weekly plan, nutrition tips and a sample day for this person.
 *  Targets stay as calculated (safety); the AI may only choose exercises from the allowed list.
 *  Returns null when the AI isn't available, so the rule-based plan is used instead. */
export async function aiPlan(a: Answers, t: Targets, draft: WorkoutPlan[]): Promise<{ plan: WorkoutPlan[] | null; coach: CoachNotes } | null> {
  if (!supabase || (await aiStatus()) !== 'connected') return null
  const allowed = allowedExercises(a)
  const { data, error } = await supabase.functions.invoke('ai-coach', {
    body: {
      mode: 'plan', days: draft.length, minutes: a.minutes,
      answers: { ...a, firstName: a.firstName.slice(0, 30) },
      targets: { kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat, waterGlasses: t.waterGlasses, steps: t.steps, sleep: t.sleep, notes: t.notes },
      allowed,
      draft: draft.map(w => ({ title: w.title, exercises: w.exercises.map(e => `${e.name} ${e.sets}`) })),
    },
  })
  if (error || !data || data.error) return null
  const level = draft[0]?.level ?? ''
  const plan: WorkoutPlan[] | null = Array.isArray(data.plan)
    ? data.plan.map((w: { title: string; emoji: string; exercises: { name: string; sets: string }[] }, i: number) => ({
      key: `ai-${i + 1}`, emoji: w.emoji, title: w.title, minutes: a.minutes, level, exercises: w.exercises,
    }))
    : null
  return {
    plan,
    coach: {
      source: 'ai', summary: data.summary ?? '', nutritionTips: data.nutritionTips ?? [],
      sampleDay: data.sampleDay ?? [], createdAt: new Date().toISOString(),
    },
  }
}

export interface ChatMsg { role: 'user' | 'assistant'; content: string }

/** One free-form chat turn. Throws 'not_connected' when the AI key isn't set yet. */
export async function aiChat(messages: ChatMsg[], context: string, today: string): Promise<string> {
  if (!supabase) throw new Error('offline')
  const { data, error } = await supabase.functions.invoke('ai-coach', { body: { mode: 'chat', messages, context, today } })
  if (data?.error === 'not_connected' || (await aiStatus()) === 'not_connected') throw new Error('not_connected')
  if (error || !data?.reply) throw error ?? new Error('empty')
  return data.reply
}
