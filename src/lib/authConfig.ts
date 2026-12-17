/**
 * Which sign-in methods are switched on in Supabase.
 * A method that is false still shows, marked "בקרוב", so the screen keeps its final layout.
 * Turn one on here after enabling it in Supabase → Authentication → Sign In / Providers.
 */
export const AUTH_METHODS = {
  emailCode: true,
  smsCode: false, // needs an SMS provider (e.g. Twilio) in Supabase
  google: false, // needs a Google Cloud OAuth client
  facebook: false, // needs a Meta developer app
  apple: false, // needs an Apple Developer account
}

/** Israeli mobile numbers: 050-1234567 → +972501234567. Other numbers are kept in E.164. */
export function normalizePhone(raw: string): string {
  const d = raw.replace(/[^\d+]/g, '')
  if (d.startsWith('+')) return d
  if (d.startsWith('972')) return '+' + d
  if (d.startsWith('0')) return '+972' + d.slice(1)
  return '+' + d
}

export const looksLikeEmail = (s: string) => /\S+@\S+\.\S+/.test(s.trim())
