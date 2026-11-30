import { describe, it, expect } from 'vitest'
import { kindOf, laneOf, theLanes, laneIsComplete, whatToTell, LANES } from './which-lane'

const IN = (...keys: string[]) => (k: string) => keys.includes(k)
const ALL = () => true
const NONE = () => false

describe('which lane a key is in', () => {
  it('reads the kind before the colon, so two applicants are one kind', () => {
    expect(kindOf('payslips:abc-123')).toBe('payslips')
    expect(kindOf('payslips:def-456')).toBe('payslips')
    expect(kindOf('expenses-account')).toBe('expenses-account')
  })

  it('places the four lanes', () => {
    expect(laneOf('payslips:a')).toBe('credit_critical')
    expect(laneOf('hecs:a')).toBe('simplify_compliance')
    expect(laneOf('id:a')).toBe('lodgement')
    expect(laneOf('super:a')).toBe('sfg_compliance')
  })

  it('the four Fabio decided on 30 Nov, that the index never had a row for', () => {
    expect(laneOf('rent-free:h1')).toBe('lodgement')
    expect(laneOf('expenses-account')).toBe('credit_critical')
    expect(laneOf('discharge')).toBe('sfg_compliance')
    expect(laneOf('insurance')).toBe('sfg_compliance')
  })

  // The one that matters. A document nobody has placed must be visible, not
  // swallowed by whichever lane happens to be first.
  it('refuses to guess, and says null', () => {
    expect(laneOf('something-nobody-mapped:a')).toBe(null)
    expect(laneOf('')).toBe(null)
  })

  it('every lane in LANES is reachable from some kind', () => {
    const reached = new Set(
      ['payslips:a', 'hecs:a', 'id:a', 'super:a'].map(laneOf)
    )
    for (const l of LANES) expect(reached.has(l.key)).toBe(true)
  })
})

describe('where the lanes stand', () => {
  const keys = ['payslips:a', 'noa:a', 'hecs:a', 'id:a', 'super:a']

  it('counts what is in against what was asked', () => {
    const t = theLanes(keys, IN('payslips:a', 'hecs:a'))
    const one = t.lanes.find(l => l.lane === 'credit_critical')!
    expect(one.total).toBe(2)
    expect(one.inHand).toBe(1)
    expect(one.complete).toBe(false)
    expect(laneIsComplete(t, 'simplify_compliance')).toBe(true)
  })

  it('a lane with nothing on this deal is complete, because there is nothing to wait for', () => {
    const t = theLanes(['payslips:a'], ALL)
    expect(laneIsComplete(t, 'sfg_compliance')).toBe(true)
  })

  it('reports anything it could not place instead of counting it', () => {
    const t = theLanes(['payslips:a', 'mystery:a'], ALL)
    expect(t.unmapped).toEqual(['mystery:a'])
    expect(t.lanes.reduce((n, l) => n + l.total, 0)).toBe(1)
  })

  it('an unplaced document does not make the deal look like it has documents', () => {
    expect(theLanes(['mystery:a'], ALL).anyDocuments).toBe(false)
  })

  it('survives rubbish', () => {
    expect(theLanes([] as any, ALL).anyDocuments).toBe(false)
    expect(theLanes(null as any, ALL).anyDocuments).toBe(false)
    expect(theLanes(['', 'payslips:a'], ALL).lanes[0].total).toBe(1)
  })
})

describe('who gets told, and whether the card moves', () => {
  const keys = ['payslips:a', 'noa:a', 'hecs:a', 'id:a']

  // THE BUG THIS EXISTS TO STOP. Every lane is trivially complete on an empty
  // list, so a brand new deal would email credit the second it was created.
  it('a deal with nothing asked of it tells nobody', () => {
    expect(whatToTell({ keys: [], isIn: ALL, boardLane: 'lo_docs' }).tell).toBe('nobody')
  })

  it('a deal of nothing but unplaced documents also tells nobody', () => {
    expect(whatToTell({ keys: ['mystery:a'], isIn: ALL, boardLane: 'lo_docs' }).tell).toBe('nobody')
  })

  it('says nothing while credit critical is still short', () => {
    const w = whatToTell({ keys, isIn: IN('payslips:a', 'hecs:a', 'id:a'), boardLane: 'lo_docs' })
    expect(w.tell).toBe('nobody')
    expect(w.moveCardTo).toBe(null)
  })

  it('credit critical all in: tells credit, and moves the card to with credit', () => {
    const w = whatToTell({ keys, isIn: IN('payslips:a', 'noa:a'), boardLane: 'lo_docs' })
    expect(w.tell).toBe('credit_critical_in')
    expect(w.moveCardTo).toBe('lo_us')
  })

  it('one and two both in: one email, and it is the compliance one', () => {
    const w = whatToTell({ keys, isIn: ALL, boardLane: 'lo_docs' })
    expect(w.tell).toBe('ready_for_compliance')
  })

  // Lane 2 complete on its own is not an event. Nothing happens until credit
  // critical lands, and then only one email goes.
  it('simplify compliance alone is not an event', () => {
    const w = whatToTell({ keys, isIn: IN('hecs:a'), boardLane: 'lo_docs' })
    expect(w.tell).toBe('nobody')
  })

  it('the second email never moves a card, and nor does it move it twice', () => {
    const w = whatToTell({ keys, isIn: ALL, boardLane: 'lo_us' })
    expect(w.tell).toBe('ready_for_compliance')
    expect(w.moveCardTo).toBe(null)
  })

  // Somebody dragged it on. The email still goes; the card stays where the
  // person put it.
  it('does not drag a card back from with client', () => {
    const w = whatToTell({ keys, isIn: IN('payslips:a', 'noa:a'), boardLane: 'lo_client' })
    expect(w.tell).toBe('credit_critical_in')
    expect(w.moveCardTo).toBe(null)
  })

  it('does not move a card that is not in lending options at all', () => {
    for (const lane of ['bc_us', 'comp_us', null, undefined, '']) {
      const w = whatToTell({ keys, isIn: IN('payslips:a', 'noa:a'), boardLane: lane as any })
      expect(w.moveCardTo).toBe(null)
    }
  })

  it('a deal with no credit critical documents at all still waits for lodgement docs to exist', () => {
    // Only lodgement asked for. Lane 1 is vacuously complete, so the file is
    // ready for compliance the moment anything is asked - which is correct.
    const w = whatToTell({ keys: ['id:a'], isIn: ALL, boardLane: 'lo_docs' })
    expect(w.tell).toBe('ready_for_compliance')
  })
})

// THE GUARD THAT MATTERS MOST.
//
// document-rules.ts works the list out fresh from the fact find, so a document
// kind can be added there by someone who has never read this file. If that
// happens the new document silently belongs to no lane, is in no email, and is
// never chased - and nothing anywhere would say so.
//
// So: run the real list over deals shaped to reach as many branches as
// possible, and insist every single key it produces has a lane.
import { documentsFor } from './document-rules'

const applicant = (id: string, over: any = {}) => ({
  id, firstName: 'Sarah', lastName: 'Chapman',
  addresses: [{ id: 'ad' + id, isCurrent: true, address: '12 Smith St', residentialStatus: 'Owner' }],
  employment: [{ id: 'e' + id, isCurrent: true, employmentType: 'PAYG', employerName: 'Aurecon' }],
  income: [],
  ...over,
})

const shapes: any[] = [
  // PAYG purchase with a gift, a rental property and every kind of debt.
  {
    bc_data: { template: 'oo_purchase' },
    fact_find_data: {
      depositSource: 'Gift',
      applicants: [
        applicant('a1'),
        applicant('a2', {
          addresses: [{ id: 'ad2', isCurrent: true, address: '9 Rose St', residentialStatus: 'Renting' }],
          employment: [{ id: 'e2', isCurrent: true, employmentType: 'Self-employed', selfEmployedStructure: 'Company' }],
        }),
        applicant('a3', {
          addresses: [{ id: 'ad3', isCurrent: true, address: '1 Home St', residentialStatus: 'Living with parents' }],
          employment: [{ id: 'e3', isCurrent: true, employmentType: 'Self-employed', selfEmployedStructure: 'Sole trader' }],
        }),
      ],
      properties: [
        { id: 'p1', ownershipType: 'Investment', address: '4 Park Rd' },
        { id: 'p2', ownershipType: 'Owner occupied', address: '12 Smith St' },
      ],
      liabilities: [
        { id: 'l1', liabilityType: 'Credit card', lenderName: 'AMEX' },
        { id: 'l2', liabilityType: 'Buy now pay later', lenderName: 'Afterpay' },
        { id: 'l3', liabilityType: 'Car loan', lenderName: 'Angle' },
        { id: 'l4', liabilityType: 'Personal loan', lenderName: 'AMP' },
        { id: 'l5', liabilityType: 'HECS' },
        { id: 'l6', liabilityType: 'Home loan', lenderName: 'St George' },
      ],
      assets: [],
    },
  },
  // Refinance.
  { bc_data: { template: 'refinance_only' }, fact_find_data: { applicants: [applicant('b1')], properties: [{ id: 'p9', address: '2 King St' }], liabilities: [{ id: 'l9', liabilityType: 'Home loan', lenderName: 'CBA' }], assets: [], depositSource: '' } },
  // Buy and sell.
  { bc_data: { template: 'buy_sell' }, fact_find_data: { applicants: [applicant('c1')], properties: [], liabilities: [], assets: [], depositSource: 'Savings' } },
  // Nothing at all.
  { bc_data: { template: 'oo_purchase' }, fact_find_data: { applicants: [], properties: [], liabilities: [], assets: [], depositSource: '' } },
]

describe('every document the portal asks for has a lane', () => {
  for (const [i, d] of shapes.entries()) {
    it(`deal shape ${i + 1} leaves nothing unplaced`, () => {
      const list = documentsFor(d).items.map((x: any) => x.key)
      const t = theLanes(list, NONE)
      expect(t.unmapped).toEqual([])
    })
  }

  it('and between them those deals reach all four lanes', () => {
    const all = shapes.flatMap(d => documentsFor(d).items.map((x: any) => x.key))
    const t = theLanes(all, NONE)
    for (const l of t.lanes) expect(l.total).toBeGreaterThan(0)
  })
})
