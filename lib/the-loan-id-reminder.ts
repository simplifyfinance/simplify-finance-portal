// THE DEALS STILL WAITING ON A LOAN ID.
//
// 2 Dec 2026, from settlements: "when we mark a deal as settled one of the
// steps is to add home loan account details. Unfortunately for some lenders we
// don't have that until 2 days after settlement... add a reminder so the
// settlements team don't forget."
//
// THE SPLIT THEY ASKED FOR ALREADY EXISTS. "I don't have them yet" closes the
// box, the deal stays settled, and a red strip sits on the deal card and on the
// Settlements screen until every split has one - see lib/loan-id.ts. Nothing is
// lost today. It just sits on a screen nobody opens for a deal that is finished.
//
// So this is the missing half, and only the missing half: one email a day that
// says which ones are waiting.
//
// IT STARTS ON DAY THREE. A deal that settled yesterday is not late, it is
// normal - some lenders take two days - and a list that includes it is a list
// people learn to skim.
//
// IT ENDS BY ITSELF. Every split filled in and the deal is off the list the
// next morning. There is nothing to tick and nothing to mark as done, because
// the Loan ID IS the answer.
import { loanIdStatus, QUIET_DAYS } from './loan-id'

const txt = (v: any) => String(v ?? '').trim()

// Two days is the wait settlements described, so the third morning is the first
// one where asking is fair.
export const QUIET_AFTER_SETTLEMENT = 3

export type Waiting = {
  dealId: string
  dealName: string
  /** Calendar days since it settled. */
  days: number
  missing: number
  total: number
  /** Past QUIET_DAYS, so the RCTI is close. */
  urgent: boolean
}

/**
 * WHO IS WAITING, OLDEST FIRST.
 *
 * Reads the same loanIdStatus the two screens read, so the email cannot say
 * something the deal card disagrees with.
 */
export function stillWaiting(deals: any[], now: Date = new Date()): Waiting[] {
  const out: Waiting[] = []
  for (const d of deals || []) {
    if (!d?.settled_at) continue
    const s = loanIdStatus(d, now)
    if (s.tone === 'complete' || s.tone === 'not_settled') continue
    const days = s.days ?? 0
    if (days < QUIET_AFTER_SETTLEMENT) continue
    out.push({
      dealId: txt(d.id),
      dealName: txt(d.deal_name) || 'Unnamed deal',
      days,
      missing: s.missing,
      total: s.total,
      urgent: days >= QUIET_DAYS,
    })
  }
  // Oldest first, so the one closest to its RCTI is read first.
  return out.sort((a, b) => b.days - a.days)
}

/** "Settled 18 days ago · RCTI is due · 1 of 1" */
export function lineFor(w: Waiting): string {
  const when = w.days === 1 ? 'Settled 1 day ago' : `Settled ${w.days} days ago`
  const count = w.total > 1 ? `${w.missing} of ${w.total} still needed` : '1 of 1'
  return w.urgent ? `${when} · RCTI is due · ${count}` : `${when} · ${count}`
}

/** "3 deals waiting on a Loan ID" */
export function subjectFor(list: Waiting[]): string {
  const n = list.length
  return n === 1
    ? '1 deal waiting on a Loan ID'
    : `${n} deals waiting on a Loan ID`
}

// ---------------------------------------------------------------------------
// THE REVIEWS JOIN THIS EMAIL RATHER THAN STARTING ANOTHER ONE
// ---------------------------------------------------------------------------
//
// 3 Dec 2026. Settlements already get one email a morning about loan IDs. A
// second daily email is a second thing to ignore, so Review for Good goes in
// the same one - its own groups, under the loan IDs.

/** "This morning: 2 loan IDs, 3 reviews to ask for". Only the halves that have
 *  something in them, because "0 reviews to ask for" is noise. */
export function morningSubject(loanIds: number, reviews: number): string {
  const parts: string[] = []
  if (loanIds > 0) parts.push(`${loanIds} loan ID${loanIds === 1 ? '' : 's'}`)
  if (reviews > 0) parts.push(`${reviews} review${reviews === 1 ? '' : 's'} to ask for`)
  return parts.length ? `This morning: ${parts.join(', ')}` : 'This morning'
}
