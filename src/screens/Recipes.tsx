import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { Sheet } from '../components/ui'
import {
  DIFFICULTY, TAGS, addComment, createRecipe, deleteComment, deleteRecipe, listComments, listRecipes, myUserId, toggleLike,
  type Comment, type NewRecipe, type Recipe,
} from '../lib/recipes'
import type { MealSlot } from '../lib/types'
import { track } from '../lib/analytics'

const SLOTS: [MealSlot, string][] = [['breakfast', 'בוקר'], ['lunch', 'צהריים'], ['dinner', 'ערב'], ['snack', 'נשנוש']]
const Dots = ({ d }: { d: number }) => <span className="diff" aria-label={`רמת קושי: ${DIFFICULTY[d as 1 | 2 | 3]}`}>{[1, 2, 3].map(i => <i key={i} className={i <= d ? 'on' : ''} />)} {DIFFICULTY[d as 1 | 2 | 3]}</span>

export function Recipes() {
  const { repo } = useStore()
  const [list, setList] = useState<Recipe[] | null>(null)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<string>('הכול')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Recipe | null>(null)
  const [adding, setAdding] = useState(false)
  const [uid, setUid] = useState<string | null>(null)

  const load = useCallback(() => {
    listRecipes().then(setList).catch(() => setErr('לא הצלחנו לטעון מתכונים'))
  }, [])
  useEffect(() => { load(); myUserId().then(setUid) }, [load])

  if (repo.kind !== 'supabase') return <div className="demo-banner">מתכונים זמינים בחשבון אמיתי, לא במצב הדגמה.</div>

  const shown = (list ?? []).filter(r =>
    (filter === 'הכול' || (filter === 'מהקהילה' ? !!r.userId : filter === 'שלי' ? r.userId === uid : filter === 'קל להכנה' ? r.difficulty === 1 : r.tags.includes(filter))) &&
    (!q.trim() || r.title.includes(q.trim()) || r.ingredients.some(i => i.includes(q.trim()))))

  return (
    <>
      <button className="btn primary block" style={{ padding: 16, marginBottom: 12 }} onClick={() => setAdding(true)}>📸 שיתוף מתכון שהכנתי</button>
      <input className="input" placeholder="חיפוש מתכון או מצרך…" value={q} onChange={e => setQ(e.target.value)} />
      <div className="chip-scroll">
        {['הכול', 'מהקהילה', 'קל להכנה', 'עתיר חלבון', 'ארוחת בוקר', 'אחרי אימון', 'צמחוני', 'טבעוני', 'דל פחמימות', 'שלי'].map(t => (
          <button key={t} className={`ob-chip small ${filter === t ? 'on' : ''}`} onClick={() => setFilter(t)}><b>{t}</b></button>
        ))}
      </div>
      {err && <div className="demo-banner">{err}</div>}
      {!list && !err && <div className="mute" style={{ textAlign: 'center', padding: 30 }}>טוען…</div>}
      {list && shown.length === 0 && <div className="mute" style={{ textAlign: 'center', padding: 30 }}>אין מתכונים כאלה עדיין. אולי את/ה הראשון/ה? 😊</div>}
      <div className="recipe-grid">
        {shown.map(r => (
          <button key={r.id} className="recipe-card" onClick={() => setOpen(r)}>
            <div className="recipe-img">{r.imageUrl ? <img src={r.imageUrl} alt="" loading="lazy" /> : <span>{r.emoji}</span>}</div>
            <div className="recipe-body">
              <b>{r.title}</b>
              <div className="mute small">{r.authorName}</div>
              <div className="recipe-meta"><Dots d={r.difficulty} /><span>⏱ {r.minutes} דק׳</span></div>
              <div className="recipe-meta">
                {r.kcal !== undefined && <span>{r.kcal} קק״ל{r.protein !== undefined ? ` · ${r.protein}g חלבון` : ''}</span>}
                <span>{r.liked ? '❤️' : '🤍'} {r.likes} · 💬 {r.comments}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
      {open && <RecipeSheet recipe={open} uid={uid} onClose={() => { setOpen(null); load() }} />}
      {adding && <NewRecipeSheet onClose={saved => { setAdding(false); if (saved) load() }} />}
    </>
  )
}

function RecipeSheet({ recipe, uid, onClose }: { recipe: Recipe; uid: string | null; onClose(): void }) {
  const { addMeal, showToast } = useStore()
  const [r, setR] = useState(recipe)
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [slot, setSlot] = useState<MealSlot | null>(null)
  const mine = !!uid && r.userId === uid

  const loadComments = useCallback(() => { listComments(r.id).then(setComments).catch(() => setComments([])) }, [r.id])
  useEffect(loadComments, [loadComments])

  async function like() {
    setR(x => ({ ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) }))
    await toggleLike(r).catch(() => undefined)
  }
  async function send() {
    if (!text.trim()) return
    setBusy(true)
    try { await addComment(r.id, text); setText(''); loadComments(); track('recipe_comment') } catch { showToast('התגובה לא נשלחה, נסו שוב') }
    setBusy(false)
  }
  async function eat(s: MealSlot) {
    await addMeal({ name: `${r.title} (מנה)`, kcal: r.kcal ?? 0, protein: r.protein ?? 0, carbs: r.carbs ?? 0, fat: r.fat ?? 0, slot: s })
    setSlot(null)
  }

  return (
    <Sheet title={r.title} onClose={onClose}>
      {r.imageUrl ? <img src={r.imageUrl} alt={r.title} className="recipe-hero" /> : <div className="recipe-hero emoji">{r.emoji}</div>}
      <div className="between" style={{ margin: '12px 0' }}>
        <div><div className="mute small">מאת {r.authorName}</div>{r.description && <p style={{ marginTop: 4, lineHeight: 1.6 }}>{r.description}</p>}</div>
        <button className={`like-btn ${r.liked ? 'on' : ''}`} onClick={like} aria-pressed={r.liked}>{r.liked ? '❤️' : '🤍'} {r.likes}</button>
      </div>
      <div className="recipe-facts">
        <div><Dots d={r.difficulty} /><span className="mute small">רמת קושי</span></div>
        <div><b>⏱ {r.minutes} דק׳</b><span className="mute small">זמן הכנה</span></div>
        <div><b>{r.servings}</b><span className="mute small">מנות</span></div>
        {r.kcal !== undefined && <div><b>{r.kcal}</b><span className="mute small">קק״ל למנה</span></div>}
      </div>
      {r.kcal !== undefined && (
        slot === null
          ? <button className="btn primary block" style={{ marginTop: 12 }} onClick={() => setSlot('lunch')}>➕ אכלתי מנה. הוספה לצריכה היומית</button>
          : <div className="seg" style={{ marginTop: 12 }}>{SLOTS.map(([s, l]) => <button key={s} onClick={() => eat(s)}>{l}</button>)}</div>
      )}
      {r.protein !== undefined && <div className="mute small" style={{ marginTop: 6, textAlign: 'center' }}>למנה: חלבון {r.protein}g · פחמימה {r.carbs ?? '?'}g · שומן {r.fat ?? '?'}g</div>}

      <div className="section">מצרכים</div>
      <ul className="recipe-list">{r.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul>
      <div className="section">אופן ההכנה</div>
      <ol className="recipe-list steps">{r.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
      {r.tags.length > 0 && <div className="chip-scroll" style={{ marginTop: 10 }}>{r.tags.map(t => <span key={t} className="chip">{t}</span>)}</div>}

      <div className="section">תגובות ({comments?.length ?? r.comments})</div>
      {comments?.length === 0 && <div className="mute small">עוד אין תגובות. הכנתם? ספרו איך יצא!</div>}
      {comments?.map(c => (
        <div key={c.id} className="comment">
          <div className="between"><b>{c.authorName}</b><span className="mute small">{new Date(c.createdAt).toLocaleDateString('he-IL')}</span></div>
          <p>{c.body}</p>
          {c.userId === uid && <button className="mute small" onClick={async () => { await deleteComment(c.id); loadComments() }}>מחיקה</button>}
        </div>
      ))}
      <form className="row" style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); send() }}>
        <input className="input" placeholder="הוספת תגובה…" value={text} maxLength={500} onChange={e => setText(e.target.value)} />
        <button className="btn primary" type="submit" disabled={busy || !text.trim()}>שליחה</button>
      </form>
      {mine && (
        <button className="btn block" style={{ marginTop: 16, color: '#fca5a5' }} onClick={async () => { await deleteRecipe(r); onClose() }}>🗑 מחיקת המתכון שלי</button>
      )}
    </Sheet>
  )
}

function NewRecipeSheet({ onClose }: { onClose(saved: boolean): void }) {
  const [f, setF] = useState<NewRecipe>({ title: '', description: '', ingredients: '', steps: '', difficulty: 1, minutes: 20, servings: 1, tags: [] })
  const [nut, setNut] = useState({ kcal: '', protein: '', carbs: '', fat: '' })
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const set = <K extends keyof NewRecipe>(k: K, v: NewRecipe[K]) => setF(x => ({ ...x, [k]: v }))
  const num = (s: string) => (s.trim() === '' ? undefined : Math.max(0, Math.round(Number(s.replace(',', '.')) || 0)))
  const ok = f.title.trim().length >= 2 && f.ingredients.trim().length >= 2 && f.steps.trim().length >= 2

  async function save() {
    setBusy(true); setErr('')
    try {
      await createRecipe({ ...f, kcal: num(nut.kcal), protein: num(nut.protein), carbs: num(nut.carbs), fat: num(nut.fat) })
      track('recipe_create', { photo: !!f.photo })
      onClose(true)
    } catch {
      setErr('השמירה לא הצליחה. בדקו את החיבור ונסו שוב.')
      setBusy(false)
    }
  }

  return (
    <Sheet title="📸 מתכון חדש" onClose={() => onClose(false)}>
      <button className="photo-pick" onClick={() => fileRef.current?.click()}>
        {preview ? <img src={preview} alt="" /> : <span>📷<br />הוספת תמונה של המנה</span>}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => {
        const file = e.target.files?.[0]; if (!file) return
        set('photo', file); setPreview(URL.createObjectURL(file))
      }} />
      <label className="prod-field"><span className="mute small">שם המתכון *</span>
        <input className="input" placeholder="למשל: פנקייק חלבון" value={f.title} maxLength={80} onChange={e => set('title', e.target.value)} /></label>
      <label className="prod-field" style={{ marginTop: 8 }}><span className="mute small">כמה מילים עליו</span>
        <input className="input" placeholder="מה מיוחד בו?" value={f.description} maxLength={300} onChange={e => set('description', e.target.value)} /></label>

      <div className="section">רמת קושי</div>
      <div className="ob-chips">{([1, 2, 3] as const).map(d => <button key={d} className={`ob-chip ${f.difficulty === d ? 'on' : ''}`} onClick={() => set('difficulty', d)}><b>{DIFFICULTY[d]}</b></button>)}</div>
      <div className="grid2" style={{ marginTop: 10 }}>
        <label className="prod-field"><span className="mute small">זמן הכנה (דקות)</span>
          <input className="input" inputMode="numeric" value={f.minutes} onChange={e => set('minutes', Math.min(600, Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1)))} /></label>
        <label className="prod-field"><span className="mute small">כמה מנות</span>
          <input className="input" inputMode="numeric" value={f.servings} onChange={e => set('servings', Math.min(20, Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1)))} /></label>
      </div>

      <label className="prod-field" style={{ marginTop: 10 }}><span className="mute small">מצרכים * (כל מצרך בשורה)</span>
        <textarea className="input" rows={5} placeholder={'בננה אחת\n2 ביצים\n30 גרם אבקת חלבון'} value={f.ingredients} maxLength={2000} onChange={e => set('ingredients', e.target.value)} /></label>
      <label className="prod-field" style={{ marginTop: 8 }}><span className="mute small">אופן ההכנה * (כל שלב בשורה)</span>
        <textarea className="input" rows={5} placeholder={'מועכים את הבננה\nמערבבים עם הביצים והחלבון\nמטגנים במחבת חמה'} value={f.steps} maxLength={4000} onChange={e => set('steps', e.target.value)} /></label>

      <div className="section">ערכים תזונתיים למנה (לא חובה)</div>
      <div className="grid2">
        {(['kcal', 'protein', 'carbs', 'fat'] as const).map(k => (
          <label key={k} className="prod-field"><span className="mute small">{{ kcal: 'קלוריות', protein: 'חלבון (ג׳)', carbs: 'פחמימות (ג׳)', fat: 'שומן (ג׳)' }[k]}</span>
            <input className="input" inputMode="decimal" value={nut[k]} onChange={e => setNut({ ...nut, [k]: e.target.value })} /></label>
        ))}
      </div>

      <div className="section">תגיות</div>
      <div className="ob-chips">{TAGS.map(t => (
        <button key={t} className={`ob-chip small ${f.tags.includes(t) ? 'on' : ''}`} onClick={() => set('tags', f.tags.includes(t) ? f.tags.filter(x => x !== t) : [...f.tags, t])}><b>{t}</b></button>
      ))}</div>

      {err && <div className="err">{err}</div>}
      <button className="btn primary block" style={{ marginTop: 16, padding: 16 }} disabled={!ok || busy} onClick={save}>{busy ? 'מעלה…' : 'שיתוף המתכון'}</button>
      <div className="disclaimer">המתכון והתמונה יוצגו לכל משתמשי האפליקציה, עם השם הפרטי שלך.</div>
    </Sheet>
  )
}
