import { describe, it, expect } from 'vitest'
import { theLaneEmail } from './the-lane-email'
import { theLanesOf } from './which-lane'

const items = [
  { key: 'payslips:a1' }, { key: 'noa:a1' }, { key: 'expenses-account' },
  { key: 'hecs:l5' },
  { key: 'id:a1' }, { key: 'contract-of-sale' },
  { key: 'super:a1' },
]
const creditIn = new Set(['payslips:a1', 'noa:a1', 'expenses-account'])
const lanes = (inSet: Set<string>) => theLanesOf(items, k => inSet.has(k))

describe('the first email, when credit critical fills', () => {
  const e = theLaneEmail({
    tell: 'credit_critical_in', clients: 'Sarah and Michael Chapman',
    lanes: lanes(creditIn), cardMoved: true,
    dealUrl: 'https://example.test/deals/1f3a',
  })

  it('says whose deal it is in the subject, so a full inbox is readable', () => {
    expect(e.subject).toBe('Documents in — Sarah and Michael Chapman — credit can start')
  })

  it('says the card moved itself', () => {
    expect(e.html).toContain('Awaiting docs to With credit')
  })

  // NEVER A COUNT BESIDE A FINISHED LANE. Fabio read "0 of 2" on the Simplify
  // compliance row of the first mockup and took it for credit critical, which
  // the same email had just called complete. Two headings now, and the only
  // numbers in the email are under "Still outstanding".
  it('separates what is done from what is still outstanding', () => {
    expect(e.html).toContain('Complete')
    expect(e.html).toContain('Still outstanding')
    expect(e.html).toContain('Credit critical')
    expect(e.html).toContain('all in')
  })

  it('counts what is left, not what has arrived, so no number sits by a full lane', () => {
    expect(e.html).toContain('1 still to come')
    expect(e.html).not.toContain('0 of')
  })

  // A lane with nothing on this deal reads as a fault if it is printed as
  // "0 of 0". There is nothing to wait for, so there is nothing to say.
  it('leaves out a lane that has nothing on this deal', () => {
    const only = theLanesOf([{ key: 'payslips:a1' }], () => true)
    const h = theLaneEmail({ tell: 'credit_critical_in', clients: 'X', lanes: only, cardMoved: true }).html
    expect(h).not.toContain('SFG compliance')
  })
})

describe('the second email, when the file is ready for compliance', () => {
  const allButLast = new Set([...creditIn, 'hecs:l5'])
  const e = theLaneEmail({
    tell: 'ready_for_compliance', clients: 'Sarah and Michael Chapman',
    lanes: lanes(allButLast), cardMoved: false,
  })

  it('leads with what is now possible, not with a document count', () => {
    expect(e.subject).toBe('Ready for compliance — Sarah and Michael Chapman')
    expect(e.html).toContain('can go to compliance')
  })

  // Without this line it reads as though the board has already caught up, and
  // the deal sits in With credit while everybody assumes somebody moved it.
  it('says plainly that the card has NOT moved, and why', () => {
    expect(e.html).toContain('The card has not moved')
    expect(e.html).toContain('chosen a bank')
  })
})

describe('things that would embarrass us', () => {
  it('escapes a client name rather than printing it as markup', () => {
    const e = theLaneEmail({
      tell: 'credit_critical_in', clients: 'Sarah <script>alert(1)</script> Chapman',
      lanes: lanes(creditIn), cardMoved: false,
    })
    expect(e.html).not.toContain('<script>')
    expect(e.html).toContain('&lt;script&gt;')
  })

  it('carries the licence, because every email we send does', () => {
    const e = theLaneEmail({ tell: 'credit_critical_in', clients: 'X', lanes: lanes(creditIn), cardMoved: false })
    expect(e.html).toContain('387025')
  })

  it('works with no link at all', () => {
    const e = theLaneEmail({ tell: 'credit_critical_in', clients: 'X', lanes: lanes(creditIn), cardMoved: false })
    expect(e.html).not.toContain('Open the deal')
  })
})
