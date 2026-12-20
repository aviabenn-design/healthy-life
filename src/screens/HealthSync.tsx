import { useEffect, useState } from 'react'
import { SUPABASE_URL, supabase } from '../lib/repo'
import { useStore } from '../lib/store'
import { Sheet } from '../components/ui'
import { track } from '../lib/analytics'

const endpoint = () => `${SUPABASE_URL}/functions/v1/health-sync`
type Device = 'iphone' | 'android'

/** Last time the phone sent data, or null if never. undefined while loading. */
export function useHealthSync() {
  const [last, setLast] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    if (!supabase) { setLast(null); return }
    supabase.from('health_tokens').select('last_sync_at').maybeSingle()
      .then(({ data }) => setLast(data?.last_sync_at ?? null), () => setLast(null))
  }, [])
  return last
}

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <div className="copy-row">
      <code dir="ltr">{text}</code>
      <button className="btn" onClick={async () => { await navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) }}>
        {done ? '✓ הועתק' : label}
      </button>
    </div>
  )
}

export function HealthSyncSheet({ onClose }: { onClose(): void }) {
  const { repo } = useStore()
  const last = useHealthSync()
  const [device, setDevice] = useState<Device>(/android/i.test(navigator.userAgent) ? 'android' : 'iphone')
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function makeToken() {
    if (!supabase) return
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('new_health_token')
    setBusy(false)
    if (error || !data) { setErr('לא הצלחנו ליצור קוד. נסו שוב.'); return }
    setToken(data as string)
    track('health_token_created')
  }

  return (
    <Sheet title="⌚ חיבור לנייד ולשעון" onClose={onClose}>
      <p className="mute" style={{ lineHeight: 1.7, marginBottom: 12 }}>
        הצעדים והשינה יגיעו לאפליקציה לבד, מנתוני הבריאות של הטלפון. שעונים חכמים (Apple Watch, Garmin, Fitbit, Samsung ועוד) שומרים את הנתונים שלהם שם, אז הם נכנסים גם כן.
      </p>
      {last !== undefined && (
        <div className={`demo-banner ${last ? 'ok' : ''}`} style={{ textAlign: 'right' }}>
          {last ? `✓ מחובר. סנכרון אחרון: ${new Date(last).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}` : 'עוד לא התקבלו נתונים מהטלפון.'}
        </div>
      )}

      <div className="seg" style={{ marginBottom: 14 }}>
        <button className={device === 'iphone' ? 'on' : ''} onClick={() => setDevice('iphone')}> iPhone</button>
        <button className={device === 'android' ? 'on' : ''} onClick={() => setDevice('android')}>🤖 Android</button>
      </div>

      {device === 'iphone' ? (
        repo.kind !== 'supabase' ? <div className="demo-banner">החיבור זמין בחשבון אמיתי, לא במצב הדגמה.</div> : (
          <>
            <div className="section">שלב 1: קוד החיבור האישי</div>
            {!token ? (
              <>
                <p className="mute small" style={{ marginBottom: 8 }}>הקוד מזהה את החשבון שלך. הוא מוצג פעם אחת בלבד, ואפשר ליצור חדש בכל רגע (הישן מפסיק לעבוד).</p>
                <button className="btn primary block" disabled={busy} onClick={makeToken}>{busy ? 'יוצר…' : last ? 'יצירת קוד חדש' : 'יצירת קוד חיבור'}</button>
                {err && <div className="err">{err}</div>}
              </>
            ) : (
              <>
                <Copy text={endpoint()} label="העתקת כתובת" />
                <Copy text={`Bearer ${token}`} label="העתקת קוד" />
                <p className="mute small">אל תשתפו את הקוד. מי שמחזיק בו יכול לעדכן לכם צעדים ושינה.</p>
              </>
            )}

            <div className="section">שלב 2: אוטומציה באפליקציית "קיצורים"</div>
            <ol className="sync-steps">
              <li>פתחו את <b>קיצורים</b> ← לשונית <b>אוטומציה</b> ← <b>+</b> ← <b>שעה ביום</b>. בחרו שעה (למשל 22:00), <b>כל יום</b>, ו<b>הפעל מיד</b>.</li>
              <li>הוסיפו פעולה <b>מצא דגימות בריאות</b>: סוג <b>צעדים</b>, תאריך התחלה <b>היום</b>.</li>
              <li>הוסיפו <b>חשב סטטיסטיקה</b> ← <b>סכום</b> על הדגימות. זה מספר הצעדים של היום.</li>
              <li>לשינה (לא חובה): עוד <b>מצא דגימות בריאות</b> עם סוג <b>ניתוח שינה</b>, ערך <b>בשינה</b>, ב־<b>יום האחרון</b>. אחריה <b>קבל פרטים של דגימות בריאות</b> ← <b>משך</b>, ואז <b>חשב סטטיסטיקה</b> ← <b>סכום</b>, ביחידה <b>שעות</b>.</li>
              <li>הוסיפו <b>קבל תוכן של כתובת URL</b>: הדביקו את הכתובת, שיטה <b>POST</b>.
                <br />בכותרות (Headers) הוסיפו <code dir="ltr">Authorization</code> עם הקוד שהעתקתם.
                <br />בגוף הבקשה בחרו <b>JSON</b> והוסיפו שני שדות מסוג מספר: <code dir="ltr">steps</code> (סכום הצעדים) ו־<code dir="ltr">sleep</code> (סכום השינה).</li>
              <li>לחצו ▶ להרצה ראשונה ואשרו גישה לנתוני הבריאות. מעכשיו זה יקרה כל ערב לבד, ואפשר להריץ ידנית בכל רגע.</li>
            </ol>
          </>
        )
      ) : (
        <>
          <p style={{ lineHeight: 1.7 }}>
            באנדרואיד, נתוני הבריאות (Health Connect) נגישים רק לאפליקציה שמותקנת מחנות Google Play, ולא לאתר. BARI היא כרגע אפליקציית רשת, ולכן החיבור האוטומטי באנדרואיד יגיע כשנוציא גרסה לחנות.
          </p>
          <p className="mute small" style={{ marginTop: 8, lineHeight: 1.7 }}>בינתיים אפשר לעדכן צעדים ושינה ידנית במסך הבית, לפי מה שמופיע באפליקציית השעון או ב־Google Fit / Samsung Health.</p>
        </>
      )}
    </Sheet>
  )
}
