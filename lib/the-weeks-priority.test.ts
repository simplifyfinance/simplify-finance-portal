import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { lodgingThisWeek, theWeeksPriority, weekWords } from './the-weeks-priority'
import { patchForAnswer } from './lodging-when'

// PRIORITY FOR THE WEEK.
//
// 19 Nov 2026. Fabio: "since we as management decide the deals that are to be
// lodged today, this week... we should be having something in their today page
// that will show this is a priority for the week."
//
// And then, on where it goes: "I'd rather a new box that shows deals that are
// on our today and they update as we update say this week or change to next
// week so that disapers just a box saying priorty for the week."
//
// THE MOCK IS IN THE REPO, and this test reads it off the disk rather than out
// of my memory of it - docs/approved-looks/today-priority-for-the-week.html.
// Fabio, more than once: "why are you never follow up the mock ups that we
// spend so much time doing". A mock that only exists in a conversation is a
// mock nothing can check.

const MOCK = readFileSync('docs/approved-looks/today-priority-for-the-week.html', 'utf8')
const TODAY = readFileSync('components/TodayPlan.tsx', 'utf8')
const PICK = readFileSync('components/PickTheDay.tsx', 'utf8')

const monday = new Date('2026-11-16T09:00:00')
const thisWeek = { id: 'a', ...patchForAnswer('this', monday) }
const nextWeek = { id: 'b', ...patchForAnswer('next', monday) }

describe('which deals the box holds', () => {
  it('the ones somebody said are lodging this week', () => {
    expect(lodgingThisWeek(thisWeek, monday)).toBe(true)
  })

  it('and it follows the answer - move it to next week and it leaves', () => {
    // The whole point of the box. Fabio: "they update as we update say this
    // week or change to next week so that disapers."
    expect(lodgingThisWeek(nextWeek, monday)).toBe(false)
  })

  it('a deal nobody has said a week for is not in it', () => {
    expect(lodgingThisWeek({ id: 'c' }, monday)).toBe(false)
  })
})

describe('the order, and what it is for', () => {
  const rows = theWeeksPriority([
    { id: '1', name: 'In her day', where: 'Compliance', days: 2 },
    { id: '2', name: 'Not in her day', where: 'LO', days: 5 },
    { id: '3', name: 'Not in her day, older', where: 'BC', days: 9 },
  ], ['1'])

  it('the ones she is NOT on come first - that is the row to act on', () => {
    expect(rows.map(r => r.id)).toEqual(['3', '2', '1'])
  })

  it('and oldest first inside each, like every other list on this screen', () => {
    expect(rows[0].days).toBe(9)
    expect(rows[1].days).toBe(5)
  })

  it('each row says whether she has ticked it into today', () => {
    expect(rows.find(r => r.id === '1')!.onToday).toBe(true)
    expect(rows.find(r => r.id === '2')!.onToday).toBe(false)
  })
})

describe('the words under it', () => {
  const row = (id: string, on: boolean) => ({ id, name: id, where: 'BC', days: 1, onToday: on })
  it('says so plainly when there is nothing', () => {
    expect(weekWords([])).toBe('Nothing of yours is down to lodge this week.')
  })
  it('and counts without arithmetic when it is part way', () => {
    expect(weekWords([row('a', true), row('b', false), row('c', false)]))
      .toBe('1 of 3 are in your day.')
  })
  it('and never tells her off', () => {
    expect(weekWords([row('a', false)])).toBe('It is not in your day.')
    expect(weekWords([row('a', true), row('b', true)])).toBe('All of them are in your day.')
  })
})

describe('the screen draws what the mock drew', () => {
  it('a box called Priority for the week, under Inform management', () => {
    expect(MOCK).toContain('Priority for the week')
    expect(TODAY).toContain('Priority for the week')
    // tellBox is "3 - Inform management". The week box goes straight after it.
    const order = TODAY.indexOf('{weekBox}')
    const tell = TODAY.indexOf("view === 'credit' ? tellBox")
    const waiting = TODAY.indexOf('{waitingBox}')
    expect(tell).toBeGreaterThan(-1)
    expect(order).toBeGreaterThan(tell)
    expect(waiting).toBeGreaterThan(order)
  })

  it('with a black head and the count in it, as the mock draws it', () => {
    expect(TODAY).toContain('bg-ink px-5 py-2.5')
    expect(TODAY).toContain('{weekRows.length}')
  })

  it('and On today / Not on today beside each row', () => {
    expect(MOCK).toContain('On today')
    expect(MOCK).toContain('Not on today')
    expect(TODAY).toContain("{r.onToday ? 'On today' : 'Not on today'}")
  })

  it('the line that says it looks after itself', () => {
    expect(MOCK).toContain('drops off here by itself')
    expect(TODAY).toContain('drops off here by itself')
  })

  it('credit only - Katie, Mellissa and Dinisha', () => {
    expect(TODAY).toContain("const weekBox = view === 'credit' &&")
  })
})

describe('the chip on the row', () => {
  it('is black, and the mock says This week', () => {
    expect(MOCK).toContain('This week')
    expect(PICK).toContain("<span className={WEEK_C}>This week</span>")
    expect(PICK).toContain('border-ink bg-ink text-page')
  })

  it('and it follows the deal into her day', () => {
    // Two of them: one on the list row, one on the day row.
    expect(PICK.split('<span className={WEEK_C}>This week</span>').length - 1).toBe(2)
  })
})

// ---------------------------------------------------------------------------
// THE RIGHT-HAND COLUMN IS THE LODGEMENT WINDOW - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// It was "Yours, with the lender", filtered on live() - not settled, not lost.
// That drew nineteen of Katie's at 63, 49 and 48 days, because a deal that
// went formal three weeks ago was still in it while her own list below had
// already let it go. Two parts of one screen disagreeing about whose deal it
// is, for the fourth time this week.
//
// Fabio: "I don't understand why are we putting deals for 63 days, 48 days...
// anything that is formal disappears... So that box is really for the MIRs. So
// deals that have been lodged, okay, and then they're waiting to be approved.
// That's the only thing that shows in that box for Katie, for Mel, and for
// Dinisha."
describe('the right-hand column is lodged and waiting on the bank', () => {
  it('and says so, rather than naming everything outside the office', () => {
    expect(TODAY).toContain("meOfficerId ? 'Lodged, waiting on the bank'")
    expect(TODAY, 'the old title covered lodgement right through to settlement')
      .not.toContain("meOfficerId ? 'Yours, with the lender'")
  })

  // THE SAME RULE HER OWN LIST USES, narrowed by one word. A second filter
  // here is how the box and the list came to disagree in the first place.
  it('asking the same question her list asks, plus "is it lodged"', () => {
    expect(TODAY).toContain('waitingOnTheBank(d)')
    expect(TODAY).toContain("from '@/lib/credits-open-files'")
  })

  // THE CLIENT ONES ARE STILL NOT HERE. They moved onto her list on 19 Nov and
  // a deal in two boxes is how a count stops being believed.
  it('with the client ones still on her list, not in this box', () => {
    expect(TODAY).toContain("!(meOfficerId && x.has!.holder === 'client')")
  })

  // A BROKER'S BOX IS NOT THIS BOX. For him a valuation sitting a fortnight is
  // a phone call; for her it is nothing she can act on.
  it('while a broker still sees anything outside the business', () => {
    expect(TODAY).toContain('meOfficerId ? waitingOnTheBank(d) : live(d)')
  })
})


// ---------------------------------------------------------------------------
// THIS WEEK MEANS THIS WEEK - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio: "ensure this priority box is only showing the that we marked THIS
// WEEK to lodge."
//
// It was showing more than that. tabOf() deliberately folds a deal promised
// for an EARLIER week that never lodged onto this week's tab, because on the
// Monday run-through a slipped deal must not fall off the screen - somebody
// has to chase it. Her priority box is a different question: what did
// management say is lodging this week.
describe('only the week we are actually in', () => {
  const MON = new Date(2026, 11, 1)          // Tuesday 1 Dec 2026
  const thisWeek = { lodgement_plan: 'week', lodgement_week: '2026-11-30' }
  const lastWeek = { lodgement_plan: 'week', lodgement_week: '2026-11-23' }
  const nextWeek = { lodgement_plan: 'week', lodgement_week: '2026-12-07' }

  it('counts a deal marked for this week', () => {
    expect(lodgingThisWeek(thisWeek, MON)).toBe(true)
  })

  // THE ONE THAT CHANGED. It used to be true here.
  it('and not one promised for a week that has already gone', () => {
    expect(lodgingThisWeek(lastWeek, MON)).toBe(false)
  })

  it('nor next week', () => {
    expect(lodgingThisWeek(nextWeek, MON)).toBe(false)
  })

  it('nor one with no week set at all', () => {
    expect(lodgingThisWeek({ lodgement_plan: 'later' }, MON)).toBe(false)
    expect(lodgingThisWeek({}, MON)).toBe(false)
  })

  // A DEAL THAT LODGED THIS WEEK IS STILL ONE OF THIS WEEK'S. It is what the
  // week was for, and it leaves the box when the week turns rather than the
  // moment it lodges - the same answer the run-through's tab gives. This is
  // tabOf()'s rule and it is deliberately untouched.
  it('and one that has already lodged this week still counts as this week', () => {
    expect(lodgingThisWeek({ ...thisWeek, lodged_at: '2026-12-01' }, MON)).toBe(true)
  })

  // BUT NOT ONE THAT LODGED AGAINST A WEEK THAT HAS GONE.
  it('while one that lodged against an old week does not', () => {
    expect(lodgingThisWeek({ ...lastWeek, lodged_at: '2026-11-25' }, MON)).toBe(false)
  })
})
