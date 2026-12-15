import { useState } from 'react'
import { useStore } from '../lib/store'
import { last7, logFor, weekAverages } from '../lib/engine'
import { DAY_LETTERS, addDays } from '../lib/dates'
import { Sheet, fmt } from '../components/ui'

export function Metrics() {
  const { data, day, updateLog, showToast } = useStore()
  const [range, setRange] = useState(30)
  const [sheet, setSheet] = useState(false)
  const p = data.profile
  const from = addDays(day, -range)
  const weights = data.weights.filter(w => w.day >= from).sort((a, b) => a.day.localeCompare(b.day))
  const first = weights[0]
  const last = weights.at(-1)
  const avg = weekAverages(data, day)
  const days = last7(day)
  const log = logFor(data, day)

  return (
    <div className="screen">
      <div className="title">מדדים</div>
      <div className="subtitle">מעקב אחר ההתקדמות לאורך זמן</div>
      <div className="seg">
        {[7, 14, 30].map(r => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r} ימים</button>)}
      </div>

      <div className="card">
        <div className="between">
          <div className="row"><span className="emoji">⚖️</span><h3>מעקב משקל</h3></div>
          <button className="btn" onClick={() => setSheet(true)}>+ שקילה</button>
        </div>
        <div className="row" style={{ marginTop: 12, alignItems: 'baseline' }}>
          <span className="big">{last?.kg ?? '—'}</span><span className="mute">ק״ג</span>
          {first && last && <span className="chip" style={{ marginInlineStart: 'auto' }}>{(last.kg - first.kg).toFixed(1)} ק״ג ב־{range} ימים</span>}
        </div>
        <LineChart values={weights.map(w => w.kg)} />
        <div className="between mute small"><span>לפני {range} ימים</span><span>היום</span></div>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 14 }}>
          <div className="card" style={{ padding: 12, textAlign: 'center' }}><div className="mute small">יעד משקל</div><b>{p.weightGoal || '—'}</b></div>
          <div className="card" style={{ padding: 12, textAlign: 'center' }}><div className="mute small">נשאר ליעד</div><b>{last && p.weightGoal ? (last.kg - p.weightGoal).toFixed(1) : '—'}</b></div>
        </div>
      </div>

      <div className="card">
        <div className="between"><div className="row"><span className="emoji">🌙</span><h3>שינה השבוע</h3></div><span className="mute small">ממוצע {avg.sleep} ש׳</span></div>
        <Bars7 values={days.map(d => logFor(data, d).sleep)} max={10} color="var(--violet)" days={days} />
        <div className="between" style={{ marginTop: 14 }}>
          <span className="mute small">כמה ישנת הלילה?</span>
          <div className="row">
            <button className="round dark" onClick={() => updateLog({ sleep: Math.max(0, +(log.sleep - 0.5).toFixed(1)) })} aria-label="פחות שינה">−</button>
            <b style={{ minWidth: 44, textAlign: 'center' }}>{log.sleep}</b>
            <button className="round pink" onClick={() => updateLog({ sleep: +(log.sleep + 0.5).toFixed(1) })} aria-label="יותר שינה">+</button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="between"><div className="row"><span className="emoji">👟</span><h3>צעדים השבוע</h3></div><span className="mute small">ממוצע {fmt(avg.steps)}</span></div>
        <Bars7 values={days.map(d => logFor(data, d).steps)} max={Math.max(p.stepsGoal, ...days.map(d => logFor(data, d).steps))} color="var(--green)" days={days} />
      </div>

      <div className="card row">
        <span className="emoji">🔗</span>
        <div className="grow"><h3>חיבור לאפליקציות בריאות</h3><div className="mute small">סנכרון אוטומטי של צעדים, שינה ודופק</div></div>
        <button className="btn" onClick={() => showToast('החיבור ל-Apple Health ו-Google Fit יגיע בגרסה הבאה')}>ניהול</button>
      </div>

      {sheet && <WeightSheet onClose={() => setSheet(false)} />}
    </div>
  )
}

function Bars7({ values, max, color, days }: { values: number[]; max: number; color: string; days: string[] }) {
  return (
    <div className="bars7">
      {values.map((v, i) => {
        const [y, m, d] = days[i].split('-').map(Number)
        return (
          <div key={days[i]}>
            <i style={{ height: `${Math.max(4, (v / (max || 1)) * 70)}px`, background: color, opacity: i === 6 ? 1 : 0.55 }} />
            {DAY_LETTERS[new Date(y, m - 1, d).getDay()]}
          </div>
        )
      })}
    </div>
  )
}

function LineChart({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="mute small" style={{ padding: 20, textAlign: 'center' }}>צריך לפחות שתי שקילות כדי להציג גרף</div>
  const W = 320, H = 110, pad = 8
  const lo = Math.min(...values) - 0.3, hi = Math.max(...values) + 0.3
  // Time runs right-to-left in Hebrew, so the newest point is on the left.
  const pts = values.map((v, i) => [W - pad - (i * (W - 2 * pad)) / (values.length - 1), pad + ((hi - v) / (hi - lo)) * (H - 2 * pad)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const area = `${d} L${pts.at(-1)![0]},${H} L${pts[0][0]},${H} Z`
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label="גרף משקל">
      <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f9a8d4" stopOpacity=".35" /><stop offset="1" stopColor="#f9a8d4" stopOpacity="0" /></linearGradient></defs>
      <path d={area} fill="url(#wg)" />
      <path d={d} fill="none" stroke="#f9a8d4" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="4" fill="#f9a8d4" />
    </svg>
  )
}

export function WeightSheet({ onClose }: { onClose(): void }) {
  const { data, addWeight } = useStore()
  const last = [...data.weights].sort((a, b) => a.day.localeCompare(b.day)).at(-1)
  const [kg, setKg] = useState(last?.kg ?? 70)
  return (
    <Sheet title="עדכון שקילה" onClose={onClose}>
      <div className="row" style={{ justifyContent: 'center', gap: 24, margin: '18px 0 26px' }}>
        <button className="round dark" onClick={() => setKg(k => +(k - 0.1).toFixed(1))} aria-label="פחות">−</button>
        <div className="big" style={{ fontSize: 44 }}>{kg.toFixed(1)}<span className="mute" style={{ fontSize: 18 }}> ק״ג</span></div>
        <button className="round pink" onClick={() => setKg(k => +(k + 0.1).toFixed(1))} aria-label="יותר">+</button>
      </div>
      <button className="btn primary block" onClick={async () => { await addWeight(kg); onClose() }}>שמירה</button>
    </Sheet>
  )
}
