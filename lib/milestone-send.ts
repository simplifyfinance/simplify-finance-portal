// TURNING A DEAL INTO THE EMAIL THAT GOES OUT.
//
// The builders in lib/formal-approval-email.ts and lib/preapproval-email.ts take
// a context - names, a lender, rows, blocks, a sender - and give back a subject,
// some HTML and the plain text. Nothing in the portal builds that context yet,
// and this is the file that does.
//
// WHY IT IS HERE AND NOT IN THE ROUTE. The send screen shows the client exactly
// what will arrive, and the route sends it. Those must be the same email or the
// preview is a lie, and the only way to guarantee that is one function that both
// call. It is also why this file does no input and output of its own: everything
// it needs is handed to it, so a test can hand it a deal and read the email back
// without a database.
//
// WHAT IT WILL NOT DO. It will not invent a figure, a date or an answer. Where
// something is missing the block comes out and the reason goes in `problems`,
// which the send screen prints before anybody presses anything. An email that
// quietly drops a condition is the failure this whole area exists to prevent.

import {
  loanDocumentsEmail, settlementNumbersEmail, settlementBookedEmail, settledEmail,
  monthInEmail, settlementWords, outstandingLines, isIoDeal,
} from './settlement-emails'
import {
  settlementRows, settlementNumbersGaps, numbersWorthSending, surplusGoesTo,
} from './the-settlement-numbers'
import { longDate as officeLongDate } from './same-date-everywhere'
import { handoverLine } from './who-has-you-now'
import { buildConditionalApprovalEmail, USUAL_VALUATION, USUAL_TELL_US }
  from './conditional-approval-email'
import { brokerLabel } from './broker-key'
import { securitiesOf } from './box-security'
import { isPurchase, isRefinance, settlementDate } from './settlement'
import { templateById, type TemplateId, type MilestoneTemplate } from './milestone-emails'
import { formalApprovalBlocks, preapprovalBlocks, withOverrides, on,
         securityState, waitingOnLender, type Block, type Overrides, offerAcceptedBlocks} from './milestone-blocks'
import { milestoneRows, missingFigures, shapeDisagreement } from './milestone-figures'
import { loanBlock } from './every-split-in-the-email'
import { contractsByPhrase, insuredPartyName, type LenderRule, answerTo, netbankingSteps } from './lender-rules'
import { buildFormalApprovalEmail } from './formal-approval-email'
import { buildOfferAcceptedEmail, loanMovedLine, depositPaidLine,
  type Valuation } from './offer-accepted-email'
import { buildPreapprovalEmail } from './preapproval-email'
import { buildFinalCheckinEmail } from './final-checkin-email'
import { lenderOnTheDeal, optionOnTheDeal, splitsOnTheDeal } from './client-agreement'
import { toldTheOtherSide, copyTheseIn, otherSideGaps } from './other-side'
import { clientEmails, clientFirstNames } from './client-emails'
import { theHouseBeingBought } from './which-house'
import { ruleFor, preapprovalAge } from './offer-accepted-rules'
import { DEFAULT_BRAND, type Brand } from './brand'

const txt = (v: any) => String(v ?? '').trim()

// Settlements are copied on the formal approval and on nothing else. The
// address lives here, once, beside the only rule that uses it.
export const SETTLEMENTS_EMAIL = 'settlements@simplifyfinance.com.au'

export type Sender = {
  name: string
  email: string
  phone: string
}

export type AssembleInput = {
  // --- the offer accepted email's own four choices -------------------------
  //
  // 21 Oct 2026. Everything else on this type comes off the deal. These are
  // the things only a person knows: which valuation was ordered, what went to
  // the lender with the contract, how long they said they would take, and
  // which outstanding documents to chase in this particular email.
  //
  // 22 Nov 2026: 'full_at_price' and 'short' joined them. This type had drifted
  // behind lib/offer-accepted-email.ts - it still listed three - and the cast
  // on the way out hid it. Kept honest now by naming the type itself.
  valuation?: Valuation
  sentWith?: string
  businessDays?: string
  /** What it came back at, where it came back short. */
  valuationAmount?: string
  documents?: string[]
  /** The term to offer where the fixed rate block is ticked on. */
  fixedTerm?: string
  /**
   * THE LENDER'S CONDITIONS, IN THEIR WORDS - conditional approval only.
   *
   * Typed, never derived. Fabio, 30 Nov 2026: "make sure we can change wording
   * on conditions." A lender's conditions are a lender's conditions; the portal
   * has no list it could honestly generate them from.
   */
  conditions?: string[]
  /** What the client has to send. Starts from the Documents tab, then edited. */
  clientNeeds?: string[]
  /** The contract's finance date, typed - no deal column holds one. */
  financeDate?: string
  /** Whether the lender's letter is actually attached to this send. */
  letterAttached?: boolean
  deal: any
  templateId: TemplateId
  // Answers already loaded for THIS deal's lender. An empty object is a lender
  // nobody has been asked about yet, which is a legitimate state.
  rules: Record<string, LenderRule>
  brand?: Brand
  sender: Sender
  /**
   * WHO PRESSED SEND, which is not always who signs it.
   *
   * 1 Dec 2026. Katie issued a formal approval and got no copy of it. Two
   * rules, written seven weeks apart, were sharing one field.
   *
   * 2 Oct: whoever sends gets copied, every template, no way off - because
   * these go out through Resend and appear in nobody's Sent items.
   * 19 Nov: a staff member never signs as a broker, so the team signs instead.
   *
   * The second overwrote `sender` with the team's address on its way past, and
   * the copy line - reading the same field - copied the team. Correct
   * signature, and the sender silently stopped being copied. Only brokers
   * sending their own deals still got one.
   *
   * So the signature and the copy are two separate questions now. Empty falls
   * back to `sender`, which is what every test and the old callers mean.
   */
  pressedSend?: string
  // The chosen broker's booking link, for the templates that offer one. Blank
  // means no button rather than a dead one - see lib/final-checkin-email.ts.
  calendlyUrl?: string
  // What the person ticked or unticked on the send screen, by block key.
  overrides?: Overrides
  // The "anything else" box.
  extra?: string
  // The extension's new expiry, as typed. The plain pre-approval works its own
  // out and ignores this.
  expiry?: string
  // HOW MUCH THE BUILDING HAS TO BE INSURED FOR, off this deal's approval
  // letter. Typed per deal and never remembered - it is a different figure every
  // time. Empty is normal: the sentence then names who has to be on the policy
  // without saying for how much.
  insuranceAmount?: string
  // THE RBA NOTICE FOR THIS DEAL'S LENDER, already decided - empty where the
  // notice is off or that bank has passed the increase on. Resolved by the
  // route, which is the only part of this that can read settings. See
  // lib/rate-notice.ts.
  rateNotice?: string
  now?: Date
}

export type Assembled = {
  template: MilestoneTemplate
  subject: string
  html: string
  plainText: string
  to: string[]
  cc: string[]
  blocks: Block[]
  // Everything worth reading before pressing send. Never a reason to refuse -
  // a missing solicitor email is a thing to go and fix, and the email is still
  // correct without it.
  problems: string[]
  // Whether the RBA notice went on this one, so the deal can record it.
  rateNotice: boolean
}

// "24 December 2026", the way a person says a date rather than the way a
// database stores one.
const MONTHS = ['January','February','March','April','May','June',
                'July','August','September','October','November','December']

/**
 * A DATE IN AN EMAIL, READ THE WAY SYDNEY READS IT.
 *
 * 1 Dec 2026. This was its own little clock - new Date(), then getUTCDate() -
 * and that is wrong for anything a person TYPES. "26 February 2027" is parsed
 * as midnight wherever the machine is: on a Sydney laptop that is still the
 * 25th in UTC, so the email said the 25th. The same build printed the 26th on
 * the server, which is how it passed every test ever written for it.
 *
 * It only ever bit typed dates. A date picker sends yyyy-mm-dd, which parses as
 * UTC midnight and came out right by luck.
 *
 * So it uses the portal's one clock, which formats in the office's own zone -
 * see lib/same-date-everywhere.ts, and scripts/check-one-clock.sh, which exists
 * because this is the second time a second clock has grown here.
 */
export function longDate(v: any): string {
  return officeLongDate(v)
}

// WHEN THE PRE-APPROVAL RUNS OUT. Off the lender's own validity period, from
// the day it was given - the same calculation the offer-accepted panel has been
// showing for weeks, so the email and the panel cannot disagree.
export function preapprovalExpiry(deal: any, now = new Date()): string {
  const lender = lenderOnTheDeal(deal?.lo_data || {})
  const age = preapprovalAge(deal?.preapproval_at, ruleFor(lender), now)
  return age ? longDate(age.expiresOn.toISOString()) : ''
}

/**
 * THE HOUSE THEY ARE BEING CONGRATULATED ON.
 *
 * 22 Nov 2026. Camille Jardeleza's offer accepted email opened
 * "Congratulations — 29 Clifton St, Bourkelands NSW 2650 is yours." She was
 * not buying 29 Clifton St. She already lives there.
 *
 * securityOf() takes the first property on the FACT FIND that looks like a
 * security, and falls back to the first one with an address at all. On a
 * purchase by somebody who already owns property - which is most purchases,
 * and every SMSF one - that is their existing house sitting at the top of
 * their own fact find. The email congratulated her on the home she already
 * had, in writing, with the price of the one she was buying underneath it.
 *
 * THE RIGHT ANSWER WAS ALREADY RECORDED. deals.purchase_address is written at
 * the offer accepted step - see components/OfferAccepted.tsx - which is the
 * step immediately before this email is sent. It is the one field on the deal
 * that means "the house being bought", and nothing read it here.
 *
 * The old answer stays as the fallback, for a refinance or a deal where the
 * address has not been typed yet. It was never wrong about those.
 */
export function propertyAddressOf(deal: any): string {
  // 25 Nov 2026: through lib/which-house.ts now. The order is unchanged - this
  // file had it right since 24 Nov - but it was the ONLY file that did, and
  // the handover and the board quick look both still had the old fault. One
  // answer, one place, and a test that fails the build if a second appears.
  return theHouseBeingBought(deal)
}

// THE BLOCKS, BEFORE ANYBODY TOUCHES THEM.
//
// Separated out because the send screen needs them to draw the tick list, and
// it must be looking at the same list the email is built from.
export function blocksFor(deal: any, templateId: TemplateId,
                          rules: Record<string, LenderRule>): Block[] {
  // NOT A FALL-THROUGH ANY MORE.
  //
  // 9 Oct 2026. This read "formal approval, otherwise the pre-approval blocks",
  // which was true while there were three templates and all three announced a
  // bank's decision. The final check-in then inherited the whole pre-approval
  // checklist - strata title, restricted postcodes, RP Data reports, deposit
  // bonds - on a screen for an email that contains none of it. Fabio saw it in
  // a deal: "we dont need the atatchements section on the left you are copying
  // from prepapproval dont do that".
  //
  // AN EMAIL WITH NOTHING OFF THE DEAL IN IT HAS NOTHING TO TICK. The final
  // check-in is four paragraphs and a signature - there is no sentence in it
  // that could be turned on or off, so the honest answer is an empty list and
  // the screen draws no section at all.
  if (templateId === 'final_checkin') return []
  // NOR IS THIS ONE. The conditional approval is two typed lists and two dates,
  // not sentences that turn on and off - and falling through to the pre-approval
  // checklist is exactly the accident the note above describes, a second time.
  if (templateId === 'conditional_approval') return []
  // Three of its own, and none of them from the pre-approval checklist. See
  // the note above about what the final check-in inherited by accident.
  if (templateId === 'offer_accepted') return offerAcceptedBlocks(deal)
  if (templateId === 'formal_approval') return formalApprovalBlocks(deal, rules)
  return preapprovalBlocks(deal, rules)
}

// A BLOCK THAT WOULD PRINT A HOLE IS NOT A BLOCK.
//
// Two of the formal approval's lines are sentences with an answer dropped into
// the middle of them. With no answer the sentence reads "issued  by Bankwest",
// which is worse than the line being absent. So the phrase itself is the last
// word on whether the block is on - after the lender rule, after the override,
// after everything.
function silenceTheHoles(blocks: Block[], phrases: { contractsBy: string; insuredParty: string }): Block[] {
  return blocks.map(b => {
    if (b.key === 'contracts_issued_by' && b.on && !phrases.contractsBy) {
      return { ...b, on: false, why: 'Off — we have not recorded how this lender issues contracts' }
    }
    if (b.key === 'insurance_interested_party' && b.on && !phrases.insuredParty) {
      return { ...b, on: false,
        why: 'Off — we have not recorded the exact name this lender wants on the policy' }
    }
    return b
  })
}

export function assembleMilestoneEmail(input: AssembleInput): Assembled | null {
  const template = templateById(input.templateId)
  if (!template) return null

  const deal = input.deal || {}
  const lo = deal.lo_data || {}
  const brand = input.brand || DEFAULT_BRAND
  const now = input.now || new Date()
  const rules = input.rules || {}

  const phrases = {
    contractsBy: contractsByPhrase(rules),
    // NEVER A FALLBACK TO THE BANK'S PLAIN NAME. Fabio, 30 Sep 2026: "Leave it
    // out. and flag do not guess." An insurance certificate naming the wrong
    // entity is rejected by the lender and settlement waits on a re-issue, so an
    // unanswered lender loses the line entirely and the send screen says why.
    insuredParty: insuredPartyName(rules),
  }

  const blocks = silenceTheHoles(
    withOverrides(blocksFor(deal, template.id, rules), input.overrides || {}),
    phrases)

  const problems: string[] = []
  // AND IT CANNOT BE SHORT OF A FIGURE IT NEVER PRINTS. The money block, the
  // lender's answers and the missing-figure warnings all describe an email
  // built out of the deal. The final check-in is not one, so none of them can
  // be true of it and saying them would only teach people to scroll past.
  const missing = template.id === 'final_checkin' ? [] : missingFigures(deal)
  if (missing.length) {
    // Said as one sentence rather than three, because it is one job.
    problems.push(`The money block is left out — ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not on the deal.`)
  }
  // THE LOAN AND THE TAG DISAGREE ABOUT WHAT THIS DEAL IS.
  //
  // 24 Nov 2026. The money block now reads the splits rather than the tag, so
  // it is right either way - but a deal whose two answers differ has something
  // wrong somewhere, and the person about to email a client is the right person
  // to know. See shapeDisagreement in lib/milestone-figures.ts.
  const shapeWarning = template.id === 'final_checkin' ? null : shapeDisagreement(deal)
  if (shapeWarning) problems.push(shapeWarning)
  for (const line of waitingOnLender(blocks)) problems.push(line)

  // SAID IN WORDS, NOT LEFT AS AN ABSENCE. A missing condition on a formal
  // approval is the one thing on this screen somebody must not scroll past, and
  // "not recorded" on its own does not tell anybody what it costs.
  if (template.id === 'formal_approval' && !phrases.insuredParty) {
    problems.push(
      `DO NOT GUESS THIS. The building insurance line is left out because nobody has recorded the ` +
      `exact name ${lenderOnTheDeal(lo) || 'this lender'} wants noted on the policy. A certificate ` +
      `naming the wrong entity is rejected and settlement waits on a re-issue. Answer it on the ` +
      `Lenders page and it is remembered for every deal after this one.`)
  }

  const rows = missing.length ? [] : milestoneRows(deal)
  const clientNames = clientFirstNames(deal)
  const lenderName = lenderOnTheDeal(lo)
  const to = clientEmails(deal)
  if (!to.length) problems.push('No email address on file for the clients — there is nobody to send this to.')

  const cc: string[] = []

  // WHOEVER SENT IT GETS A COPY. EVERY TIME, EVERY TEMPLATE.
  //
  // 2 Oct 2026. Fabio: "pre-approvals are going out but I need to ensure we are
  // ccing the sender as we have no way to see if the email is out."
  //
  // He was right. These go out through Resend, not through anybody's mail
  // program, so a sent milestone email appeared in NOBODY's inbox and in no
  // Sent items. The deal recorded it - but the only place that record showed on
  // screen was inside the send screen for the same template, as a line meant to
  // stop a second send rather than to answer "did it go".
  //
  // The morning this was written, David Boyton's pre-approval had gone out eight
  // minutes earlier and the only way to prove it was a SQL query against the
  // live database. Kylie sent it and had no copy.
  //
  // NOT A PER-TEMPLATE FLAG. copySettlements is one, and it is exactly the kind
  // of thing that gets forgotten on the next template somebody adds. The sender
  // is copied on all of them, with no way to turn it off.
  // NOT input.sender - that is whoever SIGNS it, and from 19 Nov that is the
  // team wherever a broker is not the one sending. See pressedSend above.
  const whoPressedSend = txt(input.pressedSend) || txt(input.sender.email)
  if (whoPressedSend) cc.push(whoPressedSend)

  // And formal approval still copies settlements, as it always has.
  if (template.copySettlements) cc.push(SETTLEMENTS_EMAIL)

  let built: { subject: string; html: string; plainText: string }

  // NOTHING OFF THE DEAL BUT THE NAMES. No figures, no lender, no conditions -
  // so none of the problems above can apply to it, and there is nothing it can
  // quietly get wrong. See lib/final-checkin-email.ts.
  if (template.id === 'final_checkin') {
    built = buildFinalCheckinEmail({
      brand,
      clientNames,
      senderName: input.sender.name,
      senderEmail: input.sender.email,
      senderPhone: input.sender.phone,
      senderWeb: brandWeb(brand),
      calendlyUrl: input.calendlyUrl,
    })
  } else if (template.id === 'offer_accepted') {
    // THE SOLICITOR ONLY WHERE THE TICK IS ON, same rule as the formal
    // approval's other-side block: one decision, so the email cannot say we
    // have copied somebody while the copy line is empty.
    if (on(blocks, 'copy_solicitor')) {
      const sol = txt(deal?.solicitor_email)
      if (sol) cc.push(sol)
      else problems.push('The solicitor is ticked to be copied in, but no email is recorded on the deal.')
    }

    built = buildOfferAcceptedEmail({
      brand,
      clientNames,
      lenderName,
      propertyAddress: propertyAddressOf(deal),
      valuation: input.valuation || 'desktop',
      sentWith: txt(input.sentWith),
      businessDays: txt(input.businessDays),
      valuationAmount: txt(input.valuationAmount),
      documents: (input.documents || []).map(txt).filter(Boolean),
      extra: txt(input.extra),
      rows,
      // THE DEAL'S OWN ANSWER, NOT THE PRE-APPROVAL'S.
      //
      // Belle, 21 Oct 2026, working a live deal: "Can we please add a bit to
      // include the new rate - most cases that will change if the LVR position
      // is different or rates go up or down."
      //
      // loanDetails() reads the lending option, which is what the client was
      // PRE-APPROVED on. By the time this email goes out the offer has been
      // accepted, the LVR has usually moved and the rate with it - so the one
      // email that quotes a rate to a client in writing was quoting the oldest
      // rate on the deal. These read the five boxes on the offer accepted step,
      // and fall back to the lending option only where nobody has answered.
      // See lib/the-loan-now.ts.
      loan: loanBlock(deal),
      // NOT FROM THE BROWSER. Both are read off the deal here, for the same
      // reason every other figure in these emails is: a number a screen can
      // send is a number a screen can get wrong.
      loanMoved: loanMovedLine(deal),
      depositPaid: depositPaidLine(deal),
      blocks,
      fixedTerm: txt(input.fixedTerm),
      rateNotice: txt(input.rateNotice),
      senderName: input.sender.name,
      senderEmail: input.sender.email,
      senderPhone: input.sender.phone,
      senderWeb: brandWeb(brand),
    })
  } else if (template.id === 'loan_documents' || template.id === 'settlement_numbers'
      || template.id === 'settlement_booked' || template.id === 'settled'
      || template.id === 'month_in') {
    // THE SETTLEMENT FIVE.
    //
    // One context, five builders. Everything a lender decides comes off the
    // lender rules and is left out where nobody has answered - the same rule
    // the formal approval's insurance line has followed since September.
    const ff = deal?.fact_find_data || {}
    const subtype = securitiesOf(deal).map((x: any) => txt(x.subtype)).find(Boolean) || ''
    const ctx = {
      brand,
      clientNames,
      lenderName,
      propertyAddress: propertyAddressOf(deal),
      settlementDate: settlementWords(settlementDate(deal)),
      // Learned once per bank. Empty is a real answer and means the block goes.
      firstRepaymentIO: answerTo(rules, 'first_repayment_io'),
      directDebitGuidance: answerTo(rules, 'direct_debit_guidance'),
      strataFromClient: answerTo(rules, 'strata_on_refinance') === 'yes',
      insuredParty: phrases.insuredParty,
      contractsBy: phrases.contractsBy,
      // The documents live inside internet banking, so they cannot sign until
      // they have registered.
      registrationFirst: answerTo(rules, 'contracts_issued_by') === 'online',
      isPurchase: isPurchase(deal),
      isRefinance: isRefinance(deal),
      isStrata: /unit|townhouse|strata/i.test(subtype),
      outstandings: outstandingLines(deal),
      senderName: input.sender.name,
      senderEmail: input.sender.email,
      senderPhone: input.sender.phone,
      senderWeb: brandWeb(brand),
      extra: txt(input.extra),
    }

    if (template.id === 'loan_documents') {
      built = loanDocumentsEmail(ctx)
    } else if (template.id === 'settlement_numbers') {
      // THE FIGURES COME OFF THE DEAL, through the same code the funds to
      // complete strip and every other email already use - see
      // lib/the-settlement-numbers.ts for why a second set of sums would be a
      // second place for the old double-counting bugs to live.
      const rows = settlementRows(deal)
      for (const gap of settlementNumbersGaps(deal)) problems.push(gap)
      if (rows.length === 0) {
        problems.push('There is no breakdown on this email. Type the figures into the box below, or '
          + 'record what is missing above and come back.')
      }
      // NOT SENT AT ALL ON A DOLLAR-FOR-DOLLAR REFINANCE. Said here rather than
      // hidden, because the person has already chosen this template and a
      // button that quietly does nothing is worse than a sentence.
      if (!numbersWorthSending(deal)) {
        problems.push('Nothing is moving that the client will see, so this email is not normally sent '
          + 'on this deal.')
      }
      built = settlementNumbersEmail({ ...ctx, rows, surplusTo: surplusGoesTo(deal) })
    } else if (template.id === 'settlement_booked') {
      if (!txt(ctx.settlementDate)) {
        problems.push('No settlement date is recorded, so the email cannot name the day.')
      }
      if (!txt(ctx.firstRepaymentIO) && isIoDeal(deal)) {
        problems.push(`This is an interest only loan and nobody has recorded when `
          + `${lenderName || 'this lender'} takes the first repayment, so that line is left out. `
          + `Answer it on the Lenders page and it is remembered for every deal after this one.`)
      }
      built = settlementBookedEmail(ctx)
    } else if (template.id === 'settled') {
      built = settledEmail(ctx)
    } else {
      // THE FOUR CHECKS WERE NEVER WRITTEN DOWN. The communication breakdown
      // says this email carries them and does not list them, so the section
      // does not print - see monthInEmail.
      problems.push('The four checks for this email have not been written yet, so that section is '
        + 'left out. Add them to the box below for now.')
      built = monthInEmail(ctx)
    }
  } else if (template.id === 'conditional_approval') {
    // THE BUILDER EXISTED FOR A DAY WITH NOTHING CALLING IT.
    //
    // 1 Dec 2026. The email, its tests and its place in the menu all shipped on
    // 30 November; this branch did not, so choosing Conditional approval fell
    // through to the else below and sent a PRE-APPROVAL. Every test passed,
    // because every test asked the builder directly and none of them asked the
    // menu. See lib/every-template-reaches-its-own-email.test.ts, which is the
    // test that would have caught it.
    built = buildConditionalApprovalEmail({
      brand,
      clientNames,
      lenderName,
      property: propertyAddressOf(deal),
      // SAID ONLY WHEN IT IS TRUE. A lender often approves days before the
      // letter arrives, so the email says "we will send their letter through as
      // soon as we have it" rather than claiming an attachment that is not there.
      letterAttached: !!input.letterAttached,
      conditions: input.conditions || [],
      clientNeeds: input.clientNeeds || [],
      financeDate: txt(input.financeDate),
      expiry: longDate(input.expiry) || txt(input.expiry),
      senderName: input.sender.name,
      senderEmail: input.sender.email,
      senderPhone: input.sender.phone,
      senderWeb: brandWeb(brand),
    })
  } else if (template.id === 'formal_approval') {
    // The other side only goes on the copy line when the block is on, which is
    // the same condition the sentence in the email is written under. One
    // decision, so the email cannot say we told them while the copy line is empty.
    const theOtherSide = on(blocks, 'other_side') ? copyTheseIn(deal) : []
    for (const p of theOtherSide) cc.push(p.email)
    if (on(blocks, 'other_side')) for (const gap of otherSideGaps(deal)) problems.push(gap)

    // WHO HAS THEM NOW, and the bank's own registration steps. Both are blocks,
    // so both can be unticked; both are left out where there is nothing honest
    // to say. See lib/who-has-you-now.ts.
    const brokerName = brokerLabel(deal?.assigned_broker)
    built = buildFormalApprovalEmail({
      handover: handoverLine({
        brokerName: brokerName === '\u2014' ? '' : brokerName,
      }),
      netbankingSteps: netbankingSteps(rules, deal?.lender_reference),
      brand,
      clientNames,
      lenderName,
      propertyAddress: propertyAddressOf(deal),
      rows,
      // THE LOAN AS IT IS NOW, NOT AS IT WAS PRE-APPROVED.
      //
      // 3 Nov 2026. Fabio: "when I'm moving to a formal approval email it's not
      // letting me update the rate. It's locking in whatever the lending
      // options is giving... the RBA increased rates and we need to change
      // rates, or we had to reprice it."
      //
      // The offer accepted email was switched to the deal's own answer on
      // 21 Oct, when Belle hit the same thing. This one was not, so it went on
      // quoting the lending option - the rate the client was PRE-APPROVED on,
      // from before the offer was even accepted. The one email that confirms a
      // rate to a client in writing was quoting the oldest rate on the deal.
      //
      // loanBlock() reads the five boxes on offer accepted and falls back to
      // the lending option only where nobody has answered - and it answers for
      // EVERY split, not the first. See lib/every-split-in-the-email.ts.
      loan: loanBlock(deal),
      blocks,
      contractsBy: phrases.contractsBy,
      insuredParty: phrases.insuredParty,
      insuranceAmount: txt(input.insuranceAmount),
      securityState: securityState(deal),
      toldTheOtherSide: theOtherSide.length ? toldTheOtherSide(deal) : '',
      senderName: input.sender.name,
      senderEmail: input.sender.email,
      senderPhone: input.sender.phone,
      senderWeb: brandWeb(brand),
      extra: txt(input.extra),
      rateNotice: txt(input.rateNotice),
    })
  } else {
    const isExtension = template.id === 'preapproval_extension'
    // The extension's new date is granted by the lender and typed in. The plain
    // pre-approval's is the lender's own validity period and is never typed.
    const expiry = isExtension ? longDate(input.expiry) || txt(input.expiry) : preapprovalExpiry(deal, now)
    if (!expiry) {
      problems.push(isExtension
        ? 'No new expiry date — the subject line will not say when the extension runs to.'
        : `We do not know how long ${lenderName || 'this lender'} holds a pre-approval, so the email cannot say when it expires.`)
    }

    built = buildPreapprovalEmail({
      brand,
      clientNames,
      lenderName,
      expiry,
      isExtension,
      rows,
      blocks,
      senderName: input.sender.name,
      senderEmail: input.sender.email,
      senderPhone: input.sender.phone,
      senderWeb: brandWeb(brand),
      extra: txt(input.extra),
      rateNotice: txt(input.rateNotice),
    })
  }

  return {
    template,
    subject: built.subject,
    html: built.html,
    plainText: built.plainText,
    to,
    // Nobody appears twice, and nobody on the copy line is already a recipient.
    cc: [...new Set(cc)].filter(a => a && !to.includes(a)),
    blocks,
    problems,
    rateNotice: !!txt(input.rateNotice),
  }
}

// The address that goes under the signature. Brands live in settings as JSON,
// so a brand with its own website needs no migration to have one - and one
// without borrows nothing. See normaliseBrand in lib/brand.ts.
export function brandWeb(brand: Brand): string {
  return txt(brand?.web)
}
