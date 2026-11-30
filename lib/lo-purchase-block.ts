// THE LO's PURCHASE FIGURES, IN THE SAME CARD AND THE SAME WORDS AS THE BC.
//
// 7 Oct 2026. Fabio, on a buy-and-sell deal where the BC was right and the LO
// was not: "BC template for buy and sale scenario is working perfectly but when
// we go into the LO the sale breakdown the way we do is not coming across".
//
// The LO wrote four lines of its own:
//
//     Purchase Price: $1,300,000
//     Stamp Duty (WA): $59,000
//     Deposit Required (plus solicitor's fees and incidentals): $506,000
//     Loan Amount: $853,000
//
// Three things wrong with that, and none of them is arithmetic.
//
//   NO TOTAL COST. The client adds the price and the duty in their head.
//
//   "DEPOSIT REQUIRED" IS THE WRONG WORDS on this scenario. Nobody is saving a
//   deposit - the money comes out of the sale. The BC has said "Your
//   contribution required (coming from your sale proceeds)" for weeks.
//
//   TITLE CASE, against the BC's sentence case, on two emails about one deal
//   sent a week apart by the same firm.
//
// So the LO stops writing its own and calls purchaseRows() - the file whose own
// note reads "ONE PURCHASE BREAKDOWN, ON EVERY SCENARIO THAT BUYS SOMETHING".
// There is now one set of words and the two emails cannot drift apart again.
//
// WHAT IS DELIBERATELY NOT HERE: the LVR. The BC prints one because it holds the
// LMI treatment and the percentage. The LO holds neither. An LVR worked out here
// from a loan and a price, with no idea whether a premium is inside the loan or
// paid at settlement, is a figure this email cannot stand behind - and
// lib/contract-funding.ts already says why that is a line not to cross. It can
// come, with the LMI fields, once the figures question below is settled.
//
// AND THE FIGURES ARE STILL A COPY. The LO takes the price, duty, contribution
// and loan out of the BC once, when it is created, and nothing holds them
// together afterwards. On the deal that started this, the BC said $860,000 /
// $499,000 and the LO said $853,000 / $506,000 - both internally correct, two
// ends of the same equation from different starting numbers. This file changes
// the WORDS. It does not change where the numbers come from, and it must not be
// read as having fixed that.
import { dutyLabel } from './duty-state'
import { buildsSomething } from './sale-build'
import { totalCost, totalLending, num } from './construction'
import { buildCostRows, fundsToContributeRow, landEquityNote, buildNote, totalLendingRow } from './build-card'
import { money } from './money'
import { INCIDENTALS } from './purchase-rows'
// THE CARD IS NOT DRAWN TWICE. lib/no-duplicate-logic.test.ts caught the second
// copy the day this file was written, which is exactly what it is for.
import { card, row } from './email-card'
import { optionOnTheDeal } from './client-agreement'
import { purchaseRows } from './purchase-rows'
import { sourceFromTheBc } from './where-the-money-comes-from'
import { purchaseLoanOf } from './securities'

const txt = (v: any) => String(v ?? '').trim()

export const SALE_ESTIMATE_NOTE =
  'The figures used for the proposed sale are only estimated amounts. '
  + 'If you were to sell the property for less we would need to re-work your numbers.'

// A buy-and-sell LO is an ordinary purchase LO - the template does not say so,
// because every non-refinance, non-bridging deal becomes lo_purchase. What the
// BC was is carried on the LO as bcTemplate, and that is what this asks.
export function isBuyAndSell(d: any): boolean {
  return txt(d?.bcTemplate) === 'buy_sell'
}

// WHERE THE MONEY COMES FROM, IN THE BC's OWN WORDS.
//
// The BC asks depositSource on every template except two, where the answer is
// not a free choice: a buy and sell is paying out of the sale, and it says "sale
// proceeds and savings" only where something was actually added on top. This
// follows that rule rather than inventing a second one, so the sentence the
// client reads on the LO is the sentence they read on the BC.
//
// Empty is a real answer. purchaseRows then prints "Your contribution required"
// and names no source, which is better than guessing "savings" on a deal where
// nobody said so.
// 30 Nov 2026. The rule moved to lib/where-the-money-comes-from.ts unchanged,
// because the milestone emails and the offer accepted panel were each saying
// 'savings' on every deal rather than asking. This email behaves exactly as it
// did; it just no longer owns the only copy. See the Hooper note in that file.
function contributionSource(d: any): string {
  return sourceFromTheBc({
    template: d?.bcTemplate,
    additionalSavings: d?.additionalSavings,
    depositSource: d?.depositSource,
  })
}

// THE SALE WARNING. Under the figures it is about, not six paragraphs later.
function saleNote(d: any): string {
  return isBuyAndSell(d)
    ? `<p style="font-size:12.5px;color:#6b6b6b;font-style:italic;line-height:1.55;margin:0 0 14px"><span style="color:#6b6b6b;">${SALE_ESTIMATE_NOTE}</span></p>`
    : ''
}

// A BUILD IS NOT A PURCHASE, AND THIS EMAIL COULD NOT SAY SO.
//
// 9 Oct 2026. Handed only the lending options record, this file had no land
// value, no construction cost and no valuation - so a construction deal got a
// card headed "New purchase" with a loan amount and a contribution in it and
// nothing about a build. True of the Construction template since the day it was
// built, and the buy and sell that funds a build would have walked into it.
//
// The borrowing capacity is passed in per request and never stored, so there is
// no second copy of these figures to go stale. The rows are the same rows the
// client email prints - see lib/build-card.ts.
//
// THE LENDING IS THE LENDING OPTIONS' OWN FIGURE, because this is their email
// and the whole page is about the loan being applied for. The contribution is
// then worked out from it, so the column a client reads adds up on its own
// page rather than against a figure that is not on it.
function loBuildBlock(d: any, bc: any): string {
  const cost = totalCost(bc)
  if (cost <= 0) return ''
  const lending = num(d?.loanAmount) || totalLending(bc?.splits)
  const contribute = Math.max(0, Math.round(cost - lending))
  // Lower case because it lands mid-sentence, the same way purchaseRows does it.
  const from = contributionSource(d).toLowerCase()
  return card('Your build',
    buildCostRows(bc) +
    totalLendingRow(bc, lending) +
    fundsToContributeRow(contribute, INCIDENTALS) +
    (from ? buildNote(`This comes from your ${from}.`) : '') +
    landEquityNote(bc)
  ) + saleNote(d)
}

// The whole block: the card, and on a buy and sell the estimate warning under
// it. Empty when there is nothing to show, so the email simply skips it rather
// than printing a card with one line in it.
//
// `bc` is the deal's borrowing capacity, passed through from the request. It is
// optional only so that a caller with nothing to say about a build still
// compiles; every real caller passes it.
export function loPurchaseBlock(d: any, bc?: any): string {
  if (buildsSomething(bc)) return loBuildBlock(d, bc)
  // THE FEE OFF THE LENDER THIS DEAL IS ACTUALLY ON.
  //
  // 14 Oct 2026. The fee was already on this screen - auto-filled from the
  // lender library - and the purchase block simply never asked for it.
  //
  // optionOnTheDeal, NOT recommendedOption. The first version of this read the
  // recommended one and lib/lender-on-the-deal.test.ts stopped it, which is
  // the whole reason that guard exists: on Lucy Ilbery & Andrew Leigh we
  // recommended Macquarie, the clients went to ubank, and every reader kept
  // printing Macquarie's figures under ubank's name. Reading the recommended
  // option here would have put Macquarie's application fee into the cash a
  // ubank client has to find - a wrong figure under a right name, which is
  // worse than a wrong name because nobody notices it.
  const option = optionOnTheDeal(d)
  const feeInLoan = option && option.feeInLoan ? option.applicationFee : ''

  // THE PURCHASE FIGURES COME FROM THE BC WHEN THE LO HAS NOT BEEN TOLD THEM.
  //
  // 15 Oct 2026. Fabio, looking at a New purchase card holding one line -
  // "Loan amount $1,844,000" - on a deal buying a $700,000 property: "in LO
  // purchase price figures are coming like this, come on, we know purchase
  // price from BC, COPY IT ACROSS."
  //
  // The price, the duty and the deposit were only ever read off the lending
  // options, which nobody fills in again because they are already on the
  // borrowing capacity. So the card printed the one figure it did have - the
  // total lending across every split, refinances included - under a heading
  // that says New purchase. A right number under a wrong name.
  //
  // THE LO's OWN FIGURE STILL WINS where somebody typed one. This is a
  // fallback, not an override.
  const price = d?.purchasePrice || bc?.newPurchasePrice || bc?.purchasePrice
  const duty = d?.stampDuty || bc?.newPurchaseStampDuty || bc?.stampDuty
  const contribution = d?.deposit || bc?.newPurchaseDeposit || bc?.deposit

  // AND THE LOAN IS THE NEW PURCHASE'S SPLIT, NOT THE WHOLE DEAL. On an equity
  // release and purchase the lending is three or four splits and only one of
  // them buys anything. Found by the split's own label rather than its
  // position, because a broker can add and remove splits in any order.
  // OFF THE BC's SPLITS, NOT THE LENDING OPTIONS'.
  //
  // The first version of this looked in d.splits - a list the lending options
  // do not keep. The LO carries refinanceSplits and a set per lender; d.splits
  // is empty, so it fell back to d.loanAmount and printed $1,844,000 of total
  // lending under a heading that says New purchase, on a deal buying a
  // $690,000 property. The BC email next door had it right at $438,000.
  //
  // Fabio, 15 Oct 2026: "BC DICTATES STRUCTURE, LO is just rates and product."
  // So the structure is read where the structure lives.
  //
  // 16 Oct 2026. The lookup moved into lib/securities.ts as purchaseLoanOf. It
  // reads the split's securityId first and its label second, and three screens
  // now share it instead of each holding an opinion - which is how the LVR box
  // on this same tab came to print 265%.
  const buying = purchaseLoanOf(bc)
  const loan = buying > 0 ? buying : d?.loanAmount

  const rows = purchaseRows({
    price,
    duty,
    dutyLabel: dutyLabel(d),
    loan,
    contribution,
    contributionFrom: contributionSource(d),
    feeInLoan,
    feeLabel: 'application fee',
    // THE PREMIUM, WHICH THIS CARD HAS NEVER SHOWN.
    //
    // 22 Oct 2026. The note at the top of this file said the LMI fields would
    // come once the figures question was settled. It is settled - the
    // borrowing capacity is already passed in for the price and the duty, so
    // the premium comes with it. See lmiFrom in lib/purchase-rows.ts.
    lmiFrom: bc,
  })
  if (!rows.length) return ''

  const body = rows.map(r => r.note
    // A note is a sentence, not an amount - full width rather than right-aligned
    // in the money column, where it reads like a number that lost its digits.
    ? `<tr><td colspan="2" style="font-size:11px;color:#7a5c3a;font-style:italic;line-height:1.5;padding:0 0 4px"><span style="color:#7a5c3a;">${r.value}</span></td></tr>`
    : row(r.label, r.value)).join('')

  // UNDER THE FIGURES, NOT AT THE END OF THE EMAIL. It is a caveat on these
  // numbers; six paragraphs later it is just another line nobody reads.
  return card('New purchase', body) + saleNote(d)
}
