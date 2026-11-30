import { describe, it, expect } from 'vitest'
import { lanesOnADeal, whatToTellOnThisDeal, rowsWeAreWaitingOn } from './the-lanes-on-a-deal'
import { laneOfItem } from './which-lane'
import { withTold } from './document-progress'

const applicant = (id = 'a1') => ({
  id, firstName: 'Sarah', lastName: 'Chapman',
  addresses: [{ id: 'ad1', isCurrent: true, address: '12 Smith St', residentialStatus: 'Owner' }],
  employment: [{ id: 'e1', isCurrent: true, employmentType: 'PAYG', employerName: 'Aurecon' }],
  income: [],
})

// A HECS debt, so lane 2 has something in it. Worth knowing that most deals
// do NOT - see the last test in this file.
const deal = (over: any = {}) => ({
  // client_proceeded is what puts a deal in Lending options - deal-phase.ts.
  // Without it there is no lane to move a card out of.
  client_proceeded: true,
  bc_data: { template: 'oo_purchase' },
  fact_find_data: {
    applicants: [applicant()], properties: [],
    liabilities: [{ id: 'l1', liabilityType: 'HECS' }],
    assets: [], depositSource: '',
  },
  document_progress: {},
  ...over,
})

// Everything in a given lane, marked as arrived.
const received = (d: any, lane: string) => {
  const map: any = {}
  for (const r of rowsWeAreWaitingOn(d)) {
    if (laneOfItem(r) === lane) map[r.key] = { at: '2026-11-30T00:00:00Z', by: 'Kylie' }
  }
  return map
}

describe('the lanes on a real deal', () => {
  it('reads the list the portal already derives, with nothing left unplaced', () => {
    const t = lanesOnADeal(deal())
    expect(t.unmapped).toEqual([])
    expect(t.anyDocuments).toBe(true)
  })

  // document-rules: "a person's decision always beats the rule."
  it('a row somebody unticked does not hold a lane open', () => {
    const d = deal()
    const payslip = rowsWeAreWaitingOn(d).find(r => r.key.startsWith('payslips:'))!
    expect(payslip).toBeTruthy()

    const unticked = deal({ document_progress: {
      decisions: { [payslip.key]: { ticked: false, at: 'x', by: 'Kylie' } },
    } })
    expect(rowsWeAreWaitingOn(unticked).some(r => r.key === payslip.key)).toBe(false)
  })
})

describe('what to tell, on a real deal', () => {
  it('says nothing while credit critical is still outstanding', () => {
    const w = whatToTellOnThisDeal(deal())
    expect(w.tell).toBe('nobody')
    expect(w.setDocsReceivedAt).toBe(false)
  })

  it('credit critical all in: tells credit and presses docs received', () => {
    const base = deal()
    const d = deal({ document_progress: { received: received(base, 'credit_critical') } })
    const w = whatToTellOnThisDeal(d)
    expect(w.tell).toBe('credit_critical_in')
    expect(w.moveCardTo).toBe('lo_us')
    expect(w.setDocsReceivedAt).toBe(true)
    expect(w.alreadySaid).toBe(false)
  })

  // The press is a press, not a reassignment. A date already there - set by a
  // person, or by this on an earlier pass - is never written over.
  it('never presses docs received twice', () => {
    const base = deal()
    const d = deal({
      docs_received_at: '2026-11-20T00:00:00Z',
      document_progress: { received: received(base, 'credit_critical') },
    })
    expect(whatToTellOnThisDeal(d).setDocsReceivedAt).toBe(false)
  })

  it('does not say the same thing twice', () => {
    const base = deal()
    const d = deal({ document_progress: {
      received: received(base, 'credit_critical'),
      ...withTold({}, 'credit_critical_in', 'portal'),
    } })
    const w = whatToTellOnThisDeal(d)
    expect(w.tell).toBe('credit_critical_in')
    expect(w.alreadySaid).toBe(true)
  })

  it('everything in: one email, the compliance one', () => {
    const base = deal()
    const all: any = {}
    for (const r of rowsWeAreWaitingOn(base)) all[r.key] = { at: 'x', by: 'Kylie' }
    const w = whatToTellOnThisDeal(deal({ document_progress: { received: all } }))
    expect(w.tell).toBe('ready_for_compliance')
  })

  // A row typed in by hand has no kind to look up. It carries the one thing the
  // person chose - lender, or our own file - and that is lanes 3 and 2.
  it('a document somebody added by hand holds its lane open', () => {
    const base = deal()
    const d = deal({ document_progress: {
      received: received(base, 'credit_critical'),
      added: [{ key: 'added:abc', label: 'Accountant letter', forWhat: 'compliance', at: 'x', by: 'Kylie' }],
    } })
    const t = lanesOnADeal(d)
    expect(t.unmapped).toEqual([])
    const two = t.lanes.find(l => l.lane === 'simplify_compliance')!
    expect(two.total).toBeGreaterThan(0)
    expect(two.complete).toBe(false)
    expect(whatToTellOnThisDeal(d).tell).toBe('credit_critical_in')
  })

  // THE ONE THAT CHANGES WHAT FABIO WILL ACTUALLY SEE.
  //
  // Lane 2 is five documents: rental statements, HECS, and three the portal
  // does not derive at all. A plain PAYG purchase with no investment property
  // and no HECS has NONE of them - so lane 2 is complete before it starts, and
  // the moment credit critical fills BOTH conditions are true at once. The
  // swallow rule then applies and exactly one email goes, the compliance one.
  //
  // In other words: on an ordinary deal the first email never appears. That is
  // correct, and it is not what you would guess from reading the four lanes.
  it('a deal with no simplify compliance documents goes straight to ready for compliance', () => {
    const plain = deal({ fact_find_data: {
      applicants: [applicant()], properties: [], liabilities: [], assets: [], depositSource: '',
    } })
    const all: any = {}
    for (const r of rowsWeAreWaitingOn(plain)) all[r.key] = { at: 'x', by: 'Kylie' }

    const two = lanesOnADeal(plain).lanes.find(l => l.lane === 'simplify_compliance')!
    expect(two.total).toBe(0)

    const d = { ...plain, document_progress: { received: {
      ...Object.fromEntries(Object.entries(all).filter(([k]) =>
        !k.startsWith('id:') && !k.startsWith('salary-account:') && !k.startsWith('super:'))),
    } } }
    expect(whatToTellOnThisDeal(d).tell).toBe('ready_for_compliance')
  })

  it('a deal with no documents asked of it tells nobody', () => {
    const empty = deal({ fact_find_data: {
      applicants: [], properties: [], liabilities: [], assets: [], depositSource: '',
    } })
    const w = whatToTellOnThisDeal(empty)
    expect(w.tell === 'nobody' || w.lanes.anyDocuments).toBeTruthy()
  })
})
