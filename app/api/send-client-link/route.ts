// SEND THE CLIENT THEIR OWN LINK.
//
// Pressed on the Documents tab after ticking what is wanted. It makes one link
// per applicant, records what was asked for, and emails each of them their own
// address. This is what replaces the SalesTrekker round trip: nobody goes to
// another CRM, nobody invites anybody by hand, and the client uploads here.
//
// NOTHING IS SENT UNLESS EVERYTHING IS READY, and each check says what to do:
//   - the deal has a OneDrive folder linked
//   - the portal can log in to Microsoft
//   - "Other file archive" is actually inside that folder
//   - somebody on the fact find has an email address
//
// A CLIENT WITH A LINK ALREADY KEEPS IT. Making a second address for the same
// person would mean two live links, two codes, and a client staring at an old
// email wondering which one works. The existing one is reused and its list is
// simply bigger.
//
// POST { dealId, keys } -> { ok, sentTo, why }

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { LIGHT_SELECT } from '@/lib/the-columns-a-screen-needs'
import { whereTheyLand } from '@/lib/where-the-documents-land'
import { microsoftToken } from '@/lib/the-microsoft-connection'
import { theArchiveFolder } from '@/lib/the-client-folder'
import { whoGetsALink, nobodyToSendTo } from '@/lib/who-gets-a-link'
import { makeTheLink } from '@/lib/a-link-for-the-client'
import { theLinkEmail } from '@/lib/the-link-email'
import { resolveBrand } from '@/lib/brand'
import { brandForDealId } from '@/lib/brand-for-deal'
import { progressOf, withRequest } from '@/lib/document-progress'
import { patchDealColumn } from '@/lib/patch-deal-column'
import { siteUrl } from '@/lib/site-url'
import { bccForDeal } from '@/lib/files-itself-in-salestrekker'

export async function POST(req: NextRequest) {
  try {
    const { dealId, keys } = await req.json() as { dealId?: string; keys?: string[] }
    if (!dealId) return NextResponse.json({ ok: false, why: 'Missing dealId' }, { status: 400 })

    const supabase = await createSupabaseServer()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: false, why: 'Not signed in' }, { status: 401 })

    const me = (await supabase.from('user_profiles').select('full_name').eq('id', user.id).maybeSingle())
      .data?.full_name || 'Somebody'

    const { data: deal } = await supabase.from('deals')
      .select(`${LIGHT_SELECT}, fact_find_data, bc_data`).eq('id', dealId).maybeSingle()
    if (!deal) return NextResponse.json({ ok: false, why: 'Deal not found' }, { status: 404 })

    // --- can anything be sent at all --------------------------------------
    const land = whereTheyLand((deal as any).onedrive_link)
    if (!land.ok) return NextResponse.json({ ok: false, why: land.why })

    const token = await microsoftToken()
    if (!token.ok) return NextResponse.json({ ok: false, why: token.why })

    const folder = await theArchiveFolder((deal as any).onedrive_link, token.token)
    if (!folder.ok) return NextResponse.json({ ok: false, why: folder.why })

    const who = whoGetsALink(deal)
    const nobody = nobodyToSendTo(who)
    if (nobody) return NextResponse.json({ ok: false, why: nobody })

    const wanted = (Array.isArray(keys) ? keys : []).filter(k => typeof k === 'string' && k)
    if (!wanted.length) {
      return NextResponse.json({ ok: false, why: 'Nothing was ticked, so there is nothing to ask for.' })
    }

    // --- a link each, reusing one that already exists ----------------------
    const admin = createSupabaseAdmin()
    const brand = await resolveBrand(await brandForDealId(dealId))
    const sentTo: string[] = []
    const failed: string[] = []

    for (const person of who.people) {
      const { data: already } = await admin.from('document_links')
        .select('token, expires_at, closed_at')
        .eq('deal_id', dealId).eq('applicant_id', person.applicantId)
        .is('closed_at', null).order('created_at', { ascending: false }).limit(1)

      let linkToken = (already || [])[0]?.token as string | undefined
      if (!linkToken) {
        const made = await makeTheLink({
          dealId, applicantId: person.applicantId, personName: person.name,
          email: person.email, madeBy: me,
        })
        if (!made.ok) { failed.push(person.name); continue }
        linkToken = made.link.token
      }

      const mail = theLinkEmail({
        firstName: person.name.split(' ')[0],
        howMany: wanted.length,
        url: `${siteUrl()}/documents/${linkToken}`,
        brokerFirstName: String((deal as any).broker_first_name || ''),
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
          to: person.email,
          // IT FILES ITSELF. This goes to a client about a deal, so the
          // SalesTrekker card has to hold it like every other client email -
          // see lib/every-client-email-files-itself.test.ts, which is the list.
          ...(bccForDeal(deal).length ? { bcc: bccForDeal(deal) } : {}),
          subject: mail.subject,
          html: mail.html,
        }),
      })
      if (r.ok) { sentTo.push(person.name) } else { failed.push(person.name) }

      // fire-and-forget: sent_at is a record of when the email went, not a
      // control. The link works whether or not it lands, and the email has
      // already gone by the time this runs - refusing it here would tell the
      // team nothing was sent when it was.
      await admin.from('document_links')
        .update({ sent_at: new Date().toISOString() }).eq('token', linkToken).select('id')
    }

    if (!sentTo.length) {
      return NextResponse.json({ ok: false, why: 'The email did not go out. Nothing has been recorded - try again.' })
    }

    // --- and only now is anything recorded as asked for --------------------
    const { problem } = await patchDealColumn(
      supabase, dealId, 'document_progress',
      cur => withRequest(progressOf({ document_progress: cur }), wanted, me, who.people.map(p => p.email).join(', ')),
      progressOf(deal),
      { id: user.id, name: me },
    )

    return NextResponse.json({
      ok: true,
      sentTo,
      why: `Sent to ${sentTo.join(' and ')}.`
        + (failed.length ? ` It did not reach ${failed.join(' and ')}.` : '')
        + (who.noEmail.length ? ` No email on file for ${who.noEmail.join(' and ')}.` : '')
        + (problem ? ` The list was sent but not recorded - ${problem}` : ''),
    })
  } catch (e: any) {
    return NextResponse.json({ ok: false, why: e?.message || 'Something went wrong' }, { status: 500 })
  }
}
