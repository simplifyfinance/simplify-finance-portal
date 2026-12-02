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
import { stillWaiting, lineFor, subjectFor } from '@/lib/the-loan-id-reminder'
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

  // NOTHING TO SAY, SO NOTHING IS SAID.
  if (waiting.length === 0) {
    return NextResponse.json({ ok: true, waiting: 0, sent: false })
  }

  const sent = await notifyLoanIdsWaiting({
    subject: subjectFor(waiting),
    deals: waiting.map(w => ({
      dealId: w.dealId, dealName: w.dealName, line: lineFor(w), urgent: w.urgent,
    })),
  })

  // SAID OUT LOUD WHEN IT DOES NOT GO. A scheduled job that swallows a failure
  // is a reminder everybody believes is running.
  if (!sent.ok) {
    console.error('[loan id reminder] not sent', sent.error)
    return NextResponse.json({ ok: false, waiting: waiting.length, error: sent.error }, { status: 502 })
  }
  return NextResponse.json({ ok: true, waiting: waiting.length, sent: true })
}
