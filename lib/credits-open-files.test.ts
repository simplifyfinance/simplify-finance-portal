// WHAT IS STILL CREDIT'S.
//
// 3 Dec 2026. Mel's list carried Leeanne Jordan, lodged and waiting to settle.
// Catherine: "the clients who have been lodged are still populating in the
// girls list... can the BOT recognise once something goes formal that it
// doesn't show for them?"
//
// Fabio set the line: "Rules stay in the list until they go formal, just in
// case they need to address any MIRs. Anything past formal can go. Credit has
// nothing to do with that file anymore."
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { stillCredits, creditsOpenFiles, waitingOnTheBank } from './credits-open-files'

const deal = (over: any = {}) => ({
  id: 'd1',
  deal_name: 'Leeanne & Shane Jordan - OO Refinance',
  assigned_credit_officer: 'mel',
  ...over,
})

describe('where the line is', () => {
  it('keeps a lodged file, because the MIRs are hers to answer', () => {
    expect(stillCredits(deal({ lodged_at: '2026-11-28T00:00:00Z' }))).toBe(true)
  })

  it('drops it the moment it is formally approved', () => {
    expect(stillCredits(deal({
      lodged_at: '2026-11-28T00:00:00Z',
      formal_approval_at: '2026-12-02T00:00:00Z',
    }))).toBe(false)
  })

  it('keeps everything before lodgement, which was never in question', () => {
    expect(stillCredits(deal())).toBe(true)
    expect(stillCredits(deal({ preapproval_at: '2026-11-20T00:00:00Z' }))).toBe(true)
  })

  it('still drops settled and lost, as it always did', () => {
    expect(stillCredits(deal({ settled_at: '2026-12-01T00:00:00Z' }))).toBe(false)
    expect(stillCredits(deal({ status: 'lost' }))).toBe(false)
  })

  it('says no to nothing at all rather than falling over', () => {
    expect(stillCredits(null)).toBe(false)
    expect(stillCredits(undefined)).toBe(false)
  })

  it('treats an empty date as no date', () => {
    // A blank string in a timestamp column is not a formal approval.
    expect(stillCredits(deal({ formal_approval_at: '' }))).toBe(true)
    expect(stillCredits(deal({ formal_approval_at: '   ' }))).toBe(true)
  })
})

describe('one officer’s open files', () => {
  const book = [
    deal({ id: 'a', lodged_at: '2026-11-28T00:00:00Z' }),
    deal({ id: 'b', formal_approval_at: '2026-12-02T00:00:00Z' }),
    deal({ id: 'c', assigned_credit_officer: 'katie' }),
    deal({ id: 'd', settled_at: '2026-12-01T00:00:00Z' }),
    deal({ id: 'e' }),
  ]

  it('is hers, and still hers to do', () => {
    expect(creditsOpenFiles(book, 'mel').map(d => d.id)).toEqual(['a', 'e'])
  })

  it('is empty for nobody', () => {
    expect(creditsOpenFiles(book, '')).toEqual([])
    expect(creditsOpenFiles(book, null)).toEqual([])
  })
})

describe('the three screens ask the one question', () => {
  // The whole point of the file. Her list, her count and her own Today page
  // were three filters that had to agree and were free not to.
  const code = (p: string) => readFileSync(p, 'utf8')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '')

  it('the band, the count and her own screen all call it', () => {
    const dash = code('app/(app)/dashboard/page.tsx')
    const today = code('components/TodayPlan.tsx')
    expect(dash).toContain('stillCredits')
    expect(today).toContain('stillCredits')
    // The old wording, written out by hand in two places.
    expect(dash).not.toContain("!d.settled_at && d.status !== 'lost'")
  })
})


// ---------------------------------------------------------------------------
// LODGED, WAITING ON THE BANK - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// The box on her Today headed "Yours, with the lender" drew nineteen deals at
// 63, 49 and 48 days. Fabio, looking at it:
//
//   "I don't understand why are we putting deals for 63 days, 48 days. Why are
//    these deals there? It shouldn't be there. So anything that is formal
//    disappears... So that box is really for the MIRs. So deals that have been
//    lodged, okay, and then they're waiting to be approved. That's the only
//    thing that shows in that box for Katie, for Mel, and for Dinisha."
describe('lodged, waiting on the bank', () => {
  it('a lodged deal with no formal approval is in the window', () => {
    expect(waitingOnTheBank({ lodged_at: '2026-11-01' })).toBe(true)
  })

  // FORMAL IS THE LINE, and it is the same line her own list uses. The box was
  // filtered on "not settled and not lost", so a deal that went formal three
  // weeks ago sat in it at 63 days while her list had already let it go - two
  // parts of one screen disagreeing about whose deal it is.
  it('and the moment it goes formal it is gone', () => {
    expect(waitingOnTheBank({
      lodged_at: '2026-11-01', formal_approval_at: '2026-11-20',
    })).toBe(false)
  })

  // NOT LODGED IS NOT IN THE BOX EITHER. A deal still being written is on her
  // list, where there is something to do; it is not waiting on a bank.
  it('a deal that has not been lodged is not waiting on a bank', () => {
    expect(waitingOnTheBank({ id: '1' })).toBe(false)
    expect(waitingOnTheBank({ bc_completed_at: '2026-11-01' })).toBe(false)
  })

  it('nor is anything settled or lost', () => {
    expect(waitingOnTheBank({ lodged_at: '2026-11-01', settled_at: '2026-12-01' })).toBe(false)
    expect(waitingOnTheBank({ lodged_at: '2026-11-01', status: 'lost' })).toBe(false)
  })

  it('and nothing at all is nothing', () => {
    expect(waitingOnTheBank(null)).toBe(false)
    expect(waitingOnTheBank(undefined)).toBe(false)
  })

  // PRE-APPROVED IS PAST IT TOO - 4 Dec 2026.
  //
  // David Boyton FHB OO Preapp sat in this box at 64 days. A pre-approval
  // never gets a formal approval date, so the formal rule above let it through
  // and it would have stayed until it settled or somebody marked it lost.
  //
  // Fabio: "if a file is pre-ppaorved don show there I dotn want 64 days just
  // lodged deals that are NOT FORMAL got it?"
  it('a pre-approved deal is gone from the box', () => {
    expect(waitingOnTheBank({
      lodged_at: '2026-10-01', preapproval_at: '2026-10-20',
    })).toBe(false)
  })

  // AND IT DOES NOT COME BACK. Asked whether a pre-approval that later lodges
  // for real should return: "it goes formal and we dont need credit so dotn
  // worry the minute it enters pre-approved remove." Past pre-approval the
  // only step left is formal, and formal is already off her list.
  it('and does not return when it lodges again', () => {
    expect(waitingOnTheBank({
      lodged_at: '2026-12-01', preapproval_at: '2026-10-20',
    })).toBe(false)
  })

  // THE BOX IS ONE WINDOW: lodged, and nothing has come back yet.
  it('leaving only the window between lodgement and an answer', () => {
    const inside = { lodged_at: '2026-11-20' }
    expect(waitingOnTheBank(inside)).toBe(true)
    for (const past of [
      { ...inside, preapproval_at: '2026-11-25' },
      { ...inside, formal_approval_at: '2026-11-25' },
      { ...inside, settled_at: '2026-12-01' },
      { ...inside, status: 'lost' },
    ]) expect(waitingOnTheBank(past)).toBe(false)
  })

  // IT IS stillCredits() PLUS ONE WORD, and it must stay that way: a second
  // idea of "formal" in this file is exactly the drift the file exists to stop.
  it('is her own list, narrowed - never a second idea of formal', () => {
    const formal = { lodged_at: '2026-11-01', formal_approval_at: '2026-11-20' }
    expect(stillCredits(formal)).toBe(false)
    expect(waitingOnTheBank(formal)).toBe(false)
    const working = { bc_completed_at: '2026-11-01' }
    expect(stillCredits(working)).toBe(true)
    expect(waitingOnTheBank(working)).toBe(false)
  })
})
