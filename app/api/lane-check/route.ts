// A LANE FILLED. TELL SOMEBODY.
//
// Called after every change to a deal's document list - a tick on the Documents
// tab today, a client upload and a forward to Pablo later. It works out where
// the four lanes stand, and if one of them has just filled it sends the email
// and moves the card. Almost every call does nothing at all, which is correct:
// it is cheaper to ask after every change than to work out which changes could
// possibly matter.
//
// NOBODY PRESSES THIS, and everything odd about it follows from that:
//
//   - No credit assessor allocated is a HOLD, not an error. A refusal would be
//     read by nobody. See lib/who-hears-about-a-lane.ts.
//   - The record of what has been said is written AFTER the email is away.
//     Written first, a failed send would leave the deal believing credit had
//     been told. This way the worst case is a second copy, which a person can
//     read and ignore.
//   - docs_received_at is claimed on being null, so two people ticking the last
//     document at the same moment move the card once.
//
// POST { dealId } -> { ok, tell, sent, held?, why }

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServer } from '@/lib/supabase-server'
import { LIGHT_SELECT } from '@/lib/the-columns-a-screen-needs'
import { whatToTellOnThisDeal } from '@/lib/the-lanes-on-a-deal'
import { theLaneEmail } from '@/lib/the-lane-email'
import { whoHears } from '@/lib/who-hears-about-a-lane'
import { progressOf, withTold } from '@/lib/document-progress'
import { patchDealColumn } from '@/lib/patch-deal-column'
import { checkedWriteAllowingNone } from '@/lib/checked-write'
import { resolveBrokerProfile } from '@/lib/broker-profile'
import { resolveBrand } from '@/lib/brand'
import { siteUrl } from '@/lib/site-url'

export async function POST(req: NextRequest) {
  try {
    const { dealId } = await req.json() as { dealId?: string }
    if (!dealId) return NextResponse.json({ ok: false, error: 'Missing dealId' }, { status: 400 })

    const supabase = await createSupabaseServer()

    // SIGNED IN, FIRST. This route sends email off the back of a read, and a
    // read as nobody returns nothing - which would look like "no deal" rather
    // than "not allowed". Said out loud so the lock is not an accident.
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: false, error: 'Not authenticated' }, { status: 401 })

    // The whole list is derived from the fact find, so the heavy two come with
    // it. One deal, not a page of them.
    const { data: deal, error } = await supabase.from('deals')
      .select(`${LIGHT_SELECT}, bc_data, fact_find_data, clients(first_name, last_name)`)
      .eq('id', dealId).single()
    if (error || !deal) return NextResponse.json({ ok: false, error: 'Deal not found' }, { status: 404 })

    const verdict = whatToTellOnThisDeal(deal)
    if (verdict.tell === 'nobody') {
      return NextResponse.json({ ok: true, tell: 'nobody', sent: false, why: verdict.why })
    }
    if (verdict.alreadySaid) {
      return NextResponse.json({ ok: true, tell: verdict.tell, sent: false, why: 'already said' })
    }

    // --- who hears it -------------------------------------------------------
    const officerKey = (deal as any).assigned_credit_officer
    let assessorEmail: string | null = null
    let assessorName: string | null = null
    if (officerKey) {
      const { data: officer } = await supabase.from('credit_officers')
        .select('name, user_id').eq('id', officerKey).single()
      assessorName = officer?.name || null
      if (officer?.user_id) {
        const { data: p } = await supabase.from('user_profiles')
          .select('email, full_name').eq('id', officer.user_id).single()
        assessorEmail = p?.email || null
        assessorName = p?.full_name || assessorName
      }
    }
    const broker = await resolveBrokerProfile((deal as any).assigned_broker)
    const hears = whoHears({ assessorEmail, brokerEmail: broker?.email, assessorName })
    if (!hears.send) {
      return NextResponse.json({ ok: true, tell: verdict.tell, sent: false, held: true, why: hears.why })
    }

    // --- the email ----------------------------------------------------------
    const c = (deal as any).clients
    const clients = `${c?.first_name || ''} ${c?.last_name || ''}`.trim() || String((deal as any).deal_name || 'This deal')
    const brand = await resolveBrand((deal as any).brand_id)
    const mail = theLaneEmail({
      tell: verdict.tell,
      clients,
      lanes: verdict.lanes,
      cardMoved: verdict.setDocsReceivedAt,
      dealUrl: `${siteUrl()}/deals/${dealId}`,
      brand,
    })

    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Simplify Finance Portal <notifications@simplifyfinance.com.au>',
        to: hears.to,
        ...(hears.cc ? { cc: hears.cc } : {}),
        subject: mail.subject,
        html: mail.html,
      }),
    })
    if (!sent.ok) {
      // Nothing is recorded, so the next tick tries again.
      return NextResponse.json({ ok: false, tell: verdict.tell, sent: false,
        error: 'The email did not go out. It will be tried again on the next change.' }, { status: 502 })
    }

    // --- and only now, the record ------------------------------------------
    //
    // NOT A WRITE OF THE COPY WE READ AT THE TOP. Sending an email takes a
    // second or two, and somebody ticking another document in that second
    // would have their tick deleted by this. patchDealColumn re-reads, applies
    // to what the database holds now, and refuses if the record moved under it.
    const { problem } = await patchDealColumn(
      supabase, dealId, 'document_progress',
      cur => withTold(progressOf({ document_progress: cur }), verdict.tell, 'the portal'),
      progressOf(deal),
    )
    if (problem) {
      // The email is away. Saying so is the honest answer: the worst outcome is
      // a second copy on the next tick, which beats a silent loss of ticks.
      return NextResponse.json({ ok: true, tell: verdict.tell, sent: true, recorded: false, why: problem })
    }

    // Claimed on null, so the card moves once however many people are ticking.
    // No rows is the ordinary outcome when somebody got there first, so this
    // one is allowed to touch nothing.
    if (verdict.setDocsReceivedAt) {
      await checkedWriteAllowingNone(
        supabase.from('deals')
          .update({ docs_received_at: new Date().toISOString(), docs_received_by: 'the portal' })
          .eq('id', dealId).is('docs_received_at', null),
        'The card move',
      )
    }

    return NextResponse.json({ ok: true, tell: verdict.tell, sent: true, to: hears.to, cc: hears.cc })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'Something went wrong' }, { status: 500 })
  }
}
