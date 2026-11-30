// THE EMAIL THAT CARRIES THE SIX DIGIT CODE.
//
// The shortest email the portal sends, deliberately. A code email that reads
// like a newsletter is a code email people do not find in a hurry.
//
// IT CARRIES NO LINK. Somebody who has the address already has it; somebody
// who does not should not be handed one by an email they were not meant to
// receive. The code is useless without the address, and the address is useless
// without the code, which is the whole point of having both.
//
// AND IT SAYS NOTHING ABOUT THE DEAL. No lender, no figure, no property, no
// other applicant's name. If this ever reaches the wrong inbox, all it says is
// that somebody asked for a code.

import { emailShell, FONT } from './email-shell'
import { type Brand, DEFAULT_BRAND, resolveBrand } from './brand'
import { brandForDealId } from './brand-for-deal'
import { CODE_MINUTES } from './the-upload-link'

export function theCodeEmail(code: string, name: string, brand: Brand = DEFAULT_BRAND):
  { subject: string; html: string } {
  const first = String(name || '').trim().split(' ')[0]
  const inner = `
<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.6;color:#3a3a38;"><span style="color:#3a3a38;">${first ? `Hi ${esc(first)},` : 'Hi,'}</span></p>
<p style="margin:0 0 6px;font-family:${FONT};font-size:15px;line-height:1.6;color:#3a3a38;"><span style="color:#3a3a38;">Here is your code.</span></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 14px;"><tr>
<td bgcolor="#F5F5F3" align="center" style="background-color:#F5F5F3;border-radius:10px;padding:18px 10px;font-family:${FONT};font-size:34px;font-weight:bold;letter-spacing:8px;color:#1a1a1a;"><span style="color:#1a1a1a;">${esc(code)}</span></td>
</tr></table>
<p style="margin:0;font-family:${FONT};font-size:14px;line-height:1.6;color:#6f6f6a;"><span style="color:#6f6f6a;">It lasts ${CODE_MINUTES} minutes. If you did not ask for it, you can ignore this email.</span></p>`

  return {
    subject: `${code} is your code`,
    html: emailShell(inner, 'Sent because somebody asked for a code on your documents page.', brand),
  }
}

const esc = (s: any) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function sendTheCode(args: {
  to: string; name: string; code: string; dealId: string
}): Promise<{ ok: boolean; error?: string }> {
  const brand = await resolveBrand(await brandForDealId(args.dealId))
  const mail = theCodeEmail(args.code, args.name, brand)
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${brand.name} <notifications@simplifyfinance.com.au>`,
        to: args.to,
        subject: mail.subject,
        html: mail.html,
      }),
    })
    // NOT COPIED TO THE OFFICE. Every other client email bcc's us, and this one
    // must not: a code in a shared inbox is a code anybody in the office can
    // use to open a client's documents page.
    return r.ok ? { ok: true } : { ok: false, error: `Resend said ${r.status}` }
  } catch (e: any) {
    return { ok: false, error: e?.message || 'the code email did not go' }
  }
}
