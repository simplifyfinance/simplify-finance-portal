// THE EMAIL THAT ASKS.
//
// 3 Dec 2026. Fabio wrote this one himself, twice, and the second version is
// the one in here. The only thing I added is the line about who pays:
//
//   "It takes about 2 minutes. And to be clear, we donate on your behalf - it
//    doesn't cost you anything."
//
// Because the version before it said "send it and donate", which reads as
// though the client is the one reaching for their wallet.
//
// IT IS ALWAYS SIGNED BY THE BROKER ON THE FILE.
//
// Fabio, 3 Dec: "Always put the broker name on that file, regardless of who's
// sending the review. The email can come out from Settlements Katie ... but
// always say the broker on that file." Who actually pressed the button is
// written on the deal and never on the email.
//
// IT SAYS NOTHING ABOUT THE LOAN. No stage, no date, no "last week" - the same
// email goes at formal approval and at settlement, so there is one version of
// it and nothing to get wrong. See app/review/[token]/page.tsx.
import { emailShell, shellButton, FONT } from './email-shell'
import { type Brand, DEFAULT_BRAND } from './brand'
import { CHARITY_FALLBACK, type Charity } from './review-for-good'

const esc = (s: any) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const P = (text: string, extra = '') =>
  `<p style="margin:0 0 13px;font-family:${FONT};font-size:15px;line-height:1.62;color:#3a3a38;${extra}">`
  + `<span style="color:#3a3a38;">${text}</span></p>`

export const REVIEW_SUBJECT = 'Review for Good — tell us how we did'

export function reviewRequestEmail(args: {
  firstName: string
  brokerName: string
  link: string
  brand?: Brand
  /** THE TWO CAUSES, NAMED AND LINKED, IN THE EMAIL ITSELF.
    *
    * 3 Dec 2026. Fabio: "nowhere in the emails to the client is there a link
    * for them to have more info on the charity."
    *
    * He is right and it was only ever on the page they land on. Somebody
    * deciding whether this is worth two minutes decides it in the inbox, not
    * after they have clicked - so the charities are named here, with a way to
    * read about each, before anything is asked of them. */
  charities?: Charity[]
}): { subject: string; html: string } {
  const brand = args.brand || DEFAULT_BRAND
  const causes = (args.charities && args.charities.length ? args.charities : CHARITY_FALLBACK)
    .filter(c => c.name)
  const first = String(args.firstName || '').trim().split(/\s+/)[0]

  const inner = `
<p style="margin:0 0 11px;font-family:${FONT};font-size:11px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:${brand.accentColor};"><span style="color:${brand.accentColor};">Review for Good</span></p>
${P(first ? `Hi ${esc(first)},` : 'Hi,')}
${P(`<strong style="color:#17140F;">Tell us how we did and we&rsquo;ll donate $25 to a children&rsquo;s charity of your choice.</strong>`)}
${P('We call it Review for Good. Your review helps the next family discover our services, and in return, we donate $25 to help support children in hospital. A small review can make a big difference.')}
${causes.length ? `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 13px">
  <tr><td bgcolor="#F7F4EF" style="background-color:#F7F4EF;border-radius:10px;padding:13px 15px;">
    <p style="margin:0 0 7px;font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:1px;color:#6F6A62;"><span style="color:#6F6A62;">YOU CHOOSE WHERE IT GOES</span></p>
    ${causes.map(c => `<p style="margin:0 0 6px;font-family:${FONT};font-size:14.5px;line-height:1.55;color:#3a3a38;"><span style="color:#3a3a38;"><strong style="color:#17140F;">${esc(c.name)}</strong>${c.line ? ` &mdash; ${esc(c.line)}` : ''}${c.learnUrl ? ` <a href="${esc(c.learnUrl)}" style="color:${brand.accentColor};text-decoration:underline;">Read about them</a>` : ''}</span></p>`).join('')}
  </td></tr>
</table>` : ''}
${P('It takes about 2 minutes. And to be clear, we donate on your behalf &mdash; it does not cost you anything.')}
${shellButton(args.link, 'Leave your review', brand.accentColor)}
${P(`${esc(args.brokerName || brand.name)}<br>${esc(brand.name)}`, 'font-size:14px;color:#6f6f6a;')}`

  return {
    subject: REVIEW_SUBJECT,
    html: emailShell(inner, 'Sent because your loan is with us. There is nothing to sign up for.', brand),
  }
}
