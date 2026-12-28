import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { computeChallengeProgress, smartChallenges } from '../lib/engine'
import { Bar, Sheet } from '../components/ui'
import { canPickContacts, inviteText, leaderboard, myInviteLink, pickContact, waNumber, type BoardRow } from '../lib/friends'


export function Challenges() {
  const { data, day, joinChallenge, showToast } = useStore()
  const mine = data.memberships
    .map(m => ({ m, c: data.challenges.find(c => c.id === m.challengeId) }))
    .filter(x => x.c)
  const joined = new Set(data.memberships.map(m => m.challengeId))
  const smart = smartChallenges(data, day).filter(s => !joined.has(s.id))
  const [board, setBoard] = useState<BoardRow[] | null>(null)
  const [picked, setPicked] = useState<{ name: string; phone: string; link: string } | null>(null)
  const myName = data.profile.name || 'אני'

  useEffect(() => { leaderboard().then(setBoard) }, [])
  const rows: BoardRow[] = board ?? [{ name: myName, points: 0, is_me: true }]
  const friends = rows.filter(r => !r.is_me).length

  /** Share sheet: on a phone this opens WhatsApp, SMS, etc., where the user picks the contact. */
  async function shareInvite() {
    const link = await myInviteLink()
    const text = inviteText(myName)
    try {
      if (navigator.share) await navigator.share({ text, url: link })
      else { await navigator.clipboard.writeText(`${text} ${link}`); showToast('הקישור הועתק, אפשר להדביק לחבר') }
    } catch { /* cancelled */ }
  }

  /** Android Chrome: pick one contact from the address book, then send by WhatsApp or SMS. */
  async function fromContacts() {
    try {
      const c = await pickContact()
      if (!c) return
      setPicked({ ...c, link: await myInviteLink() })
    } catch { /* cancelled */ }
  }

  return (
    <div className="screen">
      <div className="title">אתגרים</div>
      <div className="subtitle">Smart Challenges – אתגרים שנבנים לפי הנתונים שלך</div>

      <div className="section">האתגרים שלי</div>
      {mine.length === 0 && <div className="card mute">עוד לא הצטרפת לאתגר. אפשר להתחיל מאחד האתגרים החכמים למטה.</div>}
      {mine.map(({ m, c }) => {
        const progress = Math.min(c!.target, Math.max(m.progress, computeChallengeProgress(data, day, c!.id, c!.target)))
        const completed = progress >= c!.target
        return (
          <div className="card" key={c!.id}>
            <div className="between">
              <div className="row"><span className="emoji">{c!.emoji}</span><div><h3>{c!.title}</h3><div className="mute small">{c!.subtitle}{c!.participants ? ` · ${c!.participants} משתתפים` : ''}</div></div></div>
              <span className="chip" style={completed ? { background: 'rgba(134,239,172,.18)', color: 'var(--green)' } : undefined}>
                {completed ? 'הושלם ✓' : `${c!.points} נק׳`}
              </span>
            </div>
            <div className="between mute small" style={{ margin: '14px 0 6px' }}><span>התקדמות</span><span>{progress} / {c!.target}</span></div>
            <Bar value={progress / c!.target} color="var(--green)" />
          </div>
        )
      })}

      {smart.length > 0 && <div className="section">✨ Smart Challenges בשבילך</div>}
      {smart.map(s => (
        <div className="card row" key={s.id}>
          <span className="emoji">{s.emoji}</span>
          <div className="grow"><h3>{s.title}</h3><div className="mute small">{s.subtitle}</div></div>
          <button className="btn primary" onClick={() => joinChallenge(s.id)}>הצטרפות</button>
        </div>
      ))}

      <div className="section">טבלת חברים · השבוע</div>
      <div className="card" style={{ paddingTop: 8, paddingBottom: 8 }}>
        {rows.map((f, i) => (
          <div className={`leader ${f.is_me ? 'me' : ''}`} key={`${f.name}-${i}`}>
            <span style={{ width: 28, textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
            <span className="grow">{f.name}{f.is_me ? ' (אני)' : ''}</span>
            <b>{f.points.toLocaleString('he-IL')} נק׳</b>
          </div>
        ))}
        {friends === 0 && (
          <div className="mute small" style={{ padding: '10px 0 4px', lineHeight: 1.6 }}>
            עוד אין חברים בטבלה. הזמיני חברים, וברגע שיירשמו מהקישור שלך הם יופיעו כאן.
          </div>
        )}
        <div className="mute small" style={{ padding: '6px 0 2px' }}>נקודות השבוע: אימון 50 · יעד צעדים 20 · יעד מים 10 · שינה טובה 10</div>
      </div>
      {canPickContacts() && (
        <button className="btn primary block" style={{ marginBottom: 10 }} onClick={fromContacts}>📇 הוספת חבר מאנשי הקשר</button>
      )}
      <button className="btn block" onClick={shareInvite}>👥 שליחת הזמנה לחבר</button>

      {picked && (
        <Sheet title={`הזמנה ל${picked.name || 'חבר/ה'}`} onClose={() => setPicked(null)}>
          <p className="mute" style={{ marginBottom: 14 }} dir="ltr">{picked.phone}</p>
          <a className="btn primary block" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginBottom: 10 }}
            href={`https://wa.me/${waNumber(picked.phone)}?text=${encodeURIComponent(`${inviteText(myName)} ${picked.link}`)}`}
            target="_blank" rel="noreferrer" onClick={() => setPicked(null)}>שליחה ב־WhatsApp</a>
          <a className="btn block" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
            href={`sms:${picked.phone}?&body=${encodeURIComponent(`${inviteText(myName)} ${picked.link}`)}`}
            onClick={() => setPicked(null)}>שליחה ב־SMS</a>
        </Sheet>
      )}
    </div>
  )
}
