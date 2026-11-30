// THE SEVEN DAY REMINDER, AND IT STOPS BY ITSELF.
//
// Run once a day by Vercel. It finds every open link with something still
// outstanding, works out whether it is due, and sends one reminder. Nobody on
// the team has to remember anything, and nobody has to remember to STOP - which
// is the half that goes wrong when a person does it.
//
// FOUR THINGS SWITCH IT OFF, and none of them needs a person:
//   - everything is in            the link has nothing to chase about
//   - the link is closed or past  there is nowhere to send them
//   - chasing is off on that deal one tick, for a client needing care
//   - nothing was ever asked for  a link nobody has used yet is not chased
//
// THE SAME ADDRESS, EVERY TIME. No new link, no new code in the email, nothing
// to hunt for. The reminder carries the address they already have.
//
// AND IT CARRIES NO LIST, ONLY A COUNT. A list in an email goes stale the
// moment something arrives, and a client reading an old email sends twice.

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { whatTheClientSees, stillToSend } from '@/lib/what-the-client-sees'
import { theLinkEmail } from '@/lib/the-link-email'
import { resolveBrand } from '@/lib/brand'
import { brandForDealId } from '@/lib/brand-for-deal'
import { theChase, theTimings } from '@/lib/the-upload-link'
import { siteUrl } from '@/lib/site-url'
import { onlyTheScheduler } from '@/lib/only-the-scheduler'
import { bccForDeal } from '@/lib/files-itself-in-salestrekker'
import { checkedWrite } from '@/lib/checked-write'

export async function GET(req: NextRequest) {
  // WHO IS CALLING. Without this, anybody could email every client on the book
  // by opening a web address. See lib/only-the-scheduler.ts.
  const { refusal } = onlyTheScheduler(req)
  if (refusal) return refusal

  const now = new Date()
  const admin = createSupabaseAdmin()

  // THE INTERVAL IS A SETTING, READ NOW. Change it from 7 to 5 and every open
  // link moves tonight, including ones sent last month.
  const { data: settings } = await admin.from('settings').select('*').eq('id', 'singleton').maybeSingle()
  const settingDays = theTimings(settings).chaseEveryDays

  const { data: links } = await admin.from('document_links')
    .select('id, deal_id, person_name, email, token, sent_at, expires_at, all_in_at, closed_at, chase_off, last_chased_at')
    .is('closed_at', null)
    .not('sent_at', 'is', null)
    .gt('expires_at', now.toISOString())
    .limit(500)

  let sent = 0
  const quiet: string[] = []

  for (const link of (links || []) as any[]) {
    if (link.chase_off) { quiet.push('off on the deal'); continue }

    // The deal is read first, because how many are outstanding is half of
    // whether a reminder is due at all.
    const { data: deal } = await admin.from('deals').select('*').eq('id', link.deal_id).maybeSingle()
    if (!deal) continue

    const left = stillToSend(whatTheClientSees(deal))
    if (left === 0) { quiet.push('nothing outstanding'); continue }

    const due = theChase({
      linkOpen: true,
      remindersOn: !link.chase_off,
      stillOutstanding: left,
      lastChasedAt: link.last_chased_at,
      now,
      everyDays: settingDays,
    })
    if (!due.chaseNow) { quiet.push('not due'); continue }

    const brand = await resolveBrand(await brandForDealId(link.deal_id))
    const mail = theLinkEmail({
      firstName: String(link.person_name || '').split(' ')[0],
      howMany: left,
      url: `${siteUrl()}/documents/${link.token}`,
      brokerFirstName: String((deal as any).broker_first_name || ''),
      reminder: true,
      brand,
    })

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${brand.name} <notifications@simplifyfinance.com.au>`,
        to: link.email,
        // It files itself, like every other email a client receives.
        ...(bccForDeal(deal).length ? { bcc: bccForDeal(deal) } : {}),
        subject: mail.subject,
        html: mail.html,
      }),
    })

    // THE DATE MOVES ONLY IF THE EMAIL WENT. Writing it either way means a
    // client who was never reminded waits another seven days for the next one.
    if (r.ok) {
      sent += 1
      // THE DATE HAS TO LAND. If it does not, this client is reminded again
      // tomorrow, and the day after - the one failure mode that turns a helpful
      // reminder into something a person reports as spam. It is reported in the
      // answer so a run that could not record itself is visible.
      const lost = await checkedWrite(
        admin.from('document_links').update({ last_chased_at: now.toISOString() }).eq('id', link.id),
        'The reminder date')
      if (lost) quiet.push(`chased ${link.person_name} but could not record it`)
    }
  }

  return NextResponse.json({ ok: true, looked: (links || []).length, sent })
}
