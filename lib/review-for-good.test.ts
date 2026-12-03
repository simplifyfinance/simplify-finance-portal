// WHAT REVIEW FOR GOOD PROMISES, WRITTEN DOWN.
//
// Every rule in here came out of a sentence Fabio said on 3 Dec 2026. The
// quotes are kept so that a future change has to argue with the person who
// asked for it rather than with a number in a file.
import { describe, it, expect } from 'vitest'
import {
  DONATION_CENTS, CHASE_DAYS,
  reviewRecipientsOf, sharesAnAddress, officeMonth,
  panelFor, panelSummary, stageOf, dueForAsk,
  isOwed, owed, owedForMonth, money, brokerRates,
  charitiesFrom, charityName, linksFor, replyLink, headline, namesForTransfer, CHARITY_FALLBACK,
  counterIsPublic, counterLine, logoFor, runningTotal,
  type ReviewRow,
} from './review-for-good'

const deal = (over: any = {}) => ({
  id: 'd1',
  settlement_stage: 'formal',
  fact_find_data: { applicants: [
    { firstName: 'Sarah', lastName: 'Whitfield', emailPersonal: 'sarah@example.com' },
    { firstName: 'Michael', lastName: 'Reyes', emailPersonal: 'michael@example.com' },
  ] },
  ...over,
})

const row = (over: Partial<ReviewRow> = {}): ReviewRow => ({
  id: 'r1', deal_id: 'd1', applicant_email: 'sarah@example.com', applicant_name: 'Sarah Whitfield',
  broker_key: 'mark', stage: 'formal', asked_at: '2026-12-01T00:00:00Z',
  donation_cents: DONATION_CENTS, ...over,
})

describe('who gets asked', () => {
  it('pairs a name with an address, which neither existing helper does', () => {
    expect(reviewRecipientsOf(deal())).toEqual([
      { name: 'Sarah Whitfield', firstName: 'Sarah', email: 'sarah@example.com' },
      { name: 'Michael Reyes', firstName: 'Michael', email: 'michael@example.com' },
    ])
  })

  it('writes to both applicants at once — "email both applicants the same time"', () => {
    expect(reviewRecipientsOf(deal())).toHaveLength(2)
  })

  // Two people, one inbox. Sending the same email twice to the same place and
  // owing $50 for the one reply that comes back is not what "both" meant.
  it('asks once when a couple share an address, and says so', () => {
    const shared = deal({ fact_find_data: { applicants: [
      { firstName: 'Sarah', lastName: 'Whitfield', emailPersonal: 'both@example.com' },
      { firstName: 'Michael', lastName: 'Reyes', emailPersonal: 'BOTH@example.com' },
    ] } })
    expect(reviewRecipientsOf(shared)).toHaveLength(1)
    expect(sharesAnAddress(shared)).toBe(true)
    expect(sharesAnAddress(deal())).toBe(false)
  })

  it('falls back to the client record when the fact find is empty', () => {
    const d = deal({ fact_find_data: {},
      clients: { first_name: 'Dean', last_name: 'Okafor', email: 'dean@example.com' } })
    expect(reviewRecipientsOf(d)).toEqual([
      { name: 'Dean Okafor', firstName: 'Dean', email: 'dean@example.com' },
    ])
  })

  it('skips anyone without a usable address rather than inventing one', () => {
    const d = deal({ fact_find_data: { applicants: [
      { firstName: 'Sarah', lastName: 'Whitfield', emailPersonal: 'sarah@example.com' },
      { firstName: 'Michael', lastName: 'Reyes', emailPersonal: 'not an address' },
    ] } })
    expect(reviewRecipientsOf(d).map(r => r.firstName)).toEqual(['Sarah'])
  })
})

describe('which ask is due', () => {
  it('is nothing until formal', () => {
    expect(stageOf(deal({ settlement_stage: null }))).toBe(null)
  })
  it('is formal from formal onwards', () => {
    expect(stageOf(deal({ settlement_stage: 'formal' }))).toBe('formal')
    expect(stageOf(deal({ settlement_stage: 'outstandings' }))).toBe('formal')
  })
  it('is settlement once settled', () => {
    expect(stageOf(deal({ settlement_stage: 'settled' }))).toBe('settlement')
  })
})

describe('the panel on the deal', () => {
  it('starts with nobody asked', () => {
    const states = panelFor(deal(), [], 'formal')
    expect(panelSummary(states)).toBe('Not asked yet')
    expect(states.every(s => s.asked === null && s.reviewed === null)).toBe(true)
  })

  it('says how many of them came back', () => {
    const rows = [
      row({ reviewed_at: '2026-12-03T00:00:00Z', stars: 5, charity: 'bear_cottage' }),
      row({ id: 'r2', applicant_email: 'michael@example.com' }),
    ]
    expect(panelSummary(panelFor(deal(), rows, 'formal'))).toBe('1 of 2 reviewed')
  })

  it('says so when both were asked and neither answered', () => {
    const rows = [row(), row({ id: 'r2', applicant_email: 'michael@example.com' })]
    expect(panelSummary(panelFor(deal(), rows, 'formal'))).toBe('Asked, nothing back yet')
  })

  // "portal track if that person already did tho and flag"
  it('flags a settlement ask for somebody who reviewed at formal', () => {
    const rows = [row({ reviewed_at: '2026-12-03T00:00:00Z', stars: 5 })]
    const states = panelFor(deal({ settlement_stage: 'settled' }), rows, 'settlement')
    const sarah = states.find(s => s.recipient.firstName === 'Sarah')!
    expect(sarah.alreadyReviewed).toBe(true)
    expect(sarah.asked).toBe(null)       // not asked for THIS stage yet
    expect(sarah.reviewed).not.toBe(null)
  })

  it('reads an address case-insensitively, because people type their own', () => {
    const rows = [row({ applicant_email: 'SARAH@EXAMPLE.COM', reviewed_at: '2026-12-03T00:00:00Z' })]
    const states = panelFor(deal(), rows, 'formal')
    expect(states.find(s => s.recipient.firstName === 'Sarah')!.reviewed).not.toBe(null)
  })

  it('says plainly when there is nobody to write to', () => {
    expect(panelSummary(panelFor(deal({ fact_find_data: {} }), [], 'formal')))
      .toBe('No address on file')
  })
})

describe('the morning list', () => {
  const today = new Date('2026-12-03T23:00:00Z')      // 4 Dec, 10am Sydney

  it('names a deal that reached formal and was never asked', () => {
    const d = deal({ formal_approval_at: '2026-12-01T00:00:00Z' })
    const due = dueForAsk([d], {}, today)
    expect(due).toHaveLength(1)
    expect(due[0].stage).toBe('formal')
  })

  it('drops it the moment somebody presses the button', () => {
    const d = deal({ formal_approval_at: '2026-12-01T00:00:00Z' })
    expect(dueForAsk([d], { d1: [row()] }, today)).toEqual([])
  })

  // A list that keeps naming a deal nobody intends to action is a list people
  // stop reading. Same reason the loan id chase goes quiet.
  it('goes quiet by itself after a fortnight', () => {
    const fresh = deal({ id: 'a', formal_approval_at: '2026-11-25T00:00:00Z' })
    const stale = deal({ id: 'b', formal_approval_at: '2026-11-01T00:00:00Z' })
    const due = dueForAsk([fresh, stale], {}, today)
    expect(due.map(d => d.deal.id)).toEqual(['a'])
    expect(CHASE_DAYS).toBe(14)
  })

  it('asks again after settlement even though formal was already asked', () => {
    const d = deal({ settlement_stage: 'settled', settled_at: '2026-12-02T00:00:00Z' })
    const due = dueForAsk([d], { d1: [row({ stage: 'formal' })] }, today)
    expect(due.map(x => x.stage)).toEqual(['settlement'])
  })

  it('never names a deal with nobody to write to', () => {
    const d = deal({ fact_find_data: {}, formal_approval_at: '2026-12-01T00:00:00Z' })
    expect(dueForAsk([d], {}, today)).toEqual([])
  })

  it('puts the one that has waited longest at the top', () => {
    const a = deal({ id: 'a', formal_approval_at: '2026-12-02T00:00:00Z' })
    const b = deal({ id: 'b', formal_approval_at: '2026-11-26T00:00:00Z' })
    expect(dueForAsk([a, b], {}, today).map(d => d.deal.id)).toEqual(['b', 'a'])
  })
})

describe('the money', () => {
  it('is owed from the moment a review lands, not from the moment it is paid', () => {
    expect(isOwed(row({ reviewed_at: '2026-12-03T00:00:00Z' }))).toBe(true)
    expect(isOwed(row())).toBe(false)
    expect(isOwed(row({ reviewed_at: '2026-12-03T00:00:00Z', donated_at: '2027-01-02T00:00:00Z' })))
      .toBe(false)
  })

  it('splits by charity and totals the lot', () => {
    const t = owed([
      row({ reviewed_at: '2026-12-03T00:00:00Z', charity: 'bear_cottage' }),
      row({ id: 'r2', reviewed_at: '2026-12-03T00:00:00Z', charity: 'bear_cottage' }),
      row({ id: 'r3', reviewed_at: '2026-12-03T00:00:00Z', charity: 'schf_randwick' }),
    ])
    expect(t.people).toBe(3)
    expect(money(t.cents)).toBe('$75')
    expect(t.byCharity[0]).toEqual({ charity: 'bear_cottage', people: 2, cents: 5000 })
  })

  // Vercel runs UTC and the office is in Sydney. A review left late on 30
  // November Sydney time is 30 November, not 1 December, and it belongs in the
  // November run. This is the bug that broke longDate() on 1 Dec.
  it('reads the month in Sydney, not on the server', () => {
    expect(officeMonth('2026-11-30T13:30:00Z')).toBe('2026-12')   // 1 Dec in Sydney
    expect(officeMonth('2026-11-30T12:00:00Z')).toBe('2026-11')   // 11pm 30 Nov in Sydney
    const rows = [row({ reviewed_at: '2026-11-30T12:00:00Z', charity: 'bear_cottage' })]
    expect(owedForMonth(rows, '2026-11').people).toBe(1)
    expect(owedForMonth(rows, '2026-12').people).toBe(0)
  })

  it('keeps an unpaid month showing up in later ones', () => {
    const rows = [
      row({ reviewed_at: '2026-10-05T00:00:00Z' }),
      row({ id: 'r2', reviewed_at: '2026-12-01T00:00:00Z' }),
    ]
    expect(owed(rows).people).toBe(2)
    expect(money(owed(rows).cents)).toBe('$50')
  })

  it('writes money the way a person would', () => {
    expect(money(2500)).toBe('$25')
    expect(money(147500)).toBe('$1,475')
    expect(money(0)).toBe('$0')
  })
})

describe('what each broker is getting', () => {
  // "flag so it doesnt affect coversion numbers per broker"
  it('counts a person once however many times they were asked', () => {
    const rows = [
      row({ stage: 'formal', reviewed_at: '2026-12-01T00:00:00Z' }),
      row({ id: 'r2', stage: 'settlement' }),                       // same Sarah, asked again
    ]
    const [mark] = brokerRates(rows)
    expect(mark.asked).toBe(1)
    expect(mark.reviewed).toBe(1)
    expect(mark.rate).toBe(100)
    // The money counts every ask; the rate counts every person. Two different
    // questions, and this is the row where they disagree on purpose.
    expect(mark.cents).toBe(2500)
  })

  it('does count two different people twice', () => {
    const rows = [
      row({ reviewed_at: '2026-12-01T00:00:00Z' }),
      row({ id: 'r2', applicant_email: 'michael@example.com' }),
    ]
    const [mark] = brokerRates(rows)
    expect([mark.asked, mark.reviewed, mark.rate]).toEqual([2, 1, 50])
  })

  it('keeps brokers apart', () => {
    const rows = [
      row({ broker_key: 'mark', reviewed_at: '2026-12-01T00:00:00Z' }),
      row({ id: 'r2', broker_key: 'kylie', applicant_email: 'p@example.com' }),
    ]
    expect(brokerRates(rows).map(b => b.brokerKey).sort()).toEqual(['kylie', 'mark'])
  })
})

describe('the charities and the links are settings, not code', () => {
  it('falls back to the two we started with', () => {
    expect(charitiesFrom(null)).toEqual(CHARITY_FALLBACK)
    expect(charitiesFrom({ review_charities: [] })).toEqual(CHARITY_FALLBACK)
  })

  it('lets one be swapped without a ship', () => {
    const settings = { review_charities: [
      { key: 'rmh', name: 'Ronald McDonald House, Randwick', line: 'A home away from home.',
        learnUrl: 'https://example.org', colour: '#C8102E' },
    ] }
    expect(charitiesFrom(settings)).toHaveLength(1)
    expect(charityName(settings, 'rmh')).toBe('Ronald McDonald House, Randwick')
  })

  it('ignores a half-filled row rather than drawing a nameless card', () => {
    expect(charitiesFrom({ review_charities: [{ key: 'x' }] })).toEqual(CHARITY_FALLBACK)
  })

  it('gives each brand its own Google and ProductReview', () => {
    const settings = { review_links: {
      simplify: { google: 'https://g.example/simplify', productreview: 'https://pr.example/simplify' },
      navigate: { google: 'https://g.example/navigate', productreview: '' },
    } }
    expect(linksFor(settings, 'Simplify').google).toBe('https://g.example/simplify')
    expect(linksFor(settings, 'navigate').productreview).toBe('')
    const none = linksFor(settings, 'nobody')
    expect([none.google, none.productreview]).toEqual(['', ''])
  })

  // 3 Dec 2026. Replying happens in the business dashboard, behind our own
  // login - a different address from the one a client is sent to write in.
  it('and a separate place to reply, falling back to the dashboard front door', () => {
    const none = linksFor(null, 'simplify')
    expect(none.googleReplies).toBe('https://business.google.com/reviews')
    expect(none.productreviewReplies).toBe('https://www.productreview.com.au/business')
    const set = linksFor({ review_links: { simplify: { googleReplies: 'https://g.example/manage' } } },
      'simplify')
    expect(set.googleReplies).toBe('https://g.example/manage')
  })

  it('sends you to the place the review actually landed', () => {
    expect(replyLink(null, { posted_to: 'google', brand: 'simplify' })?.where).toBe('Google')
    expect(replyLink(null, { posted_to: 'productreview', brand: 'simplify' })?.where)
      .toBe('ProductReview')
  })

  // Three stars and under are never asked to post anywhere, so there is nowhere
  // to reply - and the screen offers a phone call instead.
  it('and nowhere at all for a review nobody posted', () => {
    expect(replyLink(null, { posted_to: null, brand: 'simplify' })).toBe(null)
    expect(replyLink(null, { brand: 'simplify' })).toBe(null)
  })
})

describe('the counter on the client page', () => {
  // "that will be hidden until I say so"
  it('is off until somebody turns it on', () => {
    expect(counterIsPublic(null)).toBe(false)
    expect(counterIsPublic({ review_counter_public: false })).toBe(false)
    expect(counterIsPublic({ review_counter_public: true })).toBe(true)
  })

  // It counts reviews, not payments - somebody who leaves one today should be
  // in the number today, not after the month closes.
  it('counts reviews, not donations that have been paid', () => {
    const rows = [
      row({ reviewed_at: '2026-12-01T00:00:00Z' }),
      row({ id: 'r2', reviewed_at: '2026-12-02T00:00:00Z', donated_at: '2027-01-02T00:00:00Z' }),
      row({ id: 'r3' }),                                   // asked, never answered
    ]
    expect(counterLine(rows)).toBe('So far 2 clients have done this — $50 between the two causes.')
  })

  it('says nothing at all before the first one', () => {
    expect(counterLine([])).toBe('')
    expect(counterLine([row()])).toBe('')
  })

  it('does not say "1 clients"', () => {
    expect(counterLine([row({ reviewed_at: '2026-12-01T00:00:00Z' })]))
      .toBe('So far 1 client has done this — $25 between the two causes.')
  })
})

describe('the four numbers at the top', () => {
  const rows: ReviewRow[] = [
    row({ applicant_email: 'a@x.com', reviewed_at: '2026-12-01T00:00:00Z', stars: 5,
          posted_to: 'google', donated_at: '2026-12-02T00:00:00Z' }),
    row({ id: 'r2', applicant_email: 'b@x.com', reviewed_at: '2026-12-02T00:00:00Z', stars: 4,
          posted_to: 'productreview' }),
    row({ id: 'r3', applicant_email: 'c@x.com', reviewed_at: '2026-12-03T00:00:00Z', stars: 3 }),
    row({ id: 'r4', applicant_email: 'd@x.com' }),                      // asked, no answer
    row({ id: 'r5', applicant_email: 'A@X.com', stage: 'settlement' }), // same person, asked twice
  ]

  it('counts people asked and people who answered, not asks', () => {
    const h = headline(rows)
    expect(h.asked).toBe(4)
    expect(h.reviewed).toBe(3)
    expect(h.rate).toBe(75)
  })

  it('averages the stars to one decimal', () => {
    expect(headline(rows).stars).toBe(4)
  })

  it('says how many went public and where', () => {
    const h = headline(rows)
    expect([h.posted, h.google, h.productreview]).toEqual([2, 1, 1])
  })

  it('keeps paid and owed apart', () => {
    const h = headline(rows)
    expect(money(h.donatedCents)).toBe('$25')
    expect(money(h.owedCents)).toBe('$50')
    expect(h.owedPeople).toBe(2)
  })

  it('says nothing silly on an empty book', () => {
    const h = headline([])
    expect([h.asked, h.reviewed, h.rate, h.stars, h.posted]).toEqual([0, 0, 0, 0, 0])
  })
})

describe('the names for the transfer', () => {
  it('groups them by cause with the money on each', () => {
    const out = namesForTransfer([
      row({ reviewed_at: 'x', charity: 'bear_cottage', applicant_name: 'Sarah Whitfield' }),
      row({ id: 'r2', reviewed_at: 'x', charity: 'bear_cottage', applicant_name: 'Dean Okafor' }),
      row({ id: 'r3', reviewed_at: 'x', charity: 'schf_randwick', applicant_name: 'Priya Nair' }),
    ], null)
    expect(out).toContain('Bear Cottage, Manly — $50')
    expect(out).toContain('Sarah Whitfield, Dean Okafor')
    expect(out).toContain('Priya Nair')
  })

  it('is empty when nothing is owed', () => {
    expect(namesForTransfer([], null)).toBe('')
  })
})


// ---------------------------------------------------------------------------
// THE BEAR
// ---------------------------------------------------------------------------
//
// Fabio, 2 Dec, sending the Bear Cottage logo: "cna you use their bear on the
// logo". And on 3 Dec, finding letters there instead: "make sure you use the
// bear we agreed on the link see you changed again!!!!!!!!!"

describe('the logo on a cause', () => {
  it('gives Bear Cottage their own bear', () => {
    expect(logoFor('bear_cottage')).toBe('/charity-bear-cottage.png')
  })

  it('gives a charity nobody has a file for nothing at all, rather than a broken picture', () => {
    expect(logoFor('schf_randwick')).toBe('')
    expect(logoFor('some_charity_added_next_year')).toBe('')
    expect(logoFor('')).toBe('')
    expect(logoFor(null)).toBe('')
    expect(logoFor(undefined)).toBe('')
  })

  it('is keyed, so renaming a charity in Settings cannot take the bear away', () => {
    // The name is a setting and can be typed over. The key is not.
    expect(logoFor('bear_cottage')).toBe('/charity-bear-cottage.png')
  })
})


// ---------------------------------------------------------------------------
// THE RUNNING TOTAL
// ---------------------------------------------------------------------------
//
// Fabio, 3 Dec: "Add the view to the portal how we track when we publish the
// donations on the bottom of the come."

describe('the running total', () => {
  it('counts a review the day it lands, not the day it is paid for', () => {
    const t = runningTotal([
      row({ reviewed_at: 'x' }),
      row({ id: 'r2', reviewed_at: 'x' }),
    ])
    expect(t.people).toBe(2)
    expect(t.raisedCents).toBe(DONATION_CENTS * 2)
    expect(t.paidCents).toBe(0)
    expect(t.owedCents).toBe(DONATION_CENTS * 2)
  })

  it('keeps paid and owed apart - the gap is what Fabio still has to transfer', () => {
    const t = runningTotal([
      row({ reviewed_at: 'x', donated_at: 'y' }),
      row({ id: 'r2', reviewed_at: 'x', donated_at: 'y' }),
      row({ id: 'r3', reviewed_at: 'x' }),
    ])
    expect(t.people).toBe(3)
    expect(t.paidCents).toBe(DONATION_CENTS * 2)
    expect(t.owedCents).toBe(DONATION_CENTS)
    expect(t.raisedCents).toBe(t.paidCents + t.owedCents)
  })

  it('ignores a client who was asked and never answered', () => {
    const t = runningTotal([row({ reviewed_at: 'x' }), row({ id: 'r2' })])
    expect(t.people).toBe(1)
    expect(t.raisedCents).toBe(DONATION_CENTS)
  })

  it('is all zeros on day one, and says so without falling over', () => {
    expect(runningTotal([])).toEqual({ people: 0, raisedCents: 0, paidCents: 0, owedCents: 0 })
    expect(runningTotal(null as any).people).toBe(0)
  })

  it('agrees with the line a client reads - one number, two places', () => {
    const rows = [row({ reviewed_at: 'x' }), row({ id: 'r2', reviewed_at: 'x' })]
    expect(counterLine(rows)).toContain(money(runningTotal(rows).raisedCents))
  })
})
