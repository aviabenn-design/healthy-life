import type { ReactNode } from 'react'

export function Ring({ value, size = 130, stroke = 14, color = 'var(--pink)', children }: {
  value: number; size?: number; stroke?: number; color?: string; children?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`} style={{ transition: 'stroke-dasharray .6s' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  )
}

export function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="bar">
      <i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="sheet-h">
          <h2>{title}</h2>
          <button className="round dark" onClick={onClose} aria-label="סגירה">✕</button>
        </div>
        <div className="sheet-b">{children}</div>
      </div>
    </>
  )
}

export const fmt = (n: number) => Math.round(n).toLocaleString('he-IL')

export type Tab = 'home' | 'work' | 'food' | 'metrics' | 'chal'

const ICONS: Record<Tab, ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  work: <path d="M8 3h8l2 6-6 12L6 9zM6 9h12" />,
  food: <><rect x="6" y="3" width="12" height="18" rx="3" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  metrics: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  chal: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4" /></>,
}
const LABELS: Record<Tab, string> = { home: 'בית', work: 'אימונים', food: 'תזונה', metrics: 'מדדים', chal: 'אתגרים' }

export function TabBar({ tab, onTab }: { tab: Tab; onTab(t: Tab): void }) {
  return (
    <nav className="tabbar">
      {(Object.keys(LABELS) as Tab[]).map(t => (
        <button key={t} className={t === tab ? 'on' : ''} onClick={() => onTab(t)} aria-current={t === tab}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            {ICONS[t]}
          </svg>
          {LABELS[t]}
        </button>
      ))}
    </nav>
  )
}
