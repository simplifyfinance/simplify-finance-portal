// WHAT CLOSING A DAY MEANS, WRITTEN DOWN.
import { describe, it, expect } from 'vitest'
import {
  isWeekend, threeDays, dayLabel,
  trackingOf, markOf, isDone, markPatch, isClosedOff, stillOpen, notDone, doneCount,
  movedCount, hasSetTheirDay, officeTime, pastSettingTime, timeToCheckIn,
  SET_YOUR_DAY_BY, CHECK_IN_AT, bandState, MARK_LABEL,
} from './the-credit-day'

const plan = (over: any = {}) => ({ plan_date: '2026-12-03', deal_ids: ['a', 'b', 'c'], ...over })

describe('the three days', () => {
  // 3 Dec 2026 is a Thursday.
  it('is today, tomorrow and the next working day', () => {
    expect(threeDays('2026-12-03')).toEqual(['2026-12-03', '2026-12-04', '2026-12-07'])
  })

  it('skips the weekend rather than showing a Saturday nobody works', () => {
    expect(threeDays('2026-12-04')).toEqual(['2026-12-04', '2026-12-07', '2026-12-08'])
    expect(isWeekend('2026-12-05')).toBe(true)   // Sat
    expect(isWeekend('2026-12-06')).toBe(true)   // Sun
    expect(isWeekend('2026-12-07')).toBe(false)  // Mon
  })

  // Somebody opening the portal on a Saturday should see the day they are in,
  // not be told it does not exist.
  it('still shows today when today is a weekend', () => {
    expect(threeDays('2026-12-05')).toEqual(['2026-12-05', '2026-12-07', '2026-12-08'])
  })

  it('names them the way a person would', () => {
    expect(dayLabel('2026-12-03', '2026-12-03')).toBe('Today · Thu')
    expect(dayLabel('2026-12-04', '2026-12-03')).toBe('Tomorrow · Fri')
    expect(dayLabel('2026-12-07', '2026-12-03')).toBe('Mon')
  })
})

describe('what she said about each deal', () => {
  it('is three answers and nothing else', () => {
    expect(MARK_LABEL).toEqual({ done: 'Done', still: 'Still on it', notime: 'No time' })
  })

  it('reads an empty day as nothing said', () => {
    expect(trackingOf(plan())).toEqual({})
    expect(trackingOf(plan({ tracking: null }))).toEqual({})
    expect(trackingOf(plan({ tracking: 'nonsense' }))).toEqual({})
  })

  it('ignores a word that is not one of the three', () => {
    expect(trackingOf(plan({ tracking: { a: 'done', b: 'blocked' } }))).toEqual({ a: 'done' })
  })

  it('ticking a box writes one word', () => {
    expect(markPatch(plan(), 'a', 'done')).toEqual({ tracking: { a: 'done' } })
    const p = plan({ tracking: { a: 'done' } })
    expect(markPatch(p, 'b', 'notime')).toEqual({ tracking: { a: 'done', b: 'notime' } })
  })

  it('and un-ticking it takes the word away', () => {
    expect(markPatch(plan({ tracking: { a: 'done' } }), 'a', null)).toEqual({ tracking: {} })
  })

  it('knows what is still unanswered, which is what 3:30 asks about', () => {
    expect(stillOpen(plan({ tracking: { a: 'done' } }))).toEqual(['b', 'c'])
    expect(stillOpen(plan({ tracking: { a: 'done', b: 'still', c: 'notime' } }))).toEqual([])
  })

  it('and what is simply not finished, which is not the same question', () => {
    // Answered "still on it" is answered, and not done.
    const p = plan({ tracking: { a: 'done', b: 'still' } })
    expect(stillOpen(p)).toEqual(['c'])
    expect(notDone(p)).toEqual(['b', 'c'])
    expect(doneCount(p)).toBe(1)
    expect(isDone(p, 'a')).toBe(true)
    expect(markOf(p, 'b')).toBe('still')
  })

  it('a day is closed when she says so, not when the boxes happen to be full', () => {
    expect(isClosedOff(plan({ tracking: { a: 'done', b: 'done', c: 'done' } }))).toBe(false)
    expect(isClosedOff(plan({ tracked_at: '2026-12-03T04:41:00Z' }))).toBe(true)
  })
})

describe('moved three times', () => {
  // Nobody types this. It is how many earlier days carried the deal without it
  // being ticked off.
  const history = [
    { plan_date: '2026-11-30', deal_ids: ['a'], tracking: { a: 'notime' } },
    { plan_date: '2026-12-01', deal_ids: ['a'], tracking: { a: 'still' } },
    { plan_date: '2026-12-02', deal_ids: ['a'] },
    { plan_date: '2026-12-03', deal_ids: ['a'] },
  ]

  it('counts the days it was carried and not finished', () => {
    expect(movedCount(history, 'a', '2026-12-03')).toBe(3)
  })

  it('does not count the day you are looking at', () => {
    expect(movedCount(history, 'a', '2026-11-30')).toBe(0)
  })

  it('stops counting the day it was done', () => {
    const done = history.map(p => p.plan_date === '2026-12-01'
      ? { ...p, tracking: { a: 'done' } } : p)
    expect(movedCount(done, 'a', '2026-12-03')).toBe(2)
  })

  it('is nought for a deal nobody has carried before', () => {
    expect(movedCount(history, 'zzz', '2026-12-03')).toBe(0)
    expect(movedCount([], 'a', '2026-12-03')).toBe(0)
  })
})

describe('who has not set a day', () => {
  it('counts a row with deals on it, or one she confirmed', () => {
    expect(hasSetTheirDay(null)).toBe(false)
    expect(hasSetTheirDay({ deal_ids: [] })).toBe(false)
    expect(hasSetTheirDay({ deal_ids: ['a'] })).toBe(true)
    expect(hasSetTheirDay({ deal_ids: [], confirmed_at: 'x' })).toBe(true)
  })

  // 10:30, not 9:00 - Mellissa set hers at 9:55 the morning this was written.
  it('waits until half past ten in Sydney', () => {
    expect(SET_YOUR_DAY_BY).toBe('10:30')
    // 2026-12-02T23:00:00Z is 10:00am on 3 Dec in Sydney.
    expect(pastSettingTime(new Date('2026-12-02T23:00:00Z'))).toBe(false)
    expect(pastSettingTime(new Date('2026-12-02T23:35:00Z'))).toBe(true)
  })

  it('reads the clock in Sydney, never on the server', () => {
    expect(officeTime(new Date('2026-12-02T23:00:00Z'))).toBe('10:00')
    expect(officeTime(new Date('2026-12-03T04:30:00Z'))).toBe('15:30')
  })

  it('and 3:30 is 3:30 there too', () => {
    expect(CHECK_IN_AT).toBe('15:30')
    expect(timeToCheckIn(new Date('2026-12-03T04:29:00Z'))).toBe(false)
    expect(timeToCheckIn(new Date('2026-12-03T04:30:00Z'))).toBe(true)
  })
})

describe('what the band says before you read a deal', () => {
  it('says both things about her at once', () => {
    const today = plan({ deal_ids: ['a', 'b', 'c'], tracking: { a: 'done' } })
    const yesterday = { plan_date: '2026-12-02', deal_ids: ['x', 'y'],
                        tracking: { x: 'done' } }
    expect(bandState(today, yesterday)).toEqual({
      setTheirDay: true, closedOff: false, leftOpen: 1, onToday: 3, done: 1,
    })
  })

  it('and copes with a person who has no rows at all', () => {
    expect(bandState(null, null)).toEqual({
      setTheirDay: false, closedOff: false, leftOpen: 0, onToday: 0, done: 0,
    })
  })
})
