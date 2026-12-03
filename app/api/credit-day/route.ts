// THE TWO ENDS OF A CREDIT DAY.
//
// 3 Dec 2026. One route, two firings - vercel.json calls it at 23:30 UTC
// (10:30 in Sydney) and again at 05:00 UTC (4pm in Sydney), and ?at= says which.
// One route because both read exactly the same rows and the same people, and
// two copies of that would be two things to keep in step.
//
// NOTHING WAITING, NOTHING SENT. A morning where everybody has set their day
// sends nothing at all. An email that is sometimes empty is an email nobody
// opens - the same rule as the settlements list.
//
// READ ONLY. Nothing here writes to a plan: a day is closed by the person whose
// day it is, which is the whole point of it.
import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { onlyTheScheduler } from '@/lib/only-the-scheduler'
import { everyRow } from '@/lib/the-whole-book'
import { todayYmd } from '@/lib/periods'
import { askOn } from '@/lib/a-slot-each'
import { movedCount } from '@/lib/the-credit-day'
import {
  whoHasNotSet, notSetSubject, notSetLines, endOfDayFor, endOfDayLine, endOfDaySubject,
  draggingLine, worthSending, type Person,
} from '@/lib/the-credit-day-emails'
import { notifyNoDaySet, notifyEndOfCreditDay } from '@/lib/salestrekker-notify'

export async function GET(req: NextRequest) {
  const { refusal } = onlyTheScheduler(req)
  if (refusal) return refusal

  const when = req.nextUrl.searchParams.get('at') === 'end' ? 'end' : 'morning'
  const admin = createSupabaseAdmin()
  const today = todayYmd()
  const back = new Date(Date.parse(today + 'T00:00:00Z') - 14 * 86400000)
    .toISOString().slice(0, 10)

  const [{ data: officers }, { data: planRows }, { data: settings }] = await Promise.all([
    admin.from('credit_officers').select('id, name, user_id, active, on_leave')
      .or('active.eq.true,on_leave.eq.true').order('name'),
    admin.from('daily_plans')
      .select('officer_id, plan_date, deal_ids, confirmed_at, tracking, tracked_at')
      .gte('plan_date', back).lte('plan_date', today),
    admin.from('settings').select('credit_day_watchers').eq('id', 'singleton').maybeSingle(),
  ])

  // Only the columns the two emails read. A credit officer's whole book of deals
  // carries four JSON blobs none of this looks at.
  const { rows: deals, error, truncated } = await everyRow<any>((from, to) => admin
    .from('deals')
    .select('id, deal_name, assigned_credit_officer, status, settled_at, '
      + 'priority_by, priority_why, priority_at, priority_day')
    .not('assigned_credit_officer', 'is', null)
    .order('id').range(from, to))

  // A READ THAT FAILED IS NOT A QUIET DAY. Saying "everybody set their day" on a
  // broken read is how a morning gets skipped and nobody ever knows.
  if (error || truncated) {
    console.error('[credit day] could not read the deals', error)
    return NextResponse.json({ ok: false, error: 'Could not read the deals' }, { status: 502 })
  }

  const plans = (planRows || []) as any[]
  const planFor = (officerId: string, date: string) =>
    plans.find(p => String(p.officer_id) === officerId && p.plan_date === date) || null
  const historyFor = (officerId: string) =>
    plans.filter(p => String(p.officer_id) === officerId && p.plan_date < today)
  const lastDayFor = (officerId: string) =>
    historyFor(officerId).sort((a, b) => String(b.plan_date).localeCompare(String(a.plan_date)))[0] || null

  const nameOf = (id: string) =>
    String((deals || []).find((d: any) => String(d.id) === String(id))?.deal_name || 'a deal')

  // WHOSE ADDRESS GOES ON IT. A setting, so a name is never typed into a cron.
  const watcherIds: string[] = ((settings as any)?.credit_day_watchers || []).map(String)
  const { data: watcherRows } = watcherIds.length
    ? await admin.from('user_profiles').select('id, email').in('id', watcherIds)
    : { data: [] as any[] }
  const watchers = (watcherRows || []).map((w: any) => String(w.email || '')).filter(Boolean)

  const people: Person[] = (officers || []).map((o: any) => ({
    id: String(o.id),
    name: String(o.name || ''),
    onLeave: !o.active && !!o.on_leave,
    plan: planFor(String(o.id), today),
  }))

  // -------------------------------------------------------------------------
  if (when === 'morning') {
    const missing = whoHasNotSet(people)
    if (!worthSending(missing)) {
      return NextResponse.json({ ok: true, notSet: 0, sent: false })
    }

    const emails = new Map<string, string>()
    for (const o of (officers || []) as any[]) {
      if (!o.user_id) continue
      emails.set(String(o.id), String(o.user_id))
    }
    const { data: profiles } = emails.size
      ? await admin.from('user_profiles').select('id, email').in('id', [...emails.values()])
      : { data: [] as any[] }
    const addressOf = (officerId: string) => {
      const userId = emails.get(officerId)
      const row = (profiles || []).find((p: any) => String(p.id) === String(userId))
      return String((row as any)?.email || '')
    }

    let sent = 0
    for (const p of missing) {
      const hers = (deals || []).filter((d: any) =>
        String(d.assigned_credit_officer) === p.id && d.status !== 'lost' && !d.settled_at)
      const flagged = hers.filter((d: any) => askOn(d, today))
        .map((d: any) => String(d.deal_name || 'a deal'))
      const last = lastDayFor(p.id)
      const leftOpen = last
        ? (last.deal_ids || []).filter((id: any) =>
            (last.tracking || {})[String(id)] !== 'done').length
        : 0

      const to = [addressOf(p.id), ...watchers].filter(Boolean)
      const out = await notifyNoDaySet({
        to,
        subject: notSetSubject(p),
        name: p.name,
        lines: notSetLines({ person: p, openFiles: hers.length, flagged, leftOpen }),
      })
      if (out.ok) sent += 1
      else console.error('[credit day] morning not sent', p.name, out.error)
    }
    return NextResponse.json({ ok: true, notSet: missing.length, sent })
  }

  // -------------------------------------------------------------------------
  const working = people.filter(p => !p.onLeave)
  if (!worthSending(working) || watchers.length === 0) {
    return NextResponse.json({ ok: true, people: working.length, sent: false })
  }

  const all = people.map(p => endOfDayFor(p, nameOf))
  const dragging = draggingLine((deals || [])
    .filter((d: any) => d.status !== 'lost' && !d.settled_at)
    .map((d: any) => ({
      name: String(d.deal_name || 'a deal'),
      moved: movedCount(historyFor(String(d.assigned_credit_officer)), d.id, today),
      flagged: Boolean(askOn(d, today)),
    })))

  const out = await notifyEndOfCreditDay({
    to: watchers,
    subject: endOfDaySubject(all),
    people: all.map(e => ({ name: e.person.name, line: endOfDayLine(e) })),
    dragging,
  })
  if (!out.ok) {
    console.error('[credit day] end of day not sent', out.error)
    return NextResponse.json({ ok: false, error: out.error }, { status: 502 })
  }
  return NextResponse.json({ ok: true, people: all.length, sent: true })
}
