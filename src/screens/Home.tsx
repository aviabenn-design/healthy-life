import { useState } from 'react'
import { useStore } from '../lib/store'
import { adaptToday, lifestyleScore, logFor, mealsOn, scoreParts, totals, nextWorkout } from '../lib/engine'
import { addDays, hebrewDate } from '../lib/dates'
import { Bar, Ring, fmt, type Tab } from '../components/ui'
import { WeightSheet } from './Metrics'
import { Logo } from '../components/Logo'
import { HealthSyncSheet, useHealthSync } from './HealthSync'

export function Home({ go, onStartWorkout, onProfile }: { go(t: Tab): void; onStartWorkout(key: string, minutes: number): void; onProfile(): void }) {
  const { data, day, updateLog, showToast } = useStore()
  const [sheet, setSheet] = useState<'weight' | 'sync' | null>(null)
  const lastSync = useHealthSync()
  const [accepted, setAccepted] = useState(false)
  const p = data.profile
  // Until a calendar is connected, 'busy' comes from the questionnaire (very busy schedule)
  const busy = p.answers ? p.answers.busy === 'very' : true
  const log = logFor(data, day)
  const score = lifestyleScore(data, day)
  const delta = score - lifestyleScore(data, addDays(day, -1))
  const parts = scoreParts(data, day)
  const t = totals(mealsOn(data, day))
  const adapt = adaptToday(data, day, busy)
  const next = nextWorkout(data, day)
  const lastWeight = [...data.weights].sort((a, b) => a.day.localeCompare(b.day))
  const w = lastWeight.at(-1)
  const weekAgo = lastWeight.filter(x => x.day <= addDays(day, -7)).at(-1)
  const membership = data.memberships[0]
  const ch = data.challenges.find(c => c.id === membership?.challengeId)

  return (
    <div className="screen">
      <div className="topbar">
        <button className="icon-btn" onClick={onProfile} aria-label="פרופיל">👤</button>
        <Logo size={26} />
        <button className="icon-btn" onClick={() => showToast('אין התראות חדשות')} aria-label="התראות">🔔</button>
      </div>
      <div className="date">{hebrewDate(day)}</div>
      <div className="hello">היי, {p.name || 'שלום'} 👋</div>

      <div className="card hero">
        <div className="between" style={{ marginBottom: 14 }}>
          <div className="row"><span className="emoji">⭐</span><h3>Lifestyle Score</h3></div>
          <span className="chip">{delta >= 0 ? '+' : ''}{delta} מאתמול</span>
        </div>
        <div className="row" style={{ gap: 18 }}>
          <Ring value={score / 100}><div><div className="big">{score}</div><div className="mute small">מתוך 100</div></div></Ring>
          <div className="grid2 grow" style={{ gap: 14 }}>
            {[
              ['כושר', parts.fitness, 'var(--pink)'],
              ['תזונה', parts.nutrition, 'var(--amber)'],
              ['מים', parts.water, 'var(--blue)'],
              ['שינה', parts.sleep, 'var(--violet)'],
            ].map(([label, v, c]) => (
              <div className="metric" key={label as string}>
                <div className="between"><span>{label as string}</span><span className="mute">{Math.round((v as number) * 100)}%</span></div>
                <Bar value={v as number} color={c as string} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <span className="emoji">🧠</span>
          <div className="grow">
            <h3>{adapt.title}</h3>
            <p className="mute" style={{ marginTop: 6, lineHeight: 1.6 }}>{adapt.message}</p>
          </div>
        </div>
        {adapt.workoutKey && !accepted && (
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn primary" onClick={() => { setAccepted(true); showToast('התוכנית של היום עודכנה ✓') }}>אישור</button>
            <button className="btn" onClick={() => go('work')}>שינוי</button>
          </div>
        )}
      </div>

      <div className="grid2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="row"><span className="emoji">👟</span><h3>צעדים</h3></div>
          <div style={{ display: 'grid', placeItems: 'center', margin: '12px 0 6px' }}>
            <Ring value={log.steps / p.stepsGoal} size={118} stroke={12} color="var(--green)">
              <div><div style={{ fontSize: 22, fontWeight: 800 }}>{fmt(log.steps)}</div><div className="mute small">/ {fmt(p.stepsGoal)}</div></div>
            </Ring>
          </div>
          <div className="between">
            <span className="mute small">{fmt(log.steps * 0.04)} קק״ל · {(log.steps * 0.00075).toFixed(1)} ק״מ</span>
            <button className="round dark" style={{ width: 34, height: 34, fontSize: 18 }} onClick={() => updateLog({ steps: log.steps + 500 })} aria-label="הוספת 500 צעדים">+</button>
          </div>
        </div>
        <div className="card">
          <div className="row"><span className="emoji">💧</span><h3>מים</h3></div>
          <div className="big" style={{ fontSize: 24, marginTop: 12 }}>{(log.water * 0.25).toFixed(2).replace(/0$/, '')} <span className="mute small">/ {p.waterGoal * 0.25} ליטר</span></div>
          <div className="glasses">{Array.from({ length: p.waterGoal }, (_, i) => <span key={i} className={i < log.water ? 'full' : ''} />)}</div>
          <div className="between">
            <button className="round pink" onClick={() => updateLog({ water: log.water + 1 })} aria-label="כוס נוספת">+</button>
            <span className="mute small">{log.water} / {p.waterGoal} כוסות</span>
            <button className="round dark" onClick={() => updateLog({ water: Math.max(0, log.water - 1) })} aria-label="הורדת כוס">−</button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="between">
          <div className="row"><span className="emoji">⚖️</span><div><h3>משקל</h3><div className="mute small">
            {w && weekAgo ? `${(w.kg - weekAgo.kg).toFixed(1)} ק״ג השבוע` : 'עוד אין מספיק נתונים'}</div></div></div>
          <div className="big" style={{ fontSize: 24 }}>{w ? `${w.kg} ק״ג` : '—'}</div>
        </div>
        <button className="btn block" style={{ marginTop: 12 }} onClick={() => setSheet('weight')}>עדכון שקילה</button>
      </div>

      <div className="card" onClick={() => go('food')} style={{ cursor: 'pointer' }}>
        <div className="between">
          <div className="row"><span className="emoji">🍽️</span><div><h3>קלוריות</h3><div className="mute small">{(() => {
            const rem = p.kcalGoal + adapt.proteinBonus - t.kcal
            if (rem > 0) return `נותרו ${fmt(rem)} קק״ל`
            if (rem === 0) return 'הגעת ליעד ✓'
            return `מעל היעד ב־${fmt(Math.abs(rem))} קק״ל`
          })()}</div></div></div>
          <div style={{ fontWeight: 700 }}>{fmt(t.kcal)} <span className="mute small">/ {fmt(p.kcalGoal + adapt.proteinBonus)}</span></div>
        </div>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: 14 }}>
          {[
            ['חלבון', t.protein, p.proteinGoal, 'var(--pink)'],
            ['פחמימה', t.carbs, p.carbsGoal, 'var(--amber)'],
            ['שומן', t.fat, p.fatGoal, 'var(--blue)'],
          ].map(([l, v, g, c]) => (
            <div className="metric" key={l as string}>
              <span className="mute">{l as string} {v as number}/{g as number}g</span>
              <Bar value={(v as number) / (g as number)} color={c as string} />
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="between">
          <h3>🏋️ האימון של היום</h3>
          <button className="mute small" onClick={() => go('work')}>לכל האימונים</button>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <span className="emoji">{next.emoji}</span>
          <div className="grow"><h3>{next.title}</h3><div className="mute small">{adapt.workoutMinutes ?? next.minutes} דק׳ · {next.exercises.length} תרגילים · {next.level}</div></div>
          <button className="btn primary" onClick={() => onStartWorkout(next.key, adapt.workoutMinutes ?? next.minutes)}>התחלה</button>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <div className="row"><span className="emoji">🌙</span><h3>שינה</h3></div>
          <div className="big" style={{ fontSize: 24, marginTop: 10 }}>{log.sleep || '—'} <span className="mute small">שע׳</span></div>
          <div className="between" style={{ marginTop: 6 }}>
            <span className="mute small">יעד {p.sleepGoal} שעות</span>
            <div className="row" style={{ gap: 6 }}>
              <button className="round dark" style={{ width: 30, height: 30 }} onClick={() => updateLog({ sleep: Math.max(0, log.sleep - 0.5) })} aria-label="פחות חצי שעת שינה">−</button>
              <button className="round dark" style={{ width: 30, height: 30 }} onClick={() => updateLog({ sleep: Math.min(14, log.sleep + 0.5) })} aria-label="עוד חצי שעת שינה">+</button>
            </div>
          </div>
        </div>
        <div className="card" onClick={() => go('chal')} style={{ cursor: 'pointer' }}>
          <div className="row"><span className="emoji">🏆</span><h3>אתגר</h3></div>
          {ch ? <>
            <div style={{ fontWeight: 700, marginTop: 10 }}>{ch.emoji} {ch.title}</div>
            <div className="mute small">יום {membership.progress} מתוך {ch.target}</div>
          </> : <div className="mute small" style={{ marginTop: 10 }}>עוד לא הצטרפת לאתגר</div>}
        </div>
      </div>

      {lastSync === null && (
        <button className="card row sync-card" onClick={() => setSheet('sync')}>
          <span className="emoji">⌚</span>
          <div className="grow" style={{ textAlign: 'right' }}><h3>חיבור לנייד ולשעון החכם</h3><div className="mute small">צעדים ושינה יתעדכנו לבד</div></div>
          <span className="mute">‹</span>
        </button>
      )}

      {sheet === 'sync' && <HealthSyncSheet onClose={() => setSheet(null)} />}
      {sheet === 'weight' && <WeightSheet onClose={() => setSheet(null)} />}
    </div>
  )
}
