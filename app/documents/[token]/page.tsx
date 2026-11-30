import { cookies } from 'next/headers'
import { findTheLink, phoneIsRemembered } from '@/lib/a-link-for-the-client'
import { resolveBrand } from '@/lib/brand'
import { brandForDealId } from '@/lib/brand-for-deal'
import Shell, { INK, MUTED } from './Shell'
import CodeScreen from './CodeScreen'
import { phoneCookie, thisVisitCookie } from './cookie-names'

// THE PAGE A CLIENT OPENS TO SEND THEIR DOCUMENTS.
//
// One address, one code, one list. Everything is behind the code - the
// questions as well as the documents - which is the whole difference between
// this and the old answers page, where anybody holding the address was in.
//
// A CLIENT HAS NO SESSION AND NEVER WILL. Every read on this page goes through
// the admin connection. On 23 Sep 2026 a client page read the deal as the
// VISITOR, row level security correctly returned nothing, and every client who
// opened it was told the deal did not exist - four weeks, 22 deals, and the
// office working around it by hand. See lib/a-link-for-the-client.ts.
//
// AND NOTHING ABOUT THE DEAL CROSSES TO THE BROWSER except what the client is
// being asked for. A client component's props are printed into the page
// source, so handing the whole deal down would publish every income figure,
// both applicants' dates of birth and the lender to anybody holding the
// address. Their name, and what they owe us. Nothing else.

export const dynamic = 'force-dynamic'

export default async function DocumentsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const found = await findTheLink(token)
  const brand = await resolveBrand(found.ok ? await brandForDealId(found.link.deal_id) : null)

  if (!found.ok) {
    return (
      <Shell brand={brand}>
        <h1 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 750, color: INK }}>
          This link is not open
        </h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: MUTED }}>{found.why}</p>
      </Shell>
    )
  }

  const link = found.link
  const jar = await cookies()
  const remembered = await phoneIsRemembered(link.id, jar.get(phoneCookie(link.id))?.value)
  const thisVisit = jar.get(thisVisitCookie(link.id))?.value === '1'

  if (!remembered && !thisVisit) {
    return (
      <Shell brand={brand} subtitle="Your documents">
        <CodeScreen token={link.token} to={maskEmail(link.email)} accent={brand.accentColor} />
      </Shell>
    )
  }

  return (
    <Shell brand={brand} subtitle="Your documents">
      <h1 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 750, color: INK }}>
        Hello {String(link.person_name || '').split(' ')[0]}
      </h1>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: MUTED }}>
        Your list is being built. Nothing has been lost &mdash; come back shortly.
      </p>
    </Shell>
  )
}

// ENOUGH TO RECOGNISE, NOT ENOUGH TO USE. Somebody holding an address they
// should not have must not be handed the client's email address with it.
function maskEmail(raw: string): string {
  const [name, host] = String(raw || '').split('@')
  if (!host) return 'your email'
  const shown = name.slice(0, 1)
  return `${shown}${'•'.repeat(Math.max(3, name.length - 1))}@${host}`
}
