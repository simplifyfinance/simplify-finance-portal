// THE LINK A CLIENT IS SENT.
//
// 3 Dec 2026. Same shape as /ready: everything the page needs is inside the
// link, signed, so a stranger cannot forge one. Change a character and the
// signature stops matching.
//
// WHY IT STILL CARRIES A ROW ID.
//
// Fabio, 3 Dec: "The link works once. After she submits, it is dead." A signed
// token cannot expire itself - it is just maths, and it says the same thing
// forever. So the row is written when the button is pressed, the link carries
// its id, and the page asks the row whether it has already been answered. The
// token proves who you are; the row decides whether there is anything left to do.
//
// That also means a forwarded link cannot earn a second $25: both people would
// be answering the same row.
import { signPayload, verifyPayload, siteUrl } from './ready-link'
import type { ReviewStage } from './review-for-good'

export type ReviewPayload = {
  reviewId: string
  dealId: string
  name: string          // how we greet them
  firstName: string
  email: string
  brand: string
  brokerKey: string
  brokerName: string    // the broker on the file, whoever pressed send
  stage: ReviewStage
  sentOn: string        // YYYY-MM-DD
}

/**
 * HOW LONG A LINK LIVES.
 *
 * 3 Dec 2026. Fabio: "make sure these links and all that are not an open gate
 * back to the terminal ... we need to lock them in."
 *
 * A signature cannot expire itself - it is maths, and it says the same thing
 * forever. So the link carries the day it was sent and anything older than this
 * is refused, whether or not the row was ever answered. A link found in an old
 * inbox two years from now opens nothing.
 */
export const REVIEW_LINK_DAYS = 90

/** Days from the day it was sent to today. Null when the date is unreadable,
 *  which is treated as expired rather than as fresh. */
export function daysOld(sentOn: any, now: Date = new Date()): number | null {
  const raw = String(sentOn ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const a = Date.parse(raw + 'T00:00:00Z')
  const b = Date.parse(now.toISOString().slice(0, 10) + 'T00:00:00Z')
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.round((b - a) / 86400000)
}

export function hasExpired(p: ReviewPayload | null, now: Date = new Date()): boolean {
  if (!p) return true
  const age = daysOld(p.sentOn, now)
  return age === null || age > REVIEW_LINK_DAYS
}

export const signReview = (p: ReviewPayload): string => signPayload(p)
/**
 * A LINK IS ONLY GOOD IF THE SIGNATURE HOLDS **AND** IT IS STILL IN DATE.
 *
 * Both checks live here rather than at each caller, because a caller that
 * forgets the second one is a caller that quietly accepts a two-year-old link -
 * and nothing about that failure looks like a failure.
 */
export function verifyReview(token: string, now: Date = new Date()): ReviewPayload | null {
  const p = verifyPayload<ReviewPayload>(token)
  if (!p || hasExpired(p, now)) return null
  return p
}

export function reviewUrl(token: string): string {
  return `${siteUrl()}/review/${token}`
}
