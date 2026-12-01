import { describe, it, expect } from 'vitest'
import { buildConditionalApprovalEmail, USUAL_VALUATION, USUAL_TELL_US } from './conditional-approval-email'

const base = (over: any = {}) => ({
  clientNames: 'Sarah and Michael',
  lenderName: 'ANZ',
  property: '14 Example Street, Sunbury',
  letterAttached: true,
  conditions: [USUAL_VALUATION],
  clientNeeds: ['An updated payslip', USUAL_TELL_US],
  financeDate: '12 December 2026',
  expiry: '26 February 2027',
  senderName: 'Fabio de Castro',
  senderEmail: 'fabio@simplifyfinance.com.au',
  senderPhone: '',
  senderWeb: '',
  ...over,
})

describe('the conditional approval email', () => {
  it('names the property in the subject, because a client may have two running', () => {
    expect(buildConditionalApprovalEmail(base()).subject)
      .toBe('Conditional approval — 14 Example Street, Sunbury')
  })

  it('names the lender instead when no property is recorded', () => {
    expect(buildConditionalApprovalEmail(base({ property: '' })).subject)
      .toBe('Conditional approval — ANZ')
  })

  it('explains what conditional means, in the lender’s name', () => {
    const h = buildConditionalApprovalEmail(base()).html
    expect(h).toContain('What conditional means')
    expect(h).toContain('ANZ is happy with your application')
  })

  // TWO LISTS, NOT ONE. The lender's conditions are ours to chase; the
  // documents are theirs. One list reads as nine jobs for the client,
  // including arranging a valuation.
  it('keeps what we are doing apart from what they have to do', () => {
    const h = buildConditionalApprovalEmail(base()).html
    expect(h).toContain('Conditions we are working through')
    expect(h).toContain('What we need from you')
    expect(h.indexOf('Conditions we are working through'))
      .toBeLessThan(h.indexOf('What we need from you'))
  })
})

describe('what can be switched off', () => {
  // AN EMAIL MUST NEVER CLAIM AN ATTACHMENT THAT IS NOT ON IT. That is a client
  // ringing up to ask where the letter is.
  it('does not say the approval is attached when it is not', () => {
    const h = buildConditionalApprovalEmail(base({ letterAttached: false })).html
    expect(h).not.toContain('The approval is attached')
    expect(h).toContain('as soon as we have it')
  })

  it('and does say so when it is', () => {
    expect(buildConditionalApprovalEmail(base()).html).toContain('The approval is attached')
  })

  // A REFINANCE HAS NO FINANCE DATE. A heading with nothing under it, or a
  // sentence ending in a blank, is worse than the section not being there.
  it('leaves the finance date out entirely when there is none', () => {
    const h = buildConditionalApprovalEmail(base({ financeDate: '' })).html
    expect(h).not.toContain('finance date')
  })

  it('leaves the expiry out entirely when there is none', () => {
    const h = buildConditionalApprovalEmail(base({ expiry: '' })).html
    expect(h).not.toContain('expires on')
  })

  it('drops a whole list rather than printing a bare heading', () => {
    const h = buildConditionalApprovalEmail(base({ conditions: [], clientNeeds: [] })).html
    expect(h).not.toContain('Conditions we are working through')
    expect(h).not.toContain('What we need from you')
    // And it is still a sendable email.
    expect(h).toContain('What conditional means')
    expect(h).toContain('Please let us know if you have any questions')
  })
})

describe('the conditions are the lender’s own words', () => {
  // Fabio, 1 Dec 2026: "make sure we can change wording on conditions". A fixed
  // menu is wrong on the third deal - every lender words these differently.
  it('prints exactly what was typed', () => {
    const odd = 'Evidence the AMEX has been closed, from AMEX, dated after 1 November'
    expect(buildConditionalApprovalEmail(base({ conditions: [odd] })).html).toContain(odd)
  })

  it('takes as many as there are', () => {
    const many = ['One', 'Two', 'Three', 'Four', 'Five']
    const h = buildConditionalApprovalEmail(base({ conditions: many })).html
    for (const c of many) expect(h).toContain(c)
  })

  it('ignores blank lines somebody left behind', () => {
    const h = buildConditionalApprovalEmail(base({ conditions: ['Real one', '', '   ', null] })).html
    expect(h).toContain('Real one')
    expect(h).toContain('Conditions we are working through')
  })

  it('survives being handed nothing at all', () => {
    expect(() => buildConditionalApprovalEmail({} as any)).not.toThrow()
    expect(buildConditionalApprovalEmail({} as any).subject)
      .toBe('Conditional approval — the lender')
  })
})

describe('the plain text version says the same things', () => {
  it('carries both lists and both dates', () => {
    const t = buildConditionalApprovalEmail(base()).plainText
    expect(t).toContain('CONDITIONS WE ARE WORKING THROUGH')
    expect(t).toContain('WHAT WE NEED FROM YOU')
    expect(t).toContain('12 December 2026')
    expect(t).toContain('26 February 2027')
  })
})
