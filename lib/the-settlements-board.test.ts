// THE SETTLEMENTS BOARD.
//
// 2 Dec 2026, from Julian and Belle: "Belle and I are using the Deals Board
// more than we are the Settlements Tab... the list of deals that have gone
// quiet is formatted in a vertical list that is hard to keep track of... can we
// please have within the Settlements tab a board similar to the Deals tab -
// instead of showing us [Formal, Contracts Returned, Settlement Booked,
// Settled], we would like to see the sub-sections that can be found within the
// deal card."
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { columnsOf, stillOwes, finishedAndHidden } from './the-settlements-board'
import { STEPS } from './the-seven-steps'

const NOW = new Date('2026-12-02T00:00:00+11:00')
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400000).toISOString()

const settledAndDone = (over: any = {}) => ({
  id: 's1', deal_name: 'Done 2026', settled_at: daysAgo(60),
  settled_splits: [{ label: 'Home Loan', amount: '500000', loanId: '123' }],
  compliance_finalised: true, review_sent: true, commission_paid: true,
  emails_sent: [{ template: 'month_in', at: daysAgo(20) }],
  ...over,
})

describe('seven columns, the ones on the deal card', () => {
  it('one per step, in the order the work happens', () => {
    expect(columnsOf([], NOW).map(c => c.key)).toEqual([...STEPS])
  })

  it('a deal nobody has put on a step is in Formal', () => {
    const cols = columnsOf([{ id: 'a', formal_approval_at: daysAgo(3) }], NOW)
    expect(cols[0].cards).toHaveLength(1)
  })
})

// SETTLED IS NOT EVERY SETTLED DEAL. Fabio, asked what belongs there: "if needs
// loan details, settlement compliance to be done or anything outstanding."
describe('the Settled column', () => {
  it('leaves out a deal that owes nothing', () => {
    expect(stillOwes(settledAndDone(), NOW)).toBe('')
    expect(columnsOf([settledAndDone()], NOW).find(c => c.key === 'settled')!.cards)
      .toHaveLength(0)
  })

  it('keeps one still missing a Loan ID, and says so', () => {
    const d = settledAndDone({ settled_splits: [{ label: 'Home Loan', amount: '500000' }] })
    expect(stillOwes(d, NOW)).toBe('Loan ID needed')
  })

  it('keeps one whose compliance is not finalised', () => {
    expect(stillOwes(settledAndDone({ compliance_finalised: false }), NOW))
      .toBe('Compliance not finalised')
  })

  it('keeps one whose review has not gone', () => {
    expect(stillOwes(settledAndDone({ review_sent: false }), NOW)).toBe('Review not sent')
  })

  it('keeps one whose commission is not paid', () => {
    expect(stillOwes(settledAndDone({ commission_paid: false }), NOW)).toBe('Commission not paid')
  })

  it('and one owing the month-in call', () => {
    expect(stillOwes(settledAndDone({ emails_sent: [] }), NOW)).toBe('Month-in call owed')
  })

  it('A MONTH-IN CALL IS NOT OWED ON A DEAL THAT SETTLED LAST WEEK', () => {
    expect(stillOwes(settledAndDone({ settled_at: daysAgo(6), emails_sent: [] }), NOW)).toBe('')
  })

  it('a deal that has not settled is never in it', () => {
    expect(stillOwes({ settled_at: null }, NOW)).toBe('')
  })

  it('and the finished ones are counted, so an empty column reads as finished', () => {
    expect(finishedAndHidden([settledAndDone(), settledAndDone({ id: 's2' })], NOW)).toBe(2)
  })
})

describe('the screen', () => {
  const BOARD = readFileSync('components/SettlementsBoard.tsx', 'utf8')
  const PAGE = readFileSync('app/(app)/settlements/page.tsx', 'utf8')

  it('THE CARD IS THE DEALS BOARD CARD, drawn from the same helpers', () => {
    // Fabio: "the deal cards look and feel are the same as our deal cards,
    // don't deviate on the layout." Describing it again here is how two boards
    // start disagreeing about what a Refinance chip looks like.
    for (const helper of ['cardSkin', 'chipsFor', 'dealTitle', 'amountOf', 'creditColour']) {
      expect(BOARD, `${helper} is what the deals board draws with`).toContain(helper)
    }
    expect(BOARD, 'the same 118px card').toContain('h-[118px]')
  })

  it('columns keep their width and scroll sideways', () => {
    expect(BOARD).toContain('overflow-x-auto')
    expect(BOARD).toContain('const W = 248')
    expect(BOARD, 'squeezing seven columns onto a laptop is seven nobody can read')
      .not.toMatch(/grid-cols-7/)
  })

  it('nothing is dragged - a card is where the deal says it is', () => {
    expect(BOARD).not.toMatch(/draggable|onDrop|onDragStart/)
  })

  it('the three vertical lists are gone from the page', () => {
    expect(PAGE).toContain('<SettlementsBoard')
    expect(PAGE).not.toMatch(/Group\(\{ title: 'Confirmed to settle'/)
  })

  it('and it reads the whole book, not the month on screen', () => {
    expect(PAGE).toContain('<SettlementsBoard deals={deals}')
  })
})

// FORMAL MEANS THE BANK SAID YES - 3 Dec 2026.
//
// Julian, on the settlements board: "Within the Settlements Tab, one is
// bringing in deals that have not yet reached Formal Approval stage. Only when
// deals reach Formal Approval on the Deals Board should they appear in Formal
// on the Settlements Tab."
//
// The page loads every LODGED deal, and a deal nobody had moved fell into
// Formal by default - so a file that had reached a lender and nothing else sat
// in a column named after a decision the lender had not made.
describe('what lands in Formal when nobody has moved it', () => {
  const lodged = { id: 'a', deal_name: 'Lodged, waiting', lodged_at: '2026-11-28T00:00:00Z' }
  const approved = { id: 'b', deal_name: 'Approved', lodged_at: '2026-11-20T00:00:00Z',
                     formal_approval_at: '2026-12-01T00:00:00Z' }

  const formalCards = (deals: any[]) =>
    columnsOf(deals).find(c => c.key === 'formal')!.cards.map((d: any) => d.id)

  it('a formally approved deal does', () => {
    expect(formalCards([approved])).toEqual(['b'])
  })

  it('a lodged deal with no approval does NOT', () => {
    expect(formalCards([lodged])).toEqual([])
  })

  it('and it is on no other column either - it is not settlements’ work yet', () => {
    const anywhere = columnsOf([lodged]).flatMap(c => c.cards)
    expect(anywhere).toEqual([])
  })

  it('an empty approval date is not an approval', () => {
    expect(formalCards([{ ...lodged, formal_approval_at: '' }])).toEqual([])
    expect(formalCards([{ ...lodged, formal_approval_at: '   ' }])).toEqual([])
  })

  // The board is the settlement team's own record. If they have walked a deal
  // along it, that is where it is - this does not second-guess them.
  it('a deal somebody HAS moved keeps its step, approval or not', () => {
    const moved = { ...lodged, settlement_stage: 'contracts_issued' }
    const cols = columnsOf([moved])
    expect(cols.find(c => c.key === 'contracts_issued')!.cards.map((d: any) => d.id)).toEqual(['a'])
    expect(formalCards([moved])).toEqual([])
  })
})
