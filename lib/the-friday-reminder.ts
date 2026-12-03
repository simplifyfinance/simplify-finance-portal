/**
 * FRIDAY: WHO HAS NOT HEARD FROM US.
 *
 * 4 Dec 2026. Fabio: "build a weekly reminder to remind Alan to send an email
 * to our referral partners... point him to that page where he gets the emails."
 *
 * WHY THIS IS A REMINDER AND NOT A SEND. A Friday email that went out to four
 * partners on a timer existed once, and on 12 Nov it was taken off: "the whole
 * thing of the Friday email is shit." The fault was the automation - a note to
 * a referral partner is a relationship, and the portal was writing it, choosing
 * the week and sending it from notifications@.
 *
 * So the portal brings the facts to Alan and Alan brings the words. Nothing
 * here reaches a partner. See components/PartnerNote.tsx, which is where he
 * writes them, and lib/the-partner-note.ts, which drafts the words.
 *
 * AND IT KNOWS WHO IS OVERDUE, because "Mark as sent" writes last_sent_at on
 * the partner. A reminder that only says "it is Friday" gets filtered into a
 * folder by March; one that says "nobody has written to this partner in six
 * weeks" is a job.
 *
 * NOTHING AT ALL IN A QUIET WEEK. The same rule the partner notes themselves
 * follow: a weekly email that is sometimes empty is a weekly email nobody
 * opens, and then the one that matters is missed too.
 */
import { scoreOf, type Score } from './the-partner-note'

const txt = (v: any) => String(v ?? '').trim()
const t = (v: any) => { const n = v ? new Date(v).getTime() : 0; return Number.isFinite(n) && n > 0 ? n : 0 }

/** Red once nobody has written to a partner in this long. Fabio's number. */
export const LATE_AFTER_DAYS = 28

export type PartnerRow = {
  id: string
  name: string
  lodged: number
  settled: number
  lodgedAmount: number
  settledAmount: number
  /** Days since anybody pressed "Mark as sent" on them, or null for never. */
  sinceSent: number | null
  late: boolean
  /** "6 weeks ago", "Last Friday", "Never". */
  lastWords: string
}

/** "6 weeks ago" / "3 days ago" / "Never" - for a column, not a sentence. */
export function sinceWords(days: number | null): string {
  if (days === null) return 'Never'
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 14) return `${days} days ago`
  const weeks = Math.floor(days / 7)
  if (weeks < 9) return `${weeks} weeks ago`
  const months = Math.floor(days / 30)
  return `${months} month${months === 1 ? '' : 's'} ago`
}

/**
 * EVERY ACTIVE PARTNER WHO HAS SOMETHING TO HEAR ABOUT THIS WEEK.
 *
 * A partner with nothing lodged and nothing settled is not on the list, however
 * long it has been since they heard from us - there is no note to write. The
 * overdue colour is about partners who DO have news and still have not had it.
 *
 * Worst first: the longest silence at the top, because that is the one Alan
 * should write before he runs out of Friday.
 */
export function partnersDue(
  splits: any[], deals: any[], span: { from: string; to: string }, now: Date = new Date(),
): PartnerRow[] {
  const out: PartnerRow[] = []
  for (const s of splits || []) {
    if (!s || s.active === false) continue
    const id = txt(s.id)
    if (!id) continue
    let score: Score
    try {
      score = scoreOf(deals || [], id, span)
    } catch {
      // A read that failed is not an empty book - see lib/the-whole-book.ts.
      continue
    }
    if (score.lodged === 0 && score.settled === 0) continue
    const sentAt = t(s.last_sent_at)
    const sinceSent = sentAt ? Math.max(0, Math.floor((now.getTime() - sentAt) / 86_400_000)) : null
    out.push({
      id,
      name: txt(s.name) || 'A partner',
      lodged: score.lodged,
      settled: score.settled,
      lodgedAmount: score.lodgedAmount,
      settledAmount: score.settledAmount,
      sinceSent,
      // NEVER COUNTS AS LATE. A partner nobody has ever written to, who has
      // just sent us business, is the most overdue of the lot.
      late: sinceSent === null || sinceSent >= LATE_AFTER_DAYS,
      lastWords: sinceWords(sinceSent),
    })
  }
  return out.sort((a, b) => {
    const av = a.sinceSent === null ? Number.MAX_SAFE_INTEGER : a.sinceSent
    const bv = b.sinceSent === null ? Number.MAX_SAFE_INTEGER : b.sinceSent
    return bv - av
  })
}

/** Nothing happened for anybody, so nothing is sent. */
export function worthSending(rows: PartnerRow[]): boolean {
  return (rows || []).length > 0
}

export function subjectFor(rows: PartnerRow[]): string {
  const late = (rows || []).filter(r => r.late).length
  const n = (rows || []).length
  const who = `${n} referral partner${n === 1 ? '' : 's'}`
  return late > 0
    ? `Friday - ${who} to write to, ${late} overdue`
    : `Friday - ${who} to write to`
}

/** The one line at the top, so the email says something before it is opened. */
export function openingLine(rows: PartnerRow[]): string {
  const lodged = rows.reduce((a, r) => a + r.lodged, 0)
  const settled = rows.reduce((a, r) => a + r.settled, 0)
  const bits: string[] = []
  if (lodged) bits.push(`${lodged} lodged`)
  if (settled) bits.push(`${settled} settled`)
  return bits.length
    ? `${bits.join(' and ')} from our referral partners this week.`
    : 'Our referral partners have something to hear about this week.'
}
