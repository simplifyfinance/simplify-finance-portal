import { describe, it, expect } from 'vitest'
import { whoHears } from './who-hears-about-a-lane'

describe('who hears about a full lane', () => {
  it('the assessor, with the broker copied', () => {
    const w = whoHears({ assessorEmail: 'kylie@x.com', brokerEmail: 'alan@x.com' })
    expect(w).toEqual({ send: true, to: 'kylie@x.com', cc: 'alan@x.com' })
  })

  it('sends with no broker on the deal at all', () => {
    expect(whoHears({ assessorEmail: 'kylie@x.com' })).toEqual({ send: true, to: 'kylie@x.com', cc: null })
  })

  it('does not copy somebody on their own email', () => {
    const w = whoHears({ assessorEmail: 'Kylie@X.com', brokerEmail: 'kylie@x.com' })
    expect(w).toEqual({ send: true, to: 'Kylie@X.com', cc: null })
  })

  // NOT AN ERROR. Nothing presses this, so nobody would read a refusal.
  it('holds when no assessor is allocated, and says it will send itself', () => {
    const w = whoHears({ brokerEmail: 'alan@x.com' })
    expect(w.send).toBe(false)
    expect((w as any).why).toContain('the moment one is')
  })

  it('holds, and names the person, when the assessor has no email on file', () => {
    const w = whoHears({ assessorName: 'Chris Tran', brokerEmail: 'alan@x.com' })
    expect(w.send).toBe(false)
    expect((w as any).why).toContain('Chris Tran')
    expect((w as any).why).toContain('no email address')
  })

  // The broker alone would be a message about work nobody is holding.
  it('never falls back to the broker on their own', () => {
    const w = whoHears({ brokerEmail: 'alan@x.com' })
    expect(w.send).toBe(false)
  })

  it('treats whitespace as absent', () => {
    expect(whoHears({ assessorEmail: '   ' }).send).toBe(false)
  })
})
