import type { Brand } from '@/lib/brand'
import { brandLegal } from '@/lib/brand'

// THE PAPER EVERY CLIENT SCREEN IS PRINTED ON.
//
// Simplify's own colours, from the mock Fabio signed off: the charcoal band,
// the blue, the warm paper from the sign-in screen. Written as inline styles
// rather than classes because this page is opened by somebody who has never
// logged in, on a phone, and must render the same whatever else is cached.
//
// THE BAND AND THE ACCENT ARE THE DEAL'S BRAND, nothing else. A Navigate deal
// gets Navigate's band colour, logo, licence number and website; every other
// colour on the page stays exactly as it is.
//
// AND THE WORD ONE NEVER APPEARS. That is the name of the portal, not of the
// business. A client sees Simplify Finance, or Navigate Advisors, and the
// licence number that goes with it. It lives in the address and nowhere else.

export const PAPER = '#EFE9E0'
export const INK = '#1A1618'
export const LINE = '#E7E2DC'
export const MUTED = '#6F6A62'
export const FAINT = '#A79F93'
export const DONE = '#2F7D5B'
export const AGAIN = '#B03A2E'
export const LINKC = '#107EA8'
export const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif"

export default function Shell({ brand, subtitle, children }: {
  brand: Brand
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <div style={{ minHeight: '100vh', background: PAPER, fontFamily: FONT, color: INK }}>
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '0 0 48px' }}>
        <div style={{ background: brand.headerColor, padding: '22px 20px', textAlign: 'center' }}>
          {brand.logoUrl
            ? <img src={brand.logoUrl} alt={brand.name} height={64}
                   style={{ height: 64, display: 'block', margin: '0 auto', border: 0 }} />
            : <div style={{ color: '#fff', fontSize: 19, fontWeight: 750 }}>{brand.name}</div>}
          {subtitle && (
            <div style={{ color: '#C9C5BF', fontSize: 12, marginTop: 6 }}>{subtitle}</div>
          )}
        </div>
        <div style={{ padding: '22px 18px 0' }}>{children}</div>
        <div style={{ padding: '26px 18px 0', fontSize: 11, color: FAINT, lineHeight: 1.6 }}>
          {brandLegal(brand)}
          {brand.web ? <><br />{brand.web}</> : null}
        </div>
      </div>
    </div>
  )
}
