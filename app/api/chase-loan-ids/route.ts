// ONE EMAIL A MORNING: WHICH SETTLED DEALS ARE STILL WAITING ON A LOAN ID.
//
// 2 Dec 2026, from settlements: "for some lenders we don't have that until 2
// days after settlement, so can you break that process where we can save and
// mark the deal as settled but we can go back and input Loan ID. Also add a
// reminder so the settlements team don't forget."
//
// THE FIRST HALF ALREADY EXISTED. "I don't have them yet" has always closed the
// box with the deal still settled, and a red strip has always sat on the deal
// card and the Settlements screen until every split has one. What was missing
// is anything that tells anybody to go back - so a finished deal waited on a
// screen nobody reopens.
//
// WHAT THIS DOES NOT DO, AND THE REASON:
//   - it does not block marking a deal settled. That is the whole point.
//   - it does not email the broker. Settlements own this and a broker can do
//     nothing about it.
//   - it does not send one email per deal. Four settlements a week would be
//     twenty emails, and twenty emails is a filter.
//   - it does not send at all when nothing is waiting. A daily email that is
//     usually empty is a daily email nobody opens.
//
// READ ONLY. Nothing here writes to a deal: a deal leaves the list by somebody
// typing the Loan ID in, which is the answer rather than a record of the ask.

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { onlyTheScheduler } from '@/lib/only-the-scheduler'
import { everyRow } from '@/lib/the-whole-book'
import { stillWaiting, lineFor, morningSubject } from '@/lib/the-loan-id-reminder'
import { dueForAsk, type ReviewRow } from '@/lib/review-for-good'
import { notifyLoanIdsWaiting } from '@/lib/salestrekker-notify'

export async function GET(req: NextRequest) {
  // WHO IS CALLING. Without this anybody could set the settlements team's
  // morning off by opening a web address. See lib/only-the-scheduler.ts.
  const { refusal } = onlyTheScheduler(req)
  if (refusal) return refusal

  const now = new Date()
  const admin = createSupabaseAdmin()

  // SETTLED DEALS ONLY, AND PAGED. A book this size is not one query - see
  // lib/the-whole-book.ts, and scripts/check-whole-book.sh which insists on it.
  //
  // Only the four columns the rule reads. A settled deal carries its whole fact
  // find and three more blobs, and none of that is needed to ask whether a
  // Loan ID is missing.
  const { rows } = await everyRow<any>((from, to) => admin.from('deals')
    .select('id, deal_name, settled_at, settled_splits, settled_total, loan_amount')
    .not('settled_at', 'is', null)
    .order('id').range(from, to))

  const waiting = stillWaiting(rows || [], now)

  // REVIEW FOR GOOD RIDES ALONG. 3 Dec 2026.
  //
  // Deals that reached formal, or settled, and nobody has asked yet. A separate
  // read because this one is not limited to settled deals - and deliberately
  // WITHOUT fact_find_data, which is 3,575 kB across the book and holds nothing
  // this list needs. A deal with no address on it stays on the list and says so
  // when somebody opens it; see dueForAsk() in lib/review-for-good.ts.
  const { rows: askable } = await everyRow<any>((from, to) => admin.from('deals')
    .select('id, deal_name, settlement_stage, formal_approval_at, settled_at, '
      + 'confirmed_settlement_date, settlement_updated_at')
    .not('settlement_stage', 'is', null)
    .order('id').range(from, to))

  const { rows: reviewRows } = await everyRow<ReviewRow>((from, to) => admin.from('reviews')
    .select('deal_id, applicant_email, stage, reviewed_at').order('id').range(from, to))
  const byDeal: Record<string, ReviewRow[]> = {}
  for (const r of (reviewRows || [])) {
    const k = String(r.deal_id || '')
    ;(byDeal[k] = byDeal[k] || []).push(r)
  }

  const due = dueForAsk(askable || [], byDeal, now)
  const atFormal = due.filter(d => d.stage === 'formal')
  const atSettlement = due.filter(d => d.stage === 'settlement')

  // NOTHING TO SAY, SO NOTHING IS SAID. A daily email that is usually empty is
  // a daily email nobody opens - and that is as true of the review half.
  if (waiting.length === 0 && due.length === 0) {
    return NextResponse.json({ ok: true, waiting: 0, reviews: 0, sent: false })
  }

  const group = (list: typeof due, heading: string) => ({
    heading,
    deals: list.map(d => ({
      dealId: String(d.deal.id),
      dealName: String(d.deal.deal_name || 'Deal'),
      line: d.since === 0 ? 'today' : `${d.since} day${d.since === 1 ? '' : 's'} ago`,
    })),
  })

  const sent = await notifyLoanIdsWaiting({
    subject: morningSubject(waiting.length, due.length),
    deals: waiting.map(w => ({
      dealId: w.dealId, dealName: w.dealName, line: lineFor(w), urgent: w.urgent,
    })),
    reviewGroups: [
      group(atFormal, 'Reached formal, not asked for a review'),
      group(atSettlement, 'Settled, not asked for a review'),
    ],
  })

  // SAID OUT LOUD WHEN IT DOES NOT GO. A scheduled job that swallows a failure
  // is a reminder everybody believes is running.
  if (!sent.ok) {
    console.error('[morning reminder] not sent', sent.error)
    return NextResponse.json({ ok: false, waiting: waiting.length, reviews: due.length,
      error: sent.error }, { status: 502 })
  }
  return NextResponse.json({ ok: true, waiting: waiting.length, reviews: due.length, sent: true })
}
