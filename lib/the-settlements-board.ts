// WHICH COLUMN A DEAL SITS IN ON THE SETTLEMENTS BOARD, AND WHY.
//
// 2 Dec 2026, from Julian and Belle: "Belle and I are using the Deals Board
// more than we are the Settlements Tab. I think the reason for this is the list
// of deals that have gone quiet is formatted in a vertical list that is hard to
// keep track of... can we please have within the Settlements tab a board
// similar to the Deals tab - instead of showing us [Formal, Contracts Returned,
// Settlement Booked, Settled], we would like to see the sub-sections that can
// be found within the deal card."
//
// So the columns are the seven steps rather than the board's coarser four. The
// deals board keeps its four, because it is read by the whole business; this
// one is read by the two people doing the work.
//
// NOTHING IS DRAGGED AND NOTHING NEW IS RECORDED. stepOf() is the same function
// the deals board reads for its sub-tabs, so a card cannot be in one place here
// and another there.
import { STEPS, STEP_LABEL, stepOf, type Step } from './the-seven-steps'
import { loanIdStatus } from './loan-id'
import { emailsSent } from './milestone-emails'

function daysSettled(deal: any, now: Date): number | null {
  const t = new Date(String(deal?.settled_at || ''))
  if (isNaN(t.getTime())) return null
  const a = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())
  const b = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  return Math.max(0, Math.round((b - a) / 86400000))
}

/**
 * SETTLED IS NOT EVERY SETTLED DEAL.
 *
 * Fabio, 2 Dec 2026, asked what belongs in that column: "if needs loan details,
 * settlement compliance to be done or anything outstanding."
 *
 * Hundreds of finished deals would swamp the column and make the one that still
 * owes a month-in call impossible to see. So a settled deal is drawn while any
 * of these is open, and leaves by itself when the last one is answered.
 */
export function stillOwes(deal: any, now: Date = new Date()): string {
  if (!deal?.settled_at) return ''
  const ids = loanIdStatus(deal, now)
  if (ids.tone === 'chase' || ids.tone === 'quiet') return 'Loan ID needed'
  if (!deal?.compliance_finalised) return 'Compliance not finalised'
  if (!deal?.review_sent) return 'Review not sent'
  if (!deal?.commission_paid) return 'Commission not paid'
  // THE MONTH-IN EMAIL, READ OFF WHAT WAS ACTUALLY SENT. There is no column
  // for it and there should not be: emails_sent already records every milestone
  // email that went, and a second copy would be free to disagree with it.
  //
  // Only owed once it is due. A deal that settled last Tuesday is not waiting
  // on a one-month call - see the readiness note in lib/milestone-emails.ts,
  // which uses the same thirty days.
  const days = daysSettled(deal, now)
  if (days !== null && days >= 30
      && !emailsSent(deal).some(e => e.template === 'month_in')) {
    return 'Month-in call owed'
  }
  return ''
}

export type Column = { key: Step; label: string; cards: any[] }

/**
 * THE SEVEN COLUMNS, IN THE ORDER THE WORK HAPPENS.
 *
 * A deal with no step recorded falls into Formal, because that is where this
 * run starts - and until 3 Dec 2026 it fell there whether or not the lender had
 * approved it. The page loads every LODGED deal, so a file that had reached a
 * bank and nothing else appeared in Formal with nobody having put it there.
 *
 * Julian: "Within the Settlements Tab, one is bringing in deals that have not
 * yet reached Formal Approval stage. Only when deals reach Formal Approval on
 * the Deals Board should they appear in Formal on the Settlements Tab."
 *
 * He is right, and the column is named after a lender's decision: a deal is in
 * it because the bank said yes, never because nobody has moved it yet.
 *
 * MOVED IS STILL MOVED. A deal somebody has walked along the board keeps the
 * step they gave it, approval date or not - the board is their record and this
 * does not overrule it. Only the DEFAULT changes.
 *
 * AND THE EARLIER ONES ARE NOT LOST. A lodged deal waiting on its approval is
 * exactly what the "could settle this month" list is for - see Julian's second
 * ask. They are two different questions and they were sharing one column.
 */
export function columnsOf(deals: any[], now: Date = new Date()): Column[] {
  const by: Record<string, any[]> = {}
  for (const s of STEPS) by[s] = []
  for (const d of deals || []) {
    if (d?.settled_at) {
      if (stillOwes(d, now)) by.settled.push(d)
      continue
    }
    const s = stepOf(d)
    if (s && STEPS.includes(s)) { by[s].push(d) ; continue }
    // No step, so the lender's own answer decides whether this is settlements'
    // work yet. Not approved, not on the board.
    if (String(d?.formal_approval_at ?? '').trim()) by.formal.push(d)
  }
  return STEPS.map(s => ({ key: s, label: STEP_LABEL[s], cards: by[s] }))
}

/** How many settled deals are finished and deliberately not drawn. */
export function finishedAndHidden(deals: any[], now: Date = new Date()): number {
  return (deals || []).filter(d => d?.settled_at && !stillOwes(d, now)).length
}
