// A CREDIT DAY, AND WHAT CLOSING ONE MEANS.
//
// 3 Dec 2026. Fabio: "we are still struggling to manage the workflow using
// this page, for example Katie and Mel are not completing certain deals and
// not communicating that back to us."
//
// THE FAULT WAS NEVER THE LAYOUT. A day was only ever added to. Nothing asked
// how it went, so an unfinished deal evaporated and came back tomorrow and
// nobody said a word. There was no moment where somebody was asked, and no
// cost to saying nothing.
//
// So a day now has three answers per deal and a time it was closed, and this
// file is the arithmetic on both. No database in here, so all of it is tested
// without one.
import { todayYmd } from './periods'
import { OFFICE } from './same-date-everywhere'

const txt = (v: any) => String(v ?? '').trim()

/** The three answers. Fabio, 3 Dec: "blocked makes no sense either done on it
 *  or notime". Three buttons, no second question, no typing. */
export type Mark = 'done' | 'still' | 'notime'
export const MARKS: Mark[] = ['done', 'still', 'notime']
export const MARK_LABEL: Record<Mark, string> = {
  done: 'Done', still: 'Still on it', notime: 'No time',
}
export const isMark = (v: any): v is Mark => (MARKS as string[]).includes(txt(v))

// ---------------------------------------------------------------------------
// THE THREE DAYS
// ---------------------------------------------------------------------------
//
// "the ability of viewing and allocating their next 3 days (today tomorrow and
// day after, excluding weekend)". On a Thursday the third column is Monday,
// and it says Monday.

const DAY = 86400000

/** Saturday or Sunday in Sydney. Read off the calendar date, never off a clock
 *  - Vercel runs UTC and a Friday evening here is a Saturday there. */
export function isWeekend(ymd: string): boolean {
  const d = new Date(txt(ymd) + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return false
  const n = d.getUTCDay()
  return n === 0 || n === 6
}

/** Today and the next two working days. Weekends are not days. */
export function threeDays(from: string = todayYmd()): string[] {
  const out: string[] = []
  let at = txt(from)
  // The first column is today even when today is a Saturday - somebody opening
  // the portal at the weekend should see the day they are in, not be told it
  // does not exist.
  out.push(at)
  while (out.length < 3) {
    const next = new Date(Date.parse(at + 'T00:00:00Z') + DAY)
    at = next.toISOString().slice(0, 10)
    if (!isWeekend(at)) out.push(at)
  }
  return out
}

/** "Today · Thu", "Tomorrow · Fri", "Mon". */
export function dayLabel(ymd: string, today: string = todayYmd()): string {
  const d = new Date(txt(ymd) + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return txt(ymd)
  const weekday = new Intl.DateTimeFormat('en-AU', { weekday: 'short', timeZone: 'UTC' }).format(d)
  if (ymd === today) return `Today · ${weekday}`
  const tomorrow = new Date(Date.parse(txt(today) + 'T00:00:00Z') + DAY).toISOString().slice(0, 10)
  if (ymd === tomorrow) return `Tomorrow · ${weekday}`
  return weekday
}

/**
 * THE DAY, AS A WORD IN A SENTENCE - 3 Dec 2026.
 *
 * dayLabel() writes a heading: "Today · Thu", "Fri". That is right above a
 * column and wrong inside a sentence, and the empty columns now carry a
 * sentence: "Nothing set for Friday." So this is the long weekday, and nothing
 * else.
 */
export function dayWord(ymd: string): string {
  const d = new Date(txt(ymd) + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return 'that day'
  return new Intl.DateTimeFormat('en-AU', { weekday: 'long', timeZone: 'UTC' }).format(d)
}

// ---------------------------------------------------------------------------
// WHAT SHE SAID ABOUT EACH DEAL
// ---------------------------------------------------------------------------

export function trackingOf(plan: any): Record<string, Mark> {
  const raw = plan?.tracking
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, Mark> = {}
  for (const [id, v] of Object.entries(raw)) if (isMark(v)) out[txt(id)] = v as Mark
  return out
}

export const markOf = (plan: any, dealId: any): Mark | null =>
  trackingOf(plan)[txt(dealId)] || null

export const isDone = (plan: any, dealId: any): boolean => markOf(plan, dealId) === 'done'

/** What goes back on the row when a box is ticked or a button pressed. The whole
 *  map is rewritten, because a jsonb merge is a thing two screens can disagree
 *  about and this one is three keys long. */
export function markPatch(plan: any, dealId: any, mark: Mark | null) {
  const now = { ...trackingOf(plan) }
  const id = txt(dealId)
  if (!id) return { tracking: now }
  if (mark === null) delete now[id]
  else now[id] = mark
  return { tracking: now }
}

/** She has answered for everything on the day. */
export function isClosedOff(plan: any): boolean {
  return Boolean(plan?.tracked_at)
}

/** The deals on this day with no answer yet - what the 3:30 box asks about. */
export function stillOpen(plan: any): string[] {
  const seen = trackingOf(plan)
  return (plan?.deal_ids || []).map(txt).filter((id: string) => id && !seen[id])
}

/** Everything she was given, minus what she ticked off. Used by the band and
 *  the 4pm email, which must agree. */
export function notDone(plan: any): string[] {
  const seen = trackingOf(plan)
  return (plan?.deal_ids || []).map(txt).filter((id: string) => id && seen[id] !== 'done')
}

export const doneCount = (plan: any): number =>
  (plan?.deal_ids || []).map(txt).filter((id: string) => isDone(plan, id)).length

// ---------------------------------------------------------------------------
// MOVED THREE TIMES
// ---------------------------------------------------------------------------
//
// NOT STORED, ON PURPOSE. It is how many earlier days carried this deal without
// it being ticked off. A number nobody writes is a number nobody can massage,
// and it cannot drift from the rows it describes.

export function movedCount(history: any[], dealId: any, before: string): number {
  const id = txt(dealId)
  if (!id) return 0
  return (history || []).filter(p => {
    if (txt(p?.plan_date) >= txt(before)) return false
    if (!(p?.deal_ids || []).map(txt).includes(id)) return false
    return markOf(p, id) !== 'done'
  }).length
}

// ---------------------------------------------------------------------------
// WHO HAS NOT SET A DAY
// ---------------------------------------------------------------------------
//
// 10:30, not 9:00. Mellissa set hers at 9:55 on the morning this was written,
// and an email that fires before people have had a chance to start is an email
// everybody learns to ignore inside a week.
export const SET_YOUR_DAY_BY = '10:30'

export const hasSetTheirDay = (plan: any): boolean =>
  Boolean(plan?.confirmed_at) || (plan?.deal_ids || []).length > 0

/** The hour and minute in Sydney, as HH:MM, whatever the server thinks. */
export function officeTime(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: OFFICE, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(now)
}

export const pastSettingTime = (now: Date = new Date(), at: string = SET_YOUR_DAY_BY): boolean =>
  officeTime(now) >= at

/** 3:30. Late enough to know, early enough that a broker can still ring a
 *  client. At 5pm the answer is always "ran out of time". */
export const CHECK_IN_AT = '15:30'
export const timeToCheckIn = (now: Date = new Date()): boolean =>
  officeTime(now) >= CHECK_IN_AT

// ---------------------------------------------------------------------------
// WHAT THE BAND SAYS BEFORE YOU READ A SINGLE DEAL
// ---------------------------------------------------------------------------

export type BandState = {
  setTheirDay: boolean
  closedOff: boolean
  leftOpen: number
  onToday: number
  done: number
}

export function bandState(today: any, yesterday: any): BandState {
  return {
    setTheirDay: hasSetTheirDay(today),
    closedOff: isClosedOff(yesterday),
    leftOpen: notDone(yesterday).length,
    onToday: (today?.deal_ids || []).length,
    done: doneCount(today),
  }
}

// ---------------------------------------------------------------------------
// WHAT SHE FINISHED TODAY
// ---------------------------------------------------------------------------
//
// The three pieces of work that are actually credit's. A broker finishing
// something was never on a credit day, and a deal that moved on months ago must
// not be asked about this morning - so each one is only counted on the day it
// happened, read as a Sydney calendar date.

export function todayPieces(deal: any, today: string = todayYmd()): string[] {
  const onDay = (v: any) => {
    const raw = txt(v)
    if (!raw) return false
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) return false
    return new Intl.DateTimeFormat('en-CA', { timeZone: OFFICE }).format(d) === txt(today)
  }
  const out: string[] = []
  if (onDay(deal?.bc_completed_at)) out.push('finished the borrowing capacity')
  if (onDay(deal?.lo_completed_at)) out.push('finished the lending options')
  if (onDay(deal?.compliance_sent_at)) out.push('sent the compliance')
  else if (onDay(deal?.compliance_completed_at)) out.push('finished the compliance')
  return out
}
