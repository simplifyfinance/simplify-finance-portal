// FRIDAY: GO AND WRITE TO OUR REFERRAL PARTNERS.
//
// 4 Dec 2026. Fabio: "build a weekly reminder to remind Alan to send an email
// to our referral partners... point him to that page where he gets the emails."
//
// WHAT IT DOES NOT DO, AND THE REASON:
//   - it does not write to a partner. A Friday email that sent four at once on
//     a timer existed until 12 Nov: "the whole thing of the Friday email is
//     shit." The fault was the automation, not the facts.
//   - it does not go to a name typed into a file. Settings holds who gets it -
//     "add somewhere in settign where we can change the person that gets that
//     email just in case." Nobody ticked, nothing sent.
//   - it does not send in a quiet week. A weekly email that is sometimes empty
//     is a weekly email nobody opens.
//   - it writes nothing. last_sent_at moves when somebody presses Mark as
//     sent, having actually sent it.
//
// WHEN IT RUNS. vercel.json says `0 23 * * 4` - 23:00 UTC on a Thursday, which
// is Friday morning in Sydney, the same hour as every other morning job here.
// Vercel runs UTC and a Friday evening here is a Saturday there; see the note
// at the top of lib/the-credit-day.ts, which had to learn the same lesson.
import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { theClockOrAnAdmin } from '@/lib/only-the-scheduler'
import { createSupabaseServer } from '@/lib/supabase-server'
import { everyRow } from '@/lib/the-whole-book'
import { todayYmd } from '@/lib/periods'
import { periodsFor } from '@/lib/the-partner-note'
import { partnersDue, worthSending, subjectFor, openingLine } from '@/lib/the-friday-reminder'
import { notifyFridayPartners } from '@/lib/salestrekker-notify'

export async function GET(req: NextRequest) {
  // WHO IS CALLING: the clock, or an admin pressing Send it now.
  //
  // 4 Dec 2026. Fabio ticked Alan at ten past ten on a Friday - ten minutes
  // after the clock had been: "make sure Alan's email goes out now because
  // it's past 10 o'clock when I clicked." Waiting a week to find out whether a
  // weekly email works is no way to build anything.
  //
  // Signed in AND an admin, or the scheduler's own proof. Nothing else.
  // See lib/only-the-scheduler.ts.
  let isAdmin = false
  try {
    const session = await createSupabaseServer()
    const { data: { user } } = await session.auth.getUser()
    if (user) {
      const { data: me } = await session.from('user_profiles')
        .select('role').eq('id', user.id).single()
      isAdmin = (me as any)?.role === 'admin'
    }
  } catch {
    // No session is not an error here - it is the ordinary case, the clock.
  }
  const { refusal } = theClockOrAnAdmin(req, isAdmin)
  if (refusal) return refusal

  const admin = createSupabaseAdmin()
  const today = todayYmd()

  const [{ data: settings }, { data: splits }] = await Promise.all([
    admin.from('settings').select('partner_note_watchers').eq('id', 'singleton').maybeSingle(),
    admin.from('commission_splits').select('id, name, last_sent_at, active'),
  ])

  // NOBODY TICKED, NOTHING SENT. It never guesses an address.
  const watcherIds: string[] = ((settings as any)?.partner_note_watchers || []).map(String)
  if (watcherIds.length === 0) {
    return NextResponse.json({ ok: true, sent: false, why: 'nobody is set to receive it' })
  }
  const { data: watcherRows } = await admin.from('user_profiles')
    .select('id, email').in('id', watcherIds)
  const to = (watcherRows || []).map((w: any) => String(w.email || '')).filter(Boolean)
  if (to.length === 0) {
    return NextResponse.json({ ok: true, sent: false, why: 'nobody set has an email address' })
  }

  // Paged, because a quiet read that stops at a thousand rows is how a partner
  // goes unmentioned. See lib/the-whole-book.ts.
  const { rows: deals, error } = await everyRow<any>((from, to2) => admin
    .from('deals')
    .select('id, deal_name, commission_split_id, commission_split_none, lodged_at, settled_at, status, loan_amount, settled_total, lodged_total')
    .range(from, to2))
  if (error) {
    console.error('[friday reminder] could not read the deals', error)
    return NextResponse.json({ ok: false, error: String(error) }, { status: 502 })
  }

  const week = periodsFor(today).find(p => p.key === 'week')
  if (!week) return NextResponse.json({ ok: false, error: 'no week' }, { status: 500 })

  const rows = partnersDue((splits || []) as any[], deals || [], week)
  if (!worthSending(rows)) {
    return NextResponse.json({ ok: true, sent: false, why: 'nothing happened for anybody this week' })
  }

  const out = await notifyFridayPartners({
    to,
    subject: subjectFor(rows),
    opening: openingLine(rows),
    rows: rows.map(r => ({
      name: r.name, lodged: r.lodged, settled: r.settled,
      lastWords: r.lastWords, late: r.late,
    })),
  })
  if (!out.ok) {
    console.error('[friday reminder] not sent', out.error)
    return NextResponse.json({ ok: false, error: out.error }, { status: 502 })
  }
  return NextResponse.json({ ok: true, sent: true, partners: rows.length })
}
