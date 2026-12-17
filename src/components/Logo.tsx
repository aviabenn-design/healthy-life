/** Brand mark: a kettlebell shaped like an apple (training + nutrition). */
export function LogoMark({ size = 40, body = 'var(--pink)', leaf = 'var(--green)', shine = 'var(--bg)' }: {
  size?: number; body?: string; leaf?: string; shine?: string
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="BARI">
      <path d="M33 42 C29 16 71 16 67 42" fill="none" stroke={body} strokeWidth="9" strokeLinecap="round" />
      <path d="M50 40 C40 32 17 34 17 60 C17 80 33 92 50 90 C67 92 83 80 83 60 C83 34 60 32 50 40 Z" fill={body} />
      <path d="M57 17 C61 7 73 5 80 9 C76 19 66 21 57 17 Z" fill={leaf} />
      <path d="M30 58 C30 50 35 46 41 45" fill="none" stroke={shine} strokeWidth="5" strokeLinecap="round" opacity="0.35" />
    </svg>
  )
}

export function Logo({ size = 34, tagline = false }: { size?: number; tagline?: boolean }) {
  return (
    <div className="brand" dir="ltr">
      <LogoMark size={size * 1.25} />
      <div>
        <div className="brand-word" dir="ltr" style={{ fontSize: size }}>BARI<span>.</span></div>
        {tagline && <div className="brand-tag" dir="rtl">אוכלים חכם. מתאמנים חזק.</div>}
      </div>
    </div>
  )
}
