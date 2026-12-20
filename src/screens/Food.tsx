import { useState } from 'react'
import { useStore } from '../lib/store'
import { adaptToday, mealsOn, totals, workoutsThisWeek } from '../lib/engine'
import { FOODS } from '../lib/demo'
import type { MealSlot } from '../lib/types'
import { Bar, Ring, Sheet, fmt } from '../components/ui'
import { BarcodeSheet } from './BarcodeSheet'

const SLOTS: { slot: MealSlot; label: string; emoji: string }[] = [
  { slot: 'breakfast', label: 'ארוחת בוקר', emoji: '🌅' },
  { slot: 'lunch', label: 'ארוחת צהריים', emoji: '☀️' },
  { slot: 'dinner', label: 'ארוחת ערב', emoji: '🌙' },
  { slot: 'snack', label: 'נשנושים', emoji: '🍎' },
]

export function Food({ onScan, aiReady }: { onScan(): void; aiReady: boolean }) {
  const { data, day, deleteMeal } = useStore()
  const [adding, setAdding] = useState<MealSlot | null>(null)
  const [barcode, setBarcode] = useState(false)
  const p = data.profile
  const meals = mealsOn(data, day)
  const t = totals(meals)
  const goal = p.kcalGoal + adaptToday(data, day, p.answers ? p.answers.busy === 'very' : true).proteinBonus
  const burned = workoutsThisWeek(data, day).filter(w => w.day === day).reduce((a, w) => a + w.kcal, 0)
  const left = goal - t.kcal + burned
  const proteinLeft = Math.max(0, p.proteinGoal - t.protein)

  return (
    <div className="screen">
      <div className="title">תזונה</div>
      <div className="subtitle">יומן אכילה, מאקרו וספירת קלוריות חכמה</div>

      <div className="card">
        <div className="row" style={{ gap: 20 }}>
          <Ring value={t.kcal / goal} color="var(--amber)">
            <div><div className="big" style={{ fontSize: 26 }}>{fmt(left)}</div><div className="mute small">קק״ל נותרו</div></div>
          </Ring>
          <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="between"><span className="mute">יעד</span><b>{fmt(goal)}</b></div>
            <div className="between"><span className="mute">נאכל</span><b>{fmt(t.kcal)}</b></div>
            <div className="between"><span className="mute">נשרף באימון</span><b>{fmt(burned)}</b></div>
          </div>
        </div>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: 16 }}>
          {[['חלבון', t.protein, p.proteinGoal, 'var(--pink)'], ['פחמימה', t.carbs, p.carbsGoal, 'var(--amber)'], ['שומן', t.fat, p.fatGoal, 'var(--blue)']].map(([l, v, g, c]) => (
            <div className="metric" key={l as string}>
              <span className="mute">{l as string} {v as number}/{g as number}g</span>
              <Bar value={(v as number) / (g as number)} color={c as string} />
            </div>
          ))}
        </div>
      </div>

      <button className="btn primary block barcode-btn" onClick={() => setBarcode(true)}>
        <span className="bars" aria-hidden>▮▯▮▮▯▮</span> סריקת ברקוד של מוצר
      </button>
      <div className="grid2" style={{ marginBottom: 14 }}>
        <button className="btn" style={{ padding: 16 }} onClick={onScan}>📷 צילום ארוחה{!aiReady && ' · בקרוב'}</button>
        <button className="btn" style={{ padding: 16 }} onClick={() => setAdding('snack')}>🔍 חיפוש מזון</button>
      </div>

      {SLOTS.map(s => {
        const items = meals.filter(m => m.slot === s.slot)
        const kcal = items.reduce((a, m) => a + m.kcal, 0)
        return (
          <div className="card" key={s.slot}>
            <div className="between">
              <div className="row"><span className="emoji">{s.emoji}</span><div><h3>{s.label}</h3><div className="mute small">{fmt(kcal)} קק״ל</div></div></div>
              <button className="round pink" onClick={() => setAdding(s.slot)} aria-label={`הוספה ל${s.label}`}>+</button>
            </div>
            {items.length === 0
              ? <div className="mute small" style={{ marginTop: 10 }}>עוד לא נרשם – אפשר לצלם או לחפש</div>
              : items.map(m => (
                <div className="list-item" key={m.id} style={{ marginTop: 6 }}>
                  <div className="grow">{m.name}</div>
                  <span>{fmt(m.kcal)} קק״ל</span>
                  <button className="x" onClick={() => deleteMeal(m.id)} aria-label={`מחיקת ${m.name}`}>✕</button>
                </div>
              ))}
          </div>
        )
      })}

      {proteinLeft > 0 && (
        <div className="card row" style={{ alignItems: 'flex-start' }}>
          <span className="emoji">💡</span>
          <div><h3>טיפ תזונתי</h3><p className="mute" style={{ marginTop: 4, lineHeight: 1.6 }}>
            חסרים לך {proteinLeft} גרם חלבון. ארוחת ערב עם סלמון או קוטג׳ תשלים את היעד.</p></div>
        </div>
      )}

      {data.profile.coach && data.profile.coach.sampleDay.length > 0 && (
        <details className="card">
          <summary><b>✨ התפריט לדוגמה שה־AI בנה לך</b></summary>
          {data.profile.coach.sampleDay.map(m => (
            <div key={m.meal} className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)', gap: 10 }}>
              <div><b>{m.meal}</b><div className="mute small">{m.items}</div></div><span className="chip">{m.kcal}</span>
            </div>
          ))}
          {data.profile.coach.nutritionTips.map(n => <div key={n} className="small" style={{ paddingTop: 8 }}>• {n}</div>)}
        </details>
      )}

      {barcode && <BarcodeSheet onClose={() => setBarcode(false)} />}
      {adding && <AddFoodSheet slot={adding} onClose={() => setAdding(null)} />}
    </div>
  )
}

function AddFoodSheet({ slot, onClose }: { slot: MealSlot; onClose(): void }) {
  const { addMeal } = useStore()
  const [q, setQ] = useState('')
  const [slotSel, setSlot] = useState<MealSlot>(slot)
  const list = FOODS.filter(f => f.name.includes(q.trim()))
  return (
    <Sheet title="הוספת מזון" onClose={onClose}>
      <input className="input" placeholder="חיפוש מזון…" value={q} onChange={e => setQ(e.target.value)} autoFocus />
      <div className="seg">
        {SLOTS.map(s => <button key={s.slot} className={slotSel === s.slot ? 'on' : ''} onClick={() => setSlot(s.slot)} style={{ fontSize: 12 }}>{s.label.replace('ארוחת ', '')}</button>)}
      </div>
      {list.map(f => (
        <button className="list-item" key={f.name} style={{ width: '100%', textAlign: 'right' }}
          onClick={async () => { await addMeal({ ...f, slot: slotSel }); onClose() }}>
          <div className="grow"><div>{f.name}</div><div className="mute small">חלבון {f.protein}g · פחמימה {f.carbs}g · שומן {f.fat}g</div></div>
          <b>{f.kcal} קק״ל</b>
        </button>
      ))}
      {list.length === 0 && <div className="mute" style={{ padding: 16, textAlign: 'center' }}>לא נמצא מזון בשם הזה</div>}
    </Sheet>
  )
}
