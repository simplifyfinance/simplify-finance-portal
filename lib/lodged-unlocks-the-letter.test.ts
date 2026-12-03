// LODGED IS WHAT UNLOCKS BOTH LETTERS, AND NEITHER ONE MOVES THE CARD.
//
// 3 Dec 2026. Catherine moved a deal to pre-approved trying to unlock the
// conditional approval template, and asked what the trigger was. It was an
// accepted offer, which tied it to a purchase.
//
// Fabio: "An accepted offer shouldn't unlock conditional approval. The minute I
// move a deal box to lodged, a conditional approval template will be available,
// regardless of what the deal type is."
//
// AND THE TWO ARE NOT A SEQUENCE. "There's no such thing as conditionally
// approved and pre-approved." His words to Catherine, which are the rule:
//
//   - Once a deal is lodged the conditional template unlocks.
//   - A deal is either conditionally approved OR pre-approved, never both.
//     Sending a conditional approval does not move the card; it stays lodged.
//     A pre-approval is issued and THEN somebody moves the card.
//
// Which is why the pre-approval template unlocks at lodgement too: the email
// goes first and the card moves after, so waiting for the card to have moved
// was asking for the second half before the first.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { menuFor } from './milestone-emails'

const stateOf = (deal: any, id: string) =>
  menuFor(deal).find(m => m.id === id)

const deal = (over: any = {}) => ({
  id: 'd1',
  deal_name: 'Nicholas Hudson',
  transaction_type: 'purchase',
  ...over,
})

describe('the conditional approval', () => {
  it('is not offered before the deal is lodged', () => {
    const m = stateOf(deal(), 'conditional_approval')
    expect(m?.state).toBe('not_yet')
    expect(m?.note).toBe('not lodged yet')
  })

  it('unlocks the moment it is lodged', () => {
    const m = stateOf(deal({ lodged_at: '2026-12-01T00:00:00Z' }), 'conditional_approval')
    expect(m?.state).toBe('ready')
  })

  it('does not care what kind of deal it is', () => {
    // Fabio: "regardless of what the deal type is... my team should know that
    // if it's a sale, if it's a purchase, they just get a pre-approval."
    // The portal offers it; the person on the deal picks.
    for (const kind of ['purchase', 'refinance', 'construction', '', null]) {
      const m = stateOf(deal({ lodged_at: '2026-12-01T00:00:00Z', transaction_type: kind }),
                        'conditional_approval')
      expect(m?.state).toBe('ready')
    }
  })

  it('is NOT unlocked by an accepted offer on its own', () => {
    // The old trigger. A deal with an accepted offer and nothing lodged is a
    // purchase that has not reached a lender yet.
    const m = stateOf(deal({ offer_accepted_at: '2026-11-28T00:00:00Z' }), 'conditional_approval')
    expect(m?.state).toBe('not_yet')
  })

  it('is NOT unlocked by moving the card to pre-approved', () => {
    // Which is exactly what Catherine tried.
    const m = stateOf(deal({ preapproval_at: '2026-12-02T00:00:00Z' }), 'conditional_approval')
    expect(m?.state).toBe('not_yet')
  })

  it('goes away once the deal is formally approved', () => {
    const m = stateOf(deal({ lodged_at: '2026-12-01T00:00:00Z',
                             formal_approval_at: '2026-12-03T00:00:00Z' }), 'conditional_approval')
    expect(m?.state).toBe('not_yet')
    expect(m?.note).toBe('already formally approved')
  })
})

describe('the pre-approval', () => {
  it('also unlocks at lodgement, because the email goes before the card moves', () => {
    const m = stateOf(deal({ lodged_at: '2026-12-01T00:00:00Z' }), 'preapproval')
    expect(m?.state).toBe('ready')
  })

  it('is not offered on a deal that has not been lodged', () => {
    const m = stateOf(deal(), 'preapproval')
    expect(m?.state).toBe('not_yet')
    expect(m?.note).toBe('not lodged yet')
  })

  it('still reads as pre-approved once somebody has moved the card', () => {
    const m = stateOf(deal({ lodged_at: '2026-12-01T00:00:00Z',
                             preapproval_at: '2026-12-02T00:00:00Z' }), 'preapproval')
    expect(m?.state).toBe('ready')
    expect(m?.note).toContain('pre-approved')
  })

  it('is offered on an old deal marked pre-approved with no lodgement date', () => {
    // Deals from before lodgement was recorded must not lose the template.
    const m = stateOf(deal({ preapproval_at: '2026-06-02T00:00:00Z' }), 'preapproval')
    expect(m?.state).toBe('ready')
  })
})

describe('sending one does not decide anything', () => {
  // "If you send a conditional approval email it won't move deal card, it will
  // sit under lodged." Nothing in the send path writes a stage or a date, and
  // this is here so nobody adds one on a Friday.
  it('the send path never stamps a pre-approval or a formal approval', () => {
    const send = readFileSync('lib/milestone-send.ts', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ \t]*\/\/.*$/gm, '')
    // Reading a date to work out what to say is fine - the pre-approval email
    // quotes one. WRITING one would be the portal deciding a lender's answer
    // off the back of an email, which is the thing that must never happen.
    expect(send).not.toMatch(/preapproval_at\s*:/)
    expect(send).not.toMatch(/formal_approval_at\s*:/)
    expect(send).not.toMatch(/lodged_at\s*:/)
    expect(send).not.toMatch(/\.update\(\s*\{[^}]*approval_at/)
  })
})
