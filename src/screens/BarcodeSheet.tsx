import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { cleanCode, forAmount, lookupBarcode, saveProduct, startScanner, type Product } from '../lib/barcode'
import type { MealSlot } from '../lib/types'
import { Sheet } from '../components/ui'
import type { Unit } from '../lib/foods'
import { track } from '../lib/analytics'

const SLOTS: [MealSlot, string][] = [['breakfast', 'בוקר'], ['lunch', 'צהריים'], ['dinner', 'ערב'], ['snack', 'נשנוש']]
const FRACTIONS: [number, string][] = [[0.25, 'רבע'], [0.5, 'חצי'], [0.75, '¾'], [1, 'הכול'], [2, 'פעמיים']]

function slotNow(): MealSlot {
  const h = new Date().getHours()
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack'
}

type View =
  | { kind: 'scan' }
  | { kind: 'loading'; code: string }
  | { kind: 'found'; product: Product }
  | { kind: 'missing'; code: string }

export function BarcodeSheet({ onClose }: { onClose(): void }) {
  const [view, setView] = useState<View>({ kind: 'scan' })

  async function look(code: string) {
    setView({ kind: 'loading', code })
    if (navigator.vibrate) navigator.vibrate(60)
    try {
      const product = await lookupBarcode(code)
      track('barcode_scan', { found: !!product })
      setView(product ? { kind: 'found', product } : { kind: 'missing', code: cleanCode(code) })
    } catch {
      setView({ kind: 'missing', code: cleanCode(code) })
    }
  }

  return (
    <Sheet title="▮▯▮ סריקת ברקוד" onClose={onClose}>
      {view.kind === 'scan' && <Scanner onCode={look} />}
      {view.kind === 'loading' && <div className="mute" style={{ textAlign: 'center', padding: 40 }}>מחפש את המוצר {view.code}…</div>}
      {view.kind === 'found' && <PortionPicker product={view.product} onDone={onClose} onAgain={() => setView({ kind: 'scan' })} againLabel="סריקת מוצר אחר" />}
      {view.kind === 'missing' && <Missing code={view.code} onSaved={product => setView({ kind: 'found', product })} onAgain={() => setView({ kind: 'scan' })} />}
    </Sheet>
  )
}

function Scanner({ onCode }: { onCode(code: string): void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [camError, setCamError] = useState(false)
  const [manual, setManual] = useState('')

  useEffect(() => {
    let stop: (() => void) | undefined
    let live = true
    if (!video.current || !navigator.mediaDevices?.getUserMedia) { setCamError(true); return }
    startScanner(video.current, code => { if (live) { stop?.(); onCode(code) } })
      .then(s => { if (live) stop = s; else s() })
      .catch(() => live && setCamError(true))
    return () => { live = false; stop?.() }
  }, [onCode])

  return (
    <>
      {!camError ? (
        <div className="scan-box">
          <video ref={video} muted playsInline />
          <div className="scan-frame"><i /></div>
          <div className="scan-hint">כוונו את המצלמה לברקוד שעל המוצר</div>
        </div>
      ) : (
        <div className="demo-banner">אין גישה למצלמה. אפשר לאשר גישה בהגדרות הדפדפן, או להקליד את המספר שמתחת לברקוד.</div>
      )}
      <form className="row" style={{ marginTop: 14 }} onSubmit={e => { e.preventDefault(); if (cleanCode(manual).length >= 6) onCode(manual) }}>
        <input className="input" inputMode="numeric" placeholder="או הקלידו את מספר הברקוד" value={manual} onChange={e => setManual(e.target.value)} />
        <button className="btn primary" type="submit" disabled={cleanCode(manual).length < 6}>חיפוש</button>
      </form>
    </>
  )
}

/** Shows a food's values and lets the person pick how much they had, then adds it to the day. */
export function PortionPicker({ product: p, units, onDone, onAgain, againLabel, initialSlot }: {
  product: Product; units?: Unit[]; onDone(): void; onAgain(): void; againLabel: string; initialSlot?: MealSlot
}) {
  const { addMeal } = useStore()
  const u = p.liquid ? 'מ״ל' : 'גרם'
  // The "unit" the fractions apply to: one serving if known, else the whole package, else 100 g
  const unit = units?.[0]?.g ?? p.servingG ?? p.packageG ?? 100
  const unitName = units?.[0] ? `${units[0].label} (${units[0].g} ${u})` : p.servingG ? `מנה (${p.servingG} ${u})` : p.packageG ? `אריזה (${p.packageG} ${u})` : `100 ${u}`
  const [grams, setGrams] = useState(unit)
  const [slot, setSlot] = useState<MealSlot>(initialSlot ?? slotNow())
  // Household units: ½, 1, 2, 3 of the main unit, then one of each other unit
  const choices: [number, string][] = units?.length
    ? [[0.5, `חצי ${units[0].label}`], [1, `1 ${units[0].label}`], [2, `2 × ${units[0].label}`], [3, `3 × ${units[0].label}`]].map(([m, l]) => [Math.round(unit * (m as number)), l as string] as [number, string])
      .concat(units.slice(1).map(x => [x.g, `1 ${x.label}`] as [number, string]))
    : FRACTIONS.map(([fr, l]) => [Math.round(unit * fr), l] as [number, string])
  const [busy, setBusy] = useState(false)
  const n = forAmount(p, grams)

  async function add() {
    setBusy(true)
    const share = Math.round((grams / unit) * 100) / 100
    const portion = units || Math.abs(share - 1) >= 0.01 ? ` (${grams} ${u})` : ''
    await addMeal({ name: `${p.name}${portion}`, ...n, slot })
    track('barcode_add', { grams })
    setBusy(false)
    onDone()
  }

  return (
    <>
      <div className="row" style={{ gap: 14, alignItems: 'center' }}>
        {p.image ? <img src={p.image} alt="" className="prod-img" /> : <div className="prod-img empty">{units ? '🍽️' : '🛒'}</div>}
        <div className="grow"><h3>{p.name}</h3>{(p.brand || p.code) && <div className="mute small">{[p.brand, p.code].filter(Boolean).join(' · ')}</div>}</div>
      </div>

      <div className="card" style={{ marginTop: 14, padding: 14 }}>
        <div className="mute small">ערכים ל־100 {u}</div>
        <div className="grid2" style={{ gridTemplateColumns: 'repeat(4,1fr)', textAlign: 'center', marginTop: 8 }}>
          <div><b>{p.per100.kcal}</b><div className="mute small">קק״ל</div></div>
          <div><b>{p.per100.protein}g</b><div className="mute small">חלבון</div></div>
          <div><b>{p.per100.carbs}g</b><div className="mute small">פחמימה</div></div>
          <div><b>{p.per100.fat}g</b><div className="mute small">שומן</div></div>
        </div>
      </div>

      <div className="section" style={{ marginTop: 6 }}>כמה {p.liquid ? 'שתית' : 'אכלת'}? <span className="mute small">יחידה = {unitName}</span></div>
      <div className="ob-chips">
        {choices.map(([g, label]) => (
          <button key={label} type="button" className={`ob-chip ${grams === g ? 'on' : ''}`} onClick={() => setGrams(g)}>
            <b>{label}</b><span>{g} {u}</span>
          </button>
        ))}
        {p.servingG && p.packageG && p.packageG !== p.servingG && (
          <button type="button" className={`ob-chip ${grams === p.packageG ? 'on' : ''}`} onClick={() => setGrams(p.packageG!)}>
            <b>כל האריזה</b><span>{p.packageG} {u}</span>
          </button>
        )}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <span className="mute small">כמות מדויקת:</span>
        <input className="input ob-num" style={{ width: 100, fontSize: 17 }} inputMode="numeric" value={grams}
          onChange={e => { const v = Number(cleanCode(e.target.value)); setGrams(Math.min(5000, v)) }} aria-label="כמות" />
        <span className="mute small">{u}</span>
      </div>

      <div className="card hero" style={{ marginTop: 14, padding: 14 }}>
        <div className="between"><b>יתווסף לצריכה היומית</b><span className="chip">{n.kcal} קק״ל</span></div>
        <div className="mute small" style={{ marginTop: 6 }}>חלבון {n.protein}g · פחמימה {n.carbs}g · שומן {n.fat}g</div>
      </div>

      <div className="seg" style={{ marginTop: 12 }}>
        {SLOTS.map(([s, l]) => <button key={s} className={slot === s ? 'on' : ''} onClick={() => setSlot(s)} style={{ fontSize: 13 }}>{l}</button>)}
      </div>
      <button className="btn primary block" style={{ marginTop: 12, padding: 16 }} disabled={busy || grams <= 0} onClick={add}>
        {busy ? 'מוסיף…' : '➕ הוספה לצריכה היומית שלי'}
      </button>
      <button className="btn block" style={{ marginTop: 8 }} onClick={onAgain}>{againLabel}</button>
      {p.source === 'off' && <div className="disclaimer">הנתונים מ־Open Food Facts, מאגר מוצרים פתוח. כדאי לוודא מול התווית.</div>}
    </>
  )
}

function Missing({ code, onSaved, onAgain }: { code: string; onSaved(p: Product): void; onAgain(): void }) {
  const [f, setF] = useState({ name: '', brand: '', kcal: '', protein: '', carbs: '', fat: '', serving: '', liquid: false })
  const [busy, setBusy] = useState(false)
  const val = (s: string) => Math.max(0, Number(s.replace(',', '.')) || 0)
  const ok = f.name.trim() && f.kcal !== '' && val(f.kcal) <= 900

  async function save() {
    const product: Product = {
      code, name: f.name.trim(), brand: f.brand.trim() || undefined, liquid: f.liquid, source: 'app',
      per100: { kcal: Math.round(val(f.kcal)), protein: val(f.protein), carbs: val(f.carbs), fat: val(f.fat) },
      servingG: val(f.serving) || undefined,
    }
    setBusy(true)
    await saveProduct(product).catch(() => undefined) // still usable now even if saving fails
    setBusy(false)
    onSaved(product)
  }

  const field = (k: 'kcal' | 'protein' | 'carbs' | 'fat', label: string) => (
    <label className="prod-field"><span className="mute small">{label}</span>
      <input className="input" inputMode="decimal" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  )

  return (
    <>
      <div className="demo-banner" style={{ textAlign: 'right' }}>
        המוצר {code} עוד לא במאגר. אפשר להקליד את הערכים מהטבלה שעל האריזה, והוא יישמר לפעם הבאה, גם לשאר המשתמשים.
      </div>
      <input className="input" placeholder="שם המוצר" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <input className="input" style={{ marginTop: 8 }} placeholder="מותג (לא חובה)" value={f.brand} onChange={e => setF({ ...f, brand: e.target.value })} />
      <div className="seg" style={{ marginTop: 10 }}>
        <button className={!f.liquid ? 'on' : ''} onClick={() => setF({ ...f, liquid: false })}>מאכל (גרם)</button>
        <button className={f.liquid ? 'on' : ''} onClick={() => setF({ ...f, liquid: true })}>משקה (מ״ל)</button>
      </div>
      <div className="mute small" style={{ margin: '12px 0 6px' }}>ערכים ל־100 {f.liquid ? 'מ״ל' : 'גרם'}, כמו בטבלה שעל האריזה</div>
      <div className="grid2">
        {field('kcal', 'אנרגיה (קק״ל)')}{field('protein', 'חלבון (ג׳)')}{field('carbs', 'פחמימות (ג׳)')}{field('fat', 'שומנים (ג׳)')}
      </div>
      <label className="prod-field" style={{ marginTop: 8 }}><span className="mute small">גודל מנה / אריזה ({f.liquid ? 'מ״ל' : 'גרם'}), לא חובה</span>
        <input className="input" inputMode="decimal" value={f.serving} onChange={e => setF({ ...f, serving: e.target.value })} /></label>
      <button className="btn primary block" style={{ marginTop: 14, padding: 16 }} disabled={!ok || busy} onClick={save}>{busy ? 'שומר…' : 'המשך'}</button>
      <button className="btn block" style={{ marginTop: 8 }} onClick={onAgain}>סריקה מחדש</button>
    </>
  )
}
