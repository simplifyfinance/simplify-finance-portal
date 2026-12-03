// The email tells staff where to go, and then takes them there: copying out of
// a PDF loses the bold and splits words across lines.
import { siteUrl } from './ready-link'

// WHERE EVERY SETTLEMENTS REMINDER GOES. Fabio, 2 Dec 2026: "all reminders go
// to settlements@simplifyfinance.com.au, don't say Belle say team." One address
// the whole team reads, so a reminder does not stop working on the day one
// person is away - which is the day it matters most.
//
// Declared here rather than imported from lib/milestone-send.ts, which pulls in
// every email builder in the portal: a notification route has no business
// loading all of them to learn one address.
export const SETTLEMENTS_INBOX = 'settlements@simplifyfinance.com.au'

// SENDING, AND KNOWING WHETHER IT SENT.
//
// This used to swallow every error with "non-fatal - the underlying action
// already succeeded". That is true of a card-move reminder and badly untrue of
// anything the screen then claims was sent. It now returns what happened, and
// callers who care can say so.
//
// `scheduledAt` hands the send to Resend with a time on it (ISO 8601). That is
// how the documents-received email waits half an hour without anything of ours
// staying awake - no timer in a browser, no job to run, nothing to miss.
//
// `idempotencyKey` is Resend's own guard against a duplicate: send the same key
// twice inside 24 hours and the second one does not go out. Better than any
// check of ours, because it holds even if this route runs twice from different
// machines. Keys are per email per deal, e.g. "docs-file:<deal id>".
export type SendResult = { ok: boolean; id?: string; error?: string }

// WHO ELSE SEES IT.
//
// info@ is copied on every internal notification, which is how the office keeps
// half an eye on the pipeline. 28 Oct 2026, Fabio, on the compliance pack
// specifically: "We do not need info to be CC'd on everything in that tab."
//
// So it is a default, not a rule. One email opts out; the rest are untouched.
async function sendResendEmail(
  to: string,
  subject: string,
  html: string,
  attachments?: { filename: string; content: string }[],
  scheduledAt?: string,
  idempotencyKey?: string,
  copyTheOffice = true,
): Promise<SendResult> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        // Max 256 characters, expires after 24 hours.
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from: 'Simplify Finance Portal <notifications@simplifyfinance.com.au>',
        to,
        ...(copyTheOffice ? { cc: 'info@simplifyfinance.com.au' } : {}),
        subject,
        html,
        ...(attachments && attachments.length ? { attachments } : {}),
        ...(scheduledAt ? { scheduled_at: scheduledAt } : {}),
      })
    })
    const body = await res.json().catch(() => ({} as any))
    if (!res.ok) {
      const why = body?.message || body?.error?.message || `Resend returned ${res.status}`
      console.error('[resend] send failed', why)
      return { ok: false, error: why }
    }
    return { ok: true, id: body?.id }
  } catch (e: any) {
    console.error('[resend] send threw', e)
    return { ok: false, error: e?.message || 'The email could not be sent.' }
  }
}

// Calling off a scheduled send. Checked rather than assumed: if Resend will not
// cancel it, the caller has to tell somebody, not pretend it is stopped.
export async function cancelResendEmail(id: string): Promise<SendResult> {
  try {
    const res = await fetch(`https://api.resend.com/emails/${id}/cancel`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}` },
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({} as any))
      return { ok: false, error: body?.message || `Resend returned ${res.status}` }
    }
    return { ok: true }
  } catch (e: any) {
    return { ok: false, error: e?.message || 'The scheduled email could not be cancelled.' }
  }
}

// Trigger 1 (Path A or B) — whoever Settings nominates creates the deal card in SalesTrekker
// "Hi Cris," not "Hi,". Both notifications used the bare comma; a name is the
// cheapest way to make an automated email read as addressed to somebody rather
// than posted to a list. First name only - a profile often holds
// "Cristina Alvarez Reyes" and nobody greets a colleague like that.
function greeting(fullName?: string | null): string {
  const first = String(fullName || '').trim().split(/\s+/)[0]
  return first ? `<p>Hi ${first},</p>` : '<p>Hi,</p>'
}

export async function notifyEllieCreateCard(params: {
  dealId: string
  dealName: string
  clientName: string
  brokerName: string
  leadSource: string
  dealType: string
  incomeType: string
  internalNotes: string
  creditOfficerName?: string | null
  alreadyBcActioned?: boolean
  recipientEmail?: string | null
  recipientName?: string | null
}) {
  const { dealId, dealName, clientName, brokerName, leadSource, dealType, incomeType, internalNotes, creditOfficerName, alreadyBcActioned, recipientEmail, recipientName } = params
  const dealLink = `${siteUrl()}/deals/${dealId}`

  // Built to read like the compliance push email, because the same people read
  // both and two different-looking emails from one system is one system that
  // looks like two. Fabio, 2 Sep 2026: "I rathe same look and feel as
  // complaince". Facts first, then What to do as numbered panels, then the
  // notes.
  const fact = (k: string, v: string) =>
    `<tr><td style="color:#666;font-size:13px;padding:3px 0;vertical-align:top;width:38%"><span style="color:#666;">${k}</span></td><td style="font-size:13px;padding:3px 0">${v}</td></tr>`

  const facts = [
    fact('Deal', dealName),
    fact('Client', clientName || 'Not provided'),
    fact('Broker', brokerName || 'Not provided'),
    fact('Lead source', leadSource || 'Not provided'),
    fact('Deal type', dealType || 'Not provided'),
    fact('Income type', incomeType || 'Not yet available — check the Fact Find'),
    creditOfficerName ? fact('Credit assessor', creditOfficerName) : '',
  ].join('')

  const html = `${greeting(recipientName)}
    <p>A new deal is ready to be set up in SalesTrekker.</p>
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 18px" width="100%" cellpadding="0" cellspacing="0" border="0">
      ${facts}
    </table>

    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px">
      <tr><td style="font-family:Arial,sans-serif;font-size:15px;font-weight:700;padding:0 0 12px"><span style="color:#141C24;">What to do</span></td></tr>

      <tr><td bgcolor="#FDF6E7" style="background:#FDF6E7;border-radius:8px;padding:13px 16px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#8A6218;">1 &nbsp;Create the deal card</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:0 0 4px"><span style="color:#8A6218;">For <b>${clientName || 'this client'}</b>, allocated to <b>${brokerName || 'the broker above'}</b>.</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#8A6218;">Add the labels from the table above: lead source, deal type and income type${creditOfficerName ? `, and the credit assessor <b>${creditOfficerName}</b>` : ''}.</span></td></tr>
          ${alreadyBcActioned ? `<tr><td style="padding:8px 0 0"><table cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:6px;padding:7px 11px;font-family:Arial,sans-serif;font-size:12.5px"><span style="color:#B23A34;">The broker has already done the borrowing capacity on this one, so the card does not start at the beginning &mdash; create it straight at the <b>BC Actioned</b> stage.</span></td></tr></table></td></tr>` : ''}
        </table>
      </td></tr>
      <tr><td style="padding:8px 0 0"></td></tr>

      <tr><td bgcolor="#EAF6FD" style="background:#EAF6FD;border-radius:8px;padding:13px 16px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#0B5E8A;">2 &nbsp;Set up the folders</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#0B5E8A;">A OneDrive folder for this client, and a SalesTrekker BCC code if one applies.</span></td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:8px 0 0"></td></tr>

      <tr><td bgcolor="#EFF9F2" style="background:#EFF9F2;border-radius:8px;padding:13px 16px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#15803D;">3 &nbsp;Paste the three links back into the portal</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:0 0 9px"><span style="color:#15803D;">Open the deal, go to the Fact Find, and fill in <b>Deal links</b>. Without these nobody else can find the folder or the card.</span></td></tr>
          <tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:6px;padding:7px 11px;font-family:Arial,sans-serif;font-size:12.5px"><span style="color:#141C24;">OneDrive folder link</span></td></tr>
          <tr><td style="padding:4px 0 0"></td></tr>
          <tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:6px;padding:7px 11px;font-family:Arial,sans-serif;font-size:12.5px"><span style="color:#141C24;">SalesTrekker card link</span></td></tr>
          <tr><td style="padding:4px 0 0"></td></tr>
          <tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:6px;padding:7px 11px;font-family:Arial,sans-serif;font-size:12.5px"><span style="color:#141C24;">SalesTrekker BCC code</span></td></tr>
          <tr><td style="padding:11px 0 0">
            <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
              <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
                <a href="${dealLink}" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the deal &rarr;</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>
    </table>

    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="font-family:Arial,sans-serif;font-size:12.5px;font-weight:700;padding:0 0 5px"><span style="color:#141C24;">Sales notes from the broker</span></td></tr>
      <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6"><span style="color:#555;">${internalNotes ? internalNotes.replace(/\n/g, '<br>') : 'None entered yet.'}</span></td></tr>
    </table>`

  await sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au', `New deal created — ${dealName}`, html)
}

// Triggers 2-5 — whoever Settings nominates moves/closes the card in SalesTrekker
// `answers` are what the broker was asked on the way out: commission, urgency,
// what is closing at settlement, how ID was done. They used to be asked in Slack
// after the pack had already gone, or not at all.
//
// This email is being rewritten properly later. For now the answers are here, in
// the order credit reads them, so nothing has to be chased.
// "two attached PDFs" was written into the sentence, and there are three now.
// A count that says two while three are attached is the kind of thing somebody
// files two of.
function attachmentCount(attachments?: { filename: string }[]): string {
  const n = (attachments || []).length
  // NOUGHT IS NOT A COUNT, IT IS A DIFFERENT EMAIL. The caller draws a warning
  // instead - this is here so the sentence can never be built from nothing
  // again if somebody adds a third caller.
  if (n === 0) return 'attached PDFs'
  if (n === 1) return 'attached PDF'
  const word = n === 2 ? 'two' : n === 3 ? 'three' : String(n)
  return `${word} attached PDFs`
}

// The one document that has somewhere else to go as well.
function isBrokerNotes(name: string): boolean {
  return /^broker notes/i.test(String(name || '').trim())
}

/**
 * PANEL FOUR, OR NOTHING AT ALL.
 *
 * A deal with everything in gets the three panels it has always had. No
 * "nothing outstanding", no empty box - the absence IS the message, and a panel
 * that appears every time saying there is nothing to do is a panel people stop
 * reading before the one time there is.
 */
// ONE ESCAPER IN THIS FILE, NOT TWO. safeText() is declared below and hoists.
function chasePanel(
  out: Array<{ name: string; asked: string; late: boolean }> | undefined,
  dealId: string | undefined,
): string {
  const items = (out || []).filter(i => String(i?.name || '').trim())
  if (!items.length) return ''
  const n = items.length
  const rows = items.map(i => `<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:6px;padding:8px 11px">
      <p style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;margin:0"><span style="color:#141C24;">${safeText(i.name)}</span></p>
      ${i.asked ? `<p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;margin:3px 0 0"><span style="color:${i.late ? '#C0392B' : '#6B4FA8'};">${safeText(i.asked)}</span></p>` : ''}
    </td></tr><tr><td style="padding:4px 0 0"></td></tr>`).join('')
  const open = dealId
    ? `<tr><td style="padding:4px 0 0">
        <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
          <td bgcolor="#C9B6F0" style="background:#C9B6F0;border-radius:8px;padding:10px 18px">
            <a href="${siteUrl()}/deals/${safeText(dealId)}" style="color:#2E1C56;font-family:Arial,sans-serif;font-size:13.5px;font-weight:700;text-decoration:none">Open the documents list &rarr;</a>
          </td></tr></table>
      </td></tr>`
    : ''
  return `<tr><td style="padding:8px 0 0"></td></tr>
    <tr><td bgcolor="#F2E9FB" style="background:#F2E9FB;border-radius:8px;padding:13px 16px">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#5B3A9E;">4 &nbsp;Keep chasing ${n} document${n === 1 ? '' : 's'} from the client</span></td></tr>
        <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:0 0 9px"><span style="color:#5B3A9E;">Raised on SalesTrekker and still not in. Tick each one off in the portal as it arrives &mdash; whatever is left unticked is what the client keeps being asked for.</span></td></tr>
        ${rows}
        ${open}
      </table>
    </td></tr>`
}

export async function notifyCrisMoveCard(dealName: string, brokerName: string, action: string, closed = false, attachments?: { filename: string; content: string }[], recipientEmail?: string | null, answers?: { subject?: string; lines?: string[]; urgent?: boolean; dealId?: string; boxCount?: number; recipientName?: string | null; attachmentNames?: string[];
  /** False on the compliance pack: one named person, nobody copied. */
  copyTheOffice?: boolean;
  /**
   * WHAT THE CLIENT STILL OWES US, for the team that will chase it.
   *
   * 28 Oct 2026. Empty on a deal where everything is in, and then this email is
   * the three panels it has always been. See lib/documents-block-for.ts.
   */
  outstanding?: Array<{ name: string; asked: string; late: boolean }> }) {
  const bg = closed ? '#E6F5EC' : '#F2E9FB'
  const color = closed ? '#1D9E75' : '#7C3AED'
  const html = `${greeting(answers?.recipientName)}
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Deal</span></td><td style="text-align:right;font-size:13px;font-weight:600;padding:3px 0">${dealName}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Broker</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${brokerName || ''}</td></tr>
    </table>
    ${answers?.dealId ? `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px">
      <tr><td style="font-family:Arial,sans-serif;font-size:15px;font-weight:700;padding:0 0 12px"><span style="color:#141C24;">What to do</span></td></tr>

      ${(attachments || []).length === 0 ? `
      <!-- NOTHING CAME OUT, AND IT SAYS SO - 2 Dec 2026.
           This printed "Save the 0 attached PDFs to OneDrive" on a live email.
           Fabio: "this one no attachment was sent." The counter turned 1 into
           "attached PDF", 2 into "two", 3 into "three" and anything else into
           the bare number - nobody wrote the nought case because nought was not
           supposed to be possible.
           The step is not quietly dropped: these PDFs are the compliance record
           of what went to credit today, so their absence is the news. -->
      <tr><td bgcolor="#FBEEEB" style="background:#FBEEEB;border-radius:8px;padding:13px 16px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#9B3326;">1 &nbsp;The PDFs did not generate &mdash; nothing is attached</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:0 0 6px"><span style="color:#6B4440;">There is nothing to file. They are the compliance record of what went to credit today, so this deal still needs them.</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#6B4440;"><b>Tell Fabio, and carry on with step 2.</b> The boxes below are unaffected &mdash; they come off the portal, not the PDFs.</span></td></tr>
        </table>
      </td></tr>` : `
      <tr><td bgcolor="#FDF6E7" style="background:#FDF6E7;border-radius:8px;padding:13px 16px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#8A6218;">1 &nbsp;Save the ${attachmentCount(attachments)} to OneDrive</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:0 0 8px"><span style="color:#8A6218;">Into this client&rsquo;s folder. They are the compliance record of what went to credit today.</span></td></tr>
          ${(answers?.attachmentNames || []).map(nm => `<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:6px;padding:7px 10px;font-family:Arial,sans-serif;font-size:12.5px"><span style="color:#141C24;">${nm}</span></td></tr><tr><td style="padding:4px 0 0"></td></tr>`).join('')}
          ${(answers?.attachmentNames || []).some(isBrokerNotes) ? `<tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:6px 0 0"><span style="color:#8A6218;"><b>Broker Notes also goes in the lodgement folder.</b> It is what gets pasted into the lender&rsquo;s portal, so it needs to sit with the lodgement, not only in the client folder.</span></td></tr>` : ''}
        </table>
      </td></tr>`}
      <tr><td style="padding:8px 0 0"></td></tr>

      <tr><td bgcolor="#EAF6FD" style="background:#EAF6FD;border-radius:8px;padding:13px 16px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#0B5E8A;">2 &nbsp;Copy ${answers?.boxCount ? `the ${answers.boxCount} boxes` : 'the boxes'} into SalesTrekker &mdash; from the portal, not the PDF</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:0 0 5px"><span style="color:#0B5E8A;">Every box on that page is a field in SalesTrekker with the same name. Press <b>Copy box</b>, paste into the field of that name. Single values &mdash; a date of birth, an ABN, a balance &mdash; copy on click.</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;padding:0 0 11px"><span style="color:#0B5E8A;">Each box turns green once copied and stays green, so you can stop and come back. Do not summarise and do not reword &mdash; the wording is the compliance record.</span></td></tr>
          <tr><td style="padding:0">
            <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
              <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
                <a href="${siteUrl()}/deals/${answers.dealId}/handover" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the handover to copy &rarr;</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:8px 0 0"></td></tr>

      <tr><td bgcolor="#E6F5EC" style="background:#E6F5EC;border-radius:8px;padding:13px 16px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#166F52;">3 &nbsp;${action}</span></td></tr>
          <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#166F52;">Once the boxes are in.</span></td></tr>
        </table>
      </td></tr>
      ${chasePanel(answers?.outstanding, answers?.dealId)}
    </table>` : `
    <p style="color:#666;font-size:13px;margin:0 0 6px"><span style="color:#666;">Action needed in SalesTrekker:</span></p>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr><td bgcolor="${bg}" style="background:${bg};border-radius:8px;padding:8px 12px;font-family:Arial,sans-serif;font-size:14px;font-weight:600;color:${color}">${action}</td></tr></table>`}
    ${answers?.lines?.length ? `<table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:16px 0 0" width="100%" cellpadding="0" cellspacing="0" border="0">
      ${answers.lines.map(l => {
        const at = l.indexOf(':')
        const k = at > 0 ? l.slice(0, at) : ''
        const v = at > 0 ? l.slice(at + 1).trim() : l
        return `<tr><td style="color:#666;font-size:13px;padding:3px 0;vertical-align:top;width:38%"><span style="color:#666;">${k}</span></td><td style="font-size:13px;padding:3px 0">${v}</td></tr>`
      }).join('')}
    </table>` : ''}`

  // The subject carries the urgency, because that is the only part of an email a
  // busy person reads before deciding when to open it.
  const subject = answers?.subject || `SalesTrekker update needed — ${dealName}`
  // The compliance pack goes to one named person and nobody else - see
  // answers.copyTheOffice, set by the push in app/api/notify-salestrekker.
  await sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au', subject, html, attachments,
    undefined, undefined, answers?.copyTheOffice !== false)
}

// --- requesting documents ---------------------------------------------------
//
// The list is built on the deal (lib/document-rules.ts) and this is how it
// leaves the building. It goes to the person who does the requesting, not to
// the client - they raise it on SalesTrekker's client portal, which is where
// the client already logs in. Fabio, 3 Sep 2026: "it goes to an email to Chris
// and say, hey, Chris. Request this using the client portal on sales trekker."
//
// The documents are LISTED, not summarised. The whole point is that the person
// reading this does not have to work out what to ask for.

export async function notifyDocumentRequest(params: {
  dealId: string; dealName: string; clientName: string; brokerName: string
  requestedBy?: string | null
  documents: { label: string; detail?: string; who: string }[]
  alreadyAsked: number
  recipientEmail?: string | null; recipientName?: string | null
  idempotencyKey?: string
}): Promise<SendResult> {
  const { dealId, dealName, clientName, brokerName, requestedBy, documents,
          alreadyAsked, recipientEmail, recipientName, idempotencyKey } = params

  // Grouped under the person or thing each belongs to, because that is how they
  // get asked for and how they come back.
  const byWho = new Map<string, { label: string; detail?: string }[]>()
  for (const d of documents) {
    const list = byWho.get(d.who) || []
    list.push({ label: d.label, detail: d.detail })
    byWho.set(d.who, list)
  }

  const groups = [...byWho.entries()].map(([who, docs]) => `
    <tr><td style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:14px 0 4px">
      <span style="color:#A29889;">${who}</span></td></tr>
    ${docs.map(d => `<tr><td style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;padding:3px 0">
      <span style="color:#221F1B;">&bull; ${d.label}</span>${d.detail
        ? `<span style="color:#7A7266;"> &mdash; ${d.detail}</span>` : ''}</td></tr>`).join('')}`).join('')

  const html = `${greeting(recipientName)}
    <p>Please request the documents below from this client, using the client portal on SalesTrekker.</p>
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 18px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Deal</span></td><td style="text-align:right;font-size:13px;font-weight:600;padding:3px 0">${dealName}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Client</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${clientName || ''}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Broker</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${brokerName || ''}</td></tr>
      ${requestedBy ? `<tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Asked by</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${requestedBy}</td></tr>` : ''}
    </table>
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px">
      <tr><td style="font-family:Arial,sans-serif;font-size:15px;font-weight:700;padding:0 0 2px"><span style="color:#221F1B;">${documents.length} ${documents.length === 1 ? 'document' : 'documents'}</span></td></tr>
      ${groups}
    </table>
    ${alreadyAsked > 0 ? `<table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:11px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#666;">${alreadyAsked} other ${alreadyAsked === 1 ? 'document was' : 'documents were'} already asked for on this deal and ${alreadyAsked === 1 ? 'is' : 'are'} not repeated here.</span></td></tr>
    </table>` : ''}
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/deals/${dealId}" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the deal &rarr;</a>
      </td>
    </tr></table>`

  return sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au',
    `Please request ${documents.length} ${documents.length === 1 ? 'document' : 'documents'} — ${dealName}`,
    html, undefined, undefined, idempotencyKey)
}

// --- documents received -----------------------------------------------------
//
// Two emails, one press, a gap between them. The filing person hears now; the
// assessor hears once the documents have had time to be renamed and filed. See
// lib/docs-received.ts for the timing and app/api/docs-received for the sending.

/**
 * READY FOR REVIEW - the step before the compliance pack goes out.
 *
 * 1 Dec 2026. Fabio: "when we're generating these documents, they're going to
 * the overseas staff blank. So when they input the data into SalesTrekker, they
 * need to manually keep chasing things."
 *
 * So the pack stops being the first thing they see. This is: open the deal,
 * close the gaps, THEN press Push to SalesTrekker yourself. Nothing is
 * generated here and compliance is not marked complete - that is still the
 * other button, and it is still pressed once.
 *
 * IT NAMES THE GAPS RATHER THAN ASKING FOR A REVIEW. The portal already works
 * out what is blank - stillToConfirm() in lib/fact-find.ts, which has been
 * printed on the summary PDF and the handover for weeks and read by nobody at
 * the moment it would have saved an email. "Six boxes are empty, here they are"
 * is a different instruction from "please review this".
 *
 * NOTHING MISSING STILL SENDS. A button that refuses on a clean fact find is a
 * button somebody presses twice wondering why nothing happened - and "this one
 * is ready" is worth saying out loud.
 *
 * THE LINK OPENS THE FACT FIND, not the deal's current stage, because that is
 * the tab they are being asked to work on. See DealPageClient, which until
 * today dropped the tab out of every link the portal sent.
 */
export async function notifyReadyForReview(params: {
  dealId: string; dealName: string
  clientName?: string | null; brokerName?: string | null; lenderName?: string | null
  gaps: string[]
  recipientEmail?: string | null; recipientName?: string | null
  idempotencyKey?: string
}): Promise<SendResult> {
  const { dealId, dealName, clientName, brokerName, lenderName,
          gaps, recipientEmail, recipientName, idempotencyKey } = params
  const n = gaps.length
  const gapBlock = n === 0
    ? `<table bgcolor="#EAFAF4" style="background:#EAFAF4;border-radius:8px;padding:12px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
         <tr><td style="font-family:Arial,sans-serif;font-size:13.5px;font-weight:700;padding:0 0 3px"><span style="color:#0F5E42;">Nothing is missing on the Fact Find.</span></td></tr>
         <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#0F5E42;">Worth a look over all the same, then push it through.</span></td></tr>
       </table>`
    : `<table bgcolor="#FBEEEB" style="background:#FBEEEB;border-radius:8px;padding:12px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
         <tr><td style="font-family:Arial,sans-serif;font-size:13.5px;font-weight:700;padding:0 0 6px"><span style="color:#9B3326;">${n} ${n === 1 ? 'thing is' : 'things are'} blank on the Fact Find</span></td></tr>
         ${gaps.map(g => `<tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6;padding:1px 0"><span style="color:#6B4440;">&bull;&nbsp; ${safeText(g)}</span></td></tr>`).join('')}
       </table>`

  const html = `${greeting(recipientName)}
    <p>This deal is ready for you to review before it goes into SalesTrekker.</p>
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Deal</span></td><td style="text-align:right;font-size:13px;font-weight:600;padding:3px 0">${dealName}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Client</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${clientName || ''}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Broker</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${brokerName || ''}</td></tr>
      ${lenderName ? `<tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Lender</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${safeText(lenderName)}</td></tr>` : ''}
    </table>
    ${gapBlock}
    <p>Open the deal, fill these in, then press <strong>Push to SalesTrekker</strong> on the
      Compliance tab. That is what generates the Fact Find, the handover notes and the page to
      copy from &mdash; so doing it after means they come out complete.</p>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/deals/${dealId}?stage=FactFind" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the Fact Find &rarr;</a>
      </td>
    </tr></table>`

  return sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au',
    `Ready for review — ${dealName}`, html, undefined, undefined, idempotencyKey)
}

/**
 * THE DEALS STILL WAITING ON A LOAN ID - one email a day, to the team.
 *
 * 2 Dec 2026. Settlements can already mark a deal settled and come back for the
 * Loan IDs later - "I don't have them yet" has always done that. What has never
 * existed is anything that tells them to come back, so a finished deal sat on a
 * screen nobody reopens until the RCTI arrived without a match.
 *
 * TO settlements@, NOT TO A PERSON. Fabio, 2 Dec 2026: "all reminders go to
 * settlements@simplifyfinance.com.au don't say Belle say team." A name in the
 * greeting is a name that has to be maintained, and goes stale on the day
 * somebody is away - which is exactly the day the reminder matters.
 *
 * ONE EMAIL, NOT ONE PER DEAL. Four settlements a week would otherwise be
 * twenty emails, and twenty emails is a filter.
 *
 * NOTHING WAITING, NO EMAIL. The caller decides that - a daily email that is
 * usually empty is a daily email nobody opens.
 */
export async function notifyLoanIdsWaiting(params: {
  subject: string
  deals: { dealId: string; dealName: string; line: string; urgent: boolean }[]
  // REVIEW FOR GOOD RIDES ALONG. 3 Dec 2026 - settlements already get one email
  // a morning; a second daily email is a second thing to ignore. Each group
  // names its deals, never a count, because a count is a thing somebody then
  // has to go and investigate.
  reviewGroups?: { heading: string; deals: { dealId: string; dealName: string; line: string }[] }[]
}): Promise<SendResult> {
  const { subject, deals, reviewGroups } = params

  const rows = deals.map(d => {
    const edge = d.urgent ? '#F0D2CC' : '#EFEBE3'
    const bg = d.urgent ? '#FBEEEB' : '#ffffff'
    const detail = d.urgent ? '#9B3326' : '#77736C'
    const weight = d.urgent ? '600' : '400'
    return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px">
      <tr><td bgcolor="${bg}" style="background:${bg};border:1px solid ${edge};border-radius:9px;padding:10px 13px">
        <p style="font-family:Arial,sans-serif;font-size:13px;font-weight:600;margin:0"><span style="color:#1a1a1a;">${safeText(d.dealName)}</span></p>
        <p style="font-family:Arial,sans-serif;font-size:12px;margin:3px 0 0;font-weight:${weight}"><span style="color:${detail};">${safeText(d.line)}</span></p>
        <p style="font-family:Arial,sans-serif;font-size:12px;margin:6px 0 0"><a href="${siteUrl()}/deals/${d.dealId}" style="color:#107EA8;font-weight:700;text-decoration:none">Open the deal &rarr;</a></p>
      </td></tr></table>`
  }).join('')

  const reviewHtml = (reviewGroups || []).filter(g => g.deals.length).map(g => `
    <p style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;margin:18px 0 7px"><span style="color:#1a1a1a;">${safeText(g.heading)}</span></p>
    ${g.deals.map(d => `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px">
      <tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #EFEBE3;border-radius:9px;padding:10px 13px">
        <p style="font-family:Arial,sans-serif;font-size:13px;font-weight:600;margin:0"><span style="color:#1a1a1a;">${safeText(d.dealName)}</span></p>
        <p style="font-family:Arial,sans-serif;font-size:12px;margin:3px 0 0"><span style="color:#77736C;">${safeText(d.line)}</span></p>
        <p style="font-family:Arial,sans-serif;font-size:12px;margin:6px 0 0"><a href="${siteUrl()}/deals/${d.dealId}" style="color:#107EA8;font-weight:700;text-decoration:none">Open the deal &rarr;</a></p>
      </td></tr></table>`).join('')}`).join('')

  const loanIdHtml = deals.length ? `
    <p style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;margin:0 0 9px"><span style="color:#1a1a1a;">These have settled and are still waiting on a Loan ID from the bank.</span></p>
    ${rows}
    <p style="font-family:Arial,sans-serif;font-size:12.5px;line-height:1.55;margin:10px 0 0"><span style="color:#666;">The boxes are on the deal card and on the Settlements screen &mdash; type the ID in and press Save.</span></p>` : ''

  const html = `<p>Morning team,</p>
    ${loanIdHtml}
    ${reviewHtml}
    ${reviewHtml ? '<p style="font-family:Arial,sans-serif;font-size:12.5px;line-height:1.55;margin:14px 0 0"><span style="color:#666;">Ring them, then press the button on the deal. If one of these is a client we would rather not ask, leave it &mdash; it drops off by itself.</span></p>' : ''}
    <table cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/settlements" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the Settlements board &rarr;</a>
      </td>
    </tr></table>`

  // NOT COPIED TO info@. This is a working list for one team, every morning -
  // the office does not need it, and copying it would be the kind of daily
  // noise Fabio took off the compliance pack on 28 Oct.
  return sendResendEmail(SETTLEMENTS_INBOX, subject, html,
    undefined, undefined, undefined, false)
}

export async function notifyDocsToFile(params: {
  dealId: string; dealName: string; clientName: string; brokerName: string
  recipientEmail?: string | null; recipientName?: string | null
  idempotencyKey?: string
}): Promise<SendResult> {
  const { dealId, dealName, clientName, brokerName, recipientEmail, recipientName, idempotencyKey } = params
  const html = `${greeting(recipientName)}
    <p>The supporting documents for this client have come in.</p>
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 18px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Deal</span></td><td style="text-align:right;font-size:13px;font-weight:600;padding:3px 0">${dealName}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Client</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${clientName || ''}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Broker</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${brokerName || ''}</td></tr>
    </table>
    <table bgcolor="#FDF6E7" style="background:#FDF6E7;border-radius:8px;padding:13px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#8A6218;">Please rename them and file them in this client&rsquo;s OneDrive folder.</span></td></tr>
      <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#8A6218;">The credit assessor is told the documents are ready shortly, so this is the step that has to happen first.</span></td></tr>
    </table>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/deals/${dealId}" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the deal &rarr;</a>
      </td>
    </tr></table>`
  return sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au',
    `Documents received — please file — ${dealName}`, html, undefined, undefined, idempotencyKey)
}

export async function notifyDocsReadyForAssessor(params: {
  dealId: string; dealName: string; clientName: string; brokerName: string
  filedBy?: string | null
  recipientEmail?: string | null; recipientName?: string | null
  // When Resend should send it. Absent means now.
  scheduledAt?: string
  idempotencyKey?: string
}): Promise<SendResult> {
  const { dealId, dealName, clientName, brokerName, filedBy, recipientEmail, recipientName, scheduledAt, idempotencyKey } = params
  const html = `${greeting(recipientName)}
    <p>The supporting documents for this client are in and have been filed.</p>
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 18px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Deal</span></td><td style="text-align:right;font-size:13px;font-weight:600;padding:3px 0">${dealName}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Client</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${clientName || ''}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Broker</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${brokerName || ''}</td></tr>
      ${filedBy ? `<tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Marked received by</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${filedBy}</td></tr>` : ''}
    </table>
    <table bgcolor="#EFF9F2" style="background:#EFF9F2;border-radius:8px;padding:13px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#15803D;">You can complete the lending options.</span></td></tr>
      <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#15803D;">If anything is missing or unreadable, say so on the deal rather than going back to the client directly.</span></td></tr>
    </table>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/deals/${dealId}?stage=LO" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the lending options &rarr;</a>
      </td>
    </tr></table>`
  return sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au',
    `Documents ready — lending options can be completed — ${dealName}`, html, undefined, scheduledAt, idempotencyKey)
}

// --- a deal pulled back a column --------------------------------------------
//
// If an assessor is allocated, they are working the file. Moving it back without
// telling them leaves somebody doing work that has just been taken off them, or
// waiting for a deal that is no longer coming. Fabio, 3 Sep 2026: "if a BC was
// assigned send an email to credit assessor... check with broker if this deal
// needs working on".
export async function notifyDealMovedBack(params: {
  dealId: string; dealName: string; clientName: string; brokerName: string
  fromLabel: string; toLabel: string; movedBy?: string | null
  recipientEmail?: string | null; recipientName?: string | null
}): Promise<SendResult> {
  const { dealId, dealName, clientName, brokerName, fromLabel, toLabel, movedBy, recipientEmail, recipientName } = params
  const html = `${greeting(recipientName)}
    <p>A deal you are allocated to has been moved back a stage on the board.</p>
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 18px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Deal</span></td><td style="text-align:right;font-size:13px;font-weight:600;padding:3px 0">${dealName}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Client</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${clientName || ''}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Broker</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${brokerName || ''}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Moved</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${fromLabel} &rarr; ${toLabel}${movedBy ? ' by ' + movedBy : ''}</td></tr>
    </table>
    <table bgcolor="#FDF6E7" style="background:#FDF6E7;border-radius:8px;padding:13px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 4px"><span style="color:#8A6218;">Check with the broker whether this still needs working on.</span></td></tr>
      <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55"><span style="color:#8A6218;">Nothing on the deal has been deleted &mdash; the fact find, the BC workings and the file notes are all as they were. Only where it sits on the board has changed.</span></td></tr>
    </table>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/deals/${dealId}" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the deal &rarr;</a>
      </td>
    </tr></table>`
  return sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au',
    `Moved back to ${toLabel} — ${dealName}`, html)
}

// TELLING CREDIT A DEAL HAS COME BACK, AND WHY.
//
// 27 Oct 2026. notifyDealMovedBack() above is the old one, and the box in the
// middle of it says: "Check with the broker whether this still needs working
// on." That sentence is the portal admitting it does not know, and it costs
// somebody a phone call every time it goes out.
//
// This one has the answer in it. The reason, and the broker's own words, above
// the fold - because the whole value of the thing is that she reads it before
// she opens anything.
//
// AND IT SAYS NOTHING WAS DELETED, out loud, because that is the first thing a
// person wonders when work they finished comes back.
//
// THE NOTE IS THE FIRST FREE TEXT A PERSON TYPES THAT ENDS UP IN AN EMAIL WE
// SEND. Everything else in these templates is a deal name or a date the portal
// wrote itself. A broker typing < or & into the box must not be able to break
// the mail or carry anything into it, so it is escaped on the way in.
function safeText(v: any): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function notifySentBack(params: {
  dealId: string; dealName: string; clientName: string
  stageLabel: string; reason: string; note: string; byName: string
  /** How many times it had been sent back BEFORE this one. 0 the first time. */
  timesBefore: number
  recipientEmail?: string | null; recipientName?: string | null
}): Promise<SendResult> {
  const {
    dealId, dealName, clientName, stageLabel, reason, note, byName,
    timesBefore, recipientEmail, recipientName,
  } = params
  const again = timesBefore > 0
    ? `<tr><td colspan="2" style="font-family:Arial,sans-serif;font-size:12px;padding:8px 0 0"><span style="color:#8A2020;">This ${safeText(stageLabel)} has now been sent back ${timesBefore + 1} times.</span></td></tr>`
    : ''
  const html = `${greeting(recipientName)}
    <p>${safeText(byName)} has sent the ${safeText(stageLabel)} back to you for a rework.</p>
    <table bgcolor="#FDEDED" style="background:#FDEDED;border-radius:8px;padding:13px 16px;margin:0 0 16px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;padding:0 0 6px"><span style="color:#8A2020;">${safeText(reason)}</span></td></tr>
      <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6"><span style="color:#8A2020;">&ldquo;${safeText(note)}&rdquo;</span></td></tr>
      ${again}
    </table>
    <table bgcolor="#f5f5f3" style="background:#f5f5f3;border-radius:8px;padding:12px 16px;margin:0 0 18px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Deal</span></td><td style="text-align:right;font-size:13px;font-weight:600;padding:3px 0">${safeText(dealName)}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Client</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${safeText(clientName || '')}</td></tr>
      <tr><td style="color:#666;font-size:13px;padding:3px 0"><span style="color:#666;">Stage</span></td><td style="text-align:right;font-size:13px;padding:3px 0">${safeText(stageLabel)}</td></tr>
    </table>
    <table bgcolor="#ffffff" style="background:#ffffff;margin:0 0 18px" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6"><span style="color:#666;">Nothing has been deleted. The ${safeText(stageLabel)} you wrote is still on the deal, and it still counts as work you finished on the day you finished it. It is at the top of your day.</span></td></tr>
    </table>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/deals/${dealId}" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the deal &rarr;</a>
      </td>
    </tr></table>`
  return sendResendEmail(recipientEmail || 'info@simplifyfinance.com.au',
    `Rework — ${stageLabel} sent back on ${dealName}`, html)
}

/**
 * THE MONTHLY DONATION RUN.
 *
 * 3 Dec 2026. Fabio: "I reckon it's an email to me, Fabio at Simplify Finance,
 * where I go and organize the donations, like, let's say, once a month ... so
 * we get all the donations tallied into that portal section, and then at the
 * end of the month, always an email out to me saying, hey, these are the
 * donations that came in the names."
 *
 * THE NAMES ARE IN IT because the page told the client it is going in their
 * name. If the foundation ever asks whose gift it was, the list already exists.
 *
 * NOTHING OWED, NO EMAIL. The caller decides that. A monthly email that is
 * sometimes empty is a monthly email nobody opens - the same rule as the loan
 * id chase.
 */
export async function notifyDonationRun(params: {
  to: string
  subject: string
  total: string
  groups: { heading: string; names: string[] }[]
  overdue?: string
}): Promise<SendResult> {
  const { to, subject, total, groups, overdue } = params

  const groupHtml = groups.filter(g => g.names.length).map(g => `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 13px">
      <tr><td bgcolor="#ffffff" style="background:#ffffff;border-left:2px solid #E8E2D8;padding:0 0 0 13px">
        <p style="font-family:Arial,sans-serif;font-size:12.5px;font-weight:700;margin:0 0 3px"><span style="color:#1a1a1a;">${safeText(g.heading)}</span></p>
        <p style="font-family:Arial,sans-serif;font-size:12.6px;line-height:1.6;margin:0"><span style="color:#6F6A62;">${g.names.map(safeText).join(', ')}</span></p>
      </td></tr></table>`).join('')

  const html = `<p>Morning Fabio,</p>
    ${overdue ? `<p style="font-family:Arial,sans-serif;font-size:13px;line-height:1.55;margin:0 0 12px"><span style="color:#1a1a1a;">${safeText(overdue)}</span></p>` : ''}
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 15px">
      <tr><td bgcolor="#F6EFE4" style="background:#F6EFE4;border-radius:9px;padding:12px 14px">
        <p style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;margin:0"><span style="color:#17140F;">${safeText(total)}</span></p>
      </td></tr></table>
    ${groupHtml}
    <p style="font-family:Arial,sans-serif;font-size:12.6px;line-height:1.6;margin:0 0 15px"><span style="color:#666;">One transfer covers the lot. Put the split in the reference so they know where it is meant to go, then mark the month as donated in the portal &mdash; until you do, next month&rsquo;s email will say both are owed.</span></p>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/reviews" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open the donation run &rarr;</a>
      </td>
    </tr></table>`

  return sendResendEmail(to, subject, html, undefined, undefined, undefined, false)
}

/**
 * NOBODY HAS SET A DAY, AT HALF PAST TEN.
 *
 * 3 Dec 2026. Fabio: "an email is sent to them and Catherine and Alan if they
 * haven't allocated their day in the morning."
 *
 * Her own name is on it and so is she - this is a nudge to a person, copied to
 * the two who need to know, not a report about her behind her back.
 */
export async function notifyNoDaySet(params: {
  to: string[]
  subject: string
  name: string
  lines: string[]
}): Promise<SendResult> {
  const { to, subject, name, lines } = params
  if (to.length === 0) return { ok: true } as SendResult

  const html = `<p>Morning,</p>
    <p style="font-family:Arial,sans-serif;font-size:13.4px;line-height:1.6;margin:0 0 12px"><span style="color:#1a1a1a;">It is half past ten and ${safeText(name)} has nothing set for today.</span></p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 15px">
      <tr><td bgcolor="#F7F4EF" style="background:#F7F4EF;border-radius:9px;padding:12px 14px">
        ${lines.map(l => `<p style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6;margin:0 0 4px"><span style="color:#17140F;">${safeText(l)}</span></p>`).join('')}
      </td></tr></table>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/dashboard" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open Today &rarr;</a>
      </td></tr></table>`

  return sendResendEmail(to.join(', '), subject, html, undefined, undefined, undefined, false)
}

/**
 * HOW THE DAY WENT, AT FOUR.
 *
 * One email, after the answers are in. Not one per person and not one per deal:
 * four lines and Catherine and Alan know where the day landed. Anybody who did
 * not answer is named too - silence is the thing worth knowing and the thing
 * that is invisible today.
 */
/**
 * FRIDAY: GO AND WRITE TO OUR REFERRAL PARTNERS.
 *
 * 4 Dec 2026. Nothing in this email reaches a partner. It is the nudge, with
 * who is overdue on it, and a button to the page where the notes are written.
 * See lib/the-friday-reminder.ts and components/PartnerNote.tsx.
 */
export async function notifyFridayPartners(params: {
  to: string[]
  subject: string
  opening: string
  rows: Array<{ name: string; lodged: number; settled: number; lastWords: string; late: boolean }>
}): Promise<SendResult> {
  const { to, subject, opening, rows } = params
  if (to.length === 0 || rows.length === 0) return { ok: true } as SendResult

  const line = (r: typeof rows[number]) => {
    const edge = r.late ? '#C0392B' : '#E8E2D8'
    const wash = r.late ? '#FDEDEA' : '#F4EDE2'
    const ink = r.late ? '#C0392B' : '#6F6A62'
    const did = [r.lodged ? `${r.lodged} lodged` : '', r.settled ? `${r.settled} settled` : '']
      .filter(Boolean).join(' &middot; ')
    return `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 9px">
      <tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #E8E2D8;border-radius:9px;padding:12px 14px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td>
            <p style="font-family:Arial,sans-serif;font-size:14.5px;font-weight:700;margin:0 0 2px"><span style="color:#17140F;">${safeText(r.name)}</span></p>
            <p style="font-family:Arial,sans-serif;font-size:12.8px;margin:0"><span style="color:#6F6A62;">${did || 'nothing this week'}</span></p>
          </td>
          <td align="right" valign="top">
            <table cellpadding="0" cellspacing="0" border="0" align="right"><tr>
              <td bgcolor="${wash}" style="background:${wash};border:1px solid ${edge};border-radius:20px;padding:3px 10px">
                <span style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:${ink};">${safeText(r.lastWords)}</span>
              </td></tr></table>
          </td>
        </tr></table>
      </td></tr></table>`
  }

  const html = `<p style="font-family:Arial,sans-serif;font-size:14.5px;margin:0 0 6px"><span style="color:#17140F;">Morning,</span></p>
    <p style="font-family:Arial,sans-serif;font-size:14.5px;line-height:1.6;margin:0 0 14px"><span style="color:#4D4841;">${safeText(opening)} Here is who is waiting to hear from you.</span></p>
    ${rows.map(line).join('')}
    <p style="font-family:Arial,sans-serif;font-size:12.5px;line-height:1.6;margin:4px 0 14px"><span style="color:#A79F93;">Red means nobody has written to that partner in over a month. Open Lodged and settled, scroll to A note to a referral partner, pick them, edit the draft, send it from your own mailbox, then press Mark as sent.</span></p>
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/lodgements" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open Lodged and settled &rarr;</a>
      </td></tr></table>
    <p style="font-family:Arial,sans-serif;font-size:12.5px;line-height:1.6;margin:14px 0 0"><span style="color:#A79F93;">Nothing sends by itself. No referral partner ever hears from the portal.</span></p>`

  return sendResendEmail(to.join(', '), subject, html, undefined, undefined, undefined, false)
}

export async function notifyEndOfCreditDay(params: {
  to: string[]
  subject: string
  people: { name: string; line: string }[]
  dragging?: string
}): Promise<SendResult> {
  const { to, subject, people, dragging } = params
  if (to.length === 0) return { ok: true } as SendResult

  const rows = people.map(p => `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 11px">
      <tr><td bgcolor="#ffffff" style="background:#ffffff;border-left:2px solid #E8E2D8;padding:0 0 0 13px">
        <p style="font-family:Arial,sans-serif;font-size:12.6px;font-weight:700;margin:0 0 3px"><span style="color:#1a1a1a;">${safeText(p.name)}</span></p>
        <p style="font-family:Arial,sans-serif;font-size:12.6px;line-height:1.6;margin:0"><span style="color:#6F6A62;">${safeText(p.line)}</span></p>
      </td></tr></table>`).join('')

  const html = `<p>Afternoon,</p>
    ${rows}
    ${dragging ? `<p style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6;margin:4px 0 14px"><span style="color:#1a1a1a;">${safeText(dragging)}</span></p>` : ''}
    <table cellpadding="0" cellspacing="0" border="0" style="margin:0"><tr>
      <td bgcolor="#2DBEFF" style="background:#2DBEFF;border-radius:8px;padding:11px 20px">
        <a href="${siteUrl()}/dashboard" style="color:#08252F;font-family:Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none">Open Today &rarr;</a>
      </td></tr></table>`

  return sendResendEmail(to.join(', '), subject, html, undefined, undefined, undefined, false)
}
