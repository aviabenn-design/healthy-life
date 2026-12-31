import { useState } from 'react'
import { Sheet } from '../components/ui'
import { markSurveyLater, submitSurvey } from '../lib/survey'

const SATISFACTION_LABELS = ['כלל לא מרוצה', 'במידה מועטה', 'במידה בינונית', 'מרוצה', 'מרוצה מאוד']
const EASE_LABELS = ['קשה מאוד', 'קשה', 'סביר', 'קל', 'קל מאוד']
const INTEREST_LABELS = ['לא מעניין אותי', 'עניין מועט', 'עניין בינוני', 'מעניין', 'מעניין מאוד']

const EXISTING_FEATURES = [
  { key: 'workout_plan', title: 'תוכנית אימונים אישית', desc: 'קבלת תוכנית אימונים המותאמת להגדרות ולמטרות שלך' },
  { key: 'workout_shorten', title: 'התאמת אימון לזמן פנוי', desc: 'אפשרות לקצר את האימון בהתאם לזמן שעומד לרשותך' },
  { key: 'nutrition_plan', title: 'תוכנית תזונה אישית', desc: 'קבלת תוכנית המותאמת להעדפות ולהגדרות שלך' },
  { key: 'daily_tracking', title: 'מעקב יומי', desc: 'תיעוד ומעקב אחר הפעילות וההתקדמות שלך' },
  { key: 'challenges', title: 'אתגרים אישיים וחברתיים', desc: 'הצטרפות לאתגרים ומעקב אחר ההתקדמות בהם' },
  { key: 'goals_prefs', title: 'הגדרת מטרות והעדפות', desc: 'התאמת חוויית השימוש לצרכים ולהעדפות שלך' },
]

const FUTURE_FEATURES = [
  { key: 'progress_charts', title: 'מעקב התקדמות לאורך זמן', desc: 'גרפים ותצוגה מסודרת של השיפור והפעילות שלך לאורך תקופות' },
  { key: 'smart_adaptation', title: 'התאמה חכמה של תוכניות', desc: 'עדכון תוכניות האימונים והתזונה בהתאם לשינויים בהעדפות, בזמינות ובמשוב שלך' },
  { key: 'reminders', title: 'תזכורות אישיות', desc: 'קבלת תזכורות לגבי אימונים, מעקב יומי והיעדים שהגדרת' },
  { key: 'personal_recs', title: 'המלצות אישיות', desc: 'הצעות לפעילויות ותוכניות בהתאם להרגלי השימוש ולהעדפות שלך' },
  { key: 'periodic_summary', title: 'סיכום פעילות תקופתי', desc: 'סיכום שבועי או חודשי של הפעילות והשימוש שלך במערכת' },
]

export function UsabilitySurveySheet({ onClose, onSubmitted }: { onClose(): void; onSubmitted(msg: string): void }) {
  const [satisfaction, setSatisfaction] = useState<number>(0)
  const [easeOfUse, setEaseOfUse] = useState<number>(0)
  const [existing, setExisting] = useState<Record<string, number | 'unused'>>({})
  const [future, setFuture] = useState<Record<string, number>>({})
  const [feedbackText, setFeedbackText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = satisfaction > 0 && easeOfUse > 0 && !saving

  async function handleSubmit() {
    if (!canSubmit) return
    setSaving(true)
    setError(null)
    try {
      const res = await submitSurvey({
        satisfaction,
        easeOfUse,
        existingFeatures: existing,
        futureFeatures: future,
        feedbackText,
      })
      onSubmitted(res === 'duplicate' ? 'כבר מילאת את הסקר בסבב זה – תודה! 💛' : 'תודה רבה על המשוב! עזרת לנו לשפר את BARI 💛')
      onClose()
    } catch {
      setError('לא הצלחנו לשמור את הסקר כרגע, נסי שוב מאוחר יותר.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet title="עוזרים לנו לשפר את BARI!" onClose={onClose}>
      <p className="mute small" style={{ lineHeight: 1.6, marginBottom: 14 }}>
        השימוש שלך ב־BARI עוזר לנו להבין מה עובד טוב ומה אפשר לשפר. נשמח להקדיש כדקה למספר שאלות קצרות שיעזרו לנו להפוך את המערכת לשימושית ונוחה יותר עבורך.
      </p>

      {/* Q1 */}
      <div className="card" style={{ padding: 14 }}>
        <h3>1. עד כמה את/ה מרוצה מהשימוש במערכת BARI?</h3>
        <div className="seg" style={{ marginTop: 10 }}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" className={satisfaction === n ? 'on' : ''} onClick={() => setSatisfaction(n)} aria-label={SATISFACTION_LABELS[n - 1]}>
              {n}
            </button>
          ))}
        </div>
        <div className="mute small">{satisfaction ? SATISFACTION_LABELS[satisfaction - 1] : '1 = כלל לא מרוצה · 5 = מרוצה מאוד'}</div>
      </div>

      {/* Q2 */}
      <div className="card" style={{ padding: 14 }}>
        <h3>2. עד כמה קל לך להתמצא במערכת ולהשתמש בפיצ׳רים השונים?</h3>
        <div className="seg" style={{ marginTop: 10 }}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" className={easeOfUse === n ? 'on' : ''} onClick={() => setEaseOfUse(n)} aria-label={EASE_LABELS[n - 1]}>
              {n}
            </button>
          ))}
        </div>
        <div className="mute small">{easeOfUse ? EASE_LABELS[easeOfUse - 1] : '1 = קשה מאוד · 5 = קל מאוד'}</div>
      </div>

      {/* Q3 */}
      <div className="card" style={{ padding: 14 }}>
        <h3>3. עד כמה כל אחד מהפיצ׳רים הקיימים שימושי עבורך?</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
          {EXISTING_FEATURES.map(f => (
            <div key={f.key} style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{f.title}</div>
              <div className="mute small" style={{ marginBottom: 6 }}>{f.desc}</div>
              <div className="seg" style={{ margin: 0, flexWrap: 'wrap', gap: 6 }}>
                {[1, 2, 3, 4, 5].map(n => (
                  <button key={n} type="button" style={{ padding: '6px 10px', fontSize: 13 }}
                    className={existing[f.key] === n ? 'on' : ''}
                    onClick={() => setExisting(prev => ({ ...prev, [f.key]: n }))}>
                    {n}
                  </button>
                ))}
                <button type="button" style={{ padding: '6px 10px', fontSize: 12, flex: 1.6 }}
                  className={existing[f.key] === 'unused' ? 'on' : ''}
                  onClick={() => setExisting(prev => ({ ...prev, [f.key]: 'unused' }))}>
                  לא השתמשתי
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Q4 */}
      <div className="card" style={{ padding: 14 }}>
        <h3>4. עד כמה הפיצ׳רים העתידיים הבאים מעניינים אותך?</h3>
        <div className="mute small" style={{ marginTop: 4 }}>מדובר באפשרויות עתידיות ולא בהכרח בפיצ׳רים שכבר זמינים במערכת.</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
          {FUTURE_FEATURES.map(f => (
            <div key={f.key} style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{f.title}</div>
              <div className="mute small" style={{ marginBottom: 6 }}>{f.desc}</div>
              <div className="seg" style={{ margin: 0 }}>
                {[1, 2, 3, 4, 5].map(n => (
                  <button key={n} type="button" style={{ padding: '6px 8px', fontSize: 13 }}
                    className={future[f.key] === n ? 'on' : ''}
                    onClick={() => setFuture(prev => ({ ...prev, [f.key]: n }))}
                    aria-label={INTEREST_LABELS[n - 1]}>
                    {n}
                  </button>
                ))}
              </div>
              {future[f.key] && <div className="mute" style={{ fontSize: 11, marginTop: 4 }}>{INTEREST_LABELS[future[f.key] - 1]}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Q5 */}
      <div className="card" style={{ padding: 14 }}>
        <h3>5. האם יש משהו שהיית משנה, מוסיף או משפר ב־BARI?</h3>
        <textarea
          className="input"
          rows={3}
          maxLength={1000}
          style={{ marginTop: 8 }}
          placeholder="נשמח לשמוע כל רעיון, הערה או הצעה..."
          value={feedbackText}
          onChange={e => setFeedbackText(e.target.value)}
        />
      </div>

      {error && <div className="err" style={{ marginBottom: 10 }}>{error}</div>}

      <button className="btn primary block" disabled={!canSubmit} onClick={handleSubmit}>
        {saving ? 'שולח…' : 'שליחת המשוב'}
      </button>
      <button
        type="button"
        className="btn block"
        style={{ marginTop: 8 }}
        onClick={() => { markSurveyLater(); onClose() }}
      >
        אולי מאוחר יותר
      </button>
    </Sheet>
  )
}
