import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServer } from '@/lib/supabase-server'
import { brokerKey } from '@/lib/broker-key'
import { bccForDeal } from '@/lib/files-itself-in-salestrekker'
import { emailGoesTo, isTestDeal, testSubject } from '@/lib/test-deal'
import { resolveBrand } from '@/lib/brand'
import { reviewRequestEmail } from '@/lib/review-request-email'
import { signReview, reviewUrl } from '@/lib/review-link'
import { reviewRecipientsOf, stageOf, charitiesFrom, type ReviewStage } from '@/lib/review-for-good'
import { OFFICE } from '@/lib/same-date-everywhere'

// THE BUTTON ON THE DEAL.
//
// 3 Dec 2026. Fabio: "the trigger in formal and settlements is a reminder to
// the team to send as sometimes we dont want to send". Nothing reaches this
// route on a timer. A person rings the client, decides it is a good idea and
// presses "Send Google review" - and this is what happens then.
//
// IT READS AND WRITES AS THE PERSON WHO PRESSED IT.
//
// Not with the admin key. The reviews table has a policy saying a broker may
// ask on their own file and admin or settlements may ask on any, and the only
// way that policy is worth having is if this route goes through it. A broker
// pressing this on somebody else's deal gets nothing written, and is told.

export async function POST(req: NextRequest) {
  const { dealId, stage: askedStage, only } = await req.json()
  if (!dealId) return NextResponse.json({ ok: false, error: 'Missing dealId' }, { status: 400 })

  const supabase = await createSupabaseServer()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth?.user?.id) {
    return NextResponse.json({ ok: false, error: 'Not signed in' }, { status: 401 })
  }

  // Only what the email and the row need. The fact find is here because that is
  // where applicants and their addresses live - see lib/client-emails.ts.
  const { data: deal } = await supabase.from('deals')
    .select('id, assigned_broker, brand_id, is_test, salestrekker_bcc, settlement_stage, '
      + 'fact_find_data, clients(first_name, last_name, email)')
    .eq('id', dealId).maybeSingle()
  if (!deal) return NextResponse.json({ ok: false, error: 'Deal not found' }, { status: 404 })

  // A joined table comes back as an array when the select names its columns and
  // as an object when it is `*`. Narrowing a query has changed that shape under
  // a page before; normalised here so reviewRecipientsOf() sees what it expects.
  const d: any = deal
  if (Array.isArray(d.clients)) d.clients = d.clients[0] || null

  const stage: ReviewStage = (askedStage === 'formal' || askedStage === 'settlement')
    ? askedStage
    : (stageOf(d) || 'formal')

  let recipients = reviewRecipientsOf(d)
  if (only) {
    const want = String(only).trim().toLowerCase()
    recipients = recipients.filter(r => r.email.toLowerCase() === want)
  }
  if (recipients.length === 0) {
    return NextResponse.json({ ok: false, error: 'No email address on file for this deal' })
  }

  // WHO THE CLIENT SEES. Always the broker on the file, never whoever pressed
  // the button. Fabio, 3 Dec: "always say the broker on that file".
  const key = brokerKey(d.assigned_broker)
  const { data: brokerRow } = await supabase.from('brokers')
    .select('broker_key, name').eq('broker_key', key).maybeSingle()
  const brokerName = String((brokerRow as any)?.name || '').trim()

  const brand = await resolveBrand(d.brand_id || null)
  // THE CAUSES GO IN THE EMAIL, not only on the page they land on. Somebody
  // decides whether this is worth two minutes while they are still in the inbox.
  const { data: settingsRow } = await supabase.from('settings')
    .select('review_charities').eq('id', 'singleton').maybeSingle()
  const causes = charitiesFrom(settingsRow)
  const sentOn = new Intl.DateTimeFormat('en-CA', { timeZone: OFFICE }).format(new Date())

  // What is already on this deal, so the same person is not asked twice for the
  // same stage and so a repeat ask can point back at the one before it.
  const { data: existing } = await supabase.from('reviews')
    .select('id, applicant_email, stage, reviewed_at')
    .eq('deal_id', dealId)
  const already = (existing || []) as any[]
  const sameAddress = (a: any, b: any) =>
    String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

  const sent: string[] = []
  const skipped: string[] = []
  const failed: string[] = []

  for (const who of recipients) {
    if (already.some(r => r.stage === stage && sameAddress(r.applicant_email, who.email))) {
      skipped.push(who.name)
      continue
    }
    // The most recent review by this person on this deal, so the settlement ask
    // knows it is a second one. The money counts every ask; the broker's rate
    // counts the person once - see brokerRates() in lib/review-for-good.ts.
    const earlier = already
      .filter(r => r.reviewed_at && sameAddress(r.applicant_email, who.email))
      .sort((a, b) => String(b.reviewed_at).localeCompare(String(a.reviewed_at)))[0]

    const { data: row, error } = await supabase.from('reviews').insert({
      deal_id: dealId,
      applicant_name: who.name,
      applicant_email: who.email,
      brand: brand.id,
      broker_key: key || null,
      stage,
      asked_by: auth.user.id,
      repeat_of: earlier?.id || null,
    }).select('id').maybeSingle()

    // RLS REFUSES BY RETURNING NOTHING. No error, no row - which is a broker
    // pressing this on a file that is not theirs. Saying "sent" here would be a
    // lie the screen then repeats.
    if (error || !row?.id) { failed.push(who.name); continue }

    const token = signReview({
      reviewId: String(row.id), dealId: String(dealId),
      name: who.name, firstName: who.firstName, email: who.email,
      brand: brand.id, brokerKey: key, brokerName, stage, sentOn,
    })

    const { subject, html } = reviewRequestEmail({
      firstName: who.firstName, brokerName, link: reviewUrl(token), brand, charities: causes,
    })

    // A TEST DEAL NEVER EMAILS THE CLIENT - it comes to whoever pressed the
    // button instead, with the real subject and the real link.
    const where = emailGoesTo({ deal: d, clientEmail: who.email, testerEmail: auth.user.email })
    if (!where.to) { failed.push(who.name); continue }

    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
                   'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: `${brand.name} <notifications@simplifyfinance.com.au>`,
          to: where.to,
          ...(bccForDeal(d, { redirected: where.redirected }).length
            ? { bcc: bccForDeal(d, { redirected: where.redirected }) } : {}),
          subject: where.redirected ? testSubject(subject) : subject,
          html,
        }),
      })
      sent.push(who.name)
    } catch {
      failed.push(who.name)
    }
  }

  return NextResponse.json({
    ok: failed.length === 0,
    stage, sent, skipped, failed,
    testDeal: isTestDeal(d),
    sentToTester: isTestDeal(d),
  })
}
