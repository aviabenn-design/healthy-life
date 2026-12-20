// Supabase Edge Function: receives steps and sleep from the user's phone
// (an iPhone Shortcut reading Apple Health, which also holds Apple Watch / Garmin / Fitbit data).
// Auth: the personal sync token made in the app (Authorization: Bearer <token>); only its hash is stored.
// Body: { "steps": 8432, "sleep": 7.2, "date": "2026-12-20" }  — every field optional, date defaults to today in Israel.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
}
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: cors })

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('')
}

/** Shortcuts may send numbers as text, with commas, or with units ("7.5 hr", "8,432") */
const num = (v: unknown) => {
  if (v === null || v === undefined || v === '') return undefined
  const n = parseFloat(String(v).replace(/,/g, '').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? n : undefined
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'use POST' }, 405)
  try {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
    if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: 'bad token' }, 401)
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: row } = await sb.from('health_tokens').select('user_id').eq('token_hash', await sha256(token)).maybeSingle()
    if (!row) return json({ error: 'unknown token' }, 401)

    const body = await req.json().catch(() => ({}))
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date ?? '')) ? String(body.date) : today
    const steps = num(body.steps)
    let sleep = num(body.sleep)
    if (sleep !== undefined && sleep > 24) sleep = sleep / 60 // sent in minutes
    const patch: Record<string, number> = {}
    if (steps !== undefined) patch.steps = Math.round(Math.min(100000, Math.max(0, steps)))
    if (sleep !== undefined) patch.sleep = Math.round(Math.min(24, Math.max(0, sleep)) * 10) / 10
    if (!Object.keys(patch).length) return json({ error: 'nothing to save: send steps and/or sleep' }, 400)

    // Keep the day's water (and whatever wasn't sent)
    const { data: existing } = await sb.from('daily_logs').select('*').eq('user_id', row.user_id).eq('day', day).maybeSingle()
    const { error } = await sb.from('daily_logs').upsert({ steps: 0, water: 0, sleep: 0, ...existing, user_id: row.user_id, day, ...patch })
    if (error) throw error
    await sb.from('health_tokens').update({ last_sync_at: new Date().toISOString() }).eq('user_id', row.user_id)
    return json({ ok: true, day, ...patch })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
