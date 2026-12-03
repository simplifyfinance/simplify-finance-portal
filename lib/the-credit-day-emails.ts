// THE TWO EMAILS A CREDIT DAY SENDS.
//
// 3 Dec 2026. Fabio asked for both, and they are opposite ends of one day:
//
//   10:30  nobody has set a day - to her, and to whoever is watching.
//   4:00   how the day went - to whoever is watching, once.
//
// NOTHING WAITING, NOTHING SENT. A morning where everybody has set their day
// sends no email at all, and an afternoon with no credit assessors working
// sends none either. An email that is sometimes empty is an email nobody opens.
//
// ARITHMETIC ONLY. No database and no sending in here, so all of it is tested
// without either.
import { hasSetTheirDay, isClosedOff, notDone, doneCount, markOf, type Mark } from './the-credit-day'

const txt = (v: any) => String(v ?? '').trim()

export type Person = {
  id: string
  name: string
  email?: string | null
  onLeave?: boolean
  plan?: any
}

// ---------------------------------------------------------------------------
// 10:30
// ---------------------------------------------------------------------------

export type NotSet = {
  person: Person
  openFiles: number
  flagged: string[]       // deal names a broker has asked for today
  leftOpen: number        // from her last working day
}

/** Who has not set a day. Anybody on leave is not asked and not reported. */
export function whoHasNotSet(people: Person[]): Person[] {
  return (people || []).filter(p => !p?.onLeave && !hasSetTheirDay(p?.plan))
}

export function notSetSubject(p: Person): string {
  return `${txt(p?.name).split(/\s+/)[0] || 'Somebody'} has not set her day`
}

/** The three facts, in the order somebody would want them. Never a telling off
 *  - Catherine and Alan read it in four seconds and decide if it matters. */
export function notSetLines(n: NotSet): string[] {
  const out: string[] = [`${n.openFiles} file${n.openFiles === 1 ? '' : 's'} open`]
  if (n.flagged.length) {
    out.push(`${n.flagged.length} flagged urgent — ${n.flagged.join(', ')}`)
  }
  if (n.leftOpen > 0) {
    out.push(`${n.leftOpen} left open from her last day and not closed off`)
  }
  return out
}

// ---------------------------------------------------------------------------
// 4:00
// ---------------------------------------------------------------------------

export type EndOfDay = {
  person: Person
  closedOffAt: string | null
  done: number
  still: string[]          // deal names
  noTime: string[]         // deal names
  unanswered: number
}

export function endOfDayFor(p: Person, nameOf: (id: string) => string): EndOfDay {
  const plan = p?.plan
  const ids: string[] = (plan?.deal_ids || []).map(txt).filter(Boolean)
  const of = (m: Mark) => ids.filter(id => markOf(plan, id) === m).map(nameOf)
  return {
    person: p,
    closedOffAt: isClosedOff(plan) ? txt(plan?.tracked_at) : null,
    done: doneCount(plan),
    still: of('still'),
    noTime: of('notime'),
    unanswered: ids.filter(id => !markOf(plan, id)).length,
  }
}

/** One line under a name. The silence is the thing worth knowing, so it is said
 *  first and in words rather than left as a gap. */
export function endOfDayLine(e: EndOfDay): string {
  if (e.person?.onLeave) return 'On leave.'
  if ((e.person?.plan?.deal_ids || []).length === 0) return 'Never set a day.'
  if (!e.closedOffAt) {
    return `Has not closed off — ${e.done} done, ${e.unanswered} not answered for.`
  }
  const bits = [`${e.done} done`]
  if (e.still.length) bits.push(`${e.still.length} still on it: ${e.still.join(', ')}`)
  if (e.noTime.length) bits.push(`${e.noTime.length} no time: ${e.noTime.join(', ')}`)
  return bits.join(' · ')
}

export function endOfDaySubject(all: EndOfDay[]): string {
  const working = all.filter(e => !e.person?.onLeave)
  const quiet = working.filter(e => !e.closedOffAt).length
  if (quiet === 0) return 'Credit, end of day — all closed off'
  return `Credit, end of day — ${quiet} not closed off`
}

/** Deals that have been carried day after day. The one line in that email worth
 *  anybody's time, and nobody types it. */
export function draggingLine(items: Array<{ name: string; moved: number; flagged: boolean }>): string {
  const worst = (items || []).filter(i => i.moved >= 3)
    .sort((a, b) => b.moved - a.moved)[0]
  if (!worst) return ''
  return `${worst.name} has now moved ${worst.moved} days running`
    + (worst.flagged ? ', and is flagged urgent.' : '.')
}

/** Nothing to say means no email. Both ends of the day obey this. */
export const worthSending = (rows: unknown[]): boolean => (rows || []).length > 0
