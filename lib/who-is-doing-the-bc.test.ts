// THE FIRST DECISION ON A DEAL WAS THREE CLICKS DEEP.
//
// Fabio, 27 Sep 2026: "Move the BC allocation button to somewhere here - maybe
// highlighted. Right now its on BC - Borrowing Capacity - then hit preview &
// Share and then hit the button."
//
// BC tab, then the Preview & share sub-tab, then the button - behind the one
// tab nobody opens unless they are emailing a client. The same thing happened
// to "Client agreed - move to LO" on 2 September and the answer was the same:
// the action that moves a deal on belongs on the deal.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const strip = (s: string) => s.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')

describe('it is on the deal page now', () => {
  const page = strip(read('../app/(app)/deals/[id]/DealPageClient.tsx'))

  // 5 Oct 2026: the document list moved into the rail, beside the form rather
  // than above it, so "under the document list" no longer describes anything.
  // Drawn once, above the tabs, is what this was for.
  // 6 Oct 2026. It is no longer a red box of its own on the deal page. It is
  // one of the prompts in the band across the top - one-inside-the-deal-v4.html
  // - so the page holds the band, and the band holds the question. It is still
  // drawn once, still above the tabs, and it still answers itself away.
  const band = read('../components/DealPrompts.tsx')

  it('drawn once, above the tabs', () => {
    expect((band.match(/<WhoIsDoingTheBc\s/g) || []).length,
      'the question should be asked once, by the prompt band').toBe(1)
    expect((page.match(/<DealPrompts\s/g) || []).length).toBe(1)
    const at = page.indexOf('<DealPrompts')
    expect(at, 'the prompt band is not on the deal page').toBeGreaterThan(-1)
    expect(page.slice(at)).toContain('<DealTabCards')
  })

  it('and it tells the page when it has been answered', () => {
    const at = page.indexOf('<DealPrompts')
    expect(page.slice(at, at + 300)).toContain('onUpdated')
    // and the band passes that straight down to the question
    const q = band.indexOf('<WhoIsDoingTheBc')
    expect(band.slice(q, q + 200)).toContain('onUpdated')
  })
})

describe('it is a question, not a permanent row of buttons', () => {
  const src = read('../components/WhoIsDoingTheBc.tsx')
  const code = strip(src)
  // THE RULE ITSELF LIVES IN THE LIB AS OF 3 Dec 2026 - see the note on
  // notSentToUsYet(). This file still owns the NAME and the "return null".
  const RULE = strip(read('./the-broker-morning.ts'))

  it('disappears once somebody is on it', () => {
    expect(code).toContain('assigned_credit_officer')
    expect(code).toContain('bc_self_assigned')
    // The rule moved into bcUnanswered() so the prompt band can count the
    // question before drawing anything. Same rule, asked from one place.
    expect(code).toContain('if (!bcUnanswered(deal)) return null')
    // 3 Dec 2026: THE RULE MOVED INTO THE LIB, THE NAME STAYED HERE.
    // The broker's Today lists exactly these deals under "Send us a file", so
    // the button and the list that offers it must agree about which deals are
    // on it. One copy, in lib/the-broker-morning.ts, re-exported under the
    // name the deal page has used since September.
    expect(code).toContain('export const bcUnanswered = notSentToUsYet')
    expect(RULE).toContain('return !answered && !finishedWith(deal)')
  })

  it('and never shows on a finished deal', () => {
    expect(RULE).toContain("txt(deal?.status) === 'completed'")
    expect(RULE).toContain('settled_at')
  })

  it('does the same two things the old buttons did', () => {
    expect(code).toContain('/api/allocate-credit-officer')
    expect(code).toContain('bc_self_assigned: true')
    // Ellie's SalesTrekker card, off the back of either answer - and it is
    // asked for in ONE place, so the two buttons cannot drift apart the way the
    // two copies in BCForm had.
    expect((code.match(/fetch\('\/api\/notify-salestrekker'/g) || []).length).toBe(1)
    expect(code).toContain("trigger: 'bc_action'")
  })

  // Zero rows with no error means the write was refused. The old handler
  // checked for it and so does this one.
  it('never reports a refused write as saved', () => {
    expect(code).toContain('rows.length === 0')
  })
})

describe('and it has gone from Preview and share', () => {
  const bc = strip(read('../app/(app)/deals/[id]/BCForm.tsx'))

  it('the two buttons are not there any more', () => {
    expect(bc).not.toContain('handleBcSelfAssign')
    expect(bc).not.toContain('sendToCreditTeam')
    expect(bc).not.toContain('bcSelfAssigned')
  })

  it('nothing is left behind that would not compile', () => {
    for (const dead of ['creditTeamMsg', 'creditTeamErr', 'sendingToCreditTeam', 'assignmentRefreshKey']) {
      expect(bc, `${dead} is still referenced`).not.toContain(dead)
    }
  })

  // The credit officer's own button is a different thing and stays - but it is
  // one word now. 22 Oct 2026: it sits inside the What now strip, where the
  // sentence it used to carry is the tooltip instead, because every stage has
  // the same four steps and the step above it already says who it goes to.
  it('but the credit officer\u2019s own hand-back stays', () => {
    expect(bc).toContain('markBCComplete')
    expect(bc).toContain("label: markingComplete ? 'Marking...' : 'Done'")
    expect(bc).toContain('Tells the broker the BC is ready for their review')
  })
})
