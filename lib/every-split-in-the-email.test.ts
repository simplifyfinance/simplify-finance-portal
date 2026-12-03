// EVERY SPLIT, NOT THE FIRST ONE.
//
// 3 Dec 2026. Mark sent Ashleigh & Tamara Austin a formal approval. Two splits,
// two rates, two repayment types. The email said $500,000 at 6.54% principal
// and interest, $3,174 a month - the first split's rate and type spread across
// the whole loan. The true figure is $3,012.
//
// Fabio: "make sure this never happens again, because most of the time we have
// multiple splits... what would happen if I do a complex refinance formal
// approval that has 3 properties with 5 splits?"
//
// So the deal shapes in here are one split, his two split deal, and five splits
// across three properties.
import { describe, it, expect } from 'vitest'
import { splitLines, loanBlock, monthlyForSplit, splitWords } from './every-split-in-the-email'

const deal = (splits: any[], props: any[] = []) => ({
  id: 'd1',
  bc_data: { splits, ffProperties: props },
})

const KINGSCLEAR = { id: 'p1', address: '57 Kingsclear Rd, Alexandria NSW 2015' }
const SANDRA     = { id: 'p2', address: '9 Sandra St, Kingston QLD 4114' }
const TUCKER     = { id: 'p3', address: '47 Tucker St, Medina WA 6167' }

describe('one split', () => {
  const d = deal([{ amount: '620000', rate: '6.19', repaymentType: 'P&I', termYears: '30',
                    productType: 'Offset Home Loan', purpose: 'OO' }])

  it('is not numbered, because there is nothing to number', () => {
    expect(splitLines(d)[0].label).toBe('Loan')
  })

  it('still draws the old five-label block', () => {
    expect(loanBlock(d).single).toBe(true)
  })

  it('works the repayment out on its own balance', () => {
    expect(splitLines(d)[0].monthly).toBe(3793)
  })
})

describe('two splits - Ashleigh and Tamara', () => {
  const d = deal([
    { label: 'Existing loan refinanced', amount: '250000', rate: '6.54', repaymentType: 'P&I',
      termYears: '30', productType: 'Offset Home Loan', purpose: 'OO' },
    { label: 'Equity access', amount: '250000', rate: '6.84', repaymentType: 'IO', ioYears: '5',
      termYears: '30', productType: 'Offset Home Loan', purpose: 'INV' },
  ])

  it('keeps both rates instead of printing one of them', () => {
    expect(splitLines(d).map(l => l.rate)).toEqual([6.54, 6.84])
  })

  it('keeps both repayment types', () => {
    expect(splitLines(d).map(l => l.repayments))
      .toEqual(['Principal and interest', 'Interest only'])
  })

  it('works each repayment out on its OWN balance, not the whole loan', () => {
    expect(splitLines(d).map(l => l.monthly)).toEqual([1587, 1425])
  })

  it('and the total is the real one - $3,012, not the $3,174 that went out', () => {
    const b = loanBlock(d)
    expect(b.amount).toBe(500000)
    expect(b.monthly).toBe(3012)
    expect(b.single).toBe(false)
  })

  it('says how long the interest only runs', () => {
    expect(splitWords(splitLines(d)[1])).toContain('5 years interest only')
  })

  it('numbers them, and keeps the broker’s own words', () => {
    expect(splitLines(d).map(l => l.label))
      .toEqual(['Split 1 — Existing loan refinanced', 'Split 2 — Equity access'])
  })
})

describe('five splits across three properties', () => {
  const d = deal([
    { label: 'Home loan',   amount: '414300', rate: '5.84', repaymentType: 'P&I', termYears: '30',
      productType: 'Offset Home Loan', purpose: 'OO',  securityId: 'p1' },
    { label: 'Investment',  amount: '175000', rate: '6.11', repaymentType: 'IO',  ioYears: '3',
      termYears: '30', productType: 'Offset Home Loan', purpose: 'INV', securityId: 'p1' },
    { label: 'Investment',  amount: '286300', rate: '6.11', repaymentType: 'IO',  ioYears: '5',
      termYears: '30', productType: 'Investment Loan', purpose: 'INV', securityId: 'p2' },
    { label: 'Equity access', amount: '180800', rate: '6.34', repaymentType: 'IO', ioYears: '5',
      termYears: '30', productType: 'Investment Loan', purpose: 'INV', securityId: 'p2' },
    { label: 'Investment',  amount: '283300', rate: '6.11', repaymentType: 'P&I', termYears: '25',
      productType: 'Investment Loan', purpose: 'INV', securityId: 'p3' },
  ], [KINGSCLEAR, SANDRA, TUCKER])

  it('keeps all five', () => {
    expect(splitLines(d)).toHaveLength(5)
  })

  it('groups them by house, in the order the deal carries them', () => {
    const b = loanBlock(d)
    expect(b.byProperty).toBe(true)
    expect(b.groups.map(g => g.property))
      .toEqual([KINGSCLEAR.address, SANDRA.address, TUCKER.address])
    expect(b.groups.map(g => g.lines.length)).toEqual([2, 2, 1])
  })

  it('totals each house and then the lot', () => {
    const b = loanBlock(d)
    expect(b.groups.map(g => g.amount)).toEqual([589300, 467100, 283300])
    expect(b.groups.map(g => g.monthly)).toEqual([3332, 2413, 1844])
    expect(b.amount).toBe(1339700)
    expect(b.monthly).toBe(7589)
  })

  it('does not group when only one house is named', () => {
    const one = deal([
      { amount: '100000', rate: '6', repaymentType: 'P&I', termYears: '30', securityId: 'p1' },
      { amount: '100000', rate: '6', repaymentType: 'P&I', termYears: '30', securityId: 'p1' },
    ], [KINGSCLEAR])
    expect(loanBlock(one).byProperty).toBe(false)
  })

  it('does not group when only SOME splits name a house', () => {
    // Half a list with headings and half without reads as a mistake.
    const half = deal([
      { amount: '100000', rate: '6', repaymentType: 'P&I', termYears: '30', securityId: 'p1' },
      { amount: '100000', rate: '6', repaymentType: 'P&I', termYears: '30' },
    ], [KINGSCLEAR, SANDRA])
    expect(loanBlock(half).byProperty).toBe(false)
  })
})

describe('nothing is invented', () => {
  it('a split with no rate gets no repayment, and kills the total', () => {
    const d = deal([
      { amount: '250000', rate: '6.54', repaymentType: 'P&I', termYears: '30' },
      { amount: '250000', repaymentType: 'P&I', termYears: '30' },
    ])
    const b = loanBlock(d)
    expect(b.lines[1].monthly).toBeNull()
    expect(b.monthly).toBeNull()
    expect(b.amount).toBe(500000)
  })

  it('a principal and interest split with no term gets no repayment', () => {
    // Fabio, 21 Oct: "my fear is you always using 30 years on your calculations".
    expect(monthlyForSplit({ amount: 400000, rate: 6, termYears: 0,
                             repayments: 'Principal and interest' })).toBeNull()
  })

  it('but interest only needs no term, because nothing is coming off', () => {
    expect(monthlyForSplit({ amount: 400000, rate: 6, termYears: 0,
                             repayments: 'Interest only' })).toBe(2000)
  })

  it('ignores the empty rows the form always carries', () => {
    const d = deal([
      { amount: '250000', rate: '6.54', repaymentType: 'P&I', termYears: '30' },
      { amount: '', rate: '', repaymentType: '' },
    ])
    expect(splitLines(d)).toHaveLength(1)
  })

  it('leaves out the existing loan that is only there for the LVR', () => {
    // A `staying` split is the borrower's current loan on a top up. It is not
    // being approved, so it is not listed as though it were. See lib/top-up.ts.
    const d = deal([
      { amount: '942441', rate: '5.9', repaymentType: 'P&I', termYears: '30', staying: true },
      { amount: '200000', rate: '6.4', repaymentType: 'IO', termYears: '30' },
    ])
    expect(splitLines(d)).toHaveLength(1)
    expect(loanBlock(d).amount).toBe(200000)
  })

  it('a deal with no splits at all says nothing rather than guessing', () => {
    const b = loanBlock({ id: 'x' })
    expect(b.lines).toEqual([])
    expect(b.monthly).toBeNull()
  })
})
