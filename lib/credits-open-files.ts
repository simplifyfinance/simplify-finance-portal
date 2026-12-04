// WHAT IS STILL CREDIT'S, ASKED IN ONE PLACE.
//
// 3 Dec 2026. Mel's list still carried Leeanne Jordan, lodged and waiting to
// settle, and Catherine asked whether the portal could tell. It could not: a
// deal stayed on a credit assessor's list until the day it SETTLED, so every
// file between lodgement and settlement sat there with nothing for her to do.
//
// Fabio, asked where the line is:
//
//   "Rules stay in the list until they go formal, just in case they need to
//    address any MIRs. Anything past formal can go. Credit has nothing to do
//    with that file anymore."
//
// So: lodged stays, because a lender's MIRs land between lodgement and formal
// and somebody has to answer them. Formal goes.
//
// WHY THIS IS A FILE AND NOT THREE FILTERS. "Credit's open files" was worked
// out in three places that had to agree and were free not to: the list on the
// admin band, the count beside her name, and her own Today page. Twice today a
// bug came from two copies of one rule disagreeing - the Viewing as list
// against the credit band, and the BC warning against the email it warns about.
// One question, asked once, cannot drift.

const txt = (v: unknown): string => String(v ?? '').trim()

/**
 * IS THIS DEAL STILL A CREDIT ASSESSOR'S TO DO?
 *
 * It says nothing about who it is assigned to - the caller already knows that.
 * It answers only whether the file is still credit's work at all.
 */
export function stillCredits(deal: any): boolean {
  if (!deal) return false
  // Settled or lost: gone for everybody, and that has always been true here.
  if (txt(deal.settled_at)) return false
  if (txt(deal.status) === 'lost') return false
  // FORMAL IS THE LINE. From here it is settlements' file, and leaving it on
  // her list is 62 files where there are 40.
  if (txt(deal.formal_approval_at)) return false
  return true
}

/**
 * LODGED, AND WAITING ON THE BANK.
 *
 * 4 Dec 2026. The box on her Today headed "Yours, with the lender" was drawing
 * nineteen deals at 63, 49 and 48 days. Fabio, looking at it:
 *
 *   "I don't understand why are we putting deals for 63 days, 48 days. Why are
 *    these deals there? It shouldn't be there. So anything that is formal
 *    disappears... So that box is really for the MIRs. So deals that have been
 *    lodged, okay, and then they're waiting to be approved. That's the only
 *    thing that shows in that box for Katie, for Mel, and for Dinisha."
 *
 * The box was filtered on "not settled and not lost", which is a different
 * rule from the one her own list uses - so a deal that went formal three weeks
 * ago sat in it at 63 days, with nothing for her to do, while her list below
 * had already let it go. Two parts of one screen disagreeing about whose deal
 * it is: the same fault, for the fourth time this week.
 *
 * THIS IS stillCredits() PLUS ONE WORD. Formal, settled and lost are already
 * out of it; the deal must also actually BE lodged. What is left is the window
 * the box exists for - lodged, waiting on the bank, MIRs landing.
 */
export function waitingOnTheBank(deal: any): boolean {
  if (!stillCredits(deal)) return false
  // PRE-APPROVED IS PAST IT TOO - 4 Dec 2026.
  //
  // David Boyton FHB OO Preapp sat in this box at 64 days. A pre-approval
  // never gets a formal approval date, so stillCredits() let it through and it
  // would have stayed there until it settled or somebody marked it lost.
  //
  // Fabio: "if a file is pre-ppaorved don show there I dotn want 64 days just
  // lodged deals that are NOT FORMAL got it?" And on whether it comes back
  // when the real application lodges: "it goes formal and we dont need credit
  // so dotn worry the minute it enters pre-approved remove."
  //
  // So it is gone the moment preapproval_at is written, and it does not
  // return. Past pre-approval the only step left is formal, and formal is
  // already off her list - there is nothing credit does with it either way.
  if (txt(deal?.preapproval_at)) return false
  return !!txt(deal?.lodged_at)
}

/** The ones of this officer's that are still hers to do. */
export function creditsOpenFiles(deals: any[], officerId: any): any[] {
  const who = txt(officerId)
  if (!who) return []
  return (deals || []).filter(d => txt(d?.assigned_credit_officer) === who && stillCredits(d))
}
