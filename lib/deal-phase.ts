import { loanAmount } from './funds-to-complete'
// Which column a deal is in. One answer, asked by every screen.
//
// Before this there were two lifecycles bolted together and they disagreed.
// Pre-compliance screens read `deals.stage`, a column only ever advanced when a
// client clicks proceed, so it was stale on any deal where the client rang
// instead. Post-compliance screens read timestamps. And pushing to SalesTrekker
// set status='completed', which the deals list hides — so on 1 Sep 2026 nine of
// twenty-one deals were sitting in a state the portal called finished and
// refused to show, none of them lodged, the oldest eight business days old, with
// no way to tell a loan progressing nicely from one that had fallen over.
//
// docs/settlements.md named this as the thing that had to exist before a board
// could: "Needs ONE canonical 'which column is this deal in' function first."
// This is it. Nothing here reads `deals.stage`.

export type Phase =
  | 'fact_find' | 'bc' | 'lo' | 'compliance' | 'compliance_sent'
  | 'lodged' | 'outstanding' | 'preapproved' | 'offer_accepted' | 'formal'
  | 'contracts_returned' | 'settlement_booked' | 'settled' | 'lost'

// In order, and named for what HAS happened — not for what is being waited on.
// A column called "Compliance sent" must contain deals that were sent, which
// sounds obvious and was wrong in the first draft of this file: the ladder was
// written as "waiting for X" and the later columns are named "reached X". A test
// caught it. Naming a column for a thing that has not happened is exactly how
// `deals.stage` came to mean nothing.
//
// A deal sits in the phase of the FURTHEST milestone it has reached, so a step
// skipped in real life — a BC done outside the portal, a loan that never had a
// preapproval — is history, not something holding the deal back.
// A NEW DEAL STARTS AT FACT FIND, AND IT LEAVES WHEN CREDIT IS GIVEN IT.
//
// ---------------------------------------------------------------------------
// 2 SEP 2026, THE FIRST VERSION
// ---------------------------------------------------------------------------
//
// The first milestone was "fact_find_data exists and is not empty", and the
// new-deal form seeds fact_find_data with the applicants from the modal - blank
// addresses, blank employment, blank income, all of it. So every deal was born
// in the BC column and opened on the BC tab, before anybody had typed a thing.
// Fabio, 2 Sep 2026: "when deal is created it sits on BC workflow on board view
// and it should strat at fact find and open at fact find".
//
// So it was changed to mean fact-find WORK: a date of birth, an address, a job,
// an income - values a person has to type, never the presence of a row.
//
// ---------------------------------------------------------------------------
// 3 DEC 2026, AND WHY THAT STOPPED WORKING
// ---------------------------------------------------------------------------
//
// It worked while people typed a fact find in over days. It stopped working the
// day the office started UPLOADING the fact find when the deal is created: the
// extractor fills in every one of those four fields in seconds, so the deal was
// past the fact find before anybody had opened it.
//
// Measured on live, 3 Dec: of 116 deals made in 45 days, 36 had no BC work at
// all and 22 of those had been pushed into Borrowing capacity anyway. Joel
// Hollings & Luci Foote, created that morning, read "Fact Find complete, BC with
// credit" with nothing done to it. Eighteen deals sat in "With credit" that
// credit had never been handed, and Katie Amos had 52 files.
//
// Fabio, 3 Dec: "only when we allocate to credit goes to BC with credit as
// loading FF information is not enough to move - allocating is the move".
//
// SO THE MOVE IS AN ACT, NOT A CONTENT CHECK. Somebody gives the file to a
// credit officer, or somebody starts the BC. Both are things a person did on
// purpose, which is what every other rung on this ladder already is - lodged_at,
// formal_approval_at, settled_at. The fact find was the only one being guessed
// at from what was in the record, and a guess that reads a PDF import as a
// decision is a guess that was always going to break.
//
// WHAT IS DELIBERATELY NOT HERE ANY MORE: anything that reads fact_find_data. A
// complete fact find is not a reason to move a card. It is a complete fact find.
export function pastFactFind(deal: any): boolean {
  // The BC has been started, whoever started it - a broker who writes their own
  // never hands the file to credit at all, and that deal is still past the fact
  // find.
  if (deal?.bc_data && Object.keys(deal.bc_data).length > 0) return true
  // Allocating it is the move.
  return String(deal?.assigned_credit_officer ?? '').trim() !== ''
}

const MILESTONES: { phase: Phase; done: (d: any) => boolean; at: (d: any) => string | null }[] = [
  { phase: 'bc',              done: d => pastFactFind(d),
                              at:   d => d?.created_at || null },
  { phase: 'lo',              done: d => !!d?.client_proceeded,
                              at:   d => d?.proceeded_at || d?.bc_completed_at || null },
  { phase: 'compliance',      done: d => !!d?.lo_client_proceeded,
                              at:   d => d?.lo_proceeded_at || d?.lo_completed_at || null },
  // Sent to SalesTrekker. NOT an ending: the loan still has to be lodged,
  // approved and settled, and somebody has to be chased about each one. Finishing
  // compliance is not enough to get here - it has to have actually gone out.
  { phase: 'compliance_sent', done: d => !!d?.compliance_sent_at,
                              at:   d => d?.compliance_sent_at || null },
  { phase: 'lodged',          done: d => !!d?.lodged_at,
                              at:   d => d?.lodged_at || null },
  // THE LENDER SAID YES, SUBJECT TO.
  //
  // Fabio, 29 Sep 2026: "call the stage outstanding because it will sit on
  // outstanding under a conditional approval... it goes lodged, outstanding,
  // and then pre-approval". It does NOT replace the pre-approval - he was
  // explicit about that - it is the wait in between.
  //
  // Until now a conditionally approved deal sat in Lodged looking exactly like
  // one nobody had heard a word about, which is the opposite situation: one is
  // waiting on a lender to pick the file up, the other is waiting on a client
  // to send two payslips, and only the second can be chased.
  //
  // A deal approved outright skips this the way plenty of deals skip
  // Preapproved. The stage only exists on deals that reached it.
  { phase: 'outstanding',     done: d => !!d?.outstanding_at,
                              at:   d => d?.outstanding_at || null },
  // A column, not a tick. Fabio, 1 Sep 2026: "we need to see those deals at all
  // times so we can either chase all clients, do marketing campaign etc" - a
  // preapproved client still house hunting is a live opportunity, not a milestone
  // already passed. Plenty of deals skip it; the ones that do not are the point.
  { phase: 'preapproved',     done: d => !!d?.preapproval_at,
                              at:   d => d?.preapproval_at || null },
  // Between preapproval and formal approval on a purchase: the client's offer on
  // a property has been accepted, so the deal has a property, a price and a
  // settlement date, and the file goes back to the lender for a full approval.
  // Fabio, 2 Sep 2026: "there's a big process in my team that is what we call
  // offer accepted." It was invisible - those deals sat in Preapproved looking
  // identical to a client still house hunting, which is the opposite situation.
  { phase: 'offer_accepted',  done: d => !!d?.offer_accepted_at,
                              at:   d => d?.offer_accepted_at || null },
  { phase: 'formal',          done: d => !!d?.formal_approval_at,
                              at:   d => d?.formal_approval_at || null },
  // The last two used to be `settlement_step`, a single enum with no date on it,
  // visible only inside the Settlement panel. So a deal whose loan docs came back
  // three weeks ago and a deal formally approved this morning were the same
  // column on the board, and nothing recorded WHEN either step happened. They are
  // stages now, with dates, like everything else on the ladder.
  { phase: 'contracts_returned', done: d => !!d?.contracts_returned_at,
                                 at:   d => d?.contracts_returned_at || null },
  { phase: 'settlement_booked',  done: d => !!d?.settlement_booked_at,
                                 at:   d => d?.settlement_booked_at || null },
  { phase: 'settled',         done: d => !!d?.settled_at,
                              at:   d => d?.settled_at || null },
]

export const PHASE_ORDER: Phase[] = [
  'fact_find', 'bc', 'lo', 'compliance', 'compliance_sent',
  'lodged', 'outstanding', 'preapproved', 'offer_accepted', 'formal',
  'contracts_returned', 'settlement_booked', 'settled', 'lost',
]

// The deal in two halves. Everything up to and including compliance is the deal
// being WRITTEN - our work, our pace. From lodgement on it is being TRACKED -
// somebody else's decision, and the job is chasing it.
//
// Fabio, 2 Sep 2026: "deal is broken into 2 stages once a deal is lodged we are
// now tracking". The progress bar folds on this line, because four green ticks
// on a lodged deal tell you nothing you did not already know and were taking
// half the width the seven live stages needed.
export const WRITTEN_PHASES: Phase[] = ['fact_find', 'bc', 'lo', 'compliance', 'compliance_sent']

export const PHASE_LABEL: Record<Phase, string> = {
  fact_find: 'Fact Find',
  bc: 'BC',
  lo: 'Lending options',
  compliance: 'Compliance',
  compliance_sent: 'Compliance sent',
  lodged: 'Lodged',
  outstanding: 'Outstanding',
  preapproved: 'Preapproved',
  offer_accepted: 'Offer accepted',
  formal: 'Formal approval',
  contracts_returned: 'Contracts returned',
  settlement_booked: 'Settlement booked',
  settled: 'Settled',
  lost: 'Lost',
}

// What the deal's own record says has happened to it.
export function derivedPhaseOf(deal: any): Phase {
  if (!deal) return 'fact_find'
  // A dead deal is dead wherever it got to. Nothing else about it matters.
  if (deal.status === 'lost') return 'lost'

  let last = -1
  MILESTONES.forEach((m, i) => { if (m.done(deal)) last = i })
  return last === -1 ? 'fact_find' : MILESTONES[last].phase
}

// PUTTING A DEAL BACK IN FACT FIND BY HAND.
//
// Every other backwards move on the board clears a timestamp - the pre-approval
// date, the lodgement date - because that timestamp is the only reason the deal
// had moved on. Fact Find is the exception: a deal leaves it because somebody
// typed into the fact find, and no card dropped on a board should delete a
// client's answers.
//
// So this one is an override. Fabio, 3 Sep 2026: "if I wanna drag a deal card
// from BC back to fact find, I need it to happen. Just make it happen."
//
// The danger with an override is a column that stops meaning anything, which is
// exactly what `deals.stage` used to be - a stale string written from six places
// that the board eventually had to stop reading. Three rules keep this one
// honest:
//
//   1. It can only ever move a deal BACKWARDS. It cannot claim progress.
//   2. It expires the moment anything real happens to the deal. Fabio, 3 Sep
//      2026: "because a deal was moved by hand it doesnt mean it stops any
//      other rules". Two ways that is checked - see WORK_DONE below.
//   3. The card says it was placed by hand, so nobody reads the column as fact.

// The dates that mean somebody did something. A phase change is not enough on
// its own: a deal placed in Fact Find while it sat at BC would still derive as
// BC after the BC was written and sent to the client, so the phase would not
// have changed and the card would have stayed in Fact Find with a live BC out
// with the client. Anything here landing AFTER the card was placed ends the
// placement.
const WORK_DONE = [
  'bc_completed_at', 'bc_sent_at', 'proceeded_at',
  'lo_completed_at', 'lo_proceeded_at',
  'compliance_completed_at', 'compliance_sent_at', 'lodged_at',
  'preapproval_at', 'offer_accepted_at', 'formal_approval_at',
  'contracts_returned_at', 'settlement_booked_at', 'settled_at',
  'docs_received_at',
]

function workedSincePlaced(deal: any): boolean {
  const placedAt = deal?.phase_override_at ? new Date(deal.phase_override_at).getTime() : null
  if (!placedAt || Number.isNaN(placedAt)) return false
  return WORK_DONE.some(f => {
    const t = deal?.[f] ? new Date(deal[f]).getTime() : null
    return t !== null && !Number.isNaN(t) && t > placedAt
  })
}

export function overrideApplies(deal: any): boolean {
  const to = deal?.phase_override
  if (!to || !PHASE_ORDER.includes(to)) return false
  const derived = derivedPhaseOf(deal)
  // The deal has moved on since somebody placed it.
  if (deal?.phase_override_from !== derived) return false
  // Somebody has worked it since, even if that did not change the column.
  if (workedSincePlaced(deal)) return false
  // Backwards only.
  return PHASE_ORDER.indexOf(to) < PHASE_ORDER.indexOf(derived)
}

export function phaseOf(deal: any): Phase {
  return overrideApplies(deal) ? (deal.phase_override as Phase) : derivedPhaseOf(deal)
}

// For the card: this is where a person put it, not where the record says it is.
export function placedByHand(deal: any): boolean {
  return overrideApplies(deal)
}

// A deal that is finished with the portal. Deliberately only two things - the
// money landed, or it died. `status = 'completed'` used to be set the moment
// compliance was emailed out, which is what made half the book invisible.
export function isFinished(deal: any): boolean {
  const p = phaseOf(deal)
  return p === 'settled' || p === 'lost'
}

// Everything after compliance has gone out and before the money lands. These are
// live loans with real work left on them; they were the ones being hidden.
export function isInApplication(deal: any): boolean {
  const p = phaseOf(deal)
  if (p === 'fact_find' || p === 'bc' || p === 'lo' || p === 'compliance') return false
  return p !== 'settled' && p !== 'lost'
}

// The tab the deal page opens on. The board and the list use the phase; the deal
// page only has five tabs, so anything past compliance opens on Compliance.
export function tabForPhase(p: Phase): string {
  if (p === 'fact_find') return 'FactFind'
  if (p === 'bc') return 'BC'
  if (p === 'lo') return 'LO'
  return 'Compliance'
}

// The loan value to show on the card, and to total up per column.
//
// Fabio, 1 Sep 2026: nothing before Lending Options. A BC figure is a borrowing
// CAPACITY, not a loan — nobody has applied for it, and on the LVR comparison
// template it is literally two alternatives for the same deal. Showing it as
// money makes the board claim a pipeline that does not exist.
//
// From the LO onwards there is a real figure: a specific lender, specific splits,
// an amount the client was actually shown. That is what gets counted.
//
// `deals.loan_amount` is the column every other screen reads — the pipeline, the
// settlements board, the cheat sheet, the commission panel. It used to be read in
// five places and written in none, which is the whole reason every card said "no
// amount yet". The LO writes it now.
const num = (v: any): number | null => {
  if (v === null || v === undefined || v === '') return null
  const x = Number(String(v).replace(/[^0-9.\-]/g, ''))
  return Number.isFinite(x) && x !== 0 ? x : null
}

// Every split added up. Exported because three screens were each adding up
// splits their own way, and two of them stopped at the first one.
export function splitsTotal(splits: any): number | null {
  if (!Array.isArray(splits) || splits.length === 0) return null
  const amounts = splits.map((s: any) => num(s?.amount)).filter((n): n is number => n !== null)
  if (amounts.length === 0) return null
  return Math.round(amounts.reduce((a, b) => a + b, 0) * 100) / 100
}

export function amountOf(deal: any): number | null {
  return num(deal?.settled_total)
    ?? splitsTotal(deal?.settled_splits)
    // THE OFFER-ACCEPTED FIGURE BEATS THE LODGED ONE.
    //
    // Fabio, 28 Sep 2026: "deal is lodged for a pre-apporval those figures go
    // in the deal summary, deal move to offer accepted which will change the
    // figures (most of the time down - i.e. lower loan amount) THAT figures
    // now becomes the true reflection of formal apporval, settled loan,
    // commissions etc".
    //
    // Lodging happens BEFORE the property is found, so lodged_total is the
    // preapproval figure. Only what actually settled sits above the contract.
    ?? num(deal?.contract_loan_amount)
    ?? num(deal?.lodged_total)
    ?? splitsTotal(deal?.lodged_splits)
    ?? loanOnceOptionsExist(deal)
    ?? splitsTotal(deal?.lo_data?.refinanceSplits)
    // deals.loan_amount LAST, AND THAT IS A DEMOTION.
    //
    // 9 Oct 2026. It used to sit above the lending options, and on a deal
    // whose BC had been changed the CARD went on reading $522k while the deal
    // itself said $810k - after the lending options, the funds to complete and
    // the compliance wording had all been put right. Fabio: "look at it still
    // show old numebr wtf".
    //
    // NOTHING IN THIS CODEBASE WRITES THIS COLUMN. Grep it: the only
    // loan_amount writes are to lender_rate_observations, a reference table.
    // So on any deal old enough to have one it is a fossil - a figure from an
    // import or from a version of the portal that no longer exists - and it
    // was outranking every live answer the deal has.
    //
    // It stays as the last resort, because a deal with no lending options and
    // no lodged figure may have nothing else. It no longer beats work somebody
    // has actually done.
    ?? num(deal?.loan_amount)
}

// THE LOAN, BUT ONLY ONCE SOMEBODY HAS STARTED THE LENDING OPTIONS.
//
// Two rules meet here and both matter.
//
// A BC ON ITS OWN IS NOT A LOAN. Nobody has applied for a borrowing capacity,
// and on the comparison template it is two alternatives for one deal - so
// counting it inflates the pipeline. That rule is older than this function and
// lib/deal-phase.test.ts holds it: "shows nothing before Lending Options".
//
// BUT ONCE THE OPTIONS EXIST, THE FIGURE IS WHATEVER loanAmount() SAYS. Until
// 8 Oct 2026 this read lo_data.loanAmount itself - the copy the lending
// options took from the BC the day they were first saved - so a BC that
// changed afterwards left the deal CARD quoting the old number while the deal
// page showed the new one. Fabio: "the deal card still shows 522."
//
// So: have the options been started at all, and only then, what is the loan.
function loanOnceOptionsExist(deal: any): number | null {
  const lo = deal?.lo_data || {}
  const started = num(lo.loanAmount) !== null || splitsTotal(lo.refinanceSplits) !== null
  if (!started) return null
  return loanAmount(deal) || null
}

// When the deal entered the phase it is in — the milestone that put it there.
// Ageing runs from this, not from when the deal was created.
export function phaseSince(deal: any): string | null {
  if (!deal) return null
  if (deal.status === 'lost') return deal.closed_at || null
  let last = -1
  MILESTONES.forEach((m, i) => { if (m.done(deal)) last = i })
  return last === -1 ? (deal.created_at || null) : MILESTONES[last].at(deal)
}

// May the Lending options form write the deal's loan_amount?
//
// Only until the loan is lodged. Before that the LO figure is the best number
// anyone has, and writing it is how the board gets an amount at all. After
// lodgement the lodged and settled snapshots are the record of what actually
// happened, and the LO is an out-of-date estimate.
//
// This exists because the LO autosave had no such guard and no dirty flag, so
// simply OPENING the Lending options tab on a settled deal replaced the settled
// figure with the estimate 700ms later - and every screen that reports settled
// volume fell through to it. Fabio, 1 Sep 2026: lodged and settled are the two
// amounts that are kept; everything before them is a working figure that moves.
export function loMayWriteAmount(deal: any): boolean {
  return !deal?.lodged_at && !deal?.settled_at
}

// Is the deal with the lender - lodged or beyond?
//
// The line is LODGEMENT, not compliance sent. Between those two the deal is
// still with support waiting for a SalesTrekker card, and compliance work can
// still be relevant. Once it is lodged it is out of our hands and the Compliance
// tab is a record rather than a workbench: the needs and objectives, the AI
// generation, the PDFs and the push all belong to work that is finished.
//
// Fabio, 1 Sep 2026: "needs an objectives, all those things, summary PDF,
// compliance PDF ... this all belongs to compliance. It should not be showing
// from lodgement forward."
export function isWithLender(deal: any): boolean {
  if (phaseOf(deal) === 'lost') return false
  return PHASE_ORDER.indexOf(phaseOf(deal)) >= PHASE_ORDER.indexOf('lodged')
}


// MOVING A DEAL BACKWARDS ON THE BOARD.
//
// The board refused it outright - "a deal does not go backwards" - which is a
// fine principle and a bad rule, because deals do get recorded wrongly and the
// only way out was to hunt for the panel that set the date. Fabio, 2 Sep 2026:
// "on board view we cant move the deal backwards we should be able to".
//
// A phase is not a column somebody dragged a card into; it is derived from these
// timestamps. So moving back is not a move at all - it is clearing what was
// recorded. That has to be said out loud before it happens, which is why this
// returns the field names rather than just doing it.
export const PHASE_FIELDS: Partial<Record<Phase, string[]>> = {
  lo:                 ['client_proceeded', 'proceeded_at'],
  compliance:         ['lo_client_proceeded', 'lo_proceeded_at'],
  compliance_sent:    ['compliance_sent_at'],
  lodged:             ['lodged_at'],
  // The DATE only. The list of what the lender asked for is left exactly where
  // it is - "I dont want anyhtuing to be wiped out no data to be lost" - so a
  // deal moved back and marked outstanding again still knows what was asked and
  // what has already come in.
  outstanding:        ['outstanding_at'],
  preapproved:        ['preapproval_at'],
  offer_accepted:     ['offer_accepted_at'],
  formal:             ['formal_approval_at'],
  contracts_returned: ['contracts_returned_at'],
  settlement_booked:  ['settlement_booked_at'],
  settled:            ['settled_at'],
}

// What the deal will stop saying, in the words somebody would use out loud.
export const PHASE_UNDO_LABEL: Partial<Record<Phase, string>> = {
  lo:                 'The client agreed to proceed after the BC',
  compliance:         'The client agreed to proceed after the lending options',
  compliance_sent:    'Compliance was sent to the credit team',
  lodged:             'The loan was lodged',
  outstanding:        'The lender came back with conditions',
  preapproved:        'The loan was pre-approved',
  offer_accepted:     'The offer was accepted',
  formal:             'The loan was formally approved',
  contracts_returned: 'The loan documents came back',
  settlement_booked:  'Settlement was booked',
  settled:            'The loan settled',
}

// The two that do more than move a card. Said before it happens, not after.
export const PHASE_UNDO_WARNING: Partial<Record<Phase, string>> = {
  compliance_sent: 'The deal can then be pushed to SalesTrekker again, which emails the credit team a second time with both PDFs attached.',
  settled: 'This loan stops counting as settled, so it drops out of the commission and trail figures until settlement is recorded again.',
}

export type MoveBack =
  // `place: true` means nothing is cleared - the deal is put in that column by
  // hand and the override does the rest.
  | { ok: true; clearing: Phase[]; fields: string[]; place?: boolean }
  | { ok: false; because: string }

export function moveBack(from: Phase, to: Phase): MoveBack {
  const fi = PHASE_ORDER.indexOf(from), ti = PHASE_ORDER.indexOf(to)
  if (ti < 0 || fi < 0 || ti >= fi) return { ok: false, because: 'That is not a move backwards.' }
  // Fact Find clears nothing - there is no date that put the deal past it, only
  // the client's answers. It is placed by hand instead. See overrideApplies.
  if (to === 'fact_find') {
    return { ok: true, clearing: [], fields: [], place: true }
  }
  const clearing = PHASE_ORDER.slice(ti + 1, fi + 1).filter(p => PHASE_FIELDS[p])
  const fields = clearing.flatMap(p => PHASE_FIELDS[p] || [])
  if (fields.length === 0) {
    return { ok: false, because: 'There is nothing recorded between those two stages to undo.' }
  }
  return { ok: true, clearing, fields }
}
