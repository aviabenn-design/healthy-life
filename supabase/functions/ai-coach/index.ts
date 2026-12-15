// Supabase Edge Function: AI coach powered by Claude.
// The Anthropic API key lives only here, as the secret ANTHROPIC_API_KEY.
// mode "chat": answers questions using the user's day as context.
// mode "scan": recognises a meal photo and returns calories and macros as JSON.

const MODEL = 'claude-sonnet-5-5'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const COACH = `את/ה עוזר/ת תזונה וכושר באפליקציה לאורח חיים בריא.
עני/ה בעברית, בחום ובקצרה (עד 4 משפטים), עם המלצה מעשית אחת לפחות.
השתמש/י בנתוני המשתמש שמופיעים בהקשר. אל תאבחן/י מצבים רפואיים; במקרה של תסמינים, הפנה/י לרופא/ה.`

const SCAN = `Identify the meal in the photo and estimate its nutrition for the visible portion.
Reply with JSON only, no other text: {"name": "<short Hebrew name>", "kcal": int, "protein": int, "carbs": int, "fat": int}`

async function claude(body: unknown) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': Deno.env.get('ANTHROPIC_API_KEY') ?? '',
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${await res.text()}`)
  const data = await res.json()
  return (data.content ?? []).map((c: { text?: string }) => c.text ?? '').join('')
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const body = await req.json()
    if (body.mode === 'scan') {
      const text = await claude({
        model: MODEL, max_tokens: 300, system: SCAN,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: body.mediaType ?? 'image/jpeg', data: body.image } },
          { type: 'text', text: 'What is this meal?' },
        ] }],
      })
      const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
      return Response.json(json, { headers: cors })
    }
    const messages = (body.messages ?? [])
      .filter((m: { role: string; content: string }) => m.role === 'user' || m.role === 'assistant')
      .slice(-12)
    while (messages.length && messages[0].role !== 'user') messages.shift()
    const reply = await claude({
      model: MODEL, max_tokens: 500,
      system: `${COACH}\n\nנתוני המשתמש להיום:\n${String(body.context ?? '').slice(0, 2000)}`,
      messages,
    })
    return Response.json({ reply }, { headers: cors })
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors })
  }
})
