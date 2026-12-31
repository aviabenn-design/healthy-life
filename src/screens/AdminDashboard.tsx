import { useEffect, useMemo, useState } from 'react'
import {
  fetchAdminStats,
  fetchAdminSurveySummary,
  fetchAdminUserActivity,
  fetchAdminUsers,
  type AdminStats,
  type AdminSurveySummary,
  type AdminUserActivity,
  type AdminUserRow,
} from '../lib/admin'
import { Bar, Sheet, fmt } from '../components/ui'

type Section = 'overview' | 'users' | 'workouts' | 'nutrition' | 'personalization' | 'survey'

const EVENT_LABELS: Record<string, string> = {
  login: 'התחברות למערכת',
  session_start: 'תחילת סשן',
  session_end: 'סיום סשן',
  screen_view: 'צפייה במסך',
  feature_used: 'שימוש בפיצ׳ר',
  ai_open: 'פתיחת עוזר AI',
  workout_start: 'תחילת אימון',
  workout_completed: 'השלמת אימון',
  workout_plan_generated: 'יצירת תוכנית אימונים',
  workout_plan_viewed: 'צפייה בתוכנית אימונים',
  workout_plan_modified: 'עריכת תוכנית אימונים',
  workout_plan_accepted: 'אישור תוכנית אימונים',
  nutrition_plan_generated: 'יצירת תוכנית תזונה',
  nutrition_plan_viewed: 'צפייה בתוכנית תזונה',
  nutrition_plan_modified: 'עריכת תוכנית תזונה',
  nutrition_plan_accepted: 'אישור תוכנית תזונה',
  preferences_updated: 'עדכון העדפות',
  plan_adjustment_requested: 'בקשה להתאמת תוכנית',
  plan_feedback_submitted: 'משוב על התאמה',
}

function Delta({ current, prev }: { current: number; prev?: number }) {
  if (prev === undefined) return null
  const diff = current - prev
  const color = diff > 0 ? 'var(--green)' : diff < 0 ? '#fca5a5' : 'var(--mute)'
  return <span className="small" style={{ color }}>{diff > 0 ? `+${fmt(diff)}` : fmt(diff)} מהתקופה הקודמת</span>
}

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

function MetricCard({ title, value, hint, color, current, prev }: {
  title: string
  value: string | number
  hint?: string
  color?: string
  current?: number
  prev?: number
}) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div className="mute small">{title}</div>
      <div className="big" style={color ? { color } : undefined}>
        {typeof value === 'number' ? fmt(value) : value}
      </div>
      {current !== undefined && <Delta current={current} prev={prev} />}
      {hint && <div className="mute" style={{ fontSize: 11 }}>{hint}</div>}
    </div>
  )
}

export function AdminDashboard({ onClose }: { onClose(): void }) {
  const [section, setSection] = useState<Section>('overview')
  const [days, setDays] = useState(30)
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'inactive' | 'recent' | 'frequent' | 'no_plan'>('all')
  const [sortBy, setSortBy] = useState<'recent' | 'workouts' | 'sessions' | 'challenges'>('recent')
  const [selectedUser, setSelectedUser] = useState<AdminUserActivity | null>(null)
  const [survey, setSurvey] = useState<AdminSurveySummary | null>(null)
  const [loadingUser, setLoadingUser] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      fetchAdminStats(days, customStart || undefined, customEnd || undefined),
      fetchAdminUsers(''),
      fetchAdminSurveySummary('v1'),
    ])
      .then(([s, u, sv]) => {
        if (!active) return
        setStats(s)
        setUsers(u)
        setSurvey(sv)
      })
      .catch(err => {
        if (!active) return
        setError(String(err?.message ?? 'אין הרשאת מנהל או שהטעינה נכשלה'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [days, customStart, customEnd])

  async function openUser(prefix: string) {
    setLoadingUser(true)
    try {
      const detail = await fetchAdminUserActivity(prefix)
      setSelectedUser(detail)
    } catch {
      setSelectedUser(null)
    } finally {
      setLoadingUser(false)
    }
  }

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)
    let list = users.filter(u => {
      if (q && !u.user_id.toLowerCase().includes(q)) return false
      if (filterMode === 'active' && u.status !== 'פעיל') return false
      if (filterMode === 'inactive' && u.status !== 'לא פעיל') return false
      if (filterMode === 'recent' && u.created_at.slice(0, 10) < weekAgo) return false
      if (filterMode === 'frequent' && u.workouts_count < 3 && (u.sessions_count ?? 0) < 3) return false
      if (filterMode === 'no_plan' && (u.workout_plans_count ?? 0) > 0 && (u.nutrition_plans_count ?? 0) > 0) return false
      return true
    })
    if (sortBy === 'workouts') list = [...list].sort((a, b) => b.workouts_count - a.workouts_count)
    else if (sortBy === 'sessions') list = [...list].sort((a, b) => (b.sessions_count ?? 0) - (a.sessions_count ?? 0))
    else if (sortBy === 'challenges') list = [...list].sort((a, b) => b.challenges_count - a.challenges_count)
    return list
  }, [users, search, filterMode, sortBy])

  const completionRate = stats && stats.challengeJoins > 0
    ? Math.round((stats.challengeCompleted / stats.challengeJoins) * 100)
    : 0

  const navItems: { id: Section; label: string }[] = [
    { id: 'overview', label: 'סקירה כללית' },
    { id: 'users', label: 'משתמשים' },
    { id: 'workouts', label: 'אימונים' },
    { id: 'nutrition', label: 'תזונה' },
    { id: 'personalization', label: 'התאמה אישית' },
    { id: 'survey', label: 'סקר שמישות' },
  ]

  return (
    <div className="screen" dir="rtl" style={{ maxWidth: 1040, margin: '0 auto', paddingBottom: 56 }}>
      <div className="topbar" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div className="title">לוח בקרה למנהלים</div>
          <div className="subtitle" style={{ marginBottom: 0 }}>נתונים מצרפיים ותפעוליים בלבד · ללא חשיפת מידע בריאותי, משקל או ארוחות פרטיות</div>
        </div>
        <button className="btn" onClick={onClose}>חזרה לאפליקציה</button>
      </div>

      {/* Section tabs */}
      <div className="seg" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        {navItems.map(item => (
          <button key={item.id} className={section === item.id ? 'on' : ''} onClick={() => setSection(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      {/* Date range filters */}
      <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <div className="seg" style={{ margin: 0 }}>
          {[7, 30, 90].map(d => (
            <button key={d} className={!customStart && !customEnd && days === d ? 'on' : ''}
              onClick={() => { setDays(d); setCustomStart(''); setCustomEnd('') }}>
              {d} ימים
            </button>
          ))}
        </div>
        <input className="input" type="date" style={{ width: 'auto', padding: '8px 10px', fontSize: 13 }}
          value={customStart} onChange={e => setCustomStart(e.target.value)} aria-label="תאריך התחלה" />
        <input className="input" type="date" style={{ width: 'auto', padding: '8px 10px', fontSize: 13 }}
          value={customEnd} onChange={e => setCustomEnd(e.target.value)} aria-label="תאריך סיום" />
      </div>

      {stats && stats.hasEventTracking === false && (
        <div className="demo-banner" style={{ marginBottom: 14 }}>
          מעקב אירועים חדש (sessions, יצירת/עריכת תוכניות, משוב) ייאסף מעתה והלאה. נתונים היסטוריים שלא תועדו בעבר לא משוחזרים.
        </div>
      )}

      {loading && <div className="card mute" style={{ textAlign: 'center', padding: 32 }}>טוען נתונים מאובטחים…</div>}
      {error && <div className="card err" style={{ textAlign: 'center', padding: 24 }}>{error}</div>}

      {!loading && !error && stats && section === 'overview' && (
        <>
          <div className="section" style={{ marginTop: 6 }}>מדדי משתמשים ופעילות</div>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', marginBottom: 14 }}>
            <MetricCard title="סה״כ משתמשים" value={stats.totalUsers} hint="פרופילים רשומים" />
            <MetricCard title="הרשמות חדשות" value={stats.newUsers} color="var(--green)" current={stats.newUsers} prev={stats.prevNewUsers} hint="בטווח הנבחר" />
            <MetricCard title="פעילים היום (DAU)" value={stats.dau} color="var(--pink)" hint="פעילות היום" />
            <MetricCard title="פעילים השבוע (WAU)" value={stats.wau} color="var(--blue)" hint="7 ימים אחרונים" />
            <MetricCard title="פעילים החודש (MAU)" value={stats.mau} color="var(--violet)" hint="30 ימים אחרונים" />
            <MetricCard title="משתמשים חוזרים" value={stats.returningUsers ?? 0} hint="פעילים ב־2+ ימים" />
            <MetricCard title="לא פעילים" value={stats.inactiveUsers ?? 0} hint="ללא פעילות 30 יום" />
            <MetricCard title="סה״כ סשנים" value={stats.hasEventTracking ? (stats.totalSessions ?? 0) : 'טרם נאסף'}
              current={stats.hasEventTracking ? (stats.totalSessions ?? 0) : undefined} prev={stats.prevSessions} hint="כניסות מתועדות" />
          </div>

          <div className="section">פעילות תוכן ואתגרים</div>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', marginBottom: 14 }}>
            <MetricCard title="אימונים שהושלמו" value={stats.workoutsTotal} current={stats.workoutsTotal} prev={stats.prevWorkouts} />
            <MetricCard title="תוכניות אימון שנוצרו" value={stats.hasEventTracking ? (stats.workoutPlansGenerated ?? 0) : 'טרם נאסף'} />
            <MetricCard title="תוכניות תזונה שנוצרו" value={stats.hasEventTracking ? (stats.nutritionPlansGenerated ?? 0) : 'טרם נאסף'} />
            <MetricCard title="השתתפות באתגרים" value={stats.challengeJoins} />
            <MetricCard title="השלמת אתגרים" value={`${completionRate}%`} color="var(--amber)" hint={`${fmt(stats.challengeCompleted)} מתוך ${fmt(stats.challengeJoins)}`} />
          </div>

          <div className="section">מגמות לאורך זמן</div>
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
        </>
      )}

      {!loading && !error && stats && section === 'users' && (
        <div className="card">
          <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <input className="input grow" style={{ minWidth: 180 }} placeholder="חיפוש לפי מזהה משתמש…" value={search} onChange={e => setSearch(e.target.value)} />
            <select className="input" style={{ width: 'auto' }} value={filterMode} onChange={e => setFilterMode(e.target.value as typeof filterMode)}>
              <option value="all">כל המשתמשים</option>
              <option value="active">פעילים</option>
              <option value="inactive">לא פעילים</option>
              <option value="recent">נרשמו לאחרונה (7 ימים)</option>
              <option value="frequent">משתמשים תדירים</option>
              <option value="no_plan">ללא תוכנית</option>
            </select>
            <select className="input" style={{ width: 'auto' }} value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}>
              <option value="recent">מיון: פעילות אחרונה</option>
              <option value="workouts">מיון: אימונים</option>
              <option value="sessions">מיון: סשנים</option>
              <option value="challenges">מיון: אתגרים</option>
            </select>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ color: 'var(--mute)', borderBottom: '1px solid var(--line)', textAlign: 'right' }}>
                  <th style={{ padding: '8px 6px' }}>מזהה</th>
                  <th style={{ padding: '8px 6px' }}>הרשמה</th>
                  <th style={{ padding: '8px 6px' }}>פעילות אחרונה</th>
                  <th style={{ padding: '8px 6px' }}>סשנים</th>
                  <th style={{ padding: '8px 6px' }}>תוכניות אימון</th>
                  <th style={{ padding: '8px 6px' }}>תוכניות תזונה</th>
                  <th style={{ padding: '8px 6px' }}>אימונים</th>
                  <th style={{ padding: '8px 6px' }}>התאמות</th>
                  <th style={{ padding: '8px 6px' }}>סטטוס</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map(u => (
                  <tr key={u.user_id} style={{ borderBottom: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => openUser(u.user_id)}>
                    <td style={{ padding: '10px 6px', fontFamily: 'monospace', color: 'var(--pink)' }} dir="ltr">{u.user_id}</td>
                    <td style={{ padding: '10px 6px' }}>{u.created_at.slice(0, 10)}</td>
                    <td style={{ padding: '10px 6px' }}>{u.last_active_day ?? '—'}</td>
                    <td style={{ padding: '10px 6px' }}>{fmt(u.sessions_count ?? 0)}</td>
                    <td style={{ padding: '10px 6px' }}>{fmt(u.workout_plans_count ?? 0)}</td>
                    <td style={{ padding: '10px 6px' }}>{fmt(u.nutrition_plans_count ?? 0)}</td>
                    <td style={{ padding: '10px 6px' }}>{fmt(u.workouts_count)}</td>
                    <td style={{ padding: '10px 6px' }}>{fmt(u.adjustments_count ?? 0)}</td>
                    <td style={{ padding: '10px 6px' }}>
                      <span className="chip" style={u.status === 'פעיל' ? { background: 'rgba(134,239,172,.18)', color: 'var(--green)' } : undefined}>{u.status}</span>
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr><td colSpan={9} className="mute" style={{ padding: 16, textAlign: 'center' }}>לא נמצאו משתמשים תואמים</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mute small" style={{ marginTop: 10 }}>לחצי על שורת משתמש לצפייה בציר הזמן האישי (ללא מידע בריאותי רגיש).</div>
        </div>
      )}

      {!loading && !error && stats && section === 'workouts' && (
        <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <MetricCard title="תוכניות אימון שנוצרו" value={stats.hasEventTracking ? (stats.workoutPlansGenerated ?? 0) : 'טרם נאסף'} hint="אירועי workout_plan_generated" />
          <MetricCard title="תוכניות שנצפו" value={stats.hasEventTracking ? (stats.workoutPlansViewed ?? 0) : 'טרם נאסף'} />
          <MetricCard title="תוכניות שאושרו" value={stats.hasEventTracking ? (stats.workoutPlansAccepted ?? 0) : 'טרם נאסף'} />
          <MetricCard title="תוכניות שהותאמו" value={stats.hasEventTracking ? (stats.workoutPlansModified ?? 0) : 'טרם נאסף'} color="var(--amber)" />
          <MetricCard title="אימונים שהושלמו" value={stats.workoutsTotal} color="var(--green)" />
        </div>
      )}

      {!loading && !error && stats && section === 'nutrition' && (
        <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <MetricCard title="תוכניות תזונה שנוצרו" value={stats.hasEventTracking ? (stats.nutritionPlansGenerated ?? 0) : 'טרם נאסף'} />
          <MetricCard title="תוכניות שנצפו" value={stats.hasEventTracking ? (stats.nutritionPlansViewed ?? 0) : 'טרם נאסף'} />
          <MetricCard title="תוכניות שאושרו" value={stats.hasEventTracking ? (stats.nutritionPlansAccepted ?? 0) : 'טרם נאסף'} />
          <MetricCard title="תוכניות שהותאמו" value={stats.hasEventTracking ? (stats.nutritionPlansModified ?? 0) : 'טרם נאסף'} />
          <MetricCard title="ארוחות שתועדו" value={stats.mealsLogged} hint="ספירה מצרפית בלבד ללא תוכן ארוחות" />
        </div>
      )}

      {!loading && !error && stats && section === 'personalization' && (
        <>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: 14 }}>
            <MetricCard title="עדכוני העדפות" value={stats.hasEventTracking ? (stats.preferencesUpdated ?? 0) : 'טרם נאסף'} />
            <MetricCard title="בקשות התאמה" value={stats.hasEventTracking ? (stats.planAdjustments ?? 0) : 'טרם נאסף'} />
            <MetricCard title="משובי התאמה" value={stats.hasEventTracking ? (stats.feedbackSubmitted ?? 0) : 'טרם נאסף'} />
          </div>
          <div className="card">
            <h3>קטגוריות התאמה נפוצות</h3>
            {(!stats.adjustmentCategories || stats.adjustmentCategories.length === 0) ? (
              <div className="mute small" style={{ marginTop: 8 }}>אין עדיין מספיק אירועי התאמה מתועדים בטווח הנבחר.</div>
            ) : (
              stats.adjustmentCategories.map(cat => (
                <div key={cat.category} className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                  <span>{cat.category}</span>
                  <b>{fmt(cat.cnt)}</b>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {!loading && !error && stats && section === 'survey' && (
        <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <MetricCard title="סה״כ תשובות לסקר" value={survey ? survey.totalResponses : 'טרם הופעל'} hint="הרץ user_surveys.sql ב־Supabase" />
          <MetricCard title="שביעות רצון ממוצעת" value={survey?.avgSatisfaction != null ? `${survey.avgSatisfaction} / 5` : '—'} color="var(--green)" />
          <MetricCard title="נוחות שימוש ממוצעת" value={survey?.avgEaseOfUse != null ? `${survey.avgEaseOfUse} / 5` : '—'} color="var(--blue)" />
        </div>
      )}

      {(selectedUser || loadingUser) && (
        <Sheet title={`פעילות משתמש ${selectedUser?.userId ?? ''}`} onClose={() => setSelectedUser(null)}>
          {loadingUser && <div className="mute">טוען ציר זמן…</div>}
          {selectedUser && (
            <>
              <div className="grid2" style={{ marginBottom: 12 }}>
                <div className="card"><div className="mute small">הרשמה</div><b>{selectedUser.createdAt.slice(0, 10)}</b></div>
                <div className="card"><div className="mute small">אימונים שהושלמו</div><b>{fmt(selectedUser.workoutsCount)}</b></div>
                <div className="card"><div className="mute small">תוכנית אימונים</div><b>{selectedUser.hasWorkoutPlan ? 'קיימת' : 'אין'}</b></div>
                <div className="card"><div className="mute small">תוכנית תזונה</div><b>{selectedUser.hasNutritionPlan ? 'קיימת' : 'אין'}</b></div>
              </div>
              <div className="section" style={{ marginTop: 4 }}>ציר זמן פעילות</div>
              {selectedUser.timeline.length === 0 && <div className="mute small">אין אירועים מתועדים למשתמש זה עדיין.</div>}
              {selectedUser.timeline.map((ev, i) => (
                <div key={`${ev.ts}-${i}`} className="list-item">
                  <div className="grow">
                    <b>{EVENT_LABELS[ev.type] ?? ev.type}</b>
                    <div className="mute small">{ev.ts.slice(0, 16).replace('T', ' ')}</div>
                  </div>
                  <span className="chip">{ev.category}</span>
                </div>
              ))}
            </>
          )}
        </Sheet>
      )}
    </div>
  )
}
