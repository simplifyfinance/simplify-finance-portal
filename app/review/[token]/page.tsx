import { notFound } from 'next/navigation'
import { loadReview } from '@/lib/review-flow'
import { resolveBrand, brandLegal } from '@/lib/brand'
import ReviewForm from './ReviewForm'

// REVIEW FOR GOOD, THE CLIENT'S PAGE.
//
// 3 Dec 2026. It sits outside the (app) route group so it carries no sidebar or
// portal chrome, and /review is on the middleware allowlist - a client has never
// logged in to this portal and never will, so without that they land on a sign-in
// screen they can never get past. lib/the-client-pages-work-logged-out.test.ts
// fails the ship if that ever stops being true.

export const metadata = { title: 'Review for Good' }

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const loaded = await loadReview(token)
  if (!loaded.ok) notFound()

  const { view } = loaded
  const brand = await resolveBrand(view.payload.brand)
  const chosen = view.charities.find(c => c.key === view.charityChosen)

  return (
    <div style={{ background: '#F7F4EF', minHeight: '100vh', padding: '26px 16px 40px',
                  fontFamily: '-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif' }}>
      <div style={{ maxWidth: 460, margin: '0 auto' }}>
        <div style={{ background: brand.headerColor, borderRadius: '16px 16px 0 0',
                      padding: '15px 18px', textAlign: 'center' }}>
          <p style={{ color: '#fff', fontSize: 15, fontWeight: 750, margin: 0,
                      letterSpacing: '.2px' }}>{brand.name}</p>
        </div>

        {/* ALREADY ANSWERED. The link works once - a forwarded one, or a second
            tap, lands here rather than quietly earning another $25. */}
        {view.done ? (
          <div style={{ background: '#fff', border: '1px solid #E6E0D6', borderTop: 'none',
                        borderRadius: '0 0 16px 16px', padding: '26px 22px 22px',
                        textAlign: 'center' }}>
            <div style={{ fontSize: 38, lineHeight: 1, marginBottom: 10 }}>&#128153;</div>
            <h1 style={{ margin: '0 0 9px', fontSize: 19, fontWeight: 750, color: '#17140F',
                         lineHeight: 1.3 }}>
              This one is already done{chosen ? `, and $25 went to ${chosen.name}` : ''}.
            </h1>
            <p style={{ margin: 0, fontSize: 13.6, lineHeight: 1.55, color: '#55534e' }}>
              Thank you. There is nothing more to do here.
            </p>
          </div>
        ) : (
          <div style={{ borderRadius: '0 0 16px 16px', overflow: 'hidden' }}>
            <ReviewForm
              token={token}
              charities={view.charities}
              links={view.links}
              counter={view.counter}
              accent={brand.accentColor}
            />
          </div>
        )}

        <p style={{ fontSize: 10.5, color: '#A79F93', textAlign: 'center', lineHeight: 1.6,
                    margin: '16px 0 0' }}>
          {brandLegal(brand)}
        </p>
      </div>
    </div>
  )
}
