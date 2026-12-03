// A BROKER'S TODAY, AND THE ONE JOB IT DOES.
//
// 3 Dec 2026. Fabio, after I had drawn three versions of the wrong page:
// "this is to help us manage the credi workload how they communicate what is
// comming so we can manage the credit team."
//
// Every rule below exists because something on that page was telling him, or
// telling us, something that was not true.
import { describe, it, expect } from 'vitest'
import {
  notSentToUsYet, toSendUs, waitingOnTheClient, openBook, shortMoney,
  finishedWith, RED_AFTER_DAYS,
} from './the-broker-morning'

describe('has this file been sent to us yet', () => {
  it('a deal nobody in credit has is one he still has to send', () => {
    expect(notSentToUsYet({ id: '1' })).toBe(true)
  })

  it('and one with a credit officer on it is not', () => {
    expect(notSentToUsYet({ id: '1', assigned_credit_officer: 'katie' })).toBe(false)
  })

  // A BROKER WHO DOES HIS OWN BC HAS ANSWERED THE QUESTION. That is the other
  // half of the rule the deal page has used since September.
  it('nor is one he said he would do himself', () => {
    expect(notSentToUsYet({ id: '1', bc_self_assigned: true })).toBe(false)
  })

  // NOTHING FINISHED IS EVER ON THE LIST. "Send to credit team" on a settled
  // deal is a button that can only do harm.
  it('and a finished deal never appears, whatever else is on it', () => {
    expect(notSentToUsYet({ id: '1', settled_at: '2026-11-01' })).toBe(false)
    expect(notSentToUsYet({ id: '1', status: 'lost' })).toBe(false)
    expect(notSentToUsYet({ id: '1', status: 'completed' })).toBe(false)
    expect(finishedWith({ status: 'lost' })).toBe(true)
  })

  it('newest first, because the one he just wrote is the one he means to send', () => {
    const got = toSendUs([
      { id: 'old', created_at: '2026-01-01' },
      { id: 'new', created_at: '2026-12-01' },
      { id: 'gone', created_at: '2026-12-02', status: 'lost' },
    ])
    expect(got.map(d => d.id)).toEqual(['new', 'old'])
  })
})

// ---------------------------------------------------------------------------
// WAITING ON HIS CLIENT
// ---------------------------------------------------------------------------
//
// The row that started all of this: "Tavia De Ruvo 2026 — Mellissa Sedin has
// it — since 30 Oct", beside a box on the same screen saying the same deal was
// with the client, 34 days.
//
// Fabio: "if something is 'with client' it cant show with melissa as it looks
// like shes not doing her job."
describe('waiting on the client', () => {
  // THE NUMBER IS HIS. Asked how long before it goes red: "2 weeks".
  it('goes red at a fortnight, which is the number he gave', () => {
    expect(RED_AFTER_DAYS).toBe(14)
  })

  it('a deal with nothing requested is not waiting on anybody', () => {
    expect(waitingOnTheClient([{ id: '1', deal_name: 'A' }])).toEqual([])
  })

  // A READ THAT FAILED IS NOT AN EMPTY BOOK. A deal whose fact find cannot be
  // read is skipped, never reported as "nothing outstanding" - which would be
  // a broker told his client owes us nothing because a blob would not parse.
  it('and a deal we cannot read is skipped, not called clear', () => {
    const exploding = { id: '1', deal_name: 'A',
      get fact_find_data(): any { throw new Error('nope') } }
    expect(() => waitingOnTheClient([exploding as any])).not.toThrow()
    expect(waitingOnTheClient([exploding as any])).toEqual([])
  })

  it('nothing finished is on the list', () => {
    expect(waitingOnTheClient([{ id: '1', deal_name: 'A', settled_at: '2026-11-01' }])).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// THE LINE THAT REPLACED A WHOLE BOX
// ---------------------------------------------------------------------------
//
// "Where my deals are" drew his book by stage. Asked whether it should be
// fixed or dropped: "if justin or keanan need to know hwere a deal is at they
// can click 'delas' correct?... that section shouldnt exist do you agree".
describe('how big his book is', () => {
  const amount = (d: any) => Number(d?.loan_amount) || 0

  it('counts what is open and adds it up', () => {
    const b = openBook([
      { id: '1', loan_amount: 600_000 },
      { id: '2', loan_amount: 450_000 },
      { id: '3', loan_amount: 900_000, settled_at: '2026-10-01' },
      { id: '4', loan_amount: 100_000, status: 'lost' },
    ], amount)
    expect(b.count).toBe(2)
    expect(b.total).toBe(1_050_000)
  })

  // A DEAL WITH NO AMOUNT IS STILL A DEAL. It counts in the count and adds
  // nothing to the money, rather than dropping off the line entirely.
  it('and a deal with no amount still counts as a deal', () => {
    const b = openBook([{ id: '1' }, { id: '2', loan_amount: 500_000 }], amount)
    expect(b.count).toBe(2)
    expect(b.total).toBe(500_000)
  })

  it('an empty book is zero, not a crash', () => {
    expect(openBook([], amount)).toEqual({ count: 0, total: 0 })
    expect(openBook(null as any, amount)).toEqual({ count: 0, total: 0 })
  })
})

// SHORT MONEY IS FOR A SENTENCE, not a column. "$4.9m" reads; "$4,900,000"
// in the middle of a line does not.
describe('the money in the sentence', () => {
  it('millions to one decimal, and no trailing zero', () => {
    expect(shortMoney(4_900_000)).toBe('$4.9m')
    expect(shortMoney(2_000_000)).toBe('$2m')
  })
  it('thousands whole', () => {
    expect(shortMoney(820_000)).toBe('$820k')
    expect(shortMoney(1_000)).toBe('$1k')
  })
  it('and nothing is nothing', () => {
    expect(shortMoney(0)).toBe('$0')
    expect(shortMoney(NaN as any)).toBe('$0')
  })
})
