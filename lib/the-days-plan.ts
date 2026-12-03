// THE DAY, DRAFTED BY THE PORTAL AND AGREED BY A PERSON.
//
// 22 Oct 2026. Fabio, on the email his credit team send every morning listing
// what they did yesterday and what they are doing today, which brokers then
// reply to with an order of priority:
//
//   "we ask for our credit team to send an email every morning with the tasks
//    that they have for the day... We have a portal, we have an ability to make
//    these a lot easier."
//
// Every name in that email is already on a deal, with a stage, an owner and a
// date. The email is a photograph of 8am; by 2pm it is wrong and nobody
// updates it.
//
// NOBODY TYPES A PLAN. The portal drafts it. The only thing a person does in
// the morning is agree with it, or change it and then agree. Fabio: "we have a
// summary ready for everything that they did the day before and a summary for
// what they do that day for them to mark them off to say, yep, this is what
// I'm doing, or they can change things."
//
// AND NOTHING BLOCKS. A locked screen gets worked around by lunchtime. What
// makes it stick is that not having done it is visible - to the other
// assessors, to the brokers, and to Fabio. See planBoard().
//
// CREDIT NEVER WAITS FOR A BROKER. Fabio: "let's say, for example, the broker
// is starting late or the broker is not there. So we need to account for all
// these things". Where no broker has said anything, the draft is ordered by
// how long each deal has been waiting - oldest first. That is a defensible
// day's work with nobody's input, and a broker arriving at 10:40 changes it
// from then on.
//
// This file is all arithmetic and no database on purpose, so the whole of it
// can be tested without one.

import { whoHasIt } from './who-has-it'
import { waitingIndex } from './deal-status'
import { toAuDate, todayYmd } from './periods'
import { ownerOf, stageWindow, type Stage } from './who-did-this-stage'
import { isWorkday } from './the-week'
import { reworkOn, type BackStage } from './send-it-back'
import { askOn, interleaveByBroker, type Ask } from './a-slot-each'

export type PlanDeal = {
  id: string
  name: string
  /** 'BC' | 'LO' | 'Compliance' - which stage is waiting on this person. */
  stage: string
  /** When this deal last moved. The clock the draft orders by. */
  since: string | null
  /** Set by a broker, with their key and their reason. Today's only. */
  priority?: Ask | null
  /** Whose file it is. Catherine, 27 Oct 2026: credit's lists never said. */
  broker?: string
  // THE CLIENT'S OWN NAME, FOR THE SEARCH BOX AND NOTHING ELSE.
  //
  // 19 Nov 2026. The box says "type a client name" and the search only ever
  // read deal_name, so a deal named for the property or for the purpose could
  // not be found by typing the person on it. components/MilestoneFromTemplates
  // has matched both for weeks; this is the same rule, in the same words.
  client?: string
  /** "documents", "signing" - what the client is sitting on. See whoHasIt(). */
  why?: string
  /** One of the week's lodgements. See lib/the-weeks-priority.ts. */
  thisWeek?: boolean
  // SENT BACK BY A BROKER, which beats a priority and beats the queue.
  //
  // 27 Oct 2026. See lib/send-it-back.ts. A rework is not a new deal arriving;
  // it is a deal that was FINISHED, where a client is already waiting and a
  // broker has stopped. Everything below it on the list is work nobody is
  // blocked on yet.
  rework?: { at: string; by: string; label: string; note: string; count: number } | null
}

export type Plan = {
  officerId: string
  officerName: string
  /** The deals, in the order they will be worked. Above the line only. */
  deals: PlanDeal[]
  /** Null until they have pressed "Yes - this is my day". */
  confirmedAt: string | null
  /** A line each, for today only. Keyed by deal id - see withNote(). */
  notes?: Record<string, string>
  /** The one deal they are on right now, so nobody rings about that one. */
  onItNow?: string | null
  // THE OTHER TWO OF THE THREE - 12 Nov 2026. confirmedAt means "this is my
  // day", which is now a different moment from telling management about it.
  // See lib/the-morning-three.ts.
  /** When they agreed what they finished the day before. */
  yesterdayOkAt?: string | null
  /** When it went to management. Null while the morning is half done. */
  informedAt?: string | null
  /** Stages they added by hand because the portal did not see them move. */
  yesterdayAdded?: Array<{ id: string; name: string; what: string }>
  /** "dealId|Stage" for each row they pressed Not me on. */
  yesterdayRemoved?: string[]
}

const t = (v: any) => (v ? new Date(v).getTime() : 0)

// WHICH STAGE OF A DEAL IS SITTING WITH US, in the words the team uses. Read
// off the same ladder as everything else, never off deals.stage - that column
// only moves when a client presses Proceed. See lib/deal-status.ts.
export function stageWaitingOn(deal: any): string | null {
  if (!whoHasIt(deal) || whoHasIt(deal)!.holder !== 'us') return null
  const i = waitingIndex(deal)
  if (i === 0) return 'Fact Find'
  if (i === 1 || i === 2) return 'BC'
  if (i === 4 || i === 5) return 'LO'
  if (i === 7) return 'Compliance'
  return null
}

// AND THE SAME QUESTION FOR A DEAL THAT IS NOT OURS TO ACT ON.
//
// 19 Nov 2026. Fabio, on Mellissa's list drawing four deals when she holds
// thirty-one: "add everything that has with client, because yeah, it's really
// hard to tell apart."
//
// stageWaitingOn() is deliberately narrow - it answers WHICH STAGE IS SITTING
// WITH US and nothing else, and every count built on it is right because of
// that. So this does not loosen it. It adds the one band underneath.
//
// A deal with the client is not work she can do. It is work she can CHASE,
// and a list that hides it is a list that cannot be chased from. The deal she
// sent out eleven days ago is the one that should bother her, and before this
// it was the one thing the screen would not show her.
//
// WITH THE LENDER IS STILL OUT. A lodged file is not credit's to chase and
// putting it here would make the list a copy of the board.
export const WITH_THE_CLIENT = 'With the client'

export function stageOrClient(deal: any): string | null {
  const ours = stageWaitingOn(deal)
  if (ours) return ours
  return whoHasIt(deal)?.holder === 'client' ? WITH_THE_CLIENT : null
}

// IS CREDIT CARRYING THE STAGE THAT IS SITTING WITH US?
//
// 23 Oct 2026. A broker's own day must not list the deals credit is holding,
// or the same file is on two people's plans and counted twice. The answer is
// not "does this deal have a credit officer" - a deal can have had one on the
// BC and be back with the broker for the lending options. It is per stage,
// which is what lib/who-did-this-stage.ts was built for.
const STAGE_OF: Record<string, Stage> = { BC: 'bc', LO: 'lo', Compliance: 'compliance' }

/**
 * WHEN THE STAGE SITTING WITH US ACTUALLY OPENED.
 *
 * 12 Nov 2026. The draft used to line deals up by `credit_assigned_at`, which
 * is when the DEAL was handed to this assessor - so a file reassigned to her
 * yesterday read as the newest thing on her list even though it reached BC
 * three weeks ago, and went to the bottom of a chronological day.
 *
 * Fabio: "whichever deal cards hit the BC stage or the LO stage,
 * chronologically, and then just line them up." That is the stage opening,
 * which the portal already records - the moment the stage before it closed.
 * See stageWindow() in lib/who-did-this-stage.ts, which the deal card and the
 * pipeline both read, so this cannot disagree with them.
 *
 * Null on Fact Find, which has no stage before it to close, and on a deal
 * whose ladder has not been walked - the caller falls back to the dates it
 * already had.
 */
export function stageOpenedAt(deal: any): string | null {
  const label = stageWaitingOn(deal)
  const stage = label ? STAGE_OF[label] : null
  if (!stage) return null
  return stageWindow(deal, stage).startedAt
}

export function creditHasIt(deal: any): { officerId: string; name: string } | null {
  const label = stageWaitingOn(deal)
  const stage = label ? STAGE_OF[label] : null
  if (!stage) return null
  const o = ownerOf(deal, stage)
  return o?.officerId ? { officerId: o.officerId, name: o.name } : null
}

// THE DRAFT. Priority deals first, in the order the brokers set them, then
// everything else oldest first.
//
// A deal with no `since` is treated as the oldest thing on the list rather
// than the newest: something we have no date for has been sitting there
// longer than anything we do have a date for.
export function draftDay(deals: PlanDeal[]): PlanDeal[] {
  // THREE TIERS, AND THE TOP ONE IS NEW ON 27 Oct 2026.
  //
  // A rework goes above a broker's priority. Asked which way round, Fabio:
  // straight to the top. The reasoning holds on its own - a priority is a
  // broker saying "do this one first", and a rework is a broker saying "the
  // one you already did is wrong and a client is waiting on the fix". The
  // second is strictly more urgent than the first.
  //
  // Oldest rework first, the same direction everything else on this list
  // sorts: the one sent back longest ago has kept somebody waiting longest.
  const back = deals.filter(d => d.rework)
  const starred = deals.filter(d => !d.rework && d.priority)
  const rest = deals.filter(d => !d.rework && !d.priority)
  back.sort((a, b) => t(a.rework!.at) - t(b.rework!.at))
  rest.sort((a, b) => (t(a.since) || 0) - (t(b.since) || 0))

  // ONE FROM EACH BROKER, THEN ROUND AGAIN.
  //
  // 27 Oct 2026. Catherine, Operations Manager: "When Mark and Kylie
  // reprioritise, other brokers' deals, like Justin's, keep getting pushed
  // back." Sorting these by who asked first is what her inbox already does,
  // and it is the thing she is complaining about - so the asks are shared out
  // one broker at a time instead. Mark still goes first because he asked
  // first; he does not get three in a row. See lib/a-slot-each.ts.
  const shared = interleaveByBroker(
    starred.map(d => ({ id: d.id, ask: d.priority || null, deal: d })))
    .map(x => (x as any).deal as PlanDeal)

  return [...back, ...shared, ...rest]
}

// THE REWORK SITTING ON WHICHEVER STAGE IS WITH US, for the draft above.
//
// stageWaitingOn() already says which stage this deal is waiting on us for.
// Compliance cannot be sent back - there is nothing after it to come back
// from - so a deal on compliance never has one.
const BACK_STAGE_OF: Record<string, BackStage> = { BC: 'bc', LO: 'lo' }

/** Today's ask on a deal, for the draft and the chip. */
export function askWaiting(deal: any, day?: string): Ask | null {
  return askOn(deal, day as any)
}

export function reworkWaiting(deal: any): PlanDeal['rework'] {
  const label = stageWaitingOn(deal)
  const stage = label ? BACK_STAGE_OF[label] : null
  if (!stage) return null
  const r = reworkOn(deal, stage)
  return r ? { at: r.at, by: r.by, label: r.label, note: r.note, count: r.count } : null
}

// THE LINE, WHICH IS WHAT TURNS A BOOK INTO A DAY.
//
// 26 Oct 2026. Fabio: "we should be able to remove from list as everything
// that is allocated is being allocated to be done in one day". The draft put
// everything sitting with a person onto one list - on his own book that is
// fifty-eight deals, and a list of fifty-eight is not a plan, it is the same
// pile with numbers on it.
//
// So the list has a line in it. Above it is today. Below it is everything else
// still with you, in the same order, waiting. Asked whether the portal should
// guess where the line goes or leave it to the person, he chose the person:
// "you pull the line down". Two seconds every morning, and always right,
// because only the person knows what today actually looks like.
//
// THE LINE IS AN ITEM IN THE LIST, not a number beside it. That is the whole
// trick: dragging a deal and dragging the line are then the same gesture with
// the same code, and there is no second way for the two to disagree about
// where the day ends.
export const LINE = '__line__'

/** Move one item to sit just before another. Both may be the line itself. */
export function moveInOrder(items: string[], id: string, before: string | null): string[] {
  if (id === before) return [...items]
  const out = items.filter(x => x !== id)
  const at = before === null ? out.length : out.indexOf(before)
  out.splice(at < 0 ? out.length : at, 0, id)
  return out
}

/** Today, and the rest. A list with no line in it is all today. */
export function splitAtLine(items: string[]): { today: string[]; queue: string[] } {
  const i = items.indexOf(LINE)
  if (i < 0) return { today: items.filter(x => x !== LINE), queue: [] }
  return { today: items.slice(0, i), queue: items.slice(i + 1).filter(x => x !== LINE) }
}

/**
 * WHERE A DAY STARTS FROM.
 *
 * `empty` starts with NOTHING above the line, and it is how a credit
 * assessor's day now opens.
 *
 * 12 Nov 2026. Fabio, on an assessor holding fourteen files: "14 is too many.
 * I think on average we can do 4 or 5... they will pick the ones that they're
 * doing today." Opening with all fourteen above the line says the portal
 * believes she will do fourteen, which nobody believes, and a day nobody
 * believes is one nobody edits - they press the button on it and it means
 * nothing.
 *
 * Everything is still listed, in the drafted order. She pulls up the four or
 * five she is actually doing.
 */
export function startingOrder(ids: string[], saved?: string[] | null, empty = false): string[] {
  // A SAVED PLAN DECIDES THE LINE, NOT THE DRAFT. Once somebody has said
  // "this is my day", what they kept above the line is their day - and a deal
  // that arrived since then goes to the queue rather than silently into it.
  if (saved && saved.length) {
    const above = saved.filter(id => ids.includes(id))
    const rest = ids.filter(id => !above.includes(id))
    return [...above, LINE, ...rest]
  }
  return empty ? [LINE, ...ids] : [...ids, LINE]
}

// A NOTE ABOUT TODAY, NOT ABOUT THE DEAL.
//
// "Waiting on the valuation, chase CBA at 11" is true until about eleven
// o'clock. It belongs to the day, so it is stored on the day and it is gone
// tomorrow - and anything that matters longer than that belongs in the deal's
// own notes, where the next person reads it.
export type DayNotes = Record<string, string>

export function noteFor(notes: any, dealId: string): string {
  return String((notes || {})[dealId] ?? '')
}

export function withNote(notes: any, dealId: string, text: string): DayNotes {
  const out: DayNotes = { ...(notes || {}) }
  const t = String(text ?? '').trim()
  // An empty note is no note. Storing '' would keep a row of nothing in the
  // day for every deal somebody opened the box on and thought better of.
  if (t) out[dealId] = t
  else delete out[dealId]
  return out
}

// WHAT FINISHED YESTERDAY, which is the half of the email nobody should ever
// type. A stage counts as finished by this person on this day if its
// completion stamp falls inside the day and the deal was theirs.
export type Finished = { id: string; name: string; what: string; days: number | null }

export function finishedOn(deals: any[], officerId: string, day: string): Finished[] {
  // A SYDNEY DAY, NOT THE MACHINE'S DAY.
  //
  // 23 Oct 2026, caught by the tests on Fabio's Mac after passing on a server
  // that runs in UTC. This compared milliseconds against midnight in whatever
  // zone the machine happened to be in. Two ways that is wrong at once: on
  // Vercel, which is UTC, "yesterday" ran from 11am Sydney to 11am Sydney, so
  // a stage finished at 4pm landed in the wrong day's list. And the answer
  // changed depending on who was looking.
  //
  // Same fault lib/rate-notice.ts had on 9 Oct, and for the same reason: the
  // business is in Australia and there is no reading of "yesterday" here that
  // means anything else. toAuDate() is the portal's one answer - see
  // lib/periods.ts.
  const inDay = (v: any) => !!v && toAuDate(v) === day
  const out: Finished[] = []

  for (const d of deals) {
    if (d?.assigned_credit_officer !== officerId) continue
    const held = d?.credit_assigned_at ? t(d.credit_assigned_at) : 0
    const span = (v: any) => held && t(v) > held
      ? Math.round(((t(v) - held) / 86_400_000) * 10) / 10 : null
    if (inDay(d?.bc_completed_at))
      out.push({ id: d.id, name: d.deal_name, what: 'BC', days: span(d.bc_completed_at) })
    if (inDay(d?.lo_completed_at))
      out.push({ id: d.id, name: d.deal_name, what: 'Lending options', days: span(d.lo_completed_at) })
    if (inDay(d?.compliance_completed_at))
      out.push({ id: d.id, name: d.deal_name, what: 'Compliance', days: span(d.compliance_completed_at) })
  }
  return out
}

// AND THE SAME LIST FOR EVERYBODY, NOT JUST ONE PERSON.
//
// 23 Oct 2026. The admin view asks what moved across the whole business, and
// a broker's asks what moved on their own files. Neither is about one credit
// assessor, which is all finishedOn() above can answer.
//
// The name beside each line is the stage's own owner - bc_owner_name and the
// two beside it - so a stage a broker did themselves says the broker, and a
// deal that passed through two people credits each of them with their own.
// The days are how long the stage had been open when they finished their part,
// measured from the moment the stage opened - the same clock the blue box on
// the deal runs on. Not from the day a credit officer was put on the deal,
// which is a different thing on any deal that changed hands.
export type FinishedBy = Finished & { who: string }

// THE THREE STAMPS THAT MEAN WE FINISHED SOMETHING. One copy, read by both
// finishedAcross() (one day) and finishedBetween() (a range).
const FINISHED_STAMPS: { stamp: string; what: string; name: string; stage: Stage }[] = [
  { stamp: 'bc_completed_at', what: 'BC', name: 'bc_owner_name', stage: 'bc' },
  { stamp: 'lo_completed_at', what: 'Lending options', name: 'lo_owner_name', stage: 'lo' },
  { stamp: 'compliance_completed_at', what: 'Compliance', name: 'compliance_owner_name', stage: 'compliance' },
]

export function finishedAcross(deals: any[], day: string): FinishedBy[] {
  const inDay = (v: any) => !!v && toAuDate(v) === day
  const span = (from: any, to: any) => {
    const a = t(from), b = t(to)
    if (!a || !b || b < a) return null
    return Math.round(((b - a) / 86_400_000) * 10) / 10
  }
  const out: FinishedBy[] = []
  const stages = FINISHED_STAMPS
  for (const d of deals) {
    for (const s of stages) {
      if (!inDay(d?.[s.stamp])) continue
      out.push({
        id: d.id, name: d.deal_name, what: s.what,
        days: span(stageWindow(d, s.stage).startedAt, d[s.stamp]),
        who: String(d?.[s.name] ?? '').trim(),
      })
    }
  }
  return out
}

/**
 * WHAT WE FINISHED BETWEEN TWO DAYS - 4 Dec 2026.
 *
 * finishedAcross() answers for ONE day, which is what "What we did yesterday"
 * needs. The broker's Today also asks "what we finished this week", and that is
 * the same three stamps over a range rather than a different question - so it
 * is this function and not a second idea of finished.
 *
 * Fabio, on what the right-hand side of a broker's page is for: "like the
 * right hand side saying we did this yesrfay or completed this week kind of
 * thning."
 *
 * Both ends are included. Newest first, because the thing you finished an hour
 * ago is the thing he has not heard about yet.
 */
export function finishedBetween(deals: any[], fromYmd: string, toYmd: string): FinishedBy[] {
  const from = String(fromYmd || ''), to = String(toYmd || '')
  if (!from || !to) return []
  const out: Array<FinishedBy & { on: string }> = []
  for (const d of deals || []) {
    for (const s of FINISHED_STAMPS) {
      const day = d?.[s.stamp] ? toAuDate(d[s.stamp]) : ''
      if (!day || day < from || day > to) continue
      out.push({
        id: d.id, name: d.deal_name, what: s.what, on: day,
        days: null,
        who: String(d?.[s.name] ?? '').trim(),
      })
    }
  }
  return out.sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0))
}

// WHO HAS PLANNED, AND WHO HAS NOT. The whole enforcement mechanism, and it is
// one sentence per person. No locked screens.
export type BoardRow = { officerId: string; name: string; confirmedAt: string | null; count: number }

export function planBoard(plans: Plan[]): BoardRow[] {
  return plans
    .map(p => ({ officerId: p.officerId, name: p.officerName,
                 confirmedAt: p.confirmedAt, count: p.deals.length }))
    // Unplanned first, because that is the row somebody has to do something
    // about. Then by when they planned, earliest first.
    .sort((a, b) => {
      if (!a.confirmedAt && b.confirmedAt) return -1
      if (a.confirmedAt && !b.confirmedAt) return 1
      return t(a.confirmedAt) - t(b.confirmedAt)
    })
}

/** True once every assessor has agreed their day. What the brokers wait for. */
export function everybodyPlanned(plans: Plan[]): boolean {
  return plans.length > 0 && plans.every(p => !!p.confirmedAt)
}

// ---------------------------------------------------------------------------
// HALF PAST SEVEN
// ---------------------------------------------------------------------------
//
// 22 Oct 2026. Fabio: "every single day it will have it ready at X time... 8am
// I think is too late. So everything comes in at 7:30am."
//
// NO SCHEDULED JOB, DELIBERATELY. The draft is worked out from the queue
// whenever somebody asks for it, so it is always ready and there is no 7:30
// task that can fail quietly overnight and leave three people with a blank
// screen. What 7:30 actually is, is the moment the day starts counting: before
// it, nobody is late; after it, the clock is running.
export const DAY_STARTS = '07:30'

/** Minutes past 7:30 in Sydney. Negative before it. */
export function minutesIntoDay(now: Date, startsAt = DAY_STARTS): number {
  const [h, m] = startsAt.split(':').map(Number)
  // The clock on the wall in the office, never the clock on the machine. A
  // credit officer working from Manila and a server in UTC have to agree about
  // whether half past seven has happened.
  const hhmm = now.toLocaleTimeString('en-GB', {
    timeZone: 'Australia/Sydney', hour12: false, hour: '2-digit', minute: '2-digit',
  })
  const [nh, nm] = hhmm.split(':').map(Number)
  return (nh * 60 + nm) - (h * 60 + m)
}

/** Today, on the Sydney calendar. What a plan is filed against. */
export function planDay(): string { return todayYmd() }

/** The day before it, for the "yesterday you finished" list. */
export function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

// WHEN IT STOPS BEING A NUDGE AND STARTS BEING A FLAG. An hour is enough time
// to make a coffee and read yesterday; past 8:30 somebody is waiting on you.
export const NUDGE_AFTER = 0
export const FLAG_AFTER = 60

export type NotTold = {
  officerId: string
  name: string
  /** 'quiet' before 7:30, 'nudge' after it, 'flag' an hour later. */
  level: 'quiet' | 'nudge' | 'flag'
  /** What the person themselves reads. */
  mine: string
  /** What a broker reads about them. */
  theirs: string
  lateBy: number
}

// WHO HAS NOT TOLD THE BROKERS THEIR DAY.
//
// Fabio: "if each assessor has not communicated to the broker on their day, I
// like that. I like that it flags and say you haven't told your day to the
// brokers."
//
// The wording is his, and it is pointed on purpose. "Not planned yet" sounds
// like a tidiness problem. "You have not told the brokers your day" names the
// person who is waiting, which is the whole reason it matters.
export function notTold(plans: Plan[], now: Date, day: string = todayYmd()): NotTold[] {
  // NOBODY IS LATE ON A SATURDAY.
  //
  // 23 Oct 2026, Fabio: "there is weekends. So don't do that on the weekend.
  // So it's 7:30 Monday to Friday." Without this line, Saturday at 8:30 tells
  // four people they have not told the brokers their day and goes on counting
  // all weekend, so Monday's flag reads 48 hours for a day nobody worked.
  // NSW public holidays count as weekends - see lib/the-week.ts.
  if (!isWorkday(day)) return []
  const late = minutesIntoDay(now)
  const level: NotTold['level'] =
    late < NUDGE_AFTER ? 'quiet' : late < FLAG_AFTER ? 'nudge' : 'flag'

  return plans
    .filter(p => !p.confirmedAt)
    .map(p => ({
      officerId: p.officerId,
      name: p.officerName,
      level,
      lateBy: Math.max(0, late),
      mine: level === 'quiet'
        ? 'Your day is ready whenever you are.'
        : level === 'nudge'
          ? 'You have not told the brokers your day yet.'
          : `You have not told the brokers your day. They have been waiting ${hoursWord(late)}.`,
      theirs: level === 'quiet'
        ? `${p.officerName} has not started yet`
        : level === 'nudge'
          ? `${p.officerName} has not told you their day yet`
          : `${p.officerName} has not told you their day \u2014 ${hoursWord(late)}`,
    }))
}

function hoursWord(mins: number): string {
  if (mins < 90) return `${Math.max(1, Math.round(mins / 10) * 10)} minutes`
  const h = Math.round(mins / 60)
  return h === 1 ? 'an hour' : `${h} hours`
}
