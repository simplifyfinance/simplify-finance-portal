// THE THREE EMAILS A DEAL CAN SEND, AND WHEN EACH ONE IS READY.
//
// Fabio, 29 Sep 2026: "a series of template emails... on milestones, for
// example, formal approval emails, pre-approval emails". Then, the next day,
// having looked: "we dont have a condtional apporval tempalkte we have a
// pre-approval and a pre-approval extnesion confirmaiton".
//
// THREE, NOT FOUR. The extension is the pre-approval with three changes - see
// lib/preapproval-email.ts, which builds both from one file for exactly that
// reason - but it is a separate thing to SEND, with its own moment and its own
// record.
//
// WHAT "READY" MEANS. The deal has reached the milestone the email announces.
// Nothing here checks whether the email would read well; the send screen does
// that, because a missing figure is a thing to fix rather than a reason to hide
// the button. An email that is not ready is still listed and still says why -
// hiding it just means somebody asks where it went.

import { reached } from './the-seven-steps'

const txt = (v: any) => String(v ?? '').trim()

export type TemplateId = 'preapproval' | 'preapproval_extension' | 'conditional_approval' | 'formal_approval'
  | 'final_checkin' | 'offer_accepted'
  // THE SETTLEMENT FIVE, 17 Nov 2026. Same dropdown, same preview, same copy
  // and paste - Fabio: "Look at how we do the templates. There's a little drop
  // down box on the deal card... Nothing changes."
  //
  // The formal approval is NOT one of them. The spec says formal approval and
  // the welcome are one email, and the portal already sends the approval, so it
  // is extended rather than joined by a near-identical second email.
  | 'loan_documents' | 'settlement_numbers' | 'settlement_booked' | 'settled' | 'month_in'

export type MilestoneTemplate = {
  id: TemplateId
  name: string
  // The bank's own letter. Fabio, 29 Sep: "letter is compulsory" - every one of
  // these says "please find attached", and an email that says that with nothing
  // attached is a phone call.
  // THREE OF THE FOUR SAY "please find attached", AND ONE DOES NOT.
  //
  // This was a literal `true` because every milestone email announced something
  // the bank had put in writing. The final check-in announces nothing and
  // carries nothing, so the rule it was standing in for is written properly in
  // lib/milestone-menu.test.ts: a template that PROMISES an attachment must
  // require one.
  letterRequired: boolean
  // Settlements copied in. Fabio's instinct on the other two, which I agree
  // with: there is no settlement to run on a pre-approval and a house hunt can
  // take months, so it would fill their inbox with deals nobody can act on.
  copySettlements: boolean
  // WHO IT GOES OUT AS, AND WHETHER THAT IS A CHOICE.
  //
  // The other three are signed by whoever is logged in, because announcing a
  // bank's decision is done by the person who just read the letter. The final
  // check-in is a chase: it is sent on behalf of the broker whose client went
  // quiet, which may not be the person at the keyboard, and it carries that
  // broker's own booking link and trading name.
  //
  // So this template picks its sender the way the Templates page forms do -
  // broker, brand, Calendly - see app/(app)/templates/useSender.ts. A template
  // without this keeps the old behaviour untouched.
  picksSender: boolean
  // WHICH TRADING NAME IT GOES OUT UNDER, without handing over the broker.
  //
  // 17 Nov 2026. Fabio: "make sure multi brand is on navigate etc" - and it was
  // not. brandId was only ever sent to the API when a template picked its
  // SENDER, which only the final check-in does, so every other template
  // resolved to the default and a settlement email could only ever go out as
  // Simplify Finance.
  //
  // A deal has no brand column, so the brand cannot be read off the record -
  // somebody has to say. The settlement five say it with this and nothing else:
  // the sender is whoever is logged in, because a settlements officer sends
  // their own email, but the brand follows the client.
  //
  // picksSender implies this. A template that chooses a broker has always
  // chosen the brand with them.
  picksBrand?: boolean
}

export const TEMPLATES: MilestoneTemplate[] = [
  // FIRST, BECAUSE IT IS THE EARLIEST POINT A DEAL CAN REACH THIS LIST - the
  // borrowing capacity has gone and nothing has come back. TEMPLATES is in the
  // order a deal LIVES them; see LIVED below.
  // NOBODY PICKS A SENDER ANY MORE - 19 Nov 2026.
  //
  // This one had a dropdown: choose a broker, send as him. Fabio, reading
  // Catherine's note about a formal approval signed by a credit assessor: "I
  // never want a staff member to impersonate a broker."
  //
  // So the rule is the same on every template now - the broker on the file
  // signs his own, the team signs everybody else's, and the broker is copied
  // either way. See lib/nobody-signs-for-somebody-else.ts. The booking button
  // this email carries reads the broker on the FILE rather than the one
  // somebody picked.
  { id: 'final_checkin', name: 'Final check-in', letterRequired: false, copySettlements: false, picksSender: false },
  // OFFER ACCEPTED. 21 Oct 2026. A pre-approved client has found a house and
  // the offer is on. There is no letter from a bank to attach - this one
  // announces what WE are doing and asks for what is still outstanding - and
  // there is no settlement to run yet, so neither flag is on.
  { id: 'offer_accepted', name: 'Offer accepted', letterRequired: false, copySettlements: false, picksSender: false },
  { id: 'preapproval', name: 'Pre-approval', letterRequired: true, copySettlements: false, picksSender: false },
  { id: 'preapproval_extension', name: 'Pre-approval extension', letterRequired: true, copySettlements: false, picksSender: false },
  // THE SIXTH, 1 Dec 2026, and the gap Cath found on an ANZ deal. There was a
  // pre-approval and an extension and nothing in between, so a conditional
  // approval went out on a letter written for somebody who had not found a
  // house yet - "once you have an offer accepted", "if there are any properties
  // that interest you". By conditional approval they have found it.
  //
  // THE LETTER IS NOT REQUIRED ON THIS ONE. A lender often conditionally
  // approves on the phone or in their portal days before the letter arrives,
  // and the email is worth sending then. It says "we will send their letter
  // through as soon as we have it" instead of claiming an attachment.
  { id: 'conditional_approval', name: 'Conditional approval', letterRequired: false, copySettlements: false, picksSender: false },
  { id: 'formal_approval', name: 'Formal approval', letterRequired: true, copySettlements: true, picksSender: false },
  // NONE OF THE FIVE CARRIES A LENDER'S LETTER. They announce what WE are doing
  // - documents are out, here are the numbers, the date is set, it is done.
  // The one attachment among them is the settlement summary on the settled
  // email, which is ours and not the bank's.
  //
  // Settlements are copied on all but the last: there is a settlement running.
  // A month after it has gone there is nothing for them to act on.
  { picksBrand: true, id: 'loan_documents', name: 'Loan documents', letterRequired: false, copySettlements: true, picksSender: false },
  { picksBrand: true, id: 'settlement_numbers', name: 'Settlement numbers', letterRequired: false, copySettlements: true, picksSender: false },
  { picksBrand: true, id: 'settlement_booked', name: 'Settlement booked', letterRequired: false, copySettlements: true, picksSender: false },
  { picksBrand: true, id: 'settled', name: 'Settled', letterRequired: false, copySettlements: true, picksSender: false },
  { picksBrand: true, id: 'month_in', name: 'One month in', letterRequired: false, copySettlements: false, picksSender: false },
]

export function templateById(id: any): MilestoneTemplate | null {
  return TEMPLATES.find(t => t.id === txt(id)) || null
}

// --- what has already gone out ---------------------------------------------

export type SentEmail = {
  template: TemplateId
  at: string
  by: string
  to: string[]
  cc: string[]
  // Whether the bank's letter went with it. Kept because "we told them" and
  // "we told them and sent the approval" are different claims.
  attached: boolean
  // WHETHER THIS ONE CARRIED THE RBA NOTICE. An email sent on the 2nd said the
  // rate did not include the increase; one sent on the 25th did not, because by
  // then the bank had passed it on. In six months that is a question with an
  // answer rather than a guess. See lib/rate-notice.ts.
  rateNotice?: boolean
}

export function emailsSent(deal: any): SentEmail[] {
  const raw = deal?.emails_sent
  if (!Array.isArray(raw)) return []
  return raw
    .filter(x => x && templateById(x.template))
    .map((x: any) => ({
      template: txt(x.template) as TemplateId,
      at: txt(x.at),
      by: txt(x.by),
      to: Array.isArray(x.to) ? x.to.map(txt).filter(Boolean) : [],
      cc: Array.isArray(x.cc) ? x.cc.map(txt).filter(Boolean) : [],
      attached: !!x.attached,
      rateNotice: x.rateNotice === true,
    }))
}

// The most recent one of a kind. A template can go twice - a client loses the
// email, a second applicant is added - so this is the latest, not the only.
export function lastSent(deal: any, id: TemplateId): SentEmail | null {
  const mine = emailsSent(deal).filter(e => e.template === id)
  if (mine.length === 0) return null
  return mine.reduce((a, b) => (a.at > b.at ? a : b))
}

export function timesSent(deal: any, id: TemplateId): number {
  return emailsSent(deal).filter(e => e.template === id).length
}

// The whole list back, for the caller to save in one write. Never a partial
// update: emails_sent is a JSON column and two half-writes lose a send.
export function withSent(deal: any, entry: SentEmail): SentEmail[] {
  return [...emailsSent(deal), entry]
}

// --- which one is ready, and why not -----------------------------------------

export type MenuState = 'ready' | 'sent' | 'not_yet'

export type MenuItem = {
  id: TemplateId
  name: string
  state: MenuState
  // "approved 29 Sep", "sent 12 Sep by Katie", "no pre-approval recorded"
  note: string
}

/** Whole days since an ISO date, or null where there is not one. */
function daysSince(iso: any, now: Date = new Date()): number | null {
  const d = new Date(txt(iso))
  if (!txt(iso) || Number.isNaN(d.getTime())) return null
  return Math.floor((now.getTime() - d.getTime()) / 86400000)
}

function when(iso: any): string {
  const d = new Date(txt(iso))
  if (!txt(iso) || Number.isNaN(d.getTime())) return ''
  return `${d.getUTCDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()]}`
}

// READY IS ABOUT THE DEAL, NOT ABOUT THE EMAIL.
//
// The extension is the one with a rule of its own: there is nothing to extend
// until a pre-approval has actually been told to the client, so it stays out of
// reach until the pre-approval email has gone.
function readiness(deal: any, t: MilestoneTemplate): { state: MenuState; note: string } {
  const already = lastSent(deal, t.id)
  const sentNote = already
    ? `sent ${when(already.at)}${already.by ? ` by ${already.by}` : ''}`
    : ''

  // ALWAYS AVAILABLE, ON PURPOSE.
  //
  // Fabio, 9 Oct 2026: "this is when we are chasing clients so dont tie to
  // anyhting like formal apporval settlement etc make it always available to
  // generate."
  //
  // The other three announce something that either happened or did not, so they
  // ask the deal. Nothing in the record knows whether a client has gone quiet -
  // a person decides that - and a portal that guessed would hide the button on
  // the deal somebody wants it for. Sent once already is still said, because
  // sending it twice is worth noticing; it is not stopped.
  // ALWAYS AVAILABLE, FOR THE SAME REASON AS THE FINAL CHECK-IN.
  //
  // Fabio, 21 Oct 2026: "I don't want it to be locked to any stage. It's
  // always available."
  //
  // A pre-approved client can accept an offer on any day of the week, and
  // nothing in the record knows the moment it happens - an agent rings them.
  // Gating this on a stage would hide the button on exactly the deal somebody
  // wants it for. Sent once already is still said, because a second offer on a
  // second house is worth noticing; it is not stopped.
  if (t.id === 'offer_accepted') {
    return already
      ? { state: 'sent', note: `${sentNote}${timesSent(deal, t.id) > 1 ? ` \u00b7 ${timesSent(deal, t.id)} times` : ''}` }
      : { state: 'ready', note: 'send when an offer has been accepted' }
  }

  if (t.id === 'final_checkin') {
    return already
      ? { state: 'sent', note: `${sentNote}${timesSent(deal, t.id) > 1 ? ` \u00b7 ${timesSent(deal, t.id)} times` : ''}` }
      : { state: 'ready', note: 'send whenever a client has gone quiet' }
  }

  if (t.id === 'formal_approval') {
    if (!deal?.formal_approval_at) return { state: 'not_yet', note: 'not formally approved yet' }
    return already
      ? { state: 'sent', note: sentNote }
      : { state: 'ready', note: `approved ${when(deal.formal_approval_at)}` }
  }

  // READY FROM LODGEMENT UNTIL FORMAL APPROVAL LANDS.
  //
  // 3 Dec 2026. It used to wait for an accepted offer, which tied it to a
  // purchase. Catherine moved a deal to pre-approved trying to unlock it and
  // asked what the trigger was. Fabio, reading that:
  //
  //   "An accepted offer shouldn't unlock conditional approval. The minute I
  //    move a deal box to lodged, a conditional approval template will be
  //    available, regardless of what the deal type is."
  //
  // AND THE TWO ARE NOT A SEQUENCE. "There's no such thing as conditionally
  // approved and pre-approved." A pre-approval is a purchase, and the team moves
  // that card to pre-approval. A conditional approval is a lender's conditions
  // on a lodged file - usually a refinance - and the card STAYS IN LODGED.
  // Nothing here writes a date or moves a stage, and
  // lib/a-conditional-approval-moves-nothing.test.ts is there to keep it that
  // way: sending an email is not the same act as recording a decision.
  //
  // THE DEAL TYPE IS NOT CHECKED, deliberately. Fabio: "my team should know
  // that if it's a sale, if it's a purchase, they just get a pre-approval." The
  // portal offers the template; the person choosing knows which deal they are
  // on, and a rule guessing at it would be wrong on the day it mattered.
  //
  // It can be sent more than once - a lender adds a condition, or the first one
  // went before the letter arrived - so a sent one still reads as ready.
  if (t.id === 'conditional_approval') {
    if (deal?.formal_approval_at) {
      return { state: 'not_yet', note: 'already formally approved' }
    }
    if (!deal?.lodged_at) return { state: 'not_yet', note: 'not lodged yet' }
    return already
      ? { state: 'ready', note: `${sentNote} \u00b7 can be sent again` }
      : { state: 'ready', note: `lodged ${when(deal.lodged_at)}` }
  }

  // ALSO FROM LODGEMENT. 3 Dec 2026, Fabio to Catherine:
  //
  //   "If you want the deal marked as pre-approved we just issue the
  //    pre-approval template and move the deal card to pre-approved."
  //
  // The email comes FIRST and the card moves after, so waiting for the card to
  // have moved was asking for the second half before the first. It used to need
  // preapproval_at, which is set by a person pressing Mark as preapproved.
  //
  // The two templates now unlock at the same moment and the person picks: a
  // purchase gets the pre-approval and the card moves, a lodged file with
  // conditions gets the conditional and the card stays put. Neither one is a
  // step towards the other.
  if (t.id === 'preapproval') {
    if (!deal?.lodged_at && !deal?.preapproval_at) {
      return { state: 'not_yet', note: 'not lodged yet' }
    }
    if (already) return { state: 'sent', note: sentNote }
    return deal?.preapproval_at
      ? { state: 'ready', note: `pre-approved ${when(deal.preapproval_at)}` }
      : { state: 'ready', note: `lodged ${when(deal.lodged_at)}` }
  }

  // THE SETTLEMENT FIVE ASK THE DEAL, like the formal approval does.
  //
  // Each one announces something that has either happened or has not, and the
  // settlement steps already record exactly that. A template whose moment has
  // not arrived is listed and says why rather than hidden - a missing button is
  // a question and a greyed one is an answer.
  if (t.id === 'loan_documents') {
    if (!reached(deal, 'contracts_issued')) {
      return { state: 'not_yet', note: 'the loan documents have not been issued yet' }
    }
    return already
      ? { state: 'sent', note: `${sentNote}${timesSent(deal, t.id) > 1 ? ` \u00b7 ${timesSent(deal, t.id)} times` : ''}` }
      : { state: 'ready', note: 'the documents are out to the client' }
  }

  if (t.id === 'settlement_numbers') {
    // A DATE, NOT A STEP. The numbers go about a week before settlement, and
    // what makes that possible is knowing the day - which can be a booked date
    // or an expected one.
    const on = txt(deal?.confirmed_settlement_date) || txt(deal?.expected_settlement_date)
    if (!on) return { state: 'not_yet', note: 'no settlement date yet' }
    return already
      ? { state: 'sent', note: sentNote }
      : { state: 'ready', note: `settling ${when(on)}` }
  }

  if (t.id === 'settlement_booked') {
    // CONFIRMED, NOT EXPECTED. "Your settlement is booked" about a date nobody
    // has accepted is the email that gets a client to book a removalist.
    const on = txt(deal?.confirmed_settlement_date)
    if (!on) return { state: 'not_yet', note: 'no confirmed settlement date' }
    return already
      ? { state: 'sent', note: sentNote }
      : { state: 'ready', note: `booked for ${when(on)}` }
  }

  if (t.id === 'settled') {
    if (!deal?.settled_at) return { state: 'not_yet', note: 'not settled yet' }
    return already
      ? { state: 'sent', note: sentNote }
      : { state: 'ready', note: `settled ${when(deal.settled_at)}` }
  }

  if (t.id === 'month_in') {
    if (!deal?.settled_at) return { state: 'not_yet', note: 'not settled yet' }
    const days = daysSince(deal.settled_at)
    if (already) return { state: 'sent', note: sentNote }
    // READY EARLY RATHER THAN LOCKED. Thirty days is when it is DUE, and a
    // client who rings on day twenty with a question is a client somebody wants
    // to send it to. The note says how long it has been so nobody sends it on
    // the afternoon of settlement by accident.
    return days === null
      ? { state: 'ready', note: 'settled' }
      : { state: 'ready', note: days >= 30 ? `settled ${days} days ago - due now` : `settled ${days} days ago` }
  }

  // preapproval_extension
  if (!deal?.preapproval_at) return { state: 'not_yet', note: 'no pre-approval recorded' }
  if (!lastSent(deal, 'preapproval')) {
    return { state: 'not_yet', note: 'the pre-approval email has not gone yet' }
  }
  return already
    ? { state: 'sent', note: `${sentNote}${timesSent(deal, t.id) > 1 ? ` · ${timesSent(deal, t.id)} extensions` : ''}` }
    : { state: 'ready', note: 'the pre-approval has been sent' }
}

// THE MENU, IN THE ORDER IT IS READ. What is ready leads, what has gone sits
// under it, and what is not yet is last and says why - listed rather than
// hidden, because a missing button is a question and a greyed one is an answer.
//
// WITHIN "READY", THE FURTHEST MILESTONE COMES FIRST.
//
// TEMPLATES is in the order a deal LIVES them - pre-approval, extension, formal
// approval - and the first version sorted by that, so a formally approved deal
// offered the pre-approval email first. Wrong way round: the one somebody wants
// is the milestone just reached, and anything earlier still unsent is months
// late rather than next.
const LIVED = (id: TemplateId) => TEMPLATES.findIndex(t => t.id === id)

export function menuFor(deal: any): MenuItem[] {
  const items = TEMPLATES.map(t => ({ id: t.id, name: t.name, ...readiness(deal, t) }))
  const rank: Record<MenuState, number> = { ready: 0, sent: 1, not_yet: 2 }
  return items.sort((a, b) => {
    if (rank[a.state] !== rank[b.state]) return rank[a.state] - rank[b.state]
    // Ready: newest milestone first. Everything else: the order a deal lives
    // them, which is how somebody reads a history.
    return a.state === 'ready' ? LIVED(b.id) - LIVED(a.id) : LIVED(a.id) - LIVED(b.id)
  })
}

// The one to open when somebody presses Email without choosing: the milestone
// this deal has just reached. Null where nothing is ready - then the menu opens
// and explains itself.
//
// THE FINAL CHECK-IN IS NEVER SUGGESTED. It is always ready, so without this it
// would be the answer on every deal that has reached no milestone - and pressing
// Email on a brand new deal would offer to close the client's file. It is a
// decision a person makes about a client who has gone quiet, never the portal's
// idea of what comes next. It is in the menu, one click away, and that is where
// it belongs.
// ALWAYS AVAILABLE IS NOT THE SAME AS ALWAYS SUGGESTED.
//
// Two of these are ready on every deal by design - the final check-in and, from
// 21 Oct 2026, the offer accepted. Neither is a milestone the record knows
// about: a client goes quiet, or an agent rings them, and a person decides.
//
// Without this, pressing Email on a brand new deal would offer to tell the
// client their offer had been accepted. The suggestion is for the thing that
// HAS happened; these two stay one press away in the list.
const NEVER_SUGGESTED: TemplateId[] = ['final_checkin', 'offer_accepted']

// ONE DOOR, AND IT IS THE STEP THE FIGURES ARE TYPED ON.
//
// 21 Oct 2026. The offer accepted email was reachable three ways: the Templates
// page, the Client emails menu on the deal card, and the Tell the client link
// at the bottom of the offer accepted step. Fabio tested the first one on a
// deal that had never had an offer accepted and got a rate nobody had typed -
// Orange Advantage at 5.99%, straight off the lending option, which is the
// pre-approval. That is the exact fault Belle reported and this template was
// built to end.
//
// "think best to have one way to send that and it is via offer accepted process
// this is going to be too hard otherwise", then, of the deal card menu: "no
// point being there either."
//
// He is right, and the reason is not tidiness. THE EMAIL QUOTES FIVE FIGURES
// THAT ARE ONLY ASKED FOR ON ONE SCREEN - the product, the rate, the term, the
// repayment type and the interest only years, in The loan now. Reached from
// anywhere else there is no way to answer them, so the email falls back to the
// pre-approval and says nothing about having done so. A door with no way to
// fill the form behind it is worse than no door.
//
// It stays in TEMPLATES and in menuFor: those are the record of what exists,
// and the send screen still opens on ?email=offer_accepted. Only the two LISTS
// somebody browses leave it out.
//
// THE SETTLEMENT FIVE JOIN IT, for the same reason and after the same kind of
// bug. They read the settlement date, the outstandings, the figures and the
// lender's own answers - none of which can be filled in from the Templates
// page. Sent from there they would quietly fall back to whatever the deal
// happened to hold, which is exactly how the offer accepted email once quoted
// a product and a rate nobody had typed.
export const SENT_FROM_ITS_OWN_STEP: TemplateId[] = [
  'offer_accepted',
  'loan_documents', 'settlement_numbers', 'settlement_booked', 'settled', 'month_in',
]

/** The menu somebody browses. The same list, less the ones with one door. */
export function menuToBrowse(deal: any): MenuItem[] {
  return menuFor(deal).filter(i => !SENT_FROM_ITS_OWN_STEP.includes(i.id))
}

export function suggestedFor(deal: any): TemplateId | null {
  return menuFor(deal).find(i => i.state === 'ready' && !NEVER_SUGGESTED.includes(i.id))?.id || null
}
