import { createSupabaseServer } from '@/lib/supabase-server'
import { everyRow } from '@/lib/the-whole-book'
import { charitiesFrom, type ReviewRow } from '@/lib/review-for-good'
import ReviewsClient from './ReviewsClient'

// REVIEW FOR GOOD, THE SCREEN.
//
// 3 Dec 2026. What came back, who is getting them, and what we owe.
//
// WHO SEES WHAT IS THE DATABASE'S JOB, NOT THIS PAGE'S.
//
// Fabio: "admin settlement staff see all - brokers Justin and KEanen see their
// only". That is a policy on the table, so this page reads as the person
// looking and gets exactly their own rows back. A screen that filtered in
// TypeScript would be a screen that shows everything to anybody who finds the
// right URL.

export const metadata = { title: 'Reviews' }

export const dynamic = 'force-dynamic'

export default async function ReviewsPage() {
  const supabase = await createSupabaseServer()

  // Paged, like every other read of a growing table. See lib/the-whole-book.ts
  // and scripts/check-whole-book.sh, which insists on it.
  // `as any` on the table only. The generated database types do not know about
  // reviews yet; the shape this page relies on is ReviewRow, which is declared
  // in lib/review-for-good.ts and is what everyRow hands back.
  const { rows, error, truncated } = await everyRow<ReviewRow>((from, to) => (supabase as any)
    .from('reviews')
    .select('id, deal_id, applicant_name, applicant_email, brand, broker_key, stage, '
      + 'asked_at, reviewed_at, stars, words, charity, posted_to, donation_cents, '
      + 'donated_at, donation_ref, repeat_of')
    .order('asked_at', { ascending: false }).order('id').range(from, to))

  const [{ data: brokerRows }, { data: settings }] = await Promise.all([
    supabase.from('brokers').select('broker_key, name'),
    supabase.from('settings')
      .select('review_charities, review_links').eq('id', 'singleton').maybeSingle(),
  ])

  const brokerNames: Record<string, string> = {}
  for (const b of (brokerRows || []) as any[]) {
    if (b?.broker_key) brokerNames[String(b.broker_key)] = String(b.name || b.broker_key)
  }

  return (
    <ReviewsClient
      rows={rows || []}
      // A READ THAT FAILED IS NOT AN EMPTY BOOK. The screen says so rather than
      // drawing zeros - which is exactly what went wrong on the Today page this
      // morning. See lib/the-whole-book.ts.
      unreadable={Boolean(error) || truncated}
      // SAY WHAT WENT WRONG. 3 Dec 2026 - the first version of this screen said
      // only "could not be read", which is honest and useless: it took a guess
      // and a SQL session to find out that the answer was sitting in the error
      // all along. Everyone who can open this page is staff.
      why={String((error as any)?.message || (truncated ? 'the list came back short' : ''))}
      brokerNames={brokerNames}
      charities={charitiesFrom(settings)}
      settings={settings || null}
    />
  )
}
