import { useState } from 'react'
import { supabase } from '../lib/repo'
import { track } from '../lib/analytics'

export function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('up')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    const res = mode === 'up'
      ? await supabase.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (res.error) {
      setMsg(res.error.message.includes('Invalid login') ? 'אימייל או סיסמה שגויים' : res.error.message)
      return
    }
    track(mode === 'up' ? 'sign_up' : 'login')
    if (mode === 'up' && !res.data.session) setMsg('שלחנו לך מייל לאישור ההרשמה. אחרי האישור אפשר להתחבר.')
  }

  return (
    <form className="auth" onSubmit={submit}>
      <div style={{ fontSize: 44, textAlign: 'center' }}>🍎💪</div>
      <div className="title" style={{ textAlign: 'center' }}>אורח חיים בריא</div>
      <div className="subtitle" style={{ textAlign: 'center' }}>כושר, תזונה ואתגרים, במקום אחד שמתאים את עצמו אלייך</div>
      {mode === 'up' && <input className="input" placeholder="שם פרטי" value={name} onChange={e => setName(e.target.value)} required />}
      <input className="input" type="email" placeholder="אימייל" value={email} onChange={e => setEmail(e.target.value)} required dir="ltr" />
      <input className="input" type="password" placeholder="סיסמה (6 תווים לפחות)" minLength={6} value={password} onChange={e => setPassword(e.target.value)} required dir="ltr" />
      <button className="btn primary block" disabled={busy}>{busy ? 'רגע…' : mode === 'up' ? 'הרשמה' : 'התחברות'}</button>
      {msg && <div className="demo-banner">{msg}</div>}
      <button type="button" className="mute small" onClick={() => setMode(m => (m === 'up' ? 'in' : 'up'))}>
        {mode === 'up' ? 'כבר יש לך חשבון? התחברות' : 'אין לך חשבון? הרשמה'}
      </button>
    </form>
  )
}
