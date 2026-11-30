import { describe, it, expect } from 'vitest'
import {
  whereTheLinkStands, businessDaysBetween, extendedTo, theChase,
  codeHasExpired, wrongCode,
  LINK_DAYS, CLOSE_AFTER_ALL_IN_DAYS, CHASE_EVERY_DAYS, CODE_TRIES,
} from './the-upload-link'

const day = (iso: string) => new Date(iso + 'T10:00:00+11:00')
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000)

const SENT = day('2026-12-01')
const EXPIRES = plus(SENT, LINK_DAYS)

const base = (over: any = {}) => ({
  sentAt: SENT, expiresAt: EXPIRES, now: plus(SENT, 5), ...over,
})

describe('a link that is simply open', () => {
  it('stays open and knows when it closes', () => {
    const s = whereTheLinkStands(base())
    expect(s.open).toBe(true)
    expect(s.closeNow).toBe(null)
    expect(s.closesAt?.getTime()).toBe(EXPIRES.getTime())
    expect(s.warn).toBe(false)
  })

  it('a deal with no link at all is not open', () => {
    expect(whereTheLinkStands({ sentAt: null, now: SENT }).open).toBe(false)
  })

  it('and one already closed stays closed', () => {
    expect(whereTheLinkStands(base({ closedAt: plus(SENT, 2) })).open).toBe(false)
  })
})

describe('60 days', () => {
  it('closes on the day it runs out', () => {
    const s = whereTheLinkStands(base({ now: plus(SENT, LINK_DAYS + 1) }))
    expect(s.closeNow).toBe('expired')
  })

  it('and warns five business days out, but only while something is missing', () => {
    // 29 Jan 2027 is a Friday; five business days earlier is the Friday before.
    const soon = base({ now: plus(EXPIRES, -5), everythingIsIn: false })
    expect(whereTheLinkStands(soon).warn).toBe(true)
  })

  it('no warning when everything is already in', () => {
    const s = whereTheLinkStands(base({
      now: plus(EXPIRES, -5), everythingIsIn: true, lastOneInAt: plus(EXPIRES, -6),
    }))
    expect(s.warn).toBe(false)
  })
})

describe('everything in', () => {
  it('closes 14 days after the last one, and not before', () => {
    const lastIn = plus(SENT, 10)
    const nearly = whereTheLinkStands(base({
      everythingIsIn: true, lastOneInAt: lastIn, now: plus(lastIn, CLOSE_AFTER_ALL_IN_DAYS - 1),
    }))
    expect(nearly.closeNow).toBe(null)
    expect(nearly.closesAt?.getTime()).toBe(plus(lastIn, CLOSE_AFTER_ALL_IN_DAYS).getTime())

    const done = whereTheLinkStands(base({
      everythingIsIn: true, lastOneInAt: lastIn, now: plus(lastIn, CLOSE_AFTER_ALL_IN_DAYS + 1),
    }))
    expect(done.closeNow).toBe('all_in')
  })
})

describe('the deal finishing', () => {
  it('settled, declined and withdrawn each close it at once', () => {
    for (const why of ['settled', 'declined', 'withdrawn'] as const) {
      const s = whereTheLinkStands(base({
        dealIsFinished: why, dealFinishedAt: plus(SENT, 20), now: plus(SENT, 21),
      }))
      expect(s.closeNow).toBe(why)
    }
  })

  // A PERSON BEATS THE RULE. Settled deals still need the odd document, and
  // somebody reopening it meant to.
  it('unless a person reopened it afterwards', () => {
    const s = whereTheLinkStands(base({
      dealIsFinished: 'settled', dealFinishedAt: plus(SENT, 20),
      reopenedAt: plus(SENT, 21), now: plus(SENT, 22),
    }))
    expect(s.closeNow).toBe(null)
    expect(s.open).toBe(true)
  })
})

describe('extending', () => {
  it('adds 30 days to the date it had, not to today', () => {
    const out = extendedTo(EXPIRES, plus(SENT, 5))
    expect(out.getTime()).toBe(plus(EXPIRES, 30).getTime())
  })

  it('and to today when it had already run out', () => {
    const now = plus(EXPIRES, 3)
    expect(extendedTo(EXPIRES, now).getTime()).toBe(plus(now, 30).getTime())
  })
})

describe('business days', () => {
  it('skips the weekend', () => {
    // Fri 20 Nov 2026 to Wed 25 Nov is three business days.
    expect(businessDaysBetween(day('2026-11-20'), day('2026-11-25'))).toBe(3)
  })
  it('and a date already past is nought, not negative', () => {
    expect(businessDaysBetween(day('2026-11-25'), day('2026-11-20'))).toBe(0)
  })
})

describe('chasing every 7 days', () => {
  it('chases straight away when nobody ever has', () => {
    const r = theChase({ remindersOn: true, linkOpen: true, stillOutstanding: 3, now: SENT })
    expect(r.chaseNow).toBe(true)
  })

  it('then every 7 days, and not a day early', () => {
    const early = theChase({
      remindersOn: true, linkOpen: true, stillOutstanding: 3,
      lastChasedAt: SENT, now: plus(SENT, CHASE_EVERY_DAYS - 1),
    })
    expect(early.chaseNow).toBe(false)
    expect(early.nextAt?.getTime()).toBe(plus(SENT, CHASE_EVERY_DAYS).getTime())

    const due = theChase({
      remindersOn: true, linkOpen: true, stillOutstanding: 3,
      lastChasedAt: SENT, now: plus(SENT, CHASE_EVERY_DAYS),
    })
    expect(due.chaseNow).toBe(true)
  })

  // THE FOUR THINGS THAT STOP IT.
  it('stops when nothing is outstanding', () => {
    expect(theChase({ remindersOn: true, linkOpen: true, stillOutstanding: 0, now: SENT }))
      .toEqual({ chaseNow: false, nextAt: null })
  })

  it('stops when reminders are switched off on the deal', () => {
    expect(theChase({ remindersOn: false, linkOpen: true, stillOutstanding: 3, now: SENT }).chaseNow)
      .toBe(false)
  })

  it('and stops when the link is shut', () => {
    expect(theChase({ remindersOn: true, linkOpen: false, stillOutstanding: 3, now: SENT }).chaseNow)
      .toBe(false)
  })

  // Marked off at our end, and "not yet" with a date, are both taken off the
  // count before it gets here - which is why one marked off on Monday cannot
  // be chased on Friday.
  it('one marked off at our end is simply not outstanding', () => {
    expect(theChase({ remindersOn: true, linkOpen: true, stillOutstanding: 0,
      lastChasedAt: SENT, now: plus(SENT, 30) }).chaseNow).toBe(false)
  })
})

describe('the code', () => {
  it('lasts ten minutes', () => {
    const t = new Date('2026-12-01T09:00:00Z')
    expect(codeHasExpired(t, new Date('2026-12-01T09:09:00Z'))).toBe(false)
    expect(codeHasExpired(t, new Date('2026-12-01T09:11:00Z'))).toBe(true)
    expect(codeHasExpired(null, t)).toBe(true)
  })

  it('counts down without telling a guesser anything', () => {
    expect(wrongCode(0)).toContain(`${CODE_TRIES - 1} tries left`)
    expect(wrongCode(CODE_TRIES - 2)).toBe('That code is not right. One more try.')
    expect(wrongCode(CODE_TRIES - 1)).toBe('Too many tries. Ask for a new code.')
    expect(wrongCode(99)).toBe('Too many tries. Ask for a new code.')
  })
})

// ============================================================================
// THE NUMBERS ARE SETTINGS NOW. Fabio, 30 Nov 2026: "add settings section so we
// can change rule of 7 days chasing a client".
// ============================================================================
import { theTimings, CHASE_FLOOR_DAYS, CHASE_CEILING_DAYS, LINK_DAYS } from './the-upload-link'

describe('what Settings is allowed to say', () => {
  it('an empty settings row is the rules as they were', () => {
    const t = theTimings(null)
    expect(t.chaseEveryDays).toBe(CHASE_EVERY_DAYS)
    expect(t.linkDays).toBe(LINK_DAYS)
    expect(t.closeAfterAllInDays).toBe(14)
  })

  it('a number somebody typed is used', () => {
    expect(theTimings({ chaseEveryDays: 5 }).chaseEveryDays).toBe(5)
    expect(theTimings({ chaseEveryDays: 10 }).chaseEveryDays).toBe(10)
  })

  // DAILY IS NOT CHASING, IT IS SPAM. A client who stops opening the email
  // costs you the very thing the setting exists for.
  it('and nothing under two days, however it is typed', () => {
    expect(theTimings({ chaseEveryDays: 1 }).chaseEveryDays).toBe(CHASE_FLOOR_DAYS)
    expect(theTimings({ chaseEveryDays: 0 }).chaseEveryDays).toBe(CHASE_FLOOR_DAYS)
    expect(theTimings({ chaseEveryDays: -4 }).chaseEveryDays).toBe(CHASE_FLOOR_DAYS)
  })

  it('nor anything past a fortnight, which is not a reminder any more', () => {
    expect(theTimings({ chaseEveryDays: 90 }).chaseEveryDays).toBe(CHASE_CEILING_DAYS)
  })

  // NOTHING HERE THROWS. A reminder cycle that silently stops would not be
  // noticed for a fortnight.
  it('rubbish in a settings row gives the default, never a crash', () => {
    expect(theTimings({ chaseEveryDays: 'seven' }).chaseEveryDays).toBe(CHASE_EVERY_DAYS)
    expect(theTimings({ chaseEveryDays: null }).chaseEveryDays).toBe(CHASE_EVERY_DAYS)
    expect(theTimings({ chaseEveryDays: '' }).chaseEveryDays).toBe(CHASE_EVERY_DAYS)
    expect(theTimings(undefined).chaseEveryDays).toBe(CHASE_EVERY_DAYS)
  })

  it('half a day is rounded, not kept', () => {
    expect(theTimings({ chaseEveryDays: 5.4 }).chaseEveryDays).toBe(5)
    expect(theTimings({ chaseEveryDays: 5.6 }).chaseEveryDays).toBe(6)
  })
})

describe('the chase uses what Settings says', () => {
  const SENT2 = day('2026-12-01')

  it('five days means five days', () => {
    const facts = { remindersOn: true, linkOpen: true, stillOutstanding: 3, lastChasedAt: SENT2 }
    expect(theChase({ ...facts, everyDays: 5, now: plus(SENT2, 4) }).chaseNow).toBe(false)
    expect(theChase({ ...facts, everyDays: 5, now: plus(SENT2, 5) }).chaseNow).toBe(true)
  })

  // CHANGE IT IN SETTINGS AND EVERY OPEN DEAL MOVES, including a link sent
  // last month. The interval is read when the reminder is due, not kept on the
  // deal when the link was made.
  it('a link sent weeks ago picks up the new interval', () => {
    const r = theChase({
      remindersOn: true, linkOpen: true, stillOutstanding: 2,
      lastChasedAt: plus(SENT2, 1), everyDays: 3, now: plus(SENT2, 40),
    })
    expect(r.chaseNow).toBe(true)
    expect(r.nextAt?.getTime()).toBe(plus(SENT2, 4).getTime())
  })

  it('and a caller that knows nothing about Settings still chases every 7', () => {
    const facts = { remindersOn: true, linkOpen: true, stillOutstanding: 3, lastChasedAt: SENT2 }
    expect(theChase({ ...facts, now: plus(SENT2, 6) }).chaseNow).toBe(false)
    expect(theChase({ ...facts, now: plus(SENT2, 7) }).chaseNow).toBe(true)
  })

  it('a silly interval is dragged back inside the floor before it is used', () => {
    const facts = { remindersOn: true, linkOpen: true, stillOutstanding: 3, lastChasedAt: SENT2 }
    expect(theChase({ ...facts, everyDays: 0, now: plus(SENT2, 1) }).chaseNow).toBe(false)
    expect(theChase({ ...facts, everyDays: 0, now: plus(SENT2, 2) }).chaseNow).toBe(true)
  })
})
