import { describe, it, expect } from 'vitest'
import { changedSinceCompliance, tellThemItChanged, whatToSay } from './the-deal-changed-after-compliance'

const deal = (over: any = {}) => ({
  compliance_completed_at: '2026-11-20T01:00:00Z',
  last_touched_at: '2026-11-25T04:30:00Z',
  compliance_pack_user_name: 'Ellesse Cabuga',
  compliance_pack_user_id: 'u-1',
  ...over,
})

describe('has the deal changed since compliance was pushed', () => {
  it('yes, when it has been touched since', () => {
    const c = changedSinceCompliance(deal())
    expect(c.changed).toBe(true)
    expect((c as any).tellName).toBe('Ellesse Cabuga')
  })

  it('no, when compliance was never pushed', () => {
    const c = changedSinceCompliance(deal({ compliance_completed_at: null }))
    expect(c.changed).toBe(false)
    expect((c as any).why).toContain('not been pushed')
  })

  it('no, when nothing has been touched since', () => {
    expect(changedSinceCompliance(deal({ last_touched_at: '2026-11-19T00:00:00Z' })).changed)
      .toBe(false)
  })

  // MARKING COMPLIANCE COMPLETE IS ITSELF A CHANGE TO THE DEAL. Without a
  // minute of slack, every deal would claim it had changed the second it was
  // pushed - and a warning that is always on is a warning nobody reads.
  it('no, when the only change was the push itself', () => {
    expect(changedSinceCompliance(deal({
      compliance_completed_at: '2026-11-20T01:00:00Z',
      last_touched_at: '2026-11-20T01:00:03Z',
    })).changed).toBe(false)
  })

  it('yes, once it is properly later than that', () => {
    expect(changedSinceCompliance(deal({
      compliance_completed_at: '2026-11-20T01:00:00Z',
      last_touched_at: '2026-11-20T01:05:00Z',
    })).changed).toBe(true)
  })

  it('survives rubbish dates and no deal at all', () => {
    expect(changedSinceCompliance(null).changed).toBe(false)
    expect(changedSinceCompliance(deal({ last_touched_at: 'not a date' })).changed).toBe(false)
    expect(changedSinceCompliance(deal({ compliance_completed_at: '' })).changed).toBe(false)
  })
})

describe('what the screen says', () => {
  it('names whoever is holding the pack', () => {
    expect(tellThemItChanged(deal())).toContain('Tell Ellesse Cabuga')
  })

  // THE PACK MOVES BETWEEN PEOPLE. Telling whoever pushed it a fortnight ago
  // tells nobody useful.
  it('and says plainly when nobody is holding it', () => {
    expect(tellThemItChanged(deal({ compliance_pack_user_name: '' })))
      .toContain('nobody is holding the pack')
  })

  it('says nothing at all when there is nothing to say', () => {
    expect(tellThemItChanged(deal({ compliance_completed_at: null }))).toBe('')
  })
})

describe('what the email says', () => {
  const said = whatToSay(deal(), 'Kimberly Hennessy & Rhys Campbell 2026')

  it('names the deal in the subject', () => {
    expect(said.subject).toBe('Changed since handover — Kimberly Hennessy & Rhys Campbell 2026')
  })

  it('tells them to pull the handover again', () => {
    expect(said.lines.join(' ')).toContain('pull the handover documents again')
    expect(said.lines.join(' ')).toContain('out of date')
  })

  // THE PORTAL KNOWS A DEAL WAS TOUCHED, NOT WHAT WAS TYPED IN IT. An email
  // listing changes it cannot see would be worse than one that admits it.
  it('does not invent a list of what changed', () => {
    const all = said.lines.join(' ').toLowerCase()
    expect(all).not.toContain('loan amount')
    expect(all).not.toContain('increased')
  })

  // NOTHING IS REALLOCATED. The fear this email creates, if it does not say
  // otherwise, is "have I lost this deal".
  it('says the deal is still theirs', () => {
    expect(said.lines.join(' ')).toContain('still yours')
  })

  it('leaves the date out rather than printing a broken one', () => {
    const bad = whatToSay(deal({ last_touched_at: 'nonsense' }), 'A deal')
    expect(bad.lines.join(' ')).not.toContain('Invalid')
  })
})
