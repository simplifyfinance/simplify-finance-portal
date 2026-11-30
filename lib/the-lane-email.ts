// THE TWO EMAILS A FULL LANE SENDS.
//
// Nobody writes these and nobody presses anything to send one. A document is
// marked in, a lane fills, and the email goes - which is the whole point. See
// which-lane.ts for when, and the-lanes-on-a-deal.ts for how it is worked out
// from a real deal.
//
// THEY GO TO STAFF, NOT TO A CLIENT, and that changes what belongs in them.
// A client email says what to do next. These say what is now true, because the
// person reading one is deciding whether to pick this deal up off the pile
// this afternoon. So: what is in, what is still out, by name, and nothing else.
//
// WHY THE SECOND ONE SAYS THE CARD DID NOT MOVE. Lane 1 filling moves the card
// to With credit on its own. Lane 2 filling moves nothing, because getting to
// compliance also needs the client to have chosen a bank and no document says
// that. An email that did not mention it would read as though the board had
// already caught up, and somebody would stop looking.

import { emailShell, FONT } from './email-shell'
import { type Brand, DEFAULT_BRAND } from './brand'
import { LANES, type TheLanes } from './which-lane'

const INK = '#1a1a1a'
const BODY = '#3a3a38'
const MUTE = '#6f6f6a'
const RULE = '#E4E2DC'

const esc = (s: any): string =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const p = (text: string, size = 15): string =>
  `<p style="margin:0 0 12px;font-family:${FONT};font-size:${size}px;line-height:1.6;color:${BODY};"><span style="color:${BODY};">${text}</span></p>`

// TWO LISTS, NOT ONE, AND THE REASON IS WORTH KEEPING.
//
// The first version of this was one table: every lane, with "all in" against
// the full ones and "2 of 5" against the rest. Fabio read his own mockup, saw
// a count on one row and the word "in" on another, and took the count for the
// lane above it. He wrote the lanes. If he can read it wrong at a glance then
// a credit officer with forty emails open certainly can, and the cost of that
// misreading is somebody chasing a client for documents already on file.
//
// So the done ones and the outstanding ones are now under their own headings,
// and no count ever sits next to a lane that is finished.
//
// A lane with nothing on this deal appears in neither list. "0 of 0" reads
// like a fault and is not one.
function heading(text: string): string {
  return `<tr><td colspan="2" bgcolor="#ffffff" style="background-color:#ffffff;padding:14px 0 4px;font-family:${FONT};font-size:11px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:${MUTE};"><span style="color:${MUTE};">${esc(text)}</span></td></tr>`
}

function laneRow(label: string, right: string, bold: boolean): string {
  const ink = bold ? INK : MUTE
  return `<tr>
<td bgcolor="#ffffff" style="background-color:#ffffff;padding:7px 0;border-bottom:1px solid ${RULE};font-family:${FONT};font-size:14px;color:${BODY};"><span style="color:${BODY};">${esc(label)}</span></td>
<td bgcolor="#ffffff" align="right" style="background-color:#ffffff;padding:7px 0;border-bottom:1px solid ${RULE};font-family:${FONT};font-size:14px;font-weight:${bold ? 'bold' : 'normal'};color:${ink};"><span style="color:${ink};">${esc(right)}</span></td>
</tr>`
}

function standing(lanes: TheLanes): string {
  const live = LANES
    .map(l => ({ l, s: lanes.lanes.find(x => x.lane === l.key) }))
    .filter(x => x.s && x.s.total > 0)

  const done = live.filter(x => x.s!.complete)
  const out = live.filter(x => !x.s!.complete)

  const parts: string[] = []
  if (done.length) {
    parts.push(heading(done.length === 1 ? 'Complete' : 'Complete'))
    for (const x of done) parts.push(laneRow(x.l.label, 'all in', false))
  }
  if (out.length) {
    parts.push(heading('Still outstanding'))
    for (const x of out) {
      parts.push(laneRow(x.l.label, `${x.s!.total - x.s!.inHand} still to come`, true))
    }
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;">${parts.join('')}</table>`
}

const link = (href: string): string =>
  `<p style="margin:16px 0 0;font-family:${FONT};font-size:14px;line-height:1.6;color:${BODY};"><span style="color:${BODY};">Open the deal: <a href="${esc(href)}" style="color:#1C6FB8;">${esc(href)}</a></span></p>`

export type LaneEmail = { subject: string; html: string }

export function theLaneEmail(opts: {
  tell: 'credit_critical_in' | 'ready_for_compliance'
  clients: string
  lanes: TheLanes
  cardMoved: boolean
  dealUrl?: string
  brand?: Brand
}): LaneEmail {
  const who = esc(opts.clients || 'This deal')
  const brand = opts.brand || DEFAULT_BRAND
  const first = opts.tell === 'credit_critical_in'

  const subject = first
    ? `Documents in — ${opts.clients} — credit can start`
    : `Ready for compliance — ${opts.clients}`

  const opening = first
    ? p(`Every credit critical document for <strong>${who}</strong> is now in.`)
    : p(`Everything credit needs and everything Simplify compliance needs for <strong>${who}</strong> is now in. The file can go to compliance.`)

  const card = opts.cardMoved
    ? p('The deal card has moved itself from Awaiting docs to With credit.', 14)
    : first
      ? ''
      : p('The card has not moved. Compliance also needs the client to have chosen a bank, and no document can tell us that — so somebody still moves it.', 14)

  const inner = [
    opening,
    standing(opts.lanes),
    card,
    opts.dealUrl ? link(opts.dealUrl) : '',
  ].join('')

  const disclaimer = 'Sent by the portal the moment the last document in a lane was marked in. Nobody typed it, and nobody had to remember to send it.'

  return { subject, html: emailShell(inner, disclaimer, brand) }
}
