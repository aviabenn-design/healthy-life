import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { supabase } from '../lib/repo'
import { adaptToday, lifestyleScore, logFor, mealsOn, totals, weekAverages, workoutsThisWeek } from '../lib/engine'
import { FOODS } from '../lib/demo'
import type { MealSlot } from '../lib/types'
import { Sheet } from '../components/ui'

interface Msg { role: 'user' | 'assistant'; content: string }
interface Scan { name: string; kcal: number; protein: number; carbs: number; fat: number }

const QUICK = ['כמה חלבון ביום?', 'מה לאכול לפני אימון?', 'יש לי רק 20 דק׳', 'סיכום היום שלי']

/** Everything the coach needs to know about today, as plain text. */
function useContextText() {
  const { data, day } = useStore()
  const p = data.profile
  const log = logFor(data, day)
  const t = totals(mealsOn(data, day))
  const a = weekAverages(data, day)
  return [
    `שם: ${p.name}. Lifestyle Score היום: ${lifestyleScore(data, day)}.`,
    `יעדים: ${p.kcalGoal} קק״ל, ${p.proteinGoal} גרם חלבון, ${p.waterGoal} כוסות מים, ${p.stepsGoal} צעדים, ${p.sleepGoal} שעות שינה, ${p.workoutsPerWeek} אימונים בשבוע.`,
    `היום: ${t.kcal} קק״ל, ${t.protein} גרם חלבון, ${log.water} כוסות, ${log.steps} צעדים, ${log.sleep} שעות שינה. אימונים השבוע: ${workoutsThisWeek(data, day).length}.`,
    `ממוצע 7 ימים: ${a.steps} צעדים, ${a.sleep} שעות שינה, ${a.kcal} קק״ל.`,
    `התאמת המנוע להיום: ${adaptToday(data, day, true).message}`,
  ].join('\n')
}

/** Used when the AI service isn't connected yet, so the demo still answers. */
function localReply(q: string, ctx: ReturnType<typeof useStore>): string {
  const { data, day } = ctx
  const p = data.profile
  const t = totals(mealsOn(data, day))
  if (q.includes('חלבון')) return `היעד שלך הוא ${p.proteinGoal} גרם חלבון ביום. אכלת עד עכשיו ${t.protein} גרם, אז נשארו ${Math.max(0, p.proteinGoal - t.protein)} גרם. סלמון, קוטג׳ או יוגורט חלבון ישלימו את זה בקלות.`
  if (q.includes('לפני אימון')) return 'שעה-שעתיים לפני: פחמימה קלה עם מעט חלבון, למשל בננה עם יוגורט או פרוסה עם חמאת בוטנים. ואל תשכחי כוס מים.'
  if (q.includes('20')) return 'אין בעיה! הכנתי לך HIIT + בטן של 20 דקות: ברפי, מטפס הרים, קפיצות סקוואט, פלאנק והרמות רגליים. אפשר להתחיל מלשונית האימונים.'
  if (q.includes('סיכום')) {
    const log = logFor(data, day)
    return `סיכום היום: Lifestyle Score ${lifestyleScore(data, day)}. אכלת ${t.kcal} מתוך ${p.kcalGoal} קק״ל, שתית ${log.water} כוסות, הלכת ${log.steps.toLocaleString('he-IL')} צעדים וישנת ${log.sleep} שעות.`
  }
  return 'אני כאן לעזור עם תזונה, אימונים ושינה. אפשר לשאול למשל מה לאכול בערב כדי להשלים חלבון.'
}

export function AiSheet({ onClose, startWithScan }: { onClose(): void; startWithScan?: boolean }) {
  const store = useStore()
  const contextText = useContextText()
  const [msgs, setMsgs] = useState<Msg[]>([{ role: 'assistant', content: `היי ${store.data.profile.name}! אני העוזר האישי שלך ✨ אפשר לשאול אותי כל דבר על תזונה, אימונים ושינה, או לצלם ארוחה.` }])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [scan, setScan] = useState<Scan | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, busy, scan])
  useEffect(() => { if (startWithScan) fileRef.current?.click() }, [startWithScan])

  async function send(text: string) {
    if (!text.trim() || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: text }]
    setMsgs(next)
    setInput('')
    setBusy(true)
    let reply: string
    try {
      if (!supabase) throw new Error('offline')
      const { data, error } = await supabase.functions.invoke('ai-coach', {
        body: { mode: 'chat', context: contextText, messages: next.slice(-12) },
      })
      if (error || !data?.reply) throw error ?? new Error('empty')
      reply = data.reply
    } catch {
      reply = localReply(text, store)
    }
    setMsgs(m => [...m, { role: 'assistant', content: reply }])
    setBusy(false)
  }

  async function onPhoto(file: File) {
    setMsgs(m => [...m, { role: 'user', content: '📷 צילום ארוחה' }])
    setBusy(true)
    let result: Scan
    try {
      if (!supabase) throw new Error('offline')
      const b64 = await new Promise<string>((res, rej) => {
        const r = new FileReader()
        r.onload = () => res(String(r.result).split(',')[1])
        r.onerror = rej
        r.readAsDataURL(file)
      })
      const { data, error } = await supabase.functions.invoke('ai-coach', {
        body: { mode: 'scan', image: b64, mediaType: file.type || 'image/jpeg' },
      })
      if (error || !data?.name) throw error ?? new Error('empty')
      result = data
    } catch {
      result = FOODS[Math.floor(Math.random() * 6)] // demo recognition
    }
    setScan(result)
    setMsgs(m => [...m, { role: 'assistant', content: `זיהיתי: ${result.name}\n${result.kcal} קק״ל · חלבון ${result.protein}g · פחמימה ${result.carbs}g · שומן ${result.fat}g` }])
    setBusy(false)
  }

  async function addScan(slot: MealSlot) {
    if (!scan) return
    await store.addMeal({ ...scan, slot })
    setScan(null)
  }

  return (
    <Sheet title="✨ עוזר AI אישי" onClose={onClose}>
      <div className="chat">
        {msgs.map((m, i) => <div key={i} className={`msg ${m.role === 'user' ? 'me' : 'ai'}`}>{m.content}</div>)}
        {busy && <div className="msg ai mute">חושב…</div>}
        {scan && (
          <div className="seg">
            {([['breakfast', 'בוקר'], ['lunch', 'צהריים'], ['dinner', 'ערב'], ['snack', 'נשנוש']] as const).map(([s, l]) => (
              <button key={s} onClick={() => addScan(s)} style={{ fontSize: 12 }}>+ ל{l}</button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="quick">
        <button onClick={() => fileRef.current?.click()}>📷 צילום ארוחה</button>
        {QUICK.map(q => <button key={q} onClick={() => send(q)}>{q}</button>)}
      </div>
      <form className="row" onSubmit={e => { e.preventDefault(); send(input) }}>
        <input className="input" placeholder="שאלה לעוזר…" value={input} onChange={e => setInput(e.target.value)} />
        <button className="round pink" type="submit" aria-label="שליחה">↑</button>
      </form>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
        onChange={e => { const f = e.target.files?.[0]; if (f) onPhoto(f); e.target.value = '' }} />
      <div className="disclaimer">ההמלצות כלליות ואינן תחליף לייעוץ של דיאטנ/ית או רופא/ה</div>
    </Sheet>
  )
}
