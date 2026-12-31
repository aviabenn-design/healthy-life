import { HealthSyncSheet } from './HealthSync'
import { useState } from 'react'
import { useStore } from '../lib/store'
import { supabase } from '../lib/repo'
import type { Profile } from '../lib/types'
import { Sheet } from '../components/ui'

const FIELDS: [keyof Profile, string, number][] = [
  ['kcalGoal', 'יעד קלוריות ביום', 50],
  ['proteinGoal', 'יעד חלבון (גרם)', 5],
  ['carbsGoal', 'יעד פחמימות (גרם)', 5],
  ['fatGoal', 'יעד שומן (גרם)', 5],
  ['waterGoal', 'כוסות מים ביום', 1],
  ['stepsGoal', 'יעד צעדים', 500],
  ['sleepGoal', 'שעות שינה', 0.5],
  ['workoutsPerWeek', 'אימונים בשבוע', 1],
  ['weightGoal', 'יעד משקל (ק״ג)', 0.5],
]

export function ProfileSheet({ onClose, onRedoQuestionnaire, isAdmin, onOpenAdmin, onOpenSurvey }: {
  onClose(): void
  onRedoQuestionnaire(): void
  isAdmin?: boolean
  onOpenAdmin?: () => void
  onOpenSurvey?: () => void
}) {
  const { data, saveProfile, repo } = useStore()
  const [p, setP] = useState<Profile>(data.profile)
  const [sync, setSync] = useState(false)
  const set = (k: keyof Profile, v: number | string) => setP(x => ({ ...x, [k]: v }))

  return (
    <Sheet title="הפרופיל שלי" onClose={onClose}>
      <button className="btn primary block" style={{ marginBottom: 10 }} onClick={onRedoQuestionnaire}>📝 מילוי השאלון מחדש</button>
      <button className="btn block" style={{ marginBottom: 16 }} onClick={() => setSync(true)}>⌚ חיבור לנייד ולשעון החכם</button>
      {onOpenSurvey && (
        <button className="btn block" style={{ marginBottom: 16 }} onClick={onOpenSurvey}>
          📝 סקר שמישות – עזרו לנו לשפר את BARI
        </button>
      )}
      {isAdmin && onOpenAdmin && (
        <button className="btn block" style={{ marginBottom: 16, borderColor: 'var(--pink)', color: 'var(--pink)' }} onClick={onOpenAdmin}>
          🛡️ לוח בקרה למנהלים
        </button>
      )}
      {sync && <HealthSyncSheet onClose={() => setSync(false)} />}
      <label className="mute small">שם</label>
      <input className="input" value={p.name} onChange={e => set('name', e.target.value)} style={{ margin: '6px 0 14px' }} />
      {FIELDS.map(([k, label, step]) => (
        <div className="between list-item" key={k}>
          <span>{label}</span>
          <div className="row">
            <button className="round dark" onClick={() => set(k, +((p[k] as number) - step).toFixed(1))} aria-label={`הורדת ${label}`}>−</button>
            <b style={{ minWidth: 60, textAlign: 'center' }}>{(p[k] as number).toLocaleString('he-IL')}</b>
            <button className="round dark" onClick={() => set(k, +((p[k] as number) + step).toFixed(1))} aria-label={`הוספה ל${label}`}>+</button>
          </div>
        </div>
      ))}
      <button className="btn primary block" style={{ marginTop: 16 }} onClick={async () => { await saveProfile(p); onClose() }}>שמירה</button>
      {repo.kind === 'supabase' && supabase && <PasswordBox />}
      {repo.kind === 'supabase' && supabase && (
        <button className="btn block" style={{ marginTop: 10 }} onClick={() => supabase!.auth.signOut()}>התנתקות</button>
      )}
    </Sheet>
  )
}

/** Lets someone who signed up with a code add a password for faster sign-in. */
function PasswordBox() {
  const { showToast } = useStore()
  const [pw, setPw] = useState('')
  return (
    <form className="row" style={{ marginTop: 18 }} onSubmit={async e => {
      e.preventDefault()
      const { error } = await supabase!.auth.updateUser({ password: pw })
      if (error) showToast('לא הצלחנו לשמור את הסיסמה')
      else { setPw(''); showToast('הסיסמה נשמרה') }
    }}>
      <input className="input" type="password" dir="ltr" minLength={6} required autoComplete="new-password"
        placeholder="הגדרת סיסמה (6 תווים לפחות)" value={pw} onChange={e => setPw(e.target.value)} />
      <button className="btn">שמירה</button>
    </form>
  )
}
