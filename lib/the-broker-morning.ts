/**
 * A BROKER'S TODAY, AND THE ONE JOB IT DOES.
 *
 * 3 Dec 2026. Fabio, after an afternoon of me drawing the wrong page:
 * "this is to help us manage the credi workload how they communicate what is
 * comming so we can manage the credit team."
 *
 * That is the whole specification, and it is a test every box has to pass:
 * does this tell us what work is coming, or tell the broker what is stuck and
 * who is holding it? If it does neither, it is not on the page.
 *
 * WHAT CAME OFF. "Where my deals are" - a picture of his book by stage, which
 * Deals already draws with all thirteen stages, a filter and a search. Asked
 * whether it should exist at all: "if justin or keanan need to know hwere a
 * deal is at they can click 'delas' correct?... that section shouldnt exist".
 * It is one line and a link now.
 *
 * WHAT I INVENTED AND HAD TO TAKE BACK. A box where credit asks the broker a
 * question. There is no such thing in this portal. I looked, found nothing, and
 * mocked it anyway - "you are making shit up!! dont do that". Every function in
 * this file reads something the portal already stores.
 *
 * THE SIGNAL IS A FILE ARRIVING, NOT A DATE TYPED. He sends it, we have it.
 * See notSentToUsYet() below, which is the same rule the deal page has used
 * since September to decide whether to show "Send to credit team".
 */
import { documentsFor } from './document-rules'
import { progressOf, rowsFor } from './document-progress'

const txt = (v: any) => String(v ?? '').trim()
const t = (v: any) => { const n = v ? new Date(v).getTime() : 0; return Number.isFinite(n) && n > 0 ? n : 0 }

/** A deal nobody can do anything about any more. */
export function finishedWith(deal: any): boolean {
  return txt(deal?.status) === 'completed'
    || txt(deal?.status) === 'lost'
    || !!txt(deal?.settled_at)
}

/**
 * HAS THIS FILE BEEN SENT TO US YET.
 *
 * The one rule, in one place. components/WhoIsDoingTheBc.tsx re-exports it as
 * bcUnanswered() - the name it has carried on the deal page since 27 Sep 2026 -
 * so the button a broker presses and the list that offers him the button can
 * never disagree about which deals are on it. Two copies of one rule is the
 * fault I have fixed three times this week.
 */
export function notSentToUsYet(deal: any): boolean {
  const answered = !!deal?.assigned_credit_officer || !!deal?.bc_self_assigned
  return !answered && !finishedWith(deal)
}

/** His files we have not started on, newest first. */
export function toSendUs(deals: any[]): any[] {
  return (deals || [])
    .filter(notSentToUsYet)
    .sort((a, b) => t(b?.created_at) - t(a?.created_at))
}

// ---------------------------------------------------------------------------
// WAITING ON HIS CLIENT
// ---------------------------------------------------------------------------
//
// Fabio, pointing at a row that read "Mellissa Sedin has it" beside a box on
// the same screen saying the same deal was with the client for 34 days: "if
// something is 'with client' it cant show with melissa as it looks like shes
// not doing her job."
//
// He is right, and it was not a wording fault. Two parts of the page were
// answering "who has this" and only one of them was asking. So a file the
// client is sitting on is counted here, with NOBODY from this office named on
// it, and it is not counted in what credit is holding.

/** Red once a client has been sitting on it this long. Fabio, 3 Dec: "2 weeks". */
export const RED_AFTER_DAYS = 14

export type ClientWait = {
  id: string
  name: string
  /** When we first asked for whatever is still outstanding. */
  askedAt: string
  days: number
  late: boolean
  /** What is still owed, so the row can say what we are waiting for. */
  outstanding: string[]
}

/**
 * WHAT WE ASKED THE CLIENT FOR AND HAVE NOT HAD BACK.
 *
 * A row counts when it has been requested (requestedAt) and not received
 * (receivedAt). The days run from the OLDEST outstanding request, not the
 * newest - asking for one more thing on Tuesday does not reset a payslip that
 * has been outstanding since October.
 */
export function waitingOnTheClient(deals: any[], now: Date = new Date()): ClientWait[] {
  const out: ClientWait[] = []
  for (const d of deals || []) {
    if (!d || finishedWith(d)) continue
    let items
    try {
      items = documentsFor(d).items
    } catch {
      // A deal whose fact find cannot be read is not a deal with nothing
      // outstanding. "A read that failed is not an empty book."
      continue
    }
    const rows = rowsFor(items, progressOf(d), {})
    const open = rows.filter(r => r.ticked && r.requestedAt && !r.receivedAt)
    if (open.length === 0) continue
    const oldest = open.reduce((a, r) => Math.min(a, t(r.requestedAt)), Infinity)
    if (!Number.isFinite(oldest) || oldest === 0) continue
    const days = Math.max(0, Math.floor((now.getTime() - oldest) / 86_400_000))
    out.push({
      id: String(d.id),
      name: txt(d.deal_name),
      askedAt: new Date(oldest).toISOString(),
      days,
      late: days >= RED_AFTER_DAYS,
      outstanding: open.map(r => txt(r.label)).filter(Boolean),
    })
  }
  // Longest wait first. That is the one he has to ring about.
  return out.sort((a, b) => b.days - a.days)
}

/**
 * THE ONE LINE THAT REPLACED A WHOLE BOX.
 *
 * "7 deals open, $4.9m. See them all on Deals." Everything "Where my deals are"
 * was actually telling him, in a sentence, next to the page that does it
 * properly.
 */
export function openBook(deals: any[], amountOf: (d: any) => number): { count: number; total: number } {
  const open = (deals || []).filter(d => d && !finishedWith(d))
  return {
    count: open.length,
    total: open.reduce((a, d) => a + (Number(amountOf(d)) || 0), 0),
  }
}

/** "$4.9m" / "$820k" - the short form, for a sentence rather than a column. */
export function shortMoney(n: number): string {
  const v = Number(n) || 0
  if (v >= 1_000_000) return '$' + (Math.round(v / 100_000) / 10).toFixed(1).replace(/\.0$/, '') + 'm'
  if (v >= 1_000) return '$' + Math.round(v / 1_000) + 'k'
  return '$' + Math.round(v)
}
