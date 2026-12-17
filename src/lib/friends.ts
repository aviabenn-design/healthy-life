import { supabase } from './repo'

const PENDING = 'bari-pending-invite'

/** Remember an invite code from the link (?invite=abcd1234) until the visitor is signed in. */
export function captureInviteFromUrl() {
  const url = new URL(window.location.href)
  const code = url.searchParams.get('invite')
  if (!code) return
  try { localStorage.setItem(PENDING, code) } catch { /* storage unavailable */ }
  url.searchParams.delete('invite')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

/** After sign-in: accept a remembered invite. Returns the friend's name, or null. */
export async function acceptPendingInvite(): Promise<string | null> {
  if (!supabase) return null
  let code: string | null = null
  try { code = localStorage.getItem(PENDING) } catch { /* ignore */ }
  if (!code) return null
  const { data, error } = await supabase.rpc('accept_invite', { code })
  if (!error) { try { localStorage.removeItem(PENDING) } catch { /* ignore */ } }
  return error ? null : (data as string | null)
}

export async function myInviteLink(): Promise<string> {
  if (!supabase) return window.location.origin
  const { data, error } = await supabase.rpc('my_invite_code')
  if (error || !data) return window.location.origin
  return `${window.location.origin}/?invite=${data}`
}

export interface BoardRow { name: string; points: number; is_me: boolean }

export async function leaderboard(): Promise<BoardRow[] | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('friends_leaderboard')
  return error ? null : (data as BoardRow[])
}

export const inviteText = (name: string) =>
  `${name ? name + ' מזמינה' : 'מזמינים'} אותך ל־BARI 💪🍎 אפליקציה לכושר ותזונה עם אתגרים בין חברים. מצטרפים מהקישור ומתחרים איתי בטבלה:`

/* Contact Picker API: available in Chrome on Android. Elsewhere we fall back to the share sheet. */
interface PickedContact { name?: string[]; tel?: string[] }
interface ContactsManager { select(props: string[], opts?: { multiple?: boolean }): Promise<PickedContact[]> }

export const canPickContacts = () =>
  'contacts' in navigator && 'ContactsManager' in window

export async function pickContact(): Promise<{ name: string; phone: string } | null> {
  const nav = navigator as Navigator & { contacts?: ContactsManager }
  if (!nav.contacts) return null
  const [c] = await nav.contacts.select(['name', 'tel'], { multiple: false })
  if (!c?.tel?.length) return null
  return { name: c.name?.[0] ?? '', phone: c.tel[0] }
}

/** wa.me wants the number in international form without '+' or spaces. Israeli 05x → 9725x. */
export function waNumber(phone: string) {
  const d = phone.replace(/[^\d+]/g, '')
  if (d.startsWith('+')) return d.slice(1)
  if (d.startsWith('0')) return '972' + d.slice(1)
  return d
}
