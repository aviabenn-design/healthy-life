import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import {
  DEFAULT_ANSWERS, ageOf, applyTargets, buildPlan, calcTargets,
  type Answers, type Condition, type Pref,
} from '../lib/onboarding'
import { LIMIT_NAMES, type Limit } from '../lib/exercises'
import { LogoMark } from '../components/Logo'
import { fmt } from '../components/ui'
import { track } from '../lib/analytics'
import { aiPlan } from '../lib/ai'
import type { CoachNotes, WorkoutPlan } from '../lib/types'

type Opt<T> = [T, string, string?] // value, label, hint

function Chips<T extends string | number>({ value, options, onChange }: { value: T; options: Opt<T>[]; onChange(v: T): void }) {
  return (
    <div className="ob-chips" role="radiogroup">
      {options.map(([v, label, hint]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v}
          className={`ob-chip ${value === v ? 'on' : ''}`} onClick={() => onChange(v)}>
          <b>{label}</b>{hint && <span>{hint}</span>}
        </button>
      ))}
    </div>
  )
}

/** Multi-select; picking the "none" option clears the others. */
function Multi<T extends string>({ value, options, onChange, none }: { value: T[]; options: Opt<T>[]; onChange(v: T[]): void; none?: string }) {
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v])
  return (
    <div className="ob-chips" role="group">
      {options.map(([v, label, hint]) => (
        <button key={v} type="button" aria-pressed={value.includes(v)} className={`ob-chip ${value.includes(v) ? 'on' : ''}`} onClick={() => toggle(v)}>
          <b>{label}</b>{hint && <span>{hint}</span>}
        </button>
      ))}
      {none && (
        <button type="button" aria-pressed={value.length === 0} className={`ob-chip ${value.length === 0 ? 'on' : ''}`} onClick={() => onChange([])}>
          <b>{none}</b>
        </button>
      )}
    </div>
  )
}

function Stepper({ label, value, onChange, step = 1, min, max, unit }: {
  label: string; value: number; onChange(v: number): void; step?: number; min: number; max: number; unit: string
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, +v.toFixed(1))))
  return (
    <div className="ob-stepper">
      <label>{label}</label>
      <div className="row">
        <button type="button" className="round dark" onClick={() => set(value - step)} aria-label={`פחות ${label}`}>−</button>
        <input className="input ob-num" inputMode="decimal" value={value} aria-label={label}
          onChange={e => { const n = Number(e.target.value); if (!Number.isNaN(n)) onChange(n) }}
          onBlur={() => set(value)} />
        <span className="mute small" style={{ minWidth: 34 }}>{unit}</span>
        <button type="button" className="round dark" onClick={() => set(value + step)} aria-label={`יותר ${label}`}>+</button>
      </div>
    </div>
  )
}

function Q({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="ob-q">
      <h3>{title}</h3>
      {hint && <p className="mute small">{hint}</p>}
      {children}
    </div>
  )
}

export function Onboarding({ onDone, onCancel }: { onDone(): void; onCancel?: () => void }) {
  const { data, completeOnboarding } = useStore()
  const [a, setA] = useState<Answers>(() => data.profile.answers ?? { ...DEFAULT_ANSWERS, firstName: data.profile.name })
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA(x => ({ ...x, [k]: v }))
  const year = new Date().getFullYear()
  const age = ageOf(a)
  const tooYoung = age < 16
  const bmi = a.weightKg / (a.heightCm / 100) ** 2

  const steps: { title: string; body: ReactNode; ok?: boolean }[] = [
    {
      title: 'נעים להכיר 👋',
      ok: !!a.firstName.trim() && !tooYoung && a.heightCm >= 120 && a.weightKg >= 30,
      body: <>
        <Q title="איך קוראים לך?"><input className="input" value={a.firstName} onChange={e => set('firstName', e.target.value)} placeholder="שם פרטי" /></Q>
        <Q title="מין" hint="לחישוב קצב חילוף החומרים בלבד">
          <Chips value={a.sex} onChange={v => set('sex', v)} options={[['female', 'נקבה'], ['male', 'זכר'], ['other', 'אחר / מעדיפ/ה לא לציין']]} />
        </Q>
        <Stepper label="שנת לידה" value={a.birthYear} onChange={v => set('birthYear', Math.round(v))} min={1930} max={year} unit="" />
        {tooYoung && <div className="demo-banner">האפליקציה מיועדת לגילאי 16 ומעלה.</div>}
        <Stepper label="גובה" value={a.heightCm} onChange={v => set('heightCm', v)} min={120} max={220} unit="ס״מ" />
        <Stepper label="משקל" value={a.weightKg} onChange={v => set('weightKg', v)} step={0.5} min={30} max={250} unit="ק״ג" />
      </>,
    },
    {
      title: 'מה המטרה שלך?',
      body: <>
        <Chips value={a.goal} onChange={v => set('goal', v)} options={[
          ['lose', 'ירידה במשקל', 'גירעון קלורי מתון ופעילות'],
          ['gain', 'עלייה במשקל', 'עודף קלורי הדרגתי ואימוני כוח'],
          ['muscle', 'בניית שריר', 'עודף קלורי קטן והרבה חלבון'],
          ['fitness', 'כושר וסיבולת', 'יותר אירובי ואנרגיה'],
          ['health', 'שמירה ובריאות', 'שגרה מאוזנת וקבועה'],
        ]} />
        {bmi < 18.5 && a.goal === 'lose' && (
          <div className="demo-banner">לפי הגובה והמשקל שלך (BMI {bmi.toFixed(1)}), ירידה במשקל לא מומלצת. אולי "עלייה במשקל" או "שמירה ובריאות"?</div>
        )}
        {(a.goal === 'lose' || a.goal === 'gain' || a.goal === 'muscle') && (
          <Stepper label="משקל יעד" value={a.targetWeightKg ?? a.weightKg} onChange={v => set('targetWeightKg', v)} step={0.5} min={30} max={250} unit="ק״ג" />
        )}
      </>,
    },
    {
      title: 'השגרה היומית',
      body: <>
        <Q title="איך נראה רוב היום שלך?">
          <Chips value={a.job} onChange={v => set('job', v)} options={[
            ['sitting', 'בעיקר בישיבה', 'משרד, לימודים, מחשב'],
            ['mixed', 'משולב', 'חלק מהיום בישיבה וחלק בתנועה או בעבודה'],
            ['standing', 'הרבה בעמידה והליכה', 'מכירות, הוראה, שירות'],
            ['physical', 'עבודה פיזית', 'מחסן, בנייה, שליחויות, צבא'],
          ]} />
        </Q>
        <Q title="כמה צעדים את/ה הולך/ת ביום, בערך?">
          <Chips value={a.stepsNow} onChange={v => set('stepsNow', v)} options={[[2500, 'פחות מ־4,000'], [5000, '4,000–6,000'], [7500, '6,000–9,000'], [10000, 'יותר מ־9,000']]} />
        </Q>
        <Q title="כמה עמוס הלו״ז שלך?" hint="המנוע יתאים את האימונים לימים העמוסים">
          <Chips value={a.busy} onChange={v => set('busy', v)} options={[['steady', 'קבוע וצפוי'], ['changing', 'משתנה משבוע לשבוע'], ['very', 'עמוס מאוד']]} />
        </Q>
      </>,
    },
    {
      title: 'אימונים',
      body: <>
        <Q title="ניסיון באימונים">
          <Chips value={a.level} onChange={v => set('level', v)} options={[['beginner', 'מתחיל/ה', 'כמעט לא מתאמנ/ת'], ['intermediate', 'בינוני', 'מתאמנ/ת חלק מהזמן'], ['advanced', 'מנוסה', 'מתאמנ/ת באופן קבוע']]} />
        </Q>
        <Q title="כמה ימים בשבוע תוכל/י להתאמן?">
          <Chips value={a.days} onChange={v => set('days', v)} options={[1, 2, 3, 4, 5, 6].map(n => [n, String(n)] as Opt<number>)} />
        </Q>
        <Q title="כמה זמן לאימון?">
          <Chips value={a.minutes} onChange={v => set('minutes', v)} options={[[20, '20 דק׳'], [30, '30 דק׳'], [45, '45 דק׳'], [60, '60 דק׳']]} />
        </Q>
        <Q title="איפה תתאמנ/י?">
          <Chips value={a.place} onChange={v => set('place', v)} options={[['gym', 'חדר כושר'], ['home-weights', 'בבית, עם משקולות'], ['home', 'בבית, בלי ציוד'], ['outdoor', 'בחוץ, בפארק']]} />
        </Q>
        <Q title="מה כיף לך?" hint="אפשר לבחור כמה">
          <Multi<Pref> value={a.prefs} onChange={v => set('prefs', v)} options={[['strength', 'כוח ומשקולות'], ['cardio', 'ריצה ואירובי'], ['hiit', 'HIIT'], ['mobility', 'יוגה וגמישות']]} />
        </Q>
      </>,
    },
    {
      title: 'בריאות',
      body: <>
        <Q title="יש כאב או פציעה שצריך להתחשב בהם?" hint="נוריד מהתוכנית תרגילים שמעמיסים על האזור">
          <Multi<Limit> value={a.limits} onChange={v => set('limits', v)} none="אין"
            options={(Object.keys(LIMIT_NAMES) as Limit[]).map(l => [l, LIMIT_NAMES[l]] as Opt<Limit>)} />
          <input className="input" placeholder="פירוט נוסף, לא חובה (למשל: פריצת דיסק, ניתוח בברך לפני שנה)" value={a.limitNote ?? ''}
            onChange={e => set('limitNote', e.target.value.slice(0, 160))} />
        </Q>
        <Q title="יש מצב רפואי רלוונטי?" hint="לא חובה. אם כן, נמליץ להתייעץ עם רופא/ה ונבנה תוכנית עדינה יותר">
          <Multi<Condition> value={a.conditions} onChange={v => set('conditions', v)} none="אין" options={[['pregnancy', 'הריון'], ['heart', 'לב או לחץ דם'], ['diabetes', 'סוכרת'], ['other', 'אחר']]} />
        </Q>
      </>,
    },
    {
      title: 'תזונה',
      body: <>
        <Q title="סוג תזונה">
          <Chips value={a.diet} onChange={v => set('diet', v)} options={[['regular', 'רגילה'], ['vegetarian', 'צמחונית'], ['vegan', 'טבעונית'], ['lowcarb', 'דלת פחמימות'], ['keto', 'קטוגנית']]} />
        </Q>
        <Q title="אלרגיות או רגישויות">
          <Multi<string> value={a.allergies} onChange={v => set('allergies', v)} none="אין" options={[['gluten', 'גלוטן'], ['lactose', 'לקטוז'], ['nuts', 'אגוזים'], ['eggs', 'ביצים'], ['fish', 'דגים']]} />
        </Q>
        <Q title="כמה ארוחות ביום נוח לך?">
          <Chips value={a.mealsPerDay} onChange={v => set('mealsPerDay', v)} options={[[2, '2'], [3, '3'], [4, '4'], [5, '5 ויותר']]} />
        </Q>
      </>,
    },
    {
      title: 'שינה, שתייה ואתגרים',
      body: <>
        <Stepper label="כמה שעות את/ה ישנ/ה בלילה, בממוצע?" value={a.sleepNow} onChange={v => set('sleepNow', v)} step={0.5} min={3} max={12} unit="שעות" />
        <Stepper label="כמה כוסות מים ביום, היום?" value={a.waterNow} onChange={v => set('waterNow', Math.round(v))} min={0} max={20} unit="כוסות" />
        <Q title="איך את/ה אוהב/ת אתגרים?">
          <Chips value={a.social} onChange={v => set('social', v)} options={[['solo', 'לבד, מול עצמי'], ['friends', 'מול חברים'], ['both', 'גם וגם']]} />
        </Q>
      </>,
    },
  ]

  const targets = useMemo(() => calcTargets(a), [a])
  const rulePlan = useMemo(() => buildPlan(a), [a])
  const isSummary = step === steps.length
  const cur = steps[step]

  // On the summary, the AI personalises the plan; the rule-based plan shows meanwhile and stays if the AI is unavailable
  const [ai, setAi] = useState<{ plan: WorkoutPlan[] | null; coach: CoachNotes } | null>(null)
  const [aiState, setAiState] = useState<'idle' | 'working' | 'done' | 'off'>('idle')
  useEffect(() => {
    if (!isSummary) return
    let live = true
    setAi(null)
    setAiState('working')
    aiPlan(a, targets, rulePlan)
      .then(r => { if (!live) return; setAi(r); setAiState(r ? 'done' : 'off') })
      .catch(() => live && setAiState('off'))
    return () => { live = false }
  }, [isSummary]) // eslint-disable-line react-hooks/exhaustive-deps
  const plan = ai?.plan ?? rulePlan

  async function finish() {
    setBusy(true)
    const profile = { ...applyTargets(data.profile, a, targets, plan), coach: ai?.coach }
    await completeOnboarding(profile, a.weightKg)
    track('onboarding_complete', { goal: a.goal, days: a.days, place: a.place, ai: !!ai })
    setBusy(false)
    onDone()
  }

  return (
    <div className="screen ob">
      <div className="between" style={{ marginBottom: 14 }}>
        <div className="row"><LogoMark size={34} /><b className="mute small">שאלון התאמה אישית</b></div>
        {onCancel && <button className="mute small" onClick={onCancel}>סגירה ✕</button>}
      </div>
      <div className="ob-progress" aria-label={`שלב ${Math.min(step + 1, steps.length + 1)} מתוך ${steps.length + 1}`}>
        <i style={{ width: `${(Math.min(step, steps.length) / steps.length) * 100}%` }} />
      </div>

      {!isSummary ? (
        <>
          <div className="title" style={{ marginTop: 18 }}>{cur.title}</div>
          <div className="ob-body">{cur.body}</div>
        </>
      ) : (
        <Summary a={a} t={targets} plan={plan} coach={ai?.coach} aiState={aiState} />
      )}

      <div className="ob-nav">
        {step > 0 && <button className="btn" onClick={() => setStep(s => s - 1)}>חזרה</button>}
        {!isSummary
          ? <button className="btn primary grow" disabled={cur.ok === false} onClick={() => { setStep(s => s + 1); window.scrollTo({ top: 0 }) }}>
            {step === steps.length - 1 ? 'לבניית התוכנית שלי' : 'המשך'}
          </button>
          : <button className="btn primary grow" disabled={busy || aiState === 'working'} onClick={finish}>{busy ? 'שומר…' : aiState === 'working' ? 'ה־AI בונה את התוכנית…' : 'יאללה, מתחילים 💪'}</button>}
      </div>
    </div>
  )
}

function Summary({ a, t, plan, coach, aiState }: {
  a: Answers; t: ReturnType<typeof calcTargets>; plan: WorkoutPlan[]; coach?: CoachNotes; aiState: 'idle' | 'working' | 'done' | 'off'
}) {
  const goalName = { lose: 'ירידה במשקל', gain: 'עלייה במשקל', muscle: 'בניית שריר', fitness: 'כושר וסיבולת', health: 'שמירה ובריאות' }[a.goal]
  return (
    <>
      <div className="title" style={{ marginTop: 18 }}>התוכנית של {a.firstName} ✨</div>
      <div className="subtitle">בנינו אותה מהתשובות שלך: {goalName}, {a.days} אימונים בשבוע של {a.minutes} דקות.</div>
      {aiState === 'working' && <div className="card ai-working">✨ ה־AI עובר על התשובות שלך ומתאים את התוכנית…</div>}
      {coach?.summary && <div className="card ai-note"><b>✨ מהמאמן האישי</b><p>{coach.summary}</p></div>}

      <div className="card hero">
        <div className="between"><h3>יעד יומי</h3><span className="chip">{fmt(t.kcal)} קק״ל</span></div>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: 14, textAlign: 'center' }}>
          <div><div className="big" style={{ fontSize: 22 }}>{t.protein}g</div><div className="mute small">חלבון</div></div>
          <div><div className="big" style={{ fontSize: 22 }}>{t.carbs}g</div><div className="mute small">פחמימה</div></div>
          <div><div className="big" style={{ fontSize: 22 }}>{t.fat}g</div><div className="mute small">שומן</div></div>
        </div>
        <div className="mute small" style={{ marginTop: 12 }}>שריפה במנוחה {fmt(t.bmr)} קק״ל · שריפה יומית משוערת {fmt(t.tdee)} קק״ל</div>
      </div>

      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr', marginBottom: 14 }}>
        <div className="card" style={{ textAlign: 'center', padding: 14 }}><div style={{ fontSize: 22 }}>💧</div><b>{t.waterGlasses} כוסות</b><div className="mute small">{(t.waterGlasses * 0.25).toFixed(1)} ליטר</div></div>
        <div className="card" style={{ textAlign: 'center', padding: 14 }}><div style={{ fontSize: 22 }}>👟</div><b>{fmt(t.steps)}</b><div className="mute small">צעדים</div></div>
        <div className="card" style={{ textAlign: 'center', padding: 14 }}><div style={{ fontSize: 22 }}>🌙</div><b>{t.sleep} שעות</b><div className="mute small">שינה</div></div>
      </div>

      <div className="section">תוכנית האימונים השבועית</div>
      {plan.map((w, i) => (
        <div className="card" key={w.key} style={{ padding: 14 }}>
          <div className="row"><span className="emoji">{w.emoji}</span><div className="grow"><h3>{i + 1}. {w.title}</h3><div className="mute small">{w.minutes} דק׳ · {w.exercises.length} תרגילים</div></div></div>
          <div className="mute small" style={{ marginTop: 8, lineHeight: 1.7 }}>{w.exercises.map(e => e.name).join(' · ')}</div>
        </div>
      ))}

      {coach && coach.sampleDay.length > 0 && <>
        <div className="section">יום תפריט לדוגמה</div>
        <div className="card" style={{ padding: 14 }}>
          {coach.sampleDay.map(m => (
            <div key={m.meal} className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)', gap: 10 }}>
              <div><b>{m.meal}</b><div className="mute small">{m.items}</div></div>
              <span className="chip">{m.kcal}</span>
            </div>
          ))}
        </div>
      </>}
      {coach && coach.nutritionTips.length > 0 && <>
        <div className="section">טיפים לתזונה</div>
        <div className="card" style={{ padding: 14 }}>{coach.nutritionTips.map(n => <div key={n} className="small" style={{ padding: '5px 0' }}>• {n}</div>)}</div>
      </>}
      {t.notes.map(n => <div key={n} className="demo-banner" style={{ textAlign: 'right' }}>{n}</div>)}
      <div className="disclaimer">היעדים הם הערכה כללית לפי נוסחאות מקובלות, ואינם תחליף לייעוץ של דיאטנ/ית או רופא/ה. אפשר לשנות אותם בכל רגע בפרופיל.</div>
    </>
  )
}
