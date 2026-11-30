// HOW LONG A CLIENT'S UPLOAD LINK LIVES, AND WHEN THEY ARE CHASED.
//
// 30 Nov 2026, designed with Fabio - see docs/collecting-documents.md.
//
// Every rule here is about one thing: the shortest the link can be open while
// still letting the team send something back. A link that never closes is a
// standing invitation to anybody who ever saw that email.
//
// NOTHING IN THIS FILE READS A DEAL. It is handed facts and answers questions
// about them, so every rule can be stated on its own and tested without a
// database. The columns live in the caller.

export const LINK_DAYS = 60
export const EXTEND_DAYS = 30
export const CLOSE_AFTER_ALL_IN_DAYS = 14
export const WARN_BUSINESS_DAYS = 5
export const CHASE_EVERY_DAYS = 7

export const CODE_MINUTES = 10
export const CODE_TRIES = 5
/** Five tries is useless if a new code is free. */
export const CODES_PER_HOUR = 5
export const REMEMBER_DEVICE_DAYS = 30

const DAY = 86_400_000
const at = (v: any): number | null => {
  if (!v) return null
  const t = v instanceof Date ? v.getTime() : Date.parse(String(v))
  return Number.isFinite(t) ? t : null
}
const days = (n: number) => n * DAY

/** Why a link is shut. Kept on the link so a closed page can say which. */
export type CloseReason =
  | 'all_in'      // everything accepted, 14 days ago
  | 'settled'
  | 'declined'
  | 'withdrawn'
  | 'expired'     // 60 days
  | 'by_hand'     // somebody pressed Close

export type Finished = 'settled' | 'declined' | 'withdrawn' | null

export type LinkFacts = {
  /** When it was sent. Null means there is no link yet. */
  sentAt?: any
  /** Sent + 60 days, or further out if somebody extended it. */
  expiresAt?: any
  /** Set when somebody reopened it, or sent a new one. */
  reopenedAt?: any
  /** Already shut. */
  closedAt?: any
  /** Settled, declined or withdrawn - and when. */
  dealIsFinished?: Finished
  dealFinishedAt?: any
  /** Every item the client owes is in and accepted. */
  everythingIsIn?: boolean
  /** When the last one landed. */
  lastOneInAt?: any
  now: Date
}

export type Standing = {
  open: boolean
  /** Set when it should shut now, with the reason to record. */
  closeNow: CloseReason | null
  /** The day it shuts, if nothing changes. Null when it already has. */
  closesAt: Date | null
  /** Within 5 business days of closing, with something still outstanding. */
  warn: boolean
}

/**
 * Where a link stands, right now.
 *
 * A PERSON ALWAYS BEATS THE RULES. If somebody reopened the link after the deal
 * settled, they meant it - a settled deal still needs the odd document - so the
 * stage does not shut it again underneath them. Same for a new link sent after
 * settlement: it was sent on purpose.
 */
export function whereTheLinkStands(f: LinkFacts): Standing {
  const now = f.now.getTime()
  const shut = { open: false, closeNow: null as CloseReason | null, closesAt: null, warn: false }

  if (!at(f.sentAt)) return { ...shut, open: false }
  if (at(f.closedAt)) return { ...shut, open: false }

  const reopened = at(f.reopenedAt) ?? at(f.sentAt) ?? 0
  const expires = at(f.expiresAt)

  // The deal is over. Nobody should still be sending documents to it.
  const finishedAt = at(f.dealFinishedAt)
  if (f.dealIsFinished && !(finishedAt !== null && reopened >= finishedAt)) {
    return { open: true, closeNow: f.dealIsFinished, closesAt: f.now, warn: false }
  }

  // Everything is in. Two weeks to send something back, then it shuts.
  let allInCloses: number | null = null
  const lastIn = at(f.lastOneInAt)
  if (f.everythingIsIn && lastIn !== null && !(reopened >= lastIn)) {
    allInCloses = lastIn + days(CLOSE_AFTER_ALL_IN_DAYS)
  }

  if (expires !== null && expires <= now) {
    return { open: true, closeNow: 'expired', closesAt: new Date(expires), warn: false }
  }
  if (allInCloses !== null && allInCloses <= now) {
    return { open: true, closeNow: 'all_in', closesAt: new Date(allInCloses), warn: false }
  }

  const next = [expires, allInCloses].filter((x): x is number => x !== null).sort((a, b) => a - b)[0] ?? null
  const warn = !f.everythingIsIn && next !== null && businessDaysBetween(f.now, new Date(next)) <= WARN_BUSINESS_DAYS

  return { open: true, closeNow: null, closesAt: next === null ? null : new Date(next), warn }
}

/** Monday to Friday only. Public holidays are deliberately not counted - we do
 *  not hold a holiday list, and a wrong one is worse than none. */
export function businessDaysBetween(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime()
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime()
  if (b <= a) return 0
  let n = 0
  for (let t = a + DAY; t <= b; t += DAY) {
    const d = new Date(t).getDay()
    if (d !== 0 && d !== 6) n++
  }
  return n
}

/** Extending moves the end out from whichever is later - now, or the date it
 *  already had. Extending a link with six weeks left should not shorten it. */
export function extendedTo(expiresAt: any, now: Date, byDays = EXTEND_DAYS): Date {
  const had = at(expiresAt) ?? 0
  return new Date(Math.max(had, now.getTime()) + days(byDays))
}

export type ChaseFacts = {
  /** The per-deal switch. */
  remindersOn?: boolean
  /** Is the link open at all. */
  linkOpen?: boolean
  /** Anything still owed by this client, after everything below is taken off. */
  stillOutstanding?: number
  lastChasedAt?: any
  now: Date
}

/**
 * Whether to chase today, and when the next one falls due.
 *
 * FOUR THINGS SWITCH IT OFF, and the caller has already applied three of them
 * by the time it works out stillOutstanding:
 *
 *   everything is in                        -> nothing outstanding
 *   the client said "not yet", with a date  -> that one is not counted
 *                                              until the date arrives
 *   somebody marked it off at this end      -> not outstanding
 *   reminders switched off on the deal       -> remindersOn is false
 *
 * The third one matters more than it looks. It is the difference between the
 * team marking something off on Monday and the client being nagged for it on
 * Friday.
 */
export function theChase(f: ChaseFacts): { chaseNow: boolean; nextAt: Date | null } {
  const outstanding = Number(f.stillOutstanding) || 0
  if (!f.linkOpen || !f.remindersOn || outstanding <= 0) return { chaseNow: false, nextAt: null }

  const last = at(f.lastChasedAt)
  // Never chased, and the link is open with something outstanding - today.
  if (last === null) return { chaseNow: true, nextAt: f.now }

  const due = last + days(CHASE_EVERY_DAYS)
  return { chaseNow: due <= f.now.getTime(), nextAt: new Date(due) }
}

export function codeHasExpired(sentAt: any, now: Date): boolean {
  const t = at(sentAt)
  if (t === null) return true
  return now.getTime() - t > CODE_MINUTES * 60_000
}

/**
 * What a refused code says. Never "that email is not on this deal" and never
 * anything that counts for a guesser - a flat refusal teaches nothing.
 */
export function wrongCode(triesSoFar: number): string {
  const left = CODE_TRIES - (Number(triesSoFar) || 0) - 1
  if (left <= 0) return 'Too many tries. Ask for a new code.'
  if (left === 1) return 'That code is not right. One more try.'
  return `That code is not right. ${left} tries left.`
}
