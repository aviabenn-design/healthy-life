import { useEffect, useMemo, useState } from 'react'
import { fetchAdminStats, fetchAdminUsers, type AdminStats, type AdminUserRow } from '../lib/admin'
import { Bar, fmt } from '../components/ui'

function MiniBarChart({ items, color, valueKey, label }: {
  items: { day: string; [k: string]: string | number }[]
  color: string
  valueKey: string
  label: string
}) {
  const max = Math.max(1, ...items.map(i => Number(i[valueKey]) || 0))
  const recent = items.slice(-14)
  return (
    <div style={{ marginTop: 10 }}>
      <div className="between mute small" style={{ marginBottom: 6 }}>
        <span>{label}</span>
        <span>מקסימום: {fmt(max)}</span>
      </div>
      <div className="bars7" style={{ height: 96, gap: 4 }}>
        {recent.map(item => {
          const val = Number(item[valueKey]) || 0
          const h = Math.max(4, Math.round((val / max) * 100))
          return (
            <div key={item.day} title={`${item.day}: ${val}`}>
              <i style={{ height: `${h}%`, background: color, opacity: val > 0 ? 1 : 0.25 }} />
              <span style={{ fontSize: 9 }}>{item.day.slice(8)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function AdminDashboard({ onClose }: { onClose(): void }) {
  const [days, setDays] = useState(30)
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'פעיל' | 'בינוני' | 'לא פעיל'>('all')
  const [sortBy, setSortBy] = useState<'recent' | 'workouts' | 'challenges'>('recent')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([fetchAdminStats(days), fetchAdminUsers('')])
      .then(([s, u]) => {
        if (!active) return
        setStats(s)
        setUsers(u)
      })
      .catch(err => {
        if (!active) return
        setError(String(err?.message ?? 'אין הרשאת מנהל או שהטעינה נכשלה'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [days])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = users.filter(u => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false
      if (q && !u.user_id.toLowerCase().includes(q)) return false
      return true
    })
    if (sortBy === 'workouts') list = [...list].sort((a, b) => b.workouts_count - a.workouts_count)
    else if (sortBy === 'challenges') list = [...list].sort((a, b) => b.challenges_count - a.challenges_count)
    return list
  }, [users, search, statusFilter, sortBy])

  const completionRate = stats && stats.challengeJoins > 0
    ? Math.round((stats.challengeCompleted / stats.challengeJoins) * 100)
    : 0

  return (
    <div className="screen" dir="rtl" style={{ maxWidth: 960, margin: '0 auto', paddingBottom: 48 }}>
      <div className="topbar" style={{ marginBottom: 14 }}>
        <div>
          <div className="title">לוח בקרה למנהלים</div>
          <div className="subtitle" style={{ marginBottom: 0 }}>נתונים מצרפיים בלבד · ללא חשיפת מידע בריאותי פרטי</div>
        </div>
        <button className="btn" onClick={onClose}>חזרה לאפליקציה</button>
      </div>

      <div className="seg" style={{ marginBottom: 16, maxWidth: 320 }}>
        {[7, 30, 90].map(d => (
          <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>
            {d} ימים
          </button>
        ))}
      </div>

      {loading && <div className="card mute" style={{ textAlign: 'center', padding: 32 }}>טוען נתונים מאובטחים…</div>}
      {error && <div className="card err" style={{ textAlign: 'center', padding: 24 }}>{error}</div>}

      {!loading && !error && stats && (
        <>
          <div className="section" style={{ marginTop: 8 }}>סטטיסטיקת משתמשים</div>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBottom: 14 }}>
            <div className="card"><div className="mute small">סה״כ משתמשים</div><div className="big">{fmt(stats.totalUsers)}</div></div>
            <div className="card"><div className="mute small">הרשמות חדשות ({days} ימים)</div><div className="big" style={{ color: 'var(--green)' }}>{fmt(stats.newUsers)}</div></div>
            <div className="card"><div className="mute small">פעילים היום (DAU)</div><div className="big" style={{ color: 'var(--pink)' }}>{fmt(stats.dau)}</div></div>
            <div className="card"><div className="mute small">פעילים השבוע (WAU)</div><div className="big" style={{ color: 'var(--blue)' }}>{fmt(stats.wau)}</div></div>
            <div className="card"><div className="mute small">פעילים החודש (MAU)</div><div className="big" style={{ color: 'var(--violet)' }}>{fmt(stats.mau)}</div></div>
          </div>

          <div className="section">סטטיסטיקת פעילות</div>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBottom: 14 }}>
            <div className="card"><div className="mute small">אימונים שהושלמו</div><div className="big">{fmt(stats.workoutsTotal)}</div></div>
            <div className="card"><div className="mute small">רשומות מעקב יומי</div><div className="big">{fmt(stats.dailyLogsCount)}</div></div>
            <div className="card"><div className="mute small">ארוחות שתועדו</div><div className="big">{fmt(stats.mealsLogged)}</div></div>
            <div className="card"><div className="mute small">השתתפות באתגרים</div><div className="big">{fmt(stats.challengeJoins)}</div></div>
            <div className="card">
              <div className="mute small">שיעור השלמת אתגרים</div>
              <div className="big" style={{ color: 'var(--amber)' }}>{completionRate}%</div>
            </div>
          </div>

          <div className="section">מגמות ופעילות לאורך זמן</div>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', marginBottom: 14 }}>
            <div className="card">
              <h3>משתמשים פעילים ליום</h3>
              <MiniBarChart items={stats.activitySeries} color="var(--pink)" valueKey="active_users" label="14 ימים אחרונים" />
            </div>
            <div className="card">
              <h3>אימונים ליום</h3>
              <MiniBarChart items={stats.activitySeries} color="var(--green)" valueKey="workouts" label="14 ימים אחרונים" />
            </div>
            <div className="card">
              <h3>הרשמות חדשות ליום</h3>
              <MiniBarChart items={stats.registrationsSeries} color="var(--blue)" valueKey="registrations" label="14 ימים אחרונים" />
            </div>
          </div>

          <div className="section">אתגרים פופולריים</div>
          <div className="card">
            {stats.popularChallenges.length === 0 && <div className="mute small">אין נתוני אתגרים עדיין</div>}
            {stats.popularChallenges.map(ch => {
              const rate = ch.participants > 0 ? ch.completed / ch.participants : 0
              return (
                <div key={ch.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                  <div className="between" style={{ marginBottom: 6 }}>
                    <div className="row"><span>{ch.emoji}</span><b>{ch.title}</b></div>
                    <span className="mute small">{fmt(ch.participants)} משתתפים · {Math.round(rate * 100)}% השלימו</span>
                  </div>
                  <Bar value={rate} color="var(--green)" />
                </div>
              )
            })}
          </div>

          <div className="section">ניהול משתמשים (מזהה אנונימי בלבד)</div>
          <div className="card">
            <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <input
                className="input grow"
                style={{ minWidth: 180 }}
                placeholder="חיפוש לפי מזהה משתמש…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <select className="input" style={{ width: 'auto' }} value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)}>
                <option value="all">כל הסטטוסים</option>
                <option value="פעיל">פעיל</option>
                <option value="בינוני">בינוני</option>
                <option value="לא פעיל">לא פעיל</option>
              </select>
              <select className="input" style={{ width: 'auto' }} value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}>
                <option value="recent">מיון: פעילות אחרונה</option>
                <option value="workouts">מיון: מספר אימונים</option>
                <option value="challenges">מיון: מספר אתגרים</option>
              </select>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ color: 'var(--mute)', borderBottom: '1px solid var(--line)', textAlign: 'right' }}>
                    <th style={{ padding: '8px 6px' }}>מזהה</th>
                    <th style={{ padding: '8px 6px' }}>הרשמה</th>
                    <th style={{ padding: '8px 6px' }}>פעילות אחרונה</th>
                    <th style={{ padding: '8px 6px' }}>סטטוס</th>
                    <th style={{ padding: '8px 6px' }}>אימונים</th>
                    <th style={{ padding: '8px 6px' }}>אתגרים</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => (
                    <tr key={u.user_id} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td style={{ padding: '10px 6px', fontFamily: 'monospace' }} dir="ltr">{u.user_id}</td>
                      <td style={{ padding: '10px 6px' }}>{u.created_at.slice(0, 10)}</td>
                      <td style={{ padding: '10px 6px' }}>{u.last_active_day ?? '—'}</td>
                      <td style={{ padding: '10px 6px' }}>
                        <span className="chip" style={u.status === 'פעיל' ? { background: 'rgba(134,239,172,.18)', color: 'var(--green)' } : undefined}>
                          {u.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 6px' }}>{fmt(u.workouts_count)}</td>
                      <td style={{ padding: '10px 6px' }}>{fmt(u.challenges_count)}</td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr><td colSpan={6} className="mute" style={{ padding: 16, textAlign: 'center' }}>לא נמצאו משתמשים תואמים</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
