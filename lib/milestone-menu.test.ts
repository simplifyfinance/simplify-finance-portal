// WHICH EMAIL A DEAL CAN SEND, AND WHEN.
//
// Fabio, 30 Sep 2026: "we dont have a condtional apporval tempalkte we have a
// pre-approval and a pre-approval extnesion confirmaiton".
//
// NAMED FOR THE MENU, not for the emails. lib/milestone-emails.test.ts next
// door tests what the three emails SAY. I wrote this file over the top of that
// one by reusing its name, and the only thing that caught it was the suite
// count going DOWN rather than up - 2920 to 2909. Worth remembering: a new test
// file that does not raise the total has replaced something.

import { describe, it, expect } from 'vitest'
import {
  TEMPLATES, templateById, emailsSent, lastSent, timesSent, withSent,
  menuFor, suggestedFor, type SentEmail,
} from './milestone-emails'

const sent = (template: any, at: string, by = 'Katie Amos'): SentEmail => ({
  template, at, by, to: ['alexis@example.com'], cc: [], attached: true,
})

describe('the catalogue', () => {
  it('is eleven, and the conditional approval is one of them now', () => {
    // 9 Oct 2026: the final check-in joined them, for a client who has gone
    // quiet after the borrowing capacity. It leads the list because it is the
    // earliest point a deal can reach it - TEMPLATES is in the order a deal
    // LIVES them. Fabio, 30 Sep 2026, on the one that does NOT exist: "we dont
    // have a condtional apporval tempalkte".
    // 21 Oct 2026: the offer accepted joined them, for a pre-approved client
    // who has found a house. It sits beside the final check-in at the top for
    // the same reason - neither waits for a milestone the record knows about.
    // 17 Nov 2026: the settlement five joined them, in the order a deal lives
    // them - documents out, numbers, booked, settled, a month later. The formal
    // approval is NOT among them: the spec makes the approval and the welcome
    // one email, so it was extended rather than duplicated.
    //
    // 1 DEC 2026: the conditional approval joined them, and the line above that
    // said it never would is why this comment is worth reading. Fabio said in
    // September that there was no such template; in December Cath hit an ANZ
    // deal that needed one and the pre-approval did not fit, because every line
    // of it is about a house the client has not found yet.
    //
    // It sits between the extension and the formal approval, which is where a
    // deal lives it.
    expect(TEMPLATES.map(t => t.id))
      .toEqual(['final_checkin', 'offer_accepted', 'preapproval', 'preapproval_extension',
        'conditional_approval', 'formal_approval', 'loan_documents', 'settlement_numbers',
        'settlement_booked', 'settled', 'month_in'])
    expect(templateById('conditional_approval')).not.toBeNull()
  })

  // The ones whose body says "please find attached". An email that says that
  // with nothing attached is a phone call.
  const PROMISES_AN_ATTACHMENT = ['preapproval', 'preapproval_extension', 'formal_approval']

  it('every one that promises an attachment requires one', () => {
    // THE RULE THIS WAS ALWAYS STANDING IN FOR. It read "every one needs the
    // bank letter", which was true while every template announced something the
    // bank had put in writing - each of those says "please find attached", and
    // an email that says that with nothing attached is a phone call.
    //
    // The final check-in announces nothing and attaches nothing, so it is not
    // an exception to the rule; it is outside it.
    //
    // 21 OCT 2026: SAID AS THE RULE RATHER THAN AS A LIST OF EXCEPTIONS. This
    // read `toBe(t.id !== 'final_checkin')`, so adding the offer accepted
    // template - which also attaches nothing - failed a test whose own comment
    // says what it actually means. A second exception is the moment to stop
    // listing them.
    for (const t of TEMPLATES) {
      const promises = PROMISES_AN_ATTACHMENT.includes(t.id)
      expect(t.letterRequired, `${t.id}`).toBe(promises)
    }
  })

  it('settlements are copied once there is a settlement to run', () => {
    // There is no settlement to run on a pre-approval, and a house hunt can take
    // months - copying them would fill an inbox with deals nobody can act on.
    //
    // From formal approval on there IS one, so they are on every email until
    // the deal has settled and a month has passed - at that point there is
    // nothing left for them to act on.
    expect(TEMPLATES.filter(t => t.copySettlements).map(t => t.id)).toEqual([
      'formal_approval', 'loan_documents', 'settlement_numbers', 'settlement_booked', 'settled'])
    expect(templateById('month_in')!.copySettlements).toBe(false)
  })
})

describe('what has already gone out', () => {
  const deal = { emails_sent: [
    sent('preapproval', '2026-09-12T00:00:00Z'),
    sent('preapproval_extension', '2026-12-01T00:00:00Z', 'Fabio de Castro'),
  ] }

  it('reads them back', () => {
    expect(emailsSent(deal)).toHaveLength(2)
    expect(lastSent(deal, 'preapproval')!.by).toBe('Katie Amos')
  })

  it('takes the latest of a kind, not the first', () => {
    // A template can go twice: a client loses the email, an applicant is added.
    const twice = { emails_sent: [
      sent('preapproval', '2026-09-12T00:00:00Z', 'Katie Amos'),
      sent('preapproval', '2026-09-20T00:00:00Z', 'Ellie Watts'),
    ] }
    expect(lastSent(twice, 'preapproval')!.by).toBe('Ellie Watts')
    expect(timesSent(twice, 'preapproval')).toBe(2)
  })

  it('adds one without disturbing the rest', () => {
    const next = withSent(deal, sent('formal_approval', '2026-12-10T00:00:00Z'))
    expect(next).toHaveLength(3)
    expect(next.slice(0, 2)).toEqual(emailsSent(deal))
  })

  // The fixture used to be 'conditional_approval', which existed only as a
  // template nobody had built. It is a real one as of 1 Dec 2026, so the test
  // needs a name that really is not a template - otherwise it proves nothing.
  it('drops a template that no longer exists rather than listing it', () => {
    expect(emailsSent({ emails_sent: [sent('a_template_we_removed', '2026-09-01T00:00:00Z')] }))
      .toEqual([])
  })

  it('survives rubbish in the column', () => {
    expect(emailsSent({ emails_sent: 'nope' })).toEqual([])
    expect(emailsSent({ emails_sent: [null, {}] })).toEqual([])
    expect(lastSent({}, 'preapproval')).toBeNull()
  })
})

describe('what is ready on a deal', () => {
  it('no MILESTONE on a deal that has reached none, and still nothing suggested', () => {
    const menu = menuFor({})
    // TWO OF THEM ARE ALWAYS READY and neither is a milestone: nothing in the
    // record knows whether a client has gone quiet, or whether an agent has
    // just rung them about an accepted offer. Everything else waits.
    const ALWAYS = ['final_checkin', 'offer_accepted']
    expect(menu.filter(i => !ALWAYS.includes(i.id)).every(i => i.state === 'not_yet')).toBe(true)
    for (const id of ALWAYS) expect(menu.find(i => i.id === id)!.state, id).toBe('ready')

    // AND IT IS STILL NEVER THE SUGGESTION. Pressing Email on a brand new deal
    // must not offer to close the client's file. See suggestedFor.
    expect(suggestedFor({})).toBeNull()

    // Listed rather than hidden - a missing button is a question, a greyed one
    // is an answer.
    expect(menu).toHaveLength(11)
    for (const i of menu) expect(i.note).not.toBe('')
  })

  it('the pre-approval, once there is one', () => {
    const deal = { preapproval_at: '2026-09-12T00:00:00Z' }
    expect(suggestedFor(deal)).toBe('preapproval')
    expect(menuFor(deal).find(i => i.id === 'preapproval')!.note).toContain('pre-approved 12 Sep')
  })

  it('the formal approval, once there is one', () => {
    const deal = { preapproval_at: '2026-09-12T00:00:00Z', formal_approval_at: '2026-12-01T00:00:00Z' }
    expect(suggestedFor(deal)).toBe('formal_approval')
  })

  it('says when one has already gone, and who sent it', () => {
    const deal = { preapproval_at: '2026-09-12T00:00:00Z',
                   emails_sent: [sent('preapproval', '2026-09-12T00:00:00Z')] }
    const item = menuFor(deal).find(i => i.id === 'preapproval')!
    expect(item.state).toBe('sent')
    expect(item.note).toBe('sent 12 Sep by Katie Amos')
  })
})

describe('the extension has a rule of its own', () => {
  // There is nothing to extend until the client has actually been told about
  // the pre-approval.
  const preapproved = { preapproval_at: '2026-09-12T00:00:00Z' }

  it('is out of reach until the pre-approval email has gone', () => {
    const item = menuFor(preapproved).find(i => i.id === 'preapproval_extension')!
    expect(item.state).toBe('not_yet')
    expect(item.note).toBe('the pre-approval email has not gone yet')
  })

  it('becomes ready once it has', () => {
    const deal = { ...preapproved, emails_sent: [sent('preapproval', '2026-09-12T00:00:00Z')] }
    expect(menuFor(deal).find(i => i.id === 'preapproval_extension')!.state).toBe('ready')
  })

  it('counts them, which is what the $800 line turns on', () => {
    // Fabio's own wording: a fee applies beyond the SECOND pre-approval.
    const deal = { ...preapproved, emails_sent: [
      sent('preapproval', '2026-09-12T00:00:00Z'),
      sent('preapproval_extension', '2026-12-01T00:00:00Z'),
      sent('preapproval_extension', '2027-03-01T00:00:00Z'),
    ] }
    expect(timesSent(deal, 'preapproval_extension')).toBe(2)
    expect(menuFor(deal).find(i => i.id === 'preapproval_extension')!.note).toContain('2 extensions')
  })
})

describe('the menu reads in a useful order', () => {
  it('what is ready leads, what has gone follows, what is not yet is last', () => {
    const deal = {
      preapproval_at: '2026-09-12T00:00:00Z',
      formal_approval_at: '2026-12-01T00:00:00Z',
      emails_sent: [sent('preapproval', '2026-09-12T00:00:00Z')],
    }
    expect(menuFor(deal).map(i => [i.id, i.state])).toEqual([
      ['formal_approval', 'ready'],
      ['preapproval_extension', 'ready'],
      // Ready, but last of the ready ones: these two are the earliest things a
      // deal can reach and this one is formally approved, so they are the
      // least likely things anybody wants here.
      // The offer accepted leads the two of them: on any deal, telling a
      // client their offer is on is likelier than closing their file.
      ['offer_accepted', 'ready'],
      ['final_checkin', 'ready'],
      ['preapproval', 'sent'],
      // NOT YET, BECAUSE IT IS ALREADY TOO LATE. A conditional approval on a
      // deal the lender has formally approved would be a step backwards, so it
      // says so rather than offering itself.
      ['conditional_approval', 'not_yet'],
      // The settlement five are last and say why: this deal is formally
      // approved and has not reached any of them. Listed rather than hidden,
      // in the order a deal lives them, which is how somebody reads a history.
      ['loan_documents', 'not_yet'],
      ['settlement_numbers', 'not_yet'],
      ['settlement_booked', 'not_yet'],
      ['settled', 'not_yet'],
      ['month_in', 'not_yet'],
    ])
  })

  it('leads with the milestone just reached, not the earliest unsent one', () => {
    // The first version sorted by the order a deal LIVES these, so a formally
    // approved deal offered the pre-approval email first. The one somebody
    // wants is the milestone they have just hit.
    const deal = { preapproval_at: '2026-09-12T00:00:00Z', formal_approval_at: '2026-12-01T00:00:00Z' }
    expect(menuFor(deal)[0].id).toBe('formal_approval')
    expect(suggestedFor(deal)).toBe('formal_approval')
  })

  it('but reads history in the order it happened', () => {
    const deal = { preapproval_at: '2026-09-12T00:00:00Z', formal_approval_at: '2026-12-01T00:00:00Z',
                   emails_sent: [sent('formal_approval', '2026-12-01T00:00:00Z'),
                                 sent('preapproval', '2026-09-12T00:00:00Z')] }
    expect(menuFor(deal).filter(i => i.state === 'sent').map(i => i.id))
      .toEqual(['preapproval', 'formal_approval'])
  })
})
