import { describe, it, expect } from 'vitest'
import { whatTheBoxSays } from './what-the-documents-box-says'
import { rowsWeAreWaitingOn } from './the-lanes-on-a-deal'
import { laneOfItem } from './which-lane'

const applicant = () => ({
  id: 'a1', firstName: 'Sarah', lastName: 'Chapman',
  addresses: [{ id: 'ad1', isCurrent: true, address: '12 Smith St', residentialStatus: 'Owner' }],
  employment: [{ id: 'e1', isCurrent: true, employmentType: 'PAYG', employerName: 'Aurecon' }],
  income: [],
})
const deal = (over: any = {}) => ({
  client_proceeded: true,
  bc_data: { template: 'oo_purchase' },
  fact_find_data: {
    applicants: [applicant()], properties: [],
    liabilities: [{ id: 'l1', liabilityType: 'HECS' }], assets: [], depositSource: '',
  },
  document_progress: {},
  assigned_credit_officer: 'co-1',
  ...over,
})
const receivedIn = (d: any, lane: string) => {
  const m: any = {}
  for (const r of rowsWeAreWaitingOn(d)) {
    if (laneOfItem(r) === lane) m[r.key] = { at: '2026-11-30T00:00:00Z', by: 'Kylie' }
  }
  return m
}

describe('what the documents box says', () => {
  it('four lanes, always, so the strip never changes shape', () => {
    expect(whatTheBoxSays(deal()).lanes.lanes).toHaveLength(4)
  })

  it('says nothing while a lane is still filling', () => {
    expect(whatTheBoxSays(deal()).line.kind).toBe('nothing')
  })

  it('says who was told, and when', () => {
    const d = deal({ document_progress: {
      received: receivedIn(deal(), 'credit_critical'),
      told: { credit_critical_in: { at: '2026-11-30T08:14:00Z', by: 'the portal' } },
    } })
    const l = whatTheBoxSays(d).line as any
    expect(l.kind).toBe('told')
    expect(l.what).toBe('credit_critical_in')
    expect(l.at).toBe('2026-11-30T08:14:00Z')
  })

  // A deal that has had both reads as where it actually is, not where it was.
  it('shows the later of the two when both have gone', () => {
    const d = deal({ document_progress: { told: {
      credit_critical_in: { at: '2026-11-30T08:14:00Z', by: 'the portal' },
      ready_for_compliance: { at: '2026-11-30T09:02:00Z', by: 'the portal' },
    } } })
    expect((whatTheBoxSays(d).line as any).what).toBe('ready_for_compliance')
  })

  // THE ONE THAT STOPS A DEAL DISAPPEARING. Every document in, nobody to tell,
  // and nothing on the screen would say so.
  it('says it is holding when no credit assessor is allocated', () => {
    const d = deal({
      assigned_credit_officer: null,
      document_progress: { received: receivedIn(deal(), 'credit_critical') },
    })
    const l = whatTheBoxSays(d).line as any
    expect(l.kind).toBe('held')
    expect(l.why).toContain('the moment one is')
  })

  it('does not call it held once the email has actually gone', () => {
    const d = deal({
      assigned_credit_officer: null,
      document_progress: {
        received: receivedIn(deal(), 'credit_critical'),
        told: { credit_critical_in: { at: '2026-11-30T08:14:00Z', by: 'the portal' } },
      },
    })
    expect(whatTheBoxSays(d).line.kind).toBe('told')
  })

  it('does not call it held on a deal nobody has asked anything of', () => {
    const d = deal({ assigned_credit_officer: null, fact_find_data: {
      applicants: [], properties: [], liabilities: [], assets: [], depositSource: '' } })
    expect(whatTheBoxSays(d).line.kind).toBe('nothing')
  })

  it('survives a deal with nothing on it at all', () => {
    expect(() => whatTheBoxSays(null)).not.toThrow()
    expect(whatTheBoxSays(null).lanes.lanes).toHaveLength(4)
  })
})
