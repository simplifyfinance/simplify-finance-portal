// WHAT CAME OFF TODAY, AND WHAT WENT ON IT — 3 December 2026
//
// Fabio went through the admin Today one box at a time. These are the rules
// that came out of it, written down so the next change has to argue with him
// rather than with a diff.
//
// They read the files. A rule about which box is on a screen cannot be checked
// by calling a function, and a screen nobody tests is a screen that quietly
// grows its boxes back.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

// A NOTE SAYING WHY A BOX WENT IS NOT THE BOX.
//
// The first run of this failed on its own comments: the note left where "Past
// their chase time" used to be says those words, and a check reading raw text
// cannot tell a headstone from a body. Same fault scripts/check-email-html.sh
// hit in September. Comments are blanked, the code is what is read.
const codeOnly = (src: string) => src
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')

const read = (p: string) => codeOnly(readFileSync(p, 'utf8'))

const DASHBOARD = read('app/(app)/dashboard/page.tsx')
const BAND = read('components/SettlementsBand.tsx')
const SETTLEMENTS = read('app/(app)/settlements/page.tsx')
const ORDER = read('components/SetHerOrder.tsx')
const RUN = read('components/RunThrough.tsx')

describe('the Viewing as list', () => {
  // Fabio: "Denisha is sitting under everyone else. She's not everyone else.
  // She's in fucking credit."
  it('counts somebody on leave as credit, the same way the band does', () => {
    // Anchored on code, not on the heading comment above it - the comments are
    // blanked before this runs. And on `const viewing: Somebody`, not `const
    // viewing`, because `const viewingId` on line 44 matches the shorter one
    // and hands back an empty slice that passes nothing.
    const picker = DASHBOARD.slice(DASHBOARD.indexOf('if (canLook) {'),
                                   DASHBOARD.indexOf('const viewing: Somebody'))
    expect(picker).toContain("active.eq.true,on_leave.eq.true")
    expect(picker).not.toMatch(/credit_officers'\)\s*\.select\('user_id'\)\s*\.eq\('active', true\)/)
  })

  // Fabio: "Ellie, Ria, Julian, Wella, Elise, Chris, Bill, they do not have a
  // today page." Offering to look at a page that redirects is an offer of
  // nothing.
  it('leaves out anybody whose Today sends them somewhere else', () => {
    expect(DASHBOARD).toContain('!p.no_today')
    expect(DASHBOARD).toContain("select('id, full_name, role, broker_key, no_today')")
  })
})

describe('the settlements part of Today', () => {
  // Fabio: "The past their chase time is fucking useless to me. They have a
  // settlements page that I can go and rely on."
  it('no longer repeats what the settlements screen already says', () => {
    expect(BAND).not.toContain('Past their chase time\n')
    expect(BAND).not.toContain('isOverdue')
    expect(BAND).not.toContain('pastChaseWords(')
  })

  // Fabio: "All it tells you is that Belle and Julian wrote a plan. What plan?
  // ... Delete it. I don't give a shit."
  it('does not ask whether the settlement team has written a plan', () => {
    expect(BAND).not.toContain('The settlement team this morning')
    expect(BAND).not.toContain('howManyPlanned')
    expect(BAND).not.toContain("eq('settlements_team', true)")
  })

  // And the question goes with the answer. Asking two people something every
  // morning that nobody reads is work we are handing them for nothing.
  it('and no longer asks them for it on the settlements screen either', () => {
    expect(SETTLEMENTS).not.toContain('<SettlementDay')
  })

  // Fabio, on the one that stays: "Is that because we marked the expected date
  // to be this month and we don't have it booked yet? If that's the case, leave
  // that in."
  it('keeps Expected, not booked', () => {
    expect(BAND).toContain('Expected, not booked')
    expect(BAND).toContain('decides the month')
  })
})

describe('the flag', () => {
  // Fabio: "what if i want to click a flag to say this is urgent", and, hunting
  // for the button that already existed: "WHERE THE FUCK IS IT".
  it('can be pressed on a credit assessor’s rows, not just looked at', () => {
    expect(ORDER).toContain('FlagItUrgent')
    // The old read-only square drew its own svg path inline. If that comes
    // back, somebody has replaced a control with a picture again.
    expect(ORDER).not.toContain('M6 4.6h12.5l-2.8 3.7 2.8 3.7H6z')
  })

  it('is on her other open files too, not only the ones already chosen', () => {
    // 3 Dec 2026: that box is shut until it is pressed and its heading is now
    // her first name, so the anchor is the state that opens it rather than the
    // words on it. The rule is unchanged - a file she has not been given yet
    // is exactly the one somebody wants to flag.
    const others = ORDER.slice(ORDER.indexOf('rest.length > 0 && picking'))
    expect(others).toContain('FlagItUrgent')
  })

  // Fabio: "I am admin but I am ALSO A BROKER. Kylie is the same, Mark is the
  // same." An admin gets the admin screen, so their own files had nowhere to be.
  it('is on the admin screen as well, beside the credit team', () => {
    expect(RUN).toContain('Your files with credit')
    expect(RUN).toContain('FlagItUrgent')
  })
})
