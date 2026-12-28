import { useState } from 'react'
import { useStore } from '../lib/store'
import { adaptToday, mealsOn, totals, workoutsThisWeek } from '../lib/engine'
import type { MealSlot } from '../lib/types'
import { Bar, Ring, Sheet, fmt } from '../components/ui'
import { BarcodeSheet, PortionPicker } from './BarcodeSheet'
import { Recipes } from './Recipes'
import { searchFoods, type Food } from '../lib/foods'
import type { Product } from '../lib/barcode'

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
  const [view, setView] = useState<'log' | 'recipes'>('log')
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
      <div className="seg" style={{ marginBottom: 14 }}>
        <button className={view === 'log' ? 'on' : ''} onClick={() => setView('log')}>📒 היומן שלי</button>
        <button className={view === 'recipes' ? 'on' : ''} onClick={() => setView('recipes')}>👩‍🍳 מתכונים</button>
      </div>
      {view === 'recipes' ? <Recipes /> : <>

      <div className="card">
        <div className="row" style={{ gap: 20 }}>
          <Ring value={t.kcal / goal} color="var(--amber)">
            <div>
              {left > 0 ? (
                <><div className="big" style={{ fontSize: 26 }}>{fmt(left)}</div><div className="mute small">קק״ל נותרו</div></>
              ) : left === 0 ? (
                <><div className="big" style={{ fontSize: 22 }}>✓</div><div className="mute small">הגעת ליעד</div></>
              ) : (
                <><div className="big" style={{ fontSize: 24 }}>{fmt(Math.abs(left))}</div><div className="mute small">מעל היעד</div></>
              )}
            </div>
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

      </>}

      {barcode && <BarcodeSheet onClose={() => setBarcode(false)} />}
      {adding && <AddFoodSheet slot={adding} onClose={() => setAdding(null)} onBarcode={() => { setAdding(null); setBarcode(true) }} />}
    </div>
  )
}

function AddFoodSheet({ slot, onClose, onBarcode }: { slot: MealSlot; onClose(): void; onBarcode(): void }) {
  const [mode, setMode] = useState<'search' | 'manual'>('search')
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Food | null>(null)
  const list = searchFoods(q)

  if (picked) {
    const product: Product = { code: '', name: picked.name, per100: picked.per100, liquid: !!picked.liquid, source: 'app' }
    return (
      <Sheet title="כמה אכלת?" onClose={onClose}>
        <PortionPicker product={product} units={picked.units} initialSlot={slot} onDone={onClose} onAgain={() => setPicked(null)} againLabel="חזרה לחיפוש" />
        <div className="disclaimer">ערכים ממוצעים מטבלאות תזונה. למוצר ארוז, סריקת הברקוד מדויקת יותר.</div>
      </Sheet>
    )
  }

  return (
    <Sheet title="הוספת מזון" onClose={onClose}>
      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={mode === 'search' ? 'on' : ''} onClick={() => setMode('search')}>🔍 חיפוש</button>
        <button className={mode === 'manual' ? 'on' : ''} onClick={() => setMode('manual')}>✏️ הזנה ידנית</button>
      </div>
      {mode === 'manual' ? <ManualFood slot={slot} initialName={q} onDone={onClose} /> : (
        <>
          <input className="input" placeholder="חיפוש מזון… (למשל: לחם, ביצה, קוטג׳)" value={q} onChange={e => setQ(e.target.value)} autoFocus />
          <div style={{ marginTop: 8 }}>
            {list.map(f => (
              <button className="list-item" key={f.name} style={{ width: '100%', textAlign: 'right' }} onClick={() => setPicked(f)}>
                <div className="grow"><div>{f.name}</div><div className="mute small">{f.per100.kcal} קק״ל ל־100 {f.liquid ? 'מ״ל' : 'גרם'} · {f.units[0].label} = {f.units[0].g} {f.liquid ? 'מ״ל' : 'גרם'}</div></div>
                <span className="mute">‹</span>
              </button>
            ))}
          </div>
          {list.length === 0 && (
            <div style={{ padding: '18px 4px', textAlign: 'center' }}>
              <div className="mute" style={{ marginBottom: 12 }}>לא מצאנו "{q}"</div>
              <button className="btn primary block" onClick={() => setMode('manual')}>✏️ הוספה ידנית של "{q}"</button>
              <button className="btn block" style={{ marginTop: 8 }} onClick={onBarcode}>▮▯▮ מוצר ארוז? סריקת ברקוד</button>
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

/** For anything not in the list: the person types what they ate and its values. */
function ManualFood({ slot, initialName, onDone }: { slot: MealSlot; initialName: string; onDone(): void }) {
  const { addMeal } = useStore()
  const [slotSel, setSlot] = useState<MealSlot>(slot)
  const [f, setF] = useState({ name: initialName, kcal: '', protein: '', carbs: '', fat: '' })
  const [busy, setBusy] = useState(false)
  const n = (s: string) => Math.max(0, Math.round(Number(s.replace(',', '.')) || 0))
  const ok = f.name.trim().length > 0 && f.kcal !== '' && n(f.kcal) <= 5000
  const field = (k: 'kcal' | 'protein' | 'carbs' | 'fat', label: string) => (
    <label className="prod-field"><span className="mute small">{label}</span>
      <input className="input" inputMode="decimal" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  )
  return (
    <>
      <label className="prod-field"><span className="mute small">מה אכלת? (כולל כמות, למשל "2 פרוסות לחם עם אבוקדו")</span>
        <input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value.slice(0, 80) })} /></label>
      <div className="grid2" style={{ marginTop: 10 }}>
        {field('kcal', 'קלוריות *')}{field('protein', 'חלבון (ג׳)')}{field('carbs', 'פחמימות (ג׳)')}{field('fat', 'שומן (ג׳)')}
      </div>
      <p className="mute small" style={{ marginTop: 8 }}>לא בטוחים בערכים? אפשר להעריך, או לחפש בתווית של המוצר. רק קלוריות זה שדה חובה.</p>
      <div className="seg" style={{ marginTop: 12 }}>
        {SLOTS.map(s => <button key={s.slot} className={slotSel === s.slot ? 'on' : ''} onClick={() => setSlot(s.slot)} style={{ fontSize: 12 }}>{s.label.replace('ארוחת ', '')}</button>)}
      </div>
      <button className="btn primary block" style={{ marginTop: 12, padding: 16 }} disabled={!ok || busy}
        onClick={async () => { setBusy(true); await addMeal({ name: f.name.trim(), kcal: n(f.kcal), protein: n(f.protein), carbs: n(f.carbs), fat: n(f.fat), slot: slotSel }); onDone() }}>
        {busy ? 'מוסיף…' : '➕ הוספה לצריכה היומית שלי'}
      </button>
    </>
  )
}
