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

/** The ones of this officer's that are still hers to do. */
export function creditsOpenFiles(deals: any[], officerId: any): any[] {
  const who = txt(officerId)
  if (!who) return []
  return (deals || []).filter(d => txt(d?.assigned_credit_officer) === who && stillCredits(d))
}
