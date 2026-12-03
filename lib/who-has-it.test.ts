// TWO WORDS, AND THE FACT FIND FINALLY AGREEING WITH ITSELF.
//
// 22 Oct 2026, both asked for by Fabio on the same morning.
import { describe, it, expect } from 'vitest'
import { whoHasIt, holderLabel } from './who-has-it'
import { currentStage, dealBeads, getWaitingOnLabel } from './deal-status'
import { derivedPhaseOf } from './deal-phase'

const deal = (x: any = {}) => ({ status: 'in_progress', fact_find_data: { applicants: [{ firstName: 'Nora' }] }, ...x })

describe('a deal the moment it is created', () => {
  // The new-deal form seeds fact_find_data with the applicants off the modal.
  const fresh = deal()

  it('opens on the Fact Find, not the BC', () => {
    expect(currentStage(fresh)).toBe('FactFind')
  })

  it('and the deal page now agrees with the board', () => {
    expect(derivedPhaseOf(fresh)).toBe('fact_find')
    expect(dealBeads(fresh).find(b => b.key === 'fact_find')!.done).toBe(false)
  })

  // 3 Dec 2026: a typed fact find no longer moves anything. The office uploads
  // one at creation and the extractor fills it in seconds, so content stopped
  // meaning a decision. Allocating it to credit is the decision.
  it('stays on the Fact Find however much of it gets filled in', () => {
    const typed = deal({ fact_find_data: { applicants: [{ firstName: 'Nora', dob: '1988-04-02' }] } })
    expect(currentStage(typed)).toBe('FactFind')
  })

  it('and moves on when it is handed to a credit officer', () => {
    const given = deal({ fact_find_data: { applicants: [{ firstName: 'Nora', dob: '1988-04-02' }] },
                         assigned_credit_officer: 'c-katie' })
    expect(currentStage(given)).toBe('BC')
  })
})

describe('who has it', () => {
  it('nobody has sent anything yet, so it is us', () => {
    expect(whoHasIt(deal())!.label).toBe('With us')
  })

  it('the BC has gone out and the client has not answered', () => {
    const sent = deal({ bc_completed_at: '2026-10-20', bc_sent_at: '2026-10-21' })
    expect(whoHasIt(sent)!.label).toBe('With client')
  })

  it('they said yes, so it is back with us for the LO', () => {
    const agreed = deal({ bc_completed_at: '2026-10-20', bc_sent_at: '2026-10-21', client_proceeded: true })
    expect(whoHasIt(agreed)!.label).toBe('With us')
  })

  it('the LO has gone out and they have not answered', () => {
    const loSent = deal({ bc_completed_at: '1', bc_sent_at: '1', client_proceeded: true,
                          lo_completed_at: '1', lo_sent_at: '1' })
    expect(whoHasIt(loSent)!.label).toBe('With client')
  })

  it('compliance is ours, even while we chase the client for documents', () => {
    // THE HONEST LIMIT OF THIS SHIP. Nothing is recorded yet about documents,
    // so compliance still reads as ours. The next ship records the change
    // itself and this becomes "With client" where it should be.
    const comp = deal({ bc_completed_at: '1', bc_sent_at: '1', client_proceeded: true,
                        lo_completed_at: '1', lo_sent_at: '1', lo_client_proceeded: true })
    expect(whoHasIt(comp)!.label).toBe('With us')
  })

  it('everything written and lodged - the bank has it', () => {
    const lodged = deal({ bc_completed_at: '1', bc_sent_at: '1', client_proceeded: true,
                          lo_completed_at: '1', lo_sent_at: '1', lo_client_proceeded: true,
                          compliance_completed_at: '1' })
    expect(whoHasIt(lodged)!.label).toBe('With lender')
  })

  it('a finished or dead deal has no chip at all', () => {
    // settled_at, not status 'completed'. 12 Nov 2026: nothing in the
    // codebase has ever written that status, so this test passed on a shape
    // production cannot produce while settled deals were being counted as
    // work waiting on a bank. See lib/dashboard-funnel.test.ts.
    expect(whoHasIt(deal({ settled_at: '2026-11-01T13:00:00+00:00' }))).toBeNull()
    expect(whoHasIt(deal({ status: 'lost' }))).toBeNull()
    expect(whoHasIt(null)).toBeNull()
  })
})

describe('the colours are the portal’s own', () => {
  it('blue for us, purple for the client - both already mean that', () => {
    expect(whoHasIt(deal())!.style).toContain('info')
    const sent = deal({ bc_completed_at: '1', bc_sent_at: '1' })
    expect(whoHasIt(sent)!.style).toContain('waiting')
  })

  it('and no amber anywhere', () => {
    for (const d of [deal(), deal({ bc_sent_at: '1', bc_completed_at: '1' })]) {
      expect(whoHasIt(d)!.style).not.toMatch(/amber|yellow|orange/)
    }
  })
})

describe('the sentence behind the two words is unchanged', () => {
  it('getWaitingOnLabel still says what is next', () => {
    const sent = deal({ bc_completed_at: '1', bc_sent_at: '1' })
    expect(getWaitingOnLabel(sent)!.text).toContain('Client to respond')
  })
})

// ---------------------------------------------------------------------------
// COMPLIANCE SENT IS THE CLIENT'S TURN.
//
// 18 Nov 2026. Catherine, on a deal that read two things at once: "The info can
// be confusing to tell exactly where it is. It is also affecting the time Mel is
// shown to have a deal as she can't do anything with it."
//
// The ladder ends at "compliance written", so a pack sitting with a client for
// signature fell off the end and was reported as being with the lender.
describe('a compliance pack out for signature', () => {
  const sent = {
    fact_find_data: { applicants: [{ dob: '1990-01-01' }] },
    bc_completed_at: '2026-10-01T00:00:00Z',
    bc_sent_at: '2026-10-02T00:00:00Z',
    client_proceeded: true,
    lo_completed_at: '2026-10-05T00:00:00Z',
    lo_sent_at: '2026-10-06T00:00:00Z',
    lo_client_proceeded: true,
    compliance_completed_at: '2026-10-09T00:00:00Z',
    compliance_sent_at: '2026-10-10T00:00:00Z',
  }

  it('is with the client, not the lender', () => {
    expect(whoHasIt(sent)?.holder).toBe('client')
  })

  it('and says what it is waiting for', () => {
    expect(holderLabel(whoHasIt(sent))).toBe('With client — signing')
  })

  it('but once it is lodged the lender has it', () => {
    expect(whoHasIt({ ...sent, lodged_at: '2026-10-14T00:00:00Z' })?.holder).toBe('lender')
  })

  it('and a settled deal is waiting on nobody', () => {
    expect(whoHasIt({ ...sent, settled_at: '2026-11-01T00:00:00Z' })).toBe(null)
  })
})
