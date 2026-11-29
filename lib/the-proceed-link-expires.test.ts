import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import {
  PROCEED_LINK_DAYS, linkSentAt, daysSinceSent, proceedLinkExpired,
  proceedLinkIsLive, expiredWords, expiredFileNote, expiredBrokerEmail, monthSent,
} from './the-proceed-link-expires'

// LAIS DOS SANTOS, 27 NOVEMBER 2026.
//
// The borrowing capacity email went out on 8 September. Kylie moved the deal
// back to Fact Find the same day and it sat parked for eleven weeks. At 4:14pm
// on 27 November the client opened that September email and pressed Proceed.
//
// The portal recorded her agreement, moved the deal to Lending Options, emailed
// the broker and requested seven documents on SalesTrekker. Fabio: "How did
// that happen??? Nothing has been sent to her yet?"
//
// It had been sent. Eleven weeks earlier, on figures built on September's rates
// against a deal the team had since abandoned.
//
// Fabio chose 60 days.

const SEPT_EMAIL = {
  bc_sent_at: '2026-09-08T07:04:39Z',
  client_proceeded: false,
}
const NOW = new Date('2026-11-27T05:14:15Z')   // when she actually pressed it

describe('the link that moved a parked deal eleven weeks later', () => {
  it('knows when it was sent', () => {
    expect(linkSentAt(SEPT_EMAIL, 'BC')?.toISOString()).toBe('2026-09-08T07:04:39.000Z')
  })

  it('counts the days honestly', () => {
    expect(daysSinceSent(SEPT_EMAIL, 'BC', NOW)).toBe(79)
  })

  it('and refuses it, because 79 is past 60', () => {
    expect(proceedLinkExpired(SEPT_EMAIL, 'BC', NOW)).toBe(true)
    expect(proceedLinkIsLive(SEPT_EMAIL, 'BC', 'client', NOW)).toBe(false)
  })
})

describe('the edges of 60 days', () => {
  const sentOn = (iso: string) => ({ bc_sent_at: iso, client_proceeded: false })
  const at = (iso: string) => new Date(iso)

  it('day 60 still works', () => {
    expect(proceedLinkExpired(sentOn('2026-09-08T00:00:00Z'), 'BC',
      at('2026-11-07T00:00:00Z'))).toBe(false)
  })

  it('day 61 does not', () => {
    expect(proceedLinkExpired(sentOn('2026-09-08T00:00:00Z'), 'BC',
      at('2026-11-08T00:00:01Z'))).toBe(true)
  })

  it('and it is 60, not something else', () => {
    expect(PROCEED_LINK_DAYS).toBe(60)
  })
})

describe('what it deliberately does NOT refuse', () => {
  // Somebody re-opening their own confirmation months later still sees what
  // they agreed to. Hiding a client's own record from them is not a safety
  // feature.
  it('a client who already agreed, however old the link', () => {
    const agreed = { ...SEPT_EMAIL, client_proceeded: true }
    expect(proceedLinkIsLive(agreed, 'BC', 'client', NOW)).toBe(true)
  })

  // If a client rings in December about a September email, the team records it
  // by hand exactly as before. They have spoken to the person, which is better
  // evidence than a button press.
  it('the office recording it by hand', () => {
    expect(proceedLinkIsLive(SEPT_EMAIL, 'BC', 'office', NOW)).toBe(true)
  })

  // No sent date means no email went out from here, so there is no link to
  // judge. Behaviour unchanged.
  it('a deal that was never sent one', () => {
    expect(proceedLinkExpired({ bc_sent_at: null }, 'BC', NOW)).toBe(false)
    expect(proceedLinkIsLive({}, 'BC', 'client', NOW)).toBe(true)
  })

  it('and a rubbish date is treated as no date, never as expired', () => {
    expect(proceedLinkExpired({ bc_sent_at: 'not a date' }, 'BC', NOW)).toBe(false)
  })
})

describe('the lending options link is judged on its own date', () => {
  const deal = { bc_sent_at: '2026-09-08T00:00:00Z', lo_sent_at: '2026-11-20T00:00:00Z',
                 client_proceeded: true, lo_client_proceeded: false }
  it('a fresh LO link works even though the BC one is ancient', () => {
    expect(proceedLinkExpired(deal, 'BC', NOW)).toBe(true)
    expect(proceedLinkExpired(deal, 'LO', NOW)).toBe(false)
  })
})

describe('what the client is told - Fabio\'s wording, verbatim', () => {
  const w = expiredWords(SEPT_EMAIL, 'BC', NOW)

  // 29 Nov 2026, given word for word and kept word for word. If somebody
  // rewrites this to sound friendlier, this test is what stops them - it is
  // what the licensee is prepared to say about figures nobody will stand
  // behind, not a tone of voice.
  it('is the sentence he wrote', () => {
    expect(w.body).toBe(
      'The figures were originally sent in September 2026, approximately 79 days ago. '
      + 'As interest rates and lender policies can change, we would prefer to review '
      + 'the numbers with you rather than have you rely on information that may no '
      + 'longer be current.')
    expect(w.action).toBe(
      'Please reply to the original email or give us a call, and we\u2019ll be '
      + 'happy to provide an updated assessment.')
  })

  it('with the month said the way a person says it', () => {
    expect(monthSent(SEPT_EMAIL, 'BC')).toBe('September 2026')
  })

  // THE PAGE IS REACHED BY A LINK ANYBODY COULD BE HOLDING. A stale quote is
  // the one thing not to repeat on it.
  it('and never repeats a figure, a bank or a loan amount', () => {
    expect(w.body + w.action).not.toMatch(/\$|\d{3},\d{3}|%/)
  })
})

describe('the warning that reaches the office', () => {
  // "draft a warning to us so we know she clicked on it" - 29 Nov 2026.
  const deal = { ...SEPT_EMAIL, id: 'deal-1', deal_name: 'Lais dos Santos 2026',
                 assigned_broker: 'fabio', clients: { first_name: 'Lais', last_name: 'dos Santos' } }
  const mail = expiredBrokerEmail(deal, 'BC', 'https://one.simplifyfinance.com.au', NOW)

  // Somebody scanning an inbox has to see that a live client is waiting, not
  // that a system rejected something.
  it('the subject is the news, not the filing', () => {
    expect(mail.subject).toContain('Lais dos Santos')
    expect(mail.subject).toContain('wants to go ahead')
    expect(mail.subject).toContain('call them')
  })

  it('says plainly that nothing on the deal moved', () => {
    expect(mail.html).toContain('nothing on the deal')
    expect(mail.html).toContain('No stage moved')
  })

  it('says how old the email was, and links the deal', () => {
    expect(mail.html).toContain('September 2026')
    expect(mail.html).toContain('79 days ago')
    expect(mail.html).toContain('/deals/deal-1')
  })

  it('and tells somebody what to do about it', () => {
    expect(mail.html).toContain('They are waiting on us')
  })
})

describe('the office always hears, even with no broker on the deal', () => {
  it('a parked deal with nobody on it still emails info@', () => {
    const src = readFileSync('lib/proceed-flow.ts', 'utf8')
    expect(src).toContain("brokerRecord?.email || 'info@simplifyfinance.com.au'")
  })

  it('and the client waits for none of it', () => {
    const src = readFileSync('lib/proceed-flow.ts', 'utf8')
    expect(src).toMatch(/await fileNote\(dealId, expiredFileNote[\s\S]{0,600}after\(async/)
  })
})

describe('the deal gets a line saying somebody was turned away', () => {
  it('naming the stage and saying nothing changed', () => {
    const note = expiredFileNote('BC', 79)
    expect(note).toContain('borrowing capacity')
    expect(note).toContain('79 days ago')
    expect(note).toContain('Nothing on the deal was changed')
  })
})

describe('THE RULE THAT WAS ASKED FOR AND DECLINED', () => {
  // Offered: a deal the team has moved backwards refuses an older link
  // outright. Fabio: "60 days dont worry about refusing". So a parked deal
  // inside 60 days still accepts one - which is the Lais case if she had
  // pressed it in October rather than November.
  it('a parked deal inside 60 days is still accepted, on purpose', () => {
    const parked = { bc_sent_at: '2026-11-01T00:00:00Z', phase_override: 'fact_find',
                     client_proceeded: false }
    expect(proceedLinkIsLive(parked, 'BC', 'client', NOW)).toBe(true)
  })

  it('and that decision is written down where somebody will find it', () => {
    const src = readFileSync('lib/the-proceed-link-expires.ts', 'utf8')
    expect(src).toContain('dont worry about refusing')
  })
})
