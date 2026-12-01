// THE CONDITIONAL APPROVAL EMAIL.
//
// The sixth approval template, and the gap Cath found on an ANZ deal: there was
// a pre-approval and a pre-approval extension and nothing in between, so a
// conditional approval went out on a letter written for somebody who had not
// found a house yet.
//
// WHY THE PRE-APPROVAL CANNOT BE REUSED. Read it and every line is in the
// future tense about a property that does not exist - "once you have an offer
// accepted", "if there are any properties that interest you", a note about
// strata affecting borrowing capacity. By conditional approval they have found
// the house and a lender has approved THAT house. None of it is true any more.
//
// TWO LISTS, NOT ONE, AND THIS IS THE PART THAT MATTERS.
//
// Fabio's draft had the lender's conditions and the client's documents both
// under ticks. Read by a client that says "here are nine things for you to do",
// including arranging a valuation, which is ours. Split into what WE are
// working through and what we need from THEM, it is the difference between a
// client who sends two documents and one who rings asking how to book a valuer.
//
// EVERY CONDITION IS TYPED, NOT PICKED FROM A LIST. Fabio, 1 Dec 2026: "make
// sure we can change wording on conditions". A lender's conditions are a
// lender's words - "satisfactory valuation", "confirmation of rental income
// from a managing agent", "evidence the personal loan has been closed" - and a
// fixed menu would be wrong on the third deal. The valuation sentence is
// offered because it is on nearly every one, and it can be edited like the
// rest.

import { emailShell } from './email-shell'
import { type Brand, DEFAULT_BRAND } from './brand'
import { p, hero, heading, markedList, noteBox, signature, plain, strip } from './milestone-email-parts'

const DISCLAIMER =
  'This email and any attachments are confidential and intended only for the named recipient. ' +
  'A conditional approval is not a formal approval. It remains subject to the lender&rsquo;s ' +
  'conditions being satisfied, to a satisfactory property and valuation, and to your ' +
  'circumstances not changing. '

// THE SENTENCE THAT IS ON NEARLY EVERY ONE, offered as a starting point rather
// than printed whatever happens.
export const USUAL_VALUATION =
  'Satisfactory valuation of the property. We have ordered this and the valuer may contact '
  + 'the agent, you or your property manager to arrange access.'

export const USUAL_TELL_US =
  'Let us know if anything changes with your employment, income or expenses before settlement.'

export type ConditionalContext = {
  brand?: Brand
  clientNames: string
  lenderName: string
  /** The property this approval is for. Empty on a refinance with none recorded. */
  property: string
  /** False when the lender's letter has not arrived yet. */
  letterAttached: boolean
  /** The lender's conditions, in their words, as typed. */
  conditions: string[]
  /** What the client has to send. Usually lifted off the Documents tab. */
  clientNeeds: string[]
  /** "12 December 2026", or empty on a refinance. */
  financeDate: string
  /** "26 February 2027", or empty. */
  expiry: string
  senderName: string
  senderEmail: string
  senderPhone: string
  senderWeb: string
}

const txt = (v: any) => String(v ?? '').trim()

// WORDS, NEVER MARKUP.
//
// 1 Dec 2026. These two lists are the only things in any milestone email that
// arrive as free text from a browser AND land inside the HTML - everything else
// posted from the send screen is an id, a key or a figure, which is the rule
// lib/emails-survive-the-lock.test.ts exists to hold.
//
// Fabio asked for the wording to be editable and he is right: a lender's
// conditions are that lender's words. So the browser may send words. It may not
// send a tag, a link or a style, and escaping here is what makes those two
// different things rather than the same thing.
const asWords = (v: any) => txt(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const lines = (v: any): string[] =>
  (Array.isArray(v) ? v : []).map(asWords).filter(Boolean)

export function buildConditionalApprovalEmail(ctx: ConditionalContext): {
  subject: string; html: string; plainText: string
} {
  const brand = ctx.brand || DEFAULT_BRAND
  const lender = txt(ctx.lenderName) || 'the lender'
  const property = txt(ctx.property)
  const conditions = lines(ctx.conditions)
  const needs = lines(ctx.clientNeeds)
  const finance = txt(ctx.financeDate)
  const expiry = txt(ctx.expiry)

  // THE OPENING CHANGES WITH THE ATTACHMENT, and never claims one that is not
  // there. An email saying "the approval is attached" with nothing on it is a
  // client ringing to ask where it is.
  const about = property ? ` for ${property}` : ''
  const opening = ctx.letterAttached
    ? `Great news &mdash; ${lender} has conditionally approved your home loan${about}. `
      + 'The approval is attached.'
    : `Great news &mdash; ${lender} has conditionally approved your home loan${about}. `
      + 'We will send their letter through as soon as we have it.'

  const body =
    p(`Hi ${txt(ctx.clientNames) || 'there'},`) +
    hero(opening) +

    heading('What conditional means') +
    p(`${lender} is happy with your application, but there are a few conditions to satisfy `
      + `before they can issue formal approval. We will manage these with ${lender} and keep `
      + 'you updated along the way.') +

    // A HEADING WITH NOTHING UNDER IT IS WORSE THAN NO HEADING. Both lists are
    // dropped entirely when empty rather than printed bare.
    (conditions.length
      ? heading('Conditions we are working through') + markedList(conditions, 'tick')
      : '') +

    (needs.length
      ? heading('What we need from you') + markedList(needs, 'tick')
      : '') +

    (finance
      ? noteBox(`<b>Your finance date is ${finance}.</b> We are working to have formal approval `
        + 'in place before then. If it looks like we will need more time we will tell you early, '
        + 'so your solicitor or conveyancer can ask for an extension.')
      : '') +

    (expiry
      ? noteBox(`<b>This conditional approval expires on ${expiry}.</b> If formal approval is not `
        + `in place by then ${lender} may need to reassess, which can mean updated documents. `
        + 'We will keep an eye on it for you.')
      : '') +

    p('Please let us know if you have any questions.') +
    signature(ctx.senderName, brand.name, ctx.senderEmail, ctx.senderPhone, ctx.senderWeb)

  // THE PROPERTY IS THE POINT OF THE SUBJECT LINE. A client with two
  // applications running needs to know which one this is about before opening
  // it. With none recorded it names the lender instead of trailing off.
  const subject = property
    ? `Conditional approval &mdash; ${property}`
    : `Conditional approval &mdash; ${lender}`

  return {
    subject: subject.replace(/&mdash;/g, '—'),
    html: emailShell(body, DISCLAIMER, brand),
    plainText: plain([
      `Hi ${txt(ctx.clientNames) || 'there'},`,
      strip(opening),
      'WHAT CONDITIONAL MEANS',
      `${lender} is happy with your application, but there are a few conditions to satisfy `
        + 'before they can issue formal approval.',
      ...(conditions.length ? ['CONDITIONS WE ARE WORKING THROUGH', conditions.map(strip)] : []),
      ...(needs.length ? ['WHAT WE NEED FROM YOU', needs.map(strip)] : []),
      finance ? `Your finance date is ${finance}.` : '',
      expiry ? `This conditional approval expires on ${expiry}.` : '',
      'Please let us know if you have any questions.',
      ctx.senderName, brand.name,
    ]),
  }
}
