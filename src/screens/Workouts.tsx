import { useState } from 'react'
import { useStore } from '../lib/store'
import { workoutForMinutes, workoutsThisWeek } from '../lib/engine'
import { DAY_LETTERS, addDays, dayOfMonth, weekStart } from '../lib/dates'
import { PLAN, WORKOUTS } from '../lib/demo'
import { Sheet } from '../components/ui'

export function Workouts({ onStart }: { onStart(key: string, minutes: number): void }) {
  const { data, day, showToast } = useStore()
  const [minutes, setMinutes] = useState(40)
  const p = data.profile
  const done = workoutsThisWeek(data, day)
  const doneKeys = new Set(done.map(w => w.workoutKey))
  const start = weekStart(day)
  const pick = workoutForMinutes(data, day, minutes)

  return (
    <div className="screen">
      <div className="title">אימונים</div>
      <div className="subtitle">התוכנית מתאימה את עצמה לזמן ולאנרגיה שלך</div>

      <div className="card">
        <div className="between"><h3>השבוע שלי</h3><span className="chip">{done.length} / {p.workoutsPerWeek} אימונים</span></div>
        <div className="week">
          {DAY_LETTERS.map((l, i) => {
            const d = addDays(start, i)
            const did = data.workouts.some(w => w.day === d)
            return (
              <div key={d}>
                <span>{l}</span>
                <b className={`${did ? 'done' : ''} ${d === day ? 'today' : ''}`}>{did ? '✓' : dayOfMonth(d)}</b>
              </div>
            )
          })}
        </div>
      </div>

      <div className="card">
        <h3>כמה זמן יש לך היום?</h3>
        <div className="mute small" style={{ marginTop: 4 }}>המנוע יתאים את נפח האימון בהתאם</div>
        <div className="seg">
          {[20, 40, 60].map(m => (
            <button key={m} className={minutes === m ? 'on' : ''} onClick={() => setMinutes(m)}>{m} דק׳</button>
          ))}
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <span className="emoji">{pick.plan.emoji}</span>
          <div className="grow"><h3>{pick.plan.title} · {pick.minutes} דק׳</h3><div className="mute small">{pick.note}</div></div>
          <button className="btn primary" onClick={() => onStart(pick.plan.key, pick.minutes)}>התחלה</button>
        </div>
      </div>

      <div className="section">התוכנית שלי</div>
      <div className="card">
        {PLAN.map((k, i) => {
          const w = WORKOUTS.find(x => x.key === k)!
          return (
            <div className="list-item" key={k}>
              <span className="emoji" style={doneKeys.has(k) ? { background: 'var(--green)', color: '#052e14' } : undefined}>{doneKeys.has(k) ? '✓' : i + 1}</span>
              <div className="grow"><h3>{w.title}</h3></div>
            </div>
          )
        })}
      </div>

      <div className="section">כל האימונים</div>
      {WORKOUTS.map(w => (
        <div className="card row" key={w.key}>
          <span className="emoji">{w.emoji}</span>
          <div className="grow"><h3>{w.title}</h3><div className="mute small">{w.minutes} דק׳ · {w.level} · {w.exercises.length} תרגילים</div></div>
          {doneKeys.has(w.key)
            ? <span className="chip" style={{ background: 'rgba(134,239,172,.18)', color: 'var(--green)' }}>בוצע</span>
            : <button className="btn primary" onClick={() => onStart(w.key, w.minutes)}>התחלה</button>}
        </div>
      ))}

      <div className="card row">
        <span className="emoji">📚</span>
        <div className="grow"><h3>ספריית תרגילים</h3><div className="mute small">סרטוני הדגמה, דגשים טכניים ושרירי מטרה</div></div>
        <button className="btn" onClick={() => showToast('ספריית התרגילים תגיע בגרסה הבאה')}>צפייה</button>
      </div>
    </div>
  )
}

export function WorkoutPlayer({ workoutKey, minutes, onClose }: { workoutKey: string; minutes: number; onClose(): void }) {
  const { finishWorkout } = useStore()
  const w = WORKOUTS.find(x => x.key === workoutKey)!
  const [doneSet, setDone] = useState<Set<number>>(new Set())
  const toggle = (i: number) => setDone(s => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })
  const shortened = minutes < w.minutes

  return (
    <Sheet title={`${w.emoji} ${w.title} · ${minutes} דק׳`} onClose={onClose}>
      {shortened && <div className="demo-banner">גרסה מקוצרת: סט אחד פחות בכל תרגיל</div>}
      <div className="card" style={{ padding: '6px 16px' }}>
        {w.exercises.map((e, i) => (
          <button className="list-item" key={e.name} onClick={() => toggle(i)} style={{ width: '100%', textAlign: 'right' }}>
            <span className="emoji" style={doneSet.has(i) ? { background: 'var(--green)', color: '#052e14' } : undefined}>{doneSet.has(i) ? '✓' : i + 1}</span>
            <div className="grow"><h3 style={doneSet.has(i) ? { textDecoration: 'line-through', opacity: .6 } : undefined}>{e.name}</h3></div>
            <span className="mute">{e.sets}</span>
          </button>
        ))}
      </div>
      <button className="btn primary block" onClick={async () => { await finishWorkout(w.key, minutes); onClose() }}>
        סיום אימון ({doneSet.size}/{w.exercises.length})
      </button>
    </Sheet>
  )
}
