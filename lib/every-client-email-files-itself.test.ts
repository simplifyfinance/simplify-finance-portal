import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { bccForDeal, bccGap } from './files-itself-in-salestrekker'

// EVERY EMAIL TO A CLIENT FILES ITSELF AGAINST THE DEAL.
//
// 22 Oct 2026. An audit found two of eleven. The borrowing capacity and the
// lending options carried the SalesTrekker code; the five milestone letters,
// the next steps email and everything else did not. Each route writes its own
// call to Resend, so there was nothing in common to forget - and nothing to
// notice.
//
// So this test IS the list. A new route that sends to a client fails the build
// until somebody puts it on one side or the other.

// Sends to a client about a deal. Must read the deal's code.
const TO_A_CLIENT: Record<string, string> = {
  'app/api/send-milestone-email/route.ts': 'the five milestone letters',
  'app/api/send-next-steps-email/route.ts': 'next steps, after a stage moves',
  // THE CLIENT'S OWN DOCUMENT LINK. 1 Dec 2026, and the thing that replaces the
  // SalesTrekker round trip: the client is emailed their own address instead of
  // one of us being emailed to go and invite them somewhere else.
  'app/api/send-client-link/route.ts': 'the client\u2019s link to their documents page',
  // THE SEVEN DAY REMINDER. Same client, same deal, same link - so it files
  // itself in SalesTrekker like the first one did.
  'app/api/chase-clients/route.ts': 'the reminder about documents still to send',
  // REVIEW FOR GOOD. 3 Dec 2026. A client is asked how we did, and whatever
  // they say we donate $25. It goes to the client about their own deal, so it
  // files itself on the card like every other letter they receive.
  'app/api/send-review-request/route.ts': 'the Review for Good ask, at formal approval and at settlement',
}

// Sends mail, but not to a client about a deal. Each one needs a reason.
//
// Fabio, 22 Oct 2026: "no internal notifications just emails to clients". A
// SalesTrekker card should hold what the client was told, not our own traffic.
const NOT_TO_A_CLIENT: Record<string, string> = {
  'lib/salestrekker-notify.ts': 'every internal notification - card moves, filing, workload, reassignment',
  'lib/proceed-flow.ts': 'tells the broker a client pressed proceed; goes to us, never to them',
  'lib/allocate-officer.ts': 'workload and allocation, to our own credit team',
  'app/api/ready-notify/route.ts': 'tells the broker a client pressed get started; sent to us',
  'app/api/opportunity-notify/route.ts': 'tells the broker a client read the page; sent to us',
  'app/api/notify-broker-stage-complete/route.ts': 'asks our broker to review; internal',
  'app/api/reassign-broker/route.ts': 'tells our staff a deal moved to them',
  'app/api/reassign-credit-officer/route.ts': 'tells our staff a deal moved to them',
  'app/api/reassign-compliance-pack/route.ts': 'tells our own staff the compliance pack moved to them; no client is ever on it',
  'app/api/docs-received/route.ts': 'tells our staff to file documents; internal',
  // A LANE FILLED AND CREDIT IS TOLD, WITH THE BROKER COPIED. Two of us, about
  // our own work. The client never sees it and is never told it exists - all it
  // says is that their documents are in, which they already know because they
  // sent them. 30 Nov 2026.
  'app/api/lane-check/route.ts': 'tells the credit assessor a lane of documents is complete; internal',
  'app/api/invite-user/route.ts': 'invites a staff member to the portal; no deal exists',
  'app/api/2fa/send/route.ts': 'the sign-in code, to one of us; no deal exists',
  // A CLIENT DOES RECEIVE THIS ONE, AND IT STILL MUST NOT BE FILED.
  //
  // 30 Nov 2026. Six digits to open their documents page. It is not about the
  // deal - it carries no figure, no lender, no property, not even a link - and
  // a code sitting in a SalesTrekker card is a code anybody who can open that
  // card could use to read the client's paperwork. The whole point of having
  // an address AND a code is that they travel separately.
  'lib/the-code-email.ts': 'the six digit code to open a documents page; not about the deal, and filing it would be a way in',
  // GOES TO A ROBOT, NOT A PERSON. The valuations bot reads a plain-text block
  // of Key: Value lines and orders in CoreLogic - see
  // docs/CRM_valuation_email_spec.md. The client is never on it and never
  // hears about it; what a SalesTrekker card wants is what the CLIENT was
  // told. 17 Aug 2026.
  'app/api/send-valuation/route.ts': 'the valuations bot; a plain-text order, never seen by a client',
  // TELLS OUR OWN MANAGEMENT SOMETHING IN THE PORTAL IS WRONG. A fee out of
  // date, a calculation light. The client is never on it and never hears
  // about it. 17 Aug 2026, Alan's item 5.
  'app/api/flag-raised/route.ts': 'tells management something in the portal is wrong; internal',
  // AND BACK TO WHOEVER SPOTTED IT, once it is fixed and checked. One of us,
  // about our own screens. No client is on it and none ever hears about it.
  'app/api/flag-closed/route.ts': 'tells whoever flagged it that it is fixed and checked; internal',
  // CREDIT TELLING A BROKER WHY A FILE HAS COME BACK. Two of us, about our own
  // work. The client is never on it. 11 Nov 2026, Alan's item 3.
  'app/api/cannot-action/route.ts': 'tells the broker credit could not action it; internal',
  // ASKS OUR OWN REQUESTING TEAM TO CHASE WHAT IS STILL OUT. It goes where the
  // original request went, which is one of us, never the client. 11 Nov 2026.
  'app/api/chase-documents/route.ts': 'asks our requesting team to chase; the client is never on it',
  // GOES TO A CLIENT, AND HAS NO DEAL BEHIND IT. Fabio, 22 Oct 2026: "on
  // templates folder only ones associated to deal as those are the one that
  // have bcc". The Templates page has no deal card, so there is no code to
  // read - it offers a BCC box to type into instead.
  'app/api/send-template-email/route.ts': 'the Templates page, which has no deal; it carries a typed BCC box',
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.') || e.name === '_to_delete') continue
    const p = `${dir}/${e.name}`
    if (e.isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(e.name) && !e.name.endsWith('.test.ts')) out.push(p)
  }
  return out
}

const SENDS = /api\.resend\.com\/emails/

describe('nothing new sends to a client without filing itself', () => {
  it('every sender is on one list or the other', () => {
    const senders = [...walk('lib'), ...walk('app')]
      .filter(f => SENDS.test(readFileSync(f, 'utf8')))
      .filter(f => !(f in TO_A_CLIENT) && !(f in NOT_TO_A_CLIENT))
    expect(senders,
      'this file sends email. Add the deal’s BCC with bccForDeal and list it in '
      + 'TO_A_CLIENT, or say in NOT_TO_A_CLIENT why a client never receives it.').toEqual([])
  })

  it('and the ones that go to a client really do read the deal’s code', () => {
    for (const file of Object.keys(TO_A_CLIENT)) {
      const src = readFileSync(file, 'utf8')
      expect(src, `${file} no longer reads the SalesTrekker code`).toContain('bccForDeal')
      // Either spelling: `bcc: [...]` or the shorthand `{ bcc }`.
      expect(src, `${file} reads it but never puts it on the email`)
        .toMatch(/bcc:\s|\{\s*bcc\s*\}/)
    }
  })

  it('the milestone screen says when it cannot file itself', () => {
    expect(readFileSync('app/api/send-milestone-email/route.ts', 'utf8')).toContain('bccGap')
  })
})

describe('what gets BCC’d, and what does not', () => {
  const deal = { salestrekker_bcc: 'deal-12345@salestrekker.com' }

  it('the deal’s own code, when there is one', () => {
    expect(bccForDeal(deal)).toEqual(['deal-12345@salestrekker.com'])
    expect(bccGap(deal)).toBe('')
  })

  it('nothing on a deal with no code, and it says so', () => {
    expect(bccForDeal({})).toEqual([])
    expect(bccForDeal({ salestrekker_bcc: '   ' })).toEqual([])
    expect(bccGap({})).toContain('will not file itself')
    expect(bccGap({})).toContain('SalesTrekker')
  })

  it('NEVER ON A TEST DEAL', () => {
    // A test deal turns the email round to the sender. Filing it would put a
    // test against a real client's card, which is worse than not filing it.
    expect(bccForDeal(deal, { redirected: true })).toEqual([])
    // And it does not nag about a code it would refuse to use anyway.
    expect(bccGap({}, { redirected: true })).toBe('')
  })
})
