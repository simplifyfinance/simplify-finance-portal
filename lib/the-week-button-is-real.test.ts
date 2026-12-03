// THE BUTTON HAS TO KEEP DOING SOMETHING.
//
// 14 Nov 2026. "That is my week" shipped on 12 Nov as a <span> styled to look
// exactly like the solid dark button used everywhere else in the portal. It
// had no onClick and wrote nothing. For two days a broker could press it,
// believe he had told the office, and leave no trace at all.
//
// Fabio, on being shown it: "Why would I leave a button fake?"
//
// These are the wiring. The rules and the clock are in
// lib/went-through-the-week.test.ts.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const WEEK = readFileSync('components/BrokerWeek.tsx', 'utf8')
const HOOK = readFileSync('lib/use-went-through.ts', 'utf8')
const RUN = readFileSync('components/RunThrough.tsx', 'utf8')
const PAGE = readFileSync('app/(app)/dashboard/page.tsx', 'utf8')

describe('the broker presses it and something is written', () => {
  it('it is a button, not text dressed as one', () => {
    expect(WEEK, 'the fake pill is back').not.toContain('<span className="rounded-[10px] bg-ink')
    // 4 Dec 2026: the press is guarded rather than the box being hidden from
    // somebody viewing as him. See "YOU SEE WHAT HE SEES" in
    // lib/the-brokers-screen.test.ts.
    expect(WEEK).toContain('onClick={() => { if (!readOnly) week.say() }}')
  })

  it('through the one hook, so the screen holds no copy of the rule', () => {
    expect(WEEK).toContain('useWentThrough')
    expect(WEEK).toContain('week.told')
  })

  // A PREFERENCE MAY BE FIRED AND FORGOTTEN. A RECORD MAY NOT.
  // lib/use-theme-choice.ts deliberately does not check its write, because a
  // colour that fails to save costs nobody anything. This one decides whether
  // somebody gets a red mark next to their name on Monday.
  it('and the write is checked, because a blocked policy returns no rows', () => {
    expect(HOOK).toContain('checkedWrite(')
    expect(HOOK, 'a record is never fired and forgotten').not.toContain('.then(() => {})')
  })

  it('and a refused write is said out loud on his screen', () => {
    expect(WEEK).toContain('week.problem')
  })

  it('the press writes one field and nothing else', () => {
    expect(HOOK).toContain('donePatch(')
    expect(HOOK, 'a hand-rolled patch here is a second shape of the same row')
      .not.toContain('week_done_at:')
  })
})

// THE BADGE CAME OFF THE MEETING SCREEN - 3 Dec 2026.
//
// Fabio, looking at the lodging list: "why 'has not been though' is there get
// rid of that."
//
// He is right. "Has not been through it" reported whether a broker had pressed
// a button, which is a fact about the portal rather than about any deal on the
// list - and it sat in red beside his name, every week, next to deals that were
// all perfectly in order.
//
// THE BUTTON ITSELF IS UNTOUCHED. week_done_at is still written, still read by
// weekMark(), and the tests above this line still hold. What is gone is one
// badge on one screen.
describe('and the meeting does not nag about it', () => {
  it('no longer carries the badge', () => {
    expect(RUN).not.toContain('weekMark(')
    expect(RUN).not.toContain('Has not been through it')
    expect(RUN).not.toContain('WEEK_MARK')
  })

  // THE MARK IS ON THE ADMIN SCREEN AND NOWHERE ELSE. Keanen and Justin are
  // not managed - no target, no league table, nothing red at them. See the
  // header of lib/the-brokers-monday.ts.
  //
  // 18 Nov 2026: the middle argument is the SEARCH BOX, and it used to be false
  // here - so Justin and Keanen were the only brokers who could not look a deal
  // up. It is true now. The third argument is the week mark, and that is still
  // theirs alone, which is what this test is about.
  // ONE SEARCH FIELD PER LIST, and both lists have one. 18 Nov 2026 is when
  // Justin and Keanen got a search at all; 3 Dec is when five fields became
  // one, searching across every broker on the list.
  it('and both lists carry the one search field', () => {
    expect(RUN).toContain("section(theirs, true, 'theirs')")
    expect(RUN).toContain("section(mine, true, 'mine')")
    expect(RUN).toContain('const searchBox = (scope: string)')
  })

  it('and the page still hands it the brokers own rows', () => {
    expect(PAGE).toContain('weekDone={weekDone}')
    expect(PAGE).toContain("from('user_profiles')")
    expect(PAGE).toContain('week_done_at')
  })
})
