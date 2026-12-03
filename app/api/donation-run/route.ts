// ONE EMAIL A MONTH: WHAT WE OWE FOR REVIEW FOR GOOD.
//
// 3 Dec 2026. Fabio: "at the end of the month, always an email out to me
// saying, hey, these are the donations that came in the names. So when I just
// do one big donation to the institution there."
//
// WHAT IT DOES NOT DO, AND THE REASON:
//   - it does not pay anybody. Nothing in this portal touches money.
//   - it does not go to the team. It is Fabio's money going out.
//   - it does not send when nothing is owed. A monthly email that is sometimes
//     empty is a monthly email nobody opens.
//   - it does not mark anything as paid. A month leaves the list by somebody
//     pressing the button after the transfer has actually gone - which is the
//     answer, rather than a record of the ask.
//
// WHEN IT RUNS, AND WHY THAT IS THE 2nd AND NOT THE 1st.
//
// vercel.json says `0 23 1 * *`, which is 23:00 UTC on the 1st - 10am Sydney on
// the 2nd, the same hour as the morning list. Firing at 7am Sydney on the 1st
// would mean firing at 20:00 UTC on the LAST day of the month, which cron
// cannot express and which would cut off a review left at 11pm on the 31st.
// Waiting a day costs nothing and means the month is definitely closed.
//
// READ ONLY. Nothing here writes a row.
import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { onlyTheScheduler } from '@/lib/only-the-scheduler'
import { everyRow } from '@/lib/the-whole-book'
import { notifyDonationRun } from '@/lib/salestrekker-notify'
import { type ReviewRow } from '@/lib/review-for-good'
import {
  DONATION_INBOX, monthsOwed, subjectFor, overdueLine, groupsFor, totalLine,
} from '@/lib/the-donation-run'

export async function GET(req: NextRequest) {
  // WHO IS CALLING. Without this anybody could set off the donation email by
  // opening a web address. See lib/only-the-scheduler.ts.
  const { refusal } = onlyTheScheduler(req)
  if (refusal) return refusal

  const admin = createSupabaseAdmin()

  // Paged, and only the five fields the tally reads. Nobody's words and nobody's
  // email address go into an email about money.
  const { rows, error, truncated } = await everyRow<ReviewRow>((from, to) => admin
    .from('reviews')
    .select('id, applicant_name, charity, reviewed_at, donated_at, donation_cents')
    .not('reviewed_at', 'is', null).is('donated_at', null)
    .order('id').range(from, to))

  // A READ THAT FAILED IS NOT A MONTH WITH NOTHING IN IT. Saying "nothing owed"
  // here would be the quiet version of this morning's blank Today page.
  if (error || truncated) {
    console.error('[donation run] could not read the reviews', error)
    return NextResponse.json({ ok: false, error: 'Could not read the reviews' }, { status: 502 })
  }

  const months = monthsOwed(rows || [])
  if (months.length === 0) {
    return NextResponse.json({ ok: true, owed: 0, sent: false })
  }

  const { data: settings } = await admin.from('settings')
    .select('review_charities').eq('id', 'singleton').maybeSingle()

  // The newest month leads; an older unpaid one is named at the top so it
  // cannot slide quietly.
  const newest = months[0]

  const sent = await notifyDonationRun({
    to: DONATION_INBOX,
    subject: subjectFor(rows || [], newest),
    total: totalLine(rows || [], newest),
    groups: groupsFor(rows || [], newest, settings),
    overdue: overdueLine(rows || []),
  })

  // SAID OUT LOUD WHEN IT DOES NOT GO. A scheduled job that swallows a failure
  // is a reminder everybody believes is running.
  if (!sent.ok) {
    console.error('[donation run] not sent', sent.error)
    return NextResponse.json({ ok: false, months: months.length, error: sent.error }, { status: 502 })
  }
  return NextResponse.json({ ok: true, months: months.length, sent: true })
}
