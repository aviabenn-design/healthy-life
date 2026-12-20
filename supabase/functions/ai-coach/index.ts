// Supabase Edge Function: the app's AI, powered by Claude.
// The Anthropic API key lives only here, as the secret ANTHROPIC_API_KEY.
// mode "status": tells the app whether the AI is connected.
// mode "chat":   free conversation; the user's profile, plan and today's data are the context.
// mode "plan":   after the questionnaire, writes the personal weekly plan, nutrition tips and a sample day.
// mode "scan":   recognises a meal photo and returns calories and macros as JSON.

const MODEL = 'claude-sonnet-5-5'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const COACH = `את/ה BARI, מאמן/ת כושר ותזונה אישי/ת באפליקציה לאורח חיים בריא.
- עני/ה בעברית טבעית, בגובה העיניים, ובהתאם למה שהמשתמש שאל בפועל. לא תבנית קבועה.
- התבסס/י על הנתונים האישיים שבהקשר: המטרה, היעדים, תוכנית האימונים, מה שנאכל היום, אלרגיות, סוג תזונה ופציעות. אל תמליץ/י על מזון שהמשתמש אלרגי אליו או שלא מתאים לתזונה שלו, ואל תציע/י תרגילים שמעמיסים על אזור פגוע.
- ברירת מחדל: תשובה קצרה (2-6 משפטים) עם צעד מעשי. אם ביקשו תפריט, מתכון, אימון או הסבר מפורט, אפשר להאריך ולהשתמש ברשימה קצרה.
- אל תאבחן/י מצבים רפואיים ואל תמליץ/י על תרופות או תוספים במינונים. בתסמינים (כאב בחזה, סחרחורת, כאב חד) הפנה/י לרופא/ה.
- אל תעודד/י הרעבה, צומות קיצוניים, ירידה של יותר מקילו בשבוע או אימון דרך כאב.
- אם שואלים משהו שלא קשור לבריאות, כושר, תזונה, שינה או האפליקציה, עני/ה בקצרה והחזר/י בעדינות לנושא.`

const PLANNER = `You are a certified personal trainer and dietitian writing a personal plan for a fitness app.
Write all user-facing text in natural Hebrew. Reply with JSON only, no other text, in exactly this shape:
{"summary": string, "plan": [{"title": string, "emoji": string, "exercises": [{"name": string, "sets": string}]}],
 "nutritionTips": [string], "sampleDay": [{"meal": string, "items": string, "kcal": int}]}
Rules:
- "plan" has exactly the requested number of sessions, one per training day, in a sensible order (no two hard sessions on the same muscles back to back).
- Use ONLY exercise names from the allowed list, copied exactly. Each session fits the requested minutes: 4 exercises for 20 min, 5 for 30, 6 for 45, 7 for 60.
- "sets" is like "3×12", "4×8-10", "30 שנ׳" for timed moves, or "20 דק׳" for cardio. Match the level and the goal.
- Respect injuries, medical conditions and pregnancy: gentle, no impact when the context says so.
- The calorie and macro targets were already calculated and are fixed. Do not change them; the sample day must add up to roughly the calorie target, split into the requested number of meals, and fit the diet and allergies.
- "summary": 2-3 warm sentences addressed to the person by first name, explaining the logic of the plan.
- "nutritionTips": 3-4 short, specific tips for this person.`

const SCAN = `Identify the meal in the photo and estimate its nutrition for the visible portion.
Reply with JSON only, no other text: {"name": "<short Hebrew name>", "kcal": int, "protein": int, "carbs": int, "fat": int}`

const key = () => Deno.env.get('ANTHROPIC_API_KEY') ?? ''

async function claude(body: Record<string, unknown>) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, ...body }),
  })
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${await res.text()}`)
  const data = await res.json()
  return (data.content ?? []).map((c: { text?: string }) => c.text ?? '').join('')
}

const jsonOf = (text: string) => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
const str = (v: unknown, max = 400) => String(v ?? '').slice(0, max)

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const body = await req.json()
    if (body.mode === 'status') return Response.json({ connected: !!key() }, { headers: cors })
    if (!key()) return Response.json({ error: 'not_connected' }, { status: 503, headers: cors })

    if (body.mode === 'scan') {
      const text = await claude({
        max_tokens: 300, system: SCAN,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: body.mediaType ?? 'image/jpeg', data: body.image } },
          { type: 'text', text: 'What is this meal?' },
        ] }],
      })
      return Response.json(jsonOf(text), { headers: cors })
    }

    if (body.mode === 'plan') {
      const allowed: string[] = (body.allowed ?? []).map((e: { name: string }) => e.name)
      const days = Math.min(7, Math.max(1, Number(body.days) || 3))
      const text = await claude({
        max_tokens: 3000, system: PLANNER,
        messages: [{ role: 'user', content: JSON.stringify({
          sessions: days, minutesPerSession: body.minutes, answers: body.answers, targets: body.targets,
          allowedExercises: body.allowed, ruleBasedDraft: body.draft,
        }) }],
      })
      const out = jsonOf(text)
      // Keep only what's valid: known exercise names, the right number of sessions
      const plan = (Array.isArray(out.plan) ? out.plan : []).slice(0, days).map((w: Record<string, unknown>) => ({
        title: str(w.title, 40), emoji: str(w.emoji, 4) || '💪',
        exercises: (Array.isArray(w.exercises) ? w.exercises : [])
          .filter((e: { name?: string }) => allowed.includes(String(e.name)))
          .slice(0, 8)
          .map((e: { name: string; sets?: string }) => ({ name: e.name, sets: str(e.sets, 20) || '3×12' })),
      })).filter((w: { exercises: unknown[] }) => w.exercises.length >= 3)
      return Response.json({
        plan: plan.length === days ? plan : null,
        summary: str(out.summary, 600),
        nutritionTips: (Array.isArray(out.nutritionTips) ? out.nutritionTips : []).slice(0, 5).map((t: unknown) => str(t, 200)),
        sampleDay: (Array.isArray(out.sampleDay) ? out.sampleDay : []).slice(0, 6).map((m: Record<string, unknown>) => ({
          meal: str(m.meal, 30), items: str(m.items, 200), kcal: Math.round(Number(m.kcal) || 0),
        })),
      }, { headers: cors })
    }

    // chat
    const messages = (body.messages ?? [])
      .filter((m: { role: string; content: string }) => (m.role === 'user' || m.role === 'assistant') && m.content)
      .slice(-16)
      .map((m: { role: string; content: string }) => ({ role: m.role, content: str(m.content, 2000) }))
    while (messages.length && messages[0].role !== 'user') messages.shift()
    const reply = await claude({
      max_tokens: 900,
      system: `${COACH}\n\nהיום: ${str(body.today, 40)}\n\nמה שידוע על המשתמש:\n${str(body.context, 6000)}`,
      messages,
    })
    return Response.json({ reply }, { headers: cors })
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors })
  }
})
