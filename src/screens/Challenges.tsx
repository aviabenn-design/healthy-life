import { useStore } from '../lib/store'
import { smartChallenges } from '../lib/engine'
import { Bar } from '../components/ui'

const FRIENDS = [
  { name: 'נועה', points: 1240 },
  { name: 'עומר', points: 1105 },
  { name: 'מאיה', points: 960 },
  { name: 'דניאל', points: 870 },
]

export function Challenges() {
  const { data, day, joinChallenge, showToast } = useStore()
  const mine = data.memberships
    .map(m => ({ m, c: data.challenges.find(c => c.id === m.challengeId) }))
    .filter(x => x.c)
  const joined = new Set(data.memberships.map(m => m.challengeId))
  const smart = smartChallenges(data, day).filter(s => !joined.has(s.id))
  const myPoints = 900 + mine.reduce((a, { m, c }) => a + Math.round((m.progress / c!.target) * c!.points), 0)
  const board = [...FRIENDS, { name: `${data.profile.name || 'אני'} (אני)`, points: myPoints, me: true }].sort((a, b) => b.points - a.points)

  const invite = async () => {
    const text = 'בואי לאתגר אותי באפליקציה לאורח חיים בריא 💪'
    try {
      if (navigator.share) await navigator.share({ text, url: location.origin })
      else { await navigator.clipboard.writeText(`${text} ${location.origin}`); showToast('הקישור הועתק') }
    } catch { /* share cancelled */ }
  }

  return (
    <div className="screen">
      <div className="title">אתגרים</div>
      <div className="subtitle">Smart Challenges – אתגרים שנבנים לפי הנתונים שלך</div>

      <div className="section">האתגרים שלי</div>
      {mine.length === 0 && <div className="card mute">עוד לא הצטרפת לאתגר. אפשר להתחיל מאחד האתגרים החכמים למטה.</div>}
      {mine.map(({ m, c }) => (
        <div className="card" key={c!.id}>
          <div className="between">
            <div className="row"><span className="emoji">{c!.emoji}</span><div><h3>{c!.title}</h3><div className="mute small">{c!.subtitle}{c!.participants ? ` · ${c!.participants} משתתפים` : ''}</div></div></div>
            <span className="chip">{c!.points} נק׳</span>
          </div>
          <div className="between mute small" style={{ margin: '14px 0 6px' }}><span>התקדמות</span><span>{m.progress} / {c!.target}</span></div>
          <Bar value={m.progress / c!.target} color="var(--green)" />
        </div>
      ))}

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
        {board.map((f, i) => (
          <div className={`leader ${'me' in f ? 'me' : ''}`} key={f.name}>
            <span style={{ width: 28, textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
            <span className="grow">{f.name}</span>
            <b>{f.points.toLocaleString('he-IL')}</b>
          </div>
        ))}
      </div>
      <button className="btn block" onClick={invite}>👥 הזמנת חברים לאתגר</button>
    </div>
  )
}
