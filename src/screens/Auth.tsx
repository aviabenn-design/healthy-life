import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from '../lib/repo'
import { track } from '../lib/analytics'
import { AUTH_METHODS, looksLikeEmail, normalizePhone } from '../lib/authConfig'

type Channel = 'email' | 'sms'
type View =
  | { name: 'start' }
  | { name: 'login' }
  | { name: 'signup' }
  | { name: 'code'; channel: Channel; target: string; isSignup: boolean }

const he = (msg: string) => {
  if (/Invalid login/i.test(msg)) return 'פרטי ההתחברות שגויים'
  if (/expired|invalid/i.test(msg) && /token|otp/i.test(msg)) return 'הקוד שגוי או שפג תוקפו. אפשר לשלוח קוד חדש'
  if (/rate limit|too many|seconds/i.test(msg)) return 'נשלחו יותר מדי בקשות. נסי שוב בעוד דקה'
  if (/Signups not allowed|not found/i.test(msg)) return 'לא מצאנו חשבון עם הפרטים האלה. אפשר להירשם'
  if (/sms|phone provider/i.test(msg)) return 'שליחת SMS עדיין לא מופעלת. בחרי קבלת קוד במייל'
  return msg
}

export function Auth() {
  const [view, setView] = useState<View>({ name: 'start' })
  return (
    <div className="auth">
      <div className="auth-logo">🍎💪</div>
      <div className="title" style={{ textAlign: 'center' }}>אורח חיים בריא</div>
      {view.name === 'start' && <Start onPick={v => setView(v === 'login' ? { name: 'login' } : { name: 'signup' })} />}
      {view.name === 'login' && <Login back={() => setView({ name: 'start' })} onCode={(channel, target) => setView({ name: 'code', channel, target, isSignup: false })} />}
      {view.name === 'signup' && <Signup back={() => setView({ name: 'start' })} onCode={(channel, target) => setView({ name: 'code', channel, target, isSignup: true })} />}
      {view.name === 'code' && <Code {...view} back={() => setView(view.isSignup ? { name: 'signup' } : { name: 'login' })} />}
    </div>
  )
}

function Start({ onPick }: { onPick(v: 'login' | 'signup'): void }) {
  return (
    <>
      <div className="subtitle" style={{ textAlign: 'center' }}>כושר, תזונה ואתגרים, במקום אחד שמתאים את עצמו אלייך</div>
      <button className="choice" onClick={() => onPick('login')}>
        <span className="emoji">👋</span>
        <span className="grow"><b>משתמש קיים</b><span className="mute small">כניסה עם סיסמה או קוד חד־פעמי</span></span>
        <span className="mute">‹</span>
      </button>
      <button className="choice" onClick={() => onPick('signup')}>
        <span className="emoji">✨</span>
        <span className="grow"><b>הרשמה</b><span className="mute small">פתיחת חשבון חדש בחינם</span></span>
        <span className="mute">‹</span>
      </button>
    </>
  )
}

function Header({ title, back }: { title: string; back(): void }) {
  return (
    <div className="between" style={{ marginTop: 8 }}>
      <h2 style={{ fontSize: 22 }}>{title}</h2>
      <button className="mute small" type="button" onClick={back}>חזרה ›</button>
    </div>
  )
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string, boolean?][]; onChange(v: T): void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label, disabled]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''}
          disabled={disabled} onClick={() => onChange(v)}>
          {label}{disabled ? ' · בקרוב' : ''}
        </button>
      ))}
    </div>
  )
}

function Msg({ children }: { children: ReactNode }) {
  return children ? <div className="demo-banner" role="alert">{children}</div> : null
}

/* ---------- Existing user ---------- */
function Login({ back, onCode }: { back(): void; onCode(c: Channel, target: string): void }) {
  const [mode, setMode] = useState<'password' | 'code'>('password')
  const [channel, setChannel] = useState<Channel>('email')
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setErr('')
    if (mode === 'password') {
      const creds = looksLikeEmail(id) ? { email: id.trim(), password } : { phone: normalizePhone(id), password }
      const { error } = await supabase.auth.signInWithPassword(creds)
      setBusy(false)
      if (error) return setErr(he(error.message))
      track('login', { method: 'password' })
      return
    }
    const target = channel === 'email' ? id.trim() : normalizePhone(id)
    const { error } = await supabase.auth.signInWithOtp(
      channel === 'email' ? { email: target, options: { shouldCreateUser: false } } : { phone: target, options: { shouldCreateUser: false } },
    )
    setBusy(false)
    if (error) return setErr(he(error.message))
    onCode(channel, target)
  }

  const idIsEmail = mode === 'password' ? true : channel === 'email'
  return (
    <form onSubmit={submit} className="auth-form">
      <Header title="כניסה למשתמש קיים" back={back} />
      <Seg<'password' | 'code'> value={mode} onChange={setMode} options={[['password', 'סיסמה'], ['code', 'קוד חד־פעמי']]} />
      {mode === 'code' && (
        <Seg<Channel> value={channel} onChange={setChannel} options={[['email', '✉️ במייל'], ['sms', '📱 ב־SMS', !AUTH_METHODS.smsCode]]} />
      )}
      <input className="input" dir="ltr" required value={id} onChange={e => setId(e.target.value)}
        type={mode === 'code' && channel === 'sms' ? 'tel' : mode === 'code' ? 'email' : 'text'}
        autoComplete={idIsEmail ? 'username' : 'tel'}
        placeholder={mode === 'password' ? 'אימייל או מספר טלפון' : channel === 'email' ? 'אימייל' : 'מספר טלפון נייד'} />
      {mode === 'password' && (
        <input className="input" dir="ltr" type="password" required autoComplete="current-password"
          placeholder="סיסמה" value={password} onChange={e => setPassword(e.target.value)} />
      )}
      <button className="btn primary block" disabled={busy}>{busy ? 'רגע…' : mode === 'password' ? 'כניסה' : 'שליחת קוד'}</button>
      {mode === 'password' && (
        <div className="mute small" style={{ textAlign: 'center' }}>
          נרשמת עם קוד ואין לך סיסמה? <button type="button" className="link" onClick={() => setMode('code')}>כניסה עם קוד</button>
        </div>
      )}
      <Msg>{err}</Msg>
    </form>
  )
}

/* ---------- Sign up ---------- */
function Signup({ back, onCode }: { back(): void; onCode(c: Channel, target: string): void }) {
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [channel, setChannel] = useState<Channel>('email')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function social(provider: 'google' | 'facebook' | 'apple') {
    if (!supabase) return
    setErr('')
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } })
    if (error) setErr(he(error.message))
    else track('sign_up', { method: provider })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setErr('')
    const phoneE164 = normalizePhone(phone)
    const data = { first_name: first.trim(), last_name: last.trim(), name: first.trim(), phone: phoneE164, email: email.trim() }
    const { error } = channel === 'email'
      ? await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, data } })
      : await supabase.auth.signInWithOtp({ phone: phoneE164, options: { shouldCreateUser: true, data } })
    setBusy(false)
    if (error) return setErr(he(error.message))
    onCode(channel, channel === 'email' ? email.trim() : phoneE164)
  }

  const socials: ['google' | 'facebook' | 'apple', string, ReactNode][] = [
    ['google', 'המשך עם Google', <GoogleIcon key="g" />],
    ['facebook', 'המשך עם Facebook', <span key="f" style={{ color: '#1877F2', fontWeight: 900, fontSize: 20 }}>f</span>],
    ['apple', 'המשך עם Apple', <span key="a" style={{ fontSize: 20 }}></span>],
  ]

  return (
    <form onSubmit={submit} className="auth-form">
      <Header title="הרשמה" back={back} />
      {socials.map(([p, label, icon]) => (
        <button key={p} type="button" className="social" disabled={!AUTH_METHODS[p]} onClick={() => social(p)}>
          <span className="social-icon">{icon}</span>{label}{!AUTH_METHODS[p] && <span className="soon">בקרוב</span>}
        </button>
      ))}
      <div className="divider"><span>או הרשמה ידנית</span></div>
      <div className="grid2">
        <input className="input" required placeholder="שם פרטי" autoComplete="given-name" value={first} onChange={e => setFirst(e.target.value)} />
        <input className="input" required placeholder="שם משפחה" autoComplete="family-name" value={last} onChange={e => setLast(e.target.value)} />
      </div>
      <input className="input" dir="ltr" type="tel" required placeholder="טלפון נייד" autoComplete="tel"
        pattern="[\d\s\-+()]{9,}" value={phone} onChange={e => setPhone(e.target.value)} />
      <input className="input" dir="ltr" type="email" required placeholder="אימייל" autoComplete="email"
        value={email} onChange={e => setEmail(e.target.value)} />
      <div className="mute small">איך לשלוח לך את קוד האימות?</div>
      <Seg<Channel> value={channel} onChange={setChannel} options={[['email', '✉️ במייל'], ['sms', '📱 ב־SMS', !AUTH_METHODS.smsCode]]} />
      <button className="btn primary block" disabled={busy}>{busy ? 'רגע…' : 'שליחת קוד אימות'}</button>
      <Msg>{err}</Msg>
    </form>
  )
}

/* ---------- Enter the code ---------- */
function Code({ channel, target, isSignup, back }: { channel: Channel; target: string; isSignup: boolean; back(): void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [wait, setWait] = useState(60)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => { ref.current?.focus() }, [])
  useEffect(() => {
    if (wait <= 0) return
    const t = window.setTimeout(() => setWait(w => w - 1), 1000)
    return () => window.clearTimeout(t)
  }, [wait])

  async function verify(token: string) {
    if (!supabase) return
    setBusy(true)
    setErr('')
    const { error } = channel === 'email'
      ? await supabase.auth.verifyOtp({ email: target, token, type: 'email' })
      : await supabase.auth.verifyOtp({ phone: target, token, type: 'sms' })
    setBusy(false)
    if (error) return setErr(he(error.message))
    track(isSignup ? 'sign_up' : 'login', { method: channel === 'email' ? 'email_code' : 'sms_code' })
  }

  async function resend() {
    if (!supabase) return
    setErr('')
    const { error } = channel === 'email'
      ? await supabase.auth.signInWithOtp({ email: target, options: { shouldCreateUser: isSignup } })
      : await supabase.auth.signInWithOtp({ phone: target, options: { shouldCreateUser: isSignup } })
    if (error) setErr(he(error.message))
    else setWait(60)
  }

  return (
    <form className="auth-form" onSubmit={e => { e.preventDefault(); verify(code) }}>
      <Header title="הזנת קוד אימות" back={back} />
      <div className="mute" style={{ lineHeight: 1.6 }}>
        שלחנו קוד {channel === 'email' ? 'למייל' : 'ב־SMS למספר'} <b dir="ltr" style={{ color: 'var(--text)' }}>{target}</b>
      </div>
      <input ref={ref} className="input code-input" dir="ltr" inputMode="numeric" autoComplete="one-time-code"
        maxLength={8} placeholder="••••••" value={code}
        onChange={e => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 8)
          setCode(v)
          if (v.length === 6 || v.length === 8) verify(v)
        }} />
      <button className="btn primary block" disabled={busy || code.length < 6}>{busy ? 'בודק…' : 'אימות'}</button>
      <div className="mute small" style={{ textAlign: 'center' }}>
        {wait > 0 ? `אפשר לשלוח קוד חדש בעוד ${wait} שניות` : <button type="button" className="link" onClick={resend}>שליחת קוד חדש</button>}
      </div>
      <Msg>{err}</Msg>
    </form>
  )
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
