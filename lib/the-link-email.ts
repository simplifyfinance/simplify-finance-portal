// THE EMAIL THAT SENDS A CLIENT TO THEIR OWN PAGE.
//
// One address, theirs, which never changes. It is in this email and in every
// reminder after it, so there is never a question of which link to use.
//
// IT CARRIES NO LIST OF DOCUMENTS, only how many. A list in an email is a list
// that goes stale the moment anything arrives, and a client reading an old
// email is a client sending something twice. The page is the list.
//
// AND IT IS THE DEAL'S BRAND. A Navigate client gets Navigate's band, logo,
// licence number and website. The word ONE appears nowhere - that is the name
// of the portal, not of the business.

import { emailShell, shellButton, FONT } from './email-shell'
import { type Brand, DEFAULT_BRAND } from './brand'

const esc = (s: any) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const p = (text: string, size = 15) =>
  `<p style="margin:0 0 13px;font-family:${FONT};font-size:${size}px;line-height:1.6;color:#3a3a38;"><span style="color:#3a3a38;">${text}</span></p>`

export function theLinkEmail(args: {
  firstName: string
  howMany: number
  url: string
  brokerFirstName?: string
  /** True for a reminder rather than the first ask. */
  reminder?: boolean
  brand?: Brand
}): { subject: string; html: string } {
  const brand = args.brand || DEFAULT_BRAND
  const who = esc(args.firstName)
  const n = Math.max(0, Math.round(args.howMany))
  const thing = n === 1 ? 'one document' : `${n} documents`
  const broker = esc(args.brokerFirstName || '')

  const subject = args.reminder
    ? `A reminder — ${thing} still to send`
    : `${brand.name} — ${thing} to send`

  const opening = args.reminder
    ? p(`Just a quick reminder &mdash; we are still waiting on <strong>${thing}</strong> before your application can go to the lender.`)
    : p(`${broker ? `${broker} is` : 'We are'} putting your loan together and needs a few things from you.`)

  const second = args.reminder
    ? p('The list is behind the same secure link you used last time.', 14)
    : p('Everything is on one page. Take photos with your phone if that is easier &mdash; one per page is fine, and each one sends as soon as you add it.', 14)

  const inner = [
    p(who ? `Hi ${who},` : 'Hi,'),
    opening,
    second,
    shellButton(args.url, args.reminder ? 'Send my documents' : 'Open my documents', brand.accentColor),
    p(`Can&rsquo;t get one of them yet? Say so on the page and we will stop reminding you about that one.`, 13),
  ].join('')

  return {
    subject,
    html: emailShell(inner,
      'This link is yours alone. It asks for a code before it opens anything.',
      brand),
  }
}
