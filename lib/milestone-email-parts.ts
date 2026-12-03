// THE PIECES A MILESTONE EMAIL IS BUILT FROM.
//
// One copy, shared by the formal approval and the pre-approval, so the two
// cannot drift into looking like different companies wrote them.
//
// EVERYTHING HERE IS WORD-SAFE, and that is not a style preference. Outlook on
// Windows renders mail through Word, which:
//
//   * paints a background only from a bgcolor ATTRIBUTE on a <td> or <table> -
//     CSS background on a div, a link or a bare cell shows nothing, and rgba()
//     is not understood at all;
//   * keeps a text colour set on a RUN and throws away one set on a paragraph,
//     which is how Kylie's disclaimer arrived black on charcoal.
//
// So every coloured area is a table cell carrying both the attribute and the
// CSS, and every piece of live text is wrapped in a <span> that repeats its own
// colour. scripts/check-email-html.sh fails the ship if either slips.
//
// And no lists. <ul> and <ol> indent differently in every mail program and
// collapse in a few; a two-column table with the marker in the left cell is the
// one thing that looks the same everywhere.

import { FONT } from './email-shell'
import { splitWords, type LoanBlock, type SplitLine } from './every-split-in-the-email'

// Whole dollars, the way every other figure in these emails is written.
const money = (n: number): string => '$' + Math.round(n).toLocaleString('en-AU')

export const INK = '#1a1a1a'
export const BODY = '#3d3d3a'
export const MUTED = '#8a8a84'
export const GREEN = '#1a7a52'
export const RULE = '#EFEAE0'
export const SAND = '#FAF8F4'
export const AMBER_EDGE = '#E8C98A'

// THE PALE BLUE THE SETTLEMENTS SCREENS ALREADY USE. Same two tokens as the
// board, the deal panel and every mock: a wash, not an outline.
export const INFO_BG = '#EAF7FE'
export const INFO_EDGE = '#BFE4F7'

export const p = (t: string) =>
  `<p style="margin:0 0 14px;font-family:${FONT};font-size:15px;color:${BODY};line-height:1.62;"><span style="color:${BODY};">${t}</span></p>`

// The one line the whole email exists to deliver.
export const hero = (t: string) =>
  `<p style="margin:0 0 14px;font-family:${FONT};font-size:17px;font-weight:bold;color:${GREEN};line-height:1.4;"><span style="color:${GREEN};">${t}</span></p>`

// A section heading. A rule under it rather than a coloured band, because a band
// needs light text on dark and Word will not keep the light text.
export const heading = (t: string, bg: string = '#ffffff') =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 10px;"><tr>
<td bgcolor="${bg}" style="background-color:${bg};border-bottom:1px solid ${RULE};padding:0 0 7px;font-family:${FONT};font-size:11px;font-weight:bold;letter-spacing:.09em;text-transform:uppercase;color:${MUTED};"><span style="color:${MUTED};">${t}</span></td>
</tr></table>`

// THE MONEY. Label left, figure right, the total ruled off above and below and
// the loan amount the one thing in colour.
export function moneyTable(
  rows: { label: string; value: string; note?: boolean; total?: boolean }[],
): string {
  const cells = rows.map(r => {
    if (r.note) {
      return `<tr><td colspan="2" bgcolor="#ffffff" style="background-color:#ffffff;padding:2px 0 8px;font-family:${FONT};font-size:12.5px;color:${MUTED};line-height:1.5;"><span style="color:${MUTED};">${r.value}</span></td></tr>`
    }
    // RULED OFF BECAUSE THE CALLER SAID SO, or because the label is the one the
    // purchase emails have always used.
    //
    // The label match came first and was the only way to get a ruled-off row,
    // so the settlement numbers email had to call a refinance SURPLUS "Total
    // cost to you" to make the line appear. A surplus is not a cost, and a
    // client reading "total cost: surplus of $46,440" is a phone call. The flag
    // is the honest way to ask for the styling; the old match stays so nothing
    // that already works has to change.
    const total = r.total === true || r.label.startsWith('Total cost')
    const loan = r.label === 'Loan amount'
    const colour = loan ? GREEN : INK
    const weight = total || loan ? 'bold' : 'normal'
    const size = loan ? '16px' : '15px'
    const edge = total
      ? `border-top:1px solid #E2DDD3;border-bottom:1px solid #E2DDD3;padding:9px 0;`
      : 'padding:6px 0;'
    return `<tr>
<td bgcolor="#ffffff" align="left" style="background-color:#ffffff;${edge}font-family:${FONT};font-size:${size};font-weight:${weight};color:${BODY};line-height:1.45;"><span style="color:${BODY};">${r.label}</span></td>
<td bgcolor="#ffffff" align="right" style="background-color:#ffffff;${edge}font-family:${FONT};font-size:${size};font-weight:bold;color:${colour};line-height:1.45;"><span style="color:${colour};">${r.value}</span></td>
</tr>`
  }).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${cells}</table>`
}

// Product, rate, term and the rest. Two columns of label-over-value, which
// survives a narrow screen better than a four-column grid.
export function detailTable(items: { label: string; value: string }[]): string {
  if (items.length === 0) return ''
  const pairs: string[] = []
  for (let i = 0; i < items.length; i += 2) {
    const cell = (it?: { label: string; value: string }) => it
      ? `<td bgcolor="#ffffff" width="50%" valign="top" style="background-color:#ffffff;padding:6px 12px 6px 0;font-family:${FONT};">
<div style="font-size:12px;color:${MUTED};line-height:1.4;"><span style="color:${MUTED};">${it.label}</span></div>
<div style="font-size:15px;font-weight:bold;color:${INK};line-height:1.4;"><span style="color:${INK};">${it.value}</span></div></td>`
      : `<td bgcolor="#ffffff" width="50%" style="background-color:#ffffff;">&nbsp;</td>`
    pairs.push(`<tr>${cell(items[i])}${cell(items[i + 1])}</tr>`)
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${pairs.join('')}</table>`
}

// A NUMBERED OR TICKED LIST, as a table. The marker sits in its own narrow cell
// so a wrapped second line lines up under the first instead of under the tick.
export function markedList(
  items: string[], marker: 'number' | 'tick', bg: string = '#ffffff',
): string {
  if (items.length === 0) return ''
  const rows = items.map((t, i) => {
    const m = marker === 'number' ? `${i + 1}.` : '&#10003;'
    const colour = marker === 'number' ? MUTED : GREEN
    return `<tr>
<td bgcolor="${bg}" width="22" valign="top" style="background-color:${bg};padding:0 8px 12px 0;font-family:${FONT};font-size:15px;font-weight:bold;color:${colour};line-height:1.62;"><span style="color:${colour};">${m}</span></td>
<td bgcolor="${bg}" valign="top" style="background-color:${bg};padding:0 0 12px;font-family:${FONT};font-size:15px;color:${BODY};line-height:1.62;"><span style="color:${BODY};">${t}</span></td>
</tr>`
  }).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`
}

// A note the client should not skim past. Sand rather than yellow, because a
// warning colour on a congratulations email reads as bad news.
//
// THE EDGE COLOUR IS A PARAMETER, and defaults to what it has always been.
//
// 17 Nov 2026. Amber is out of the settlements build - Fabio has said so about
// every screen in it, and an email is not an exception. But this box also
// carries the RBA rate notice on the formal approval and the pre-approval,
// where it has looked like this since September, and quietly restyling two
// emails nobody asked about is not a colour fix.
//
// So the settlement emails pass the brand's own blue and everything else keeps
// the sand and amber it already has.
export const noteBox = (t: string, edge: string = AMBER_EDGE) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;"><tr>
<td bgcolor="${SAND}" style="background-color:${SAND};border-left:3px solid ${edge};padding:11px 14px;font-family:${FONT};font-size:14px;color:${BODY};line-height:1.55;"><span style="color:${BODY};">${t}</span></td>
</tr></table>`

// WHAT WE ARE STILL WAITING ON, IN A BOX THAT POPS.
//
// 17 Nov 2026. Fabio, on the loan documents email: "Still outstandings, make a
// light blue line around it to make sure it pops."
//
// He is right that it needs to stand out. It is the only part of that email
// that is a job for the person reading it - everything above it is what we are
// doing. A ticked list under a grey heading reads as more of the same.
//
// THE LINE IS THE BRAND'S OWN BLUE, not a colour chosen here, so it is
// Simplify's on a Simplify email and Navigate's on a Navigate one.
//
// Word-safe like everything else: a one-cell table carrying bgcolor as an
// ATTRIBUTE, and a border on the cell, which Word honours. No rgba, no div, no
// box-shadow - none of those survive the trip.
//
// A WASH, NOT AN OUTLINE. First version was a white box with a bright blue line
// round it. Fabio, 17 Nov 2026: "dont like we used baby blue backgorund befroe
// come on" - and he is right, the pale blue fill is what every settlements
// screen and every mock in this build already uses. A bright outline round
// white is a different thing wearing the same colour.
//
// The tint is the portal's own info pair rather than the brand accent, because
// a pale version of an arbitrary accent cannot be worked out here - Navigate's
// teal would need its own tint on the brand record, and that is a change to
// make when Navigate needs it rather than a guess now.
export function outstandingBox(inner: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;"><tr>
<td bgcolor="${INFO_BG}" style="background-color:${INFO_BG};border:1px solid ${INFO_EDGE};border-radius:6px;padding:14px 16px;font-family:${FONT};">${inner}</td>
</tr></table>`
}

/**
 * SOMEBODY ELSE'S WRITING, PRINTED WHOLE.
 *
 * Belle's lender instructions arrive as several paragraphs with the odd bullet
 * list in them - see the AMP steps. They are pasted into a box by a person, so
 * this takes them as typed rather than asking anybody to write HTML.
 *
 * A blank line starts a new paragraph. A run of lines beginning with "-" or a
 * bullet becomes a ticked list, because <ul> indents differently in every mail
 * program and collapses in a few. Everything else is a paragraph with its own
 * line breaks kept.
 *
 * NOTHING IS REWORDED. If it reads oddly, it reads oddly in the lender library
 * too, where the person who wrote it can fix it once for every deal.
 */
export function paragraphs(text: string): string {
  const chunks = String(text || '').replace(/\r\n/g, '\n').split(/\n\s*\n/)
  return chunks.map(chunk => {
    const lines = chunk.split('\n').map(l => l.trim()).filter(Boolean)
    if (lines.length === 0) return ''
    const bullets = lines.filter(l => /^[-•*]\s+/.test(l))
    if (bullets.length === lines.length) {
      return markedList(lines.map(l => l.replace(/^[-•*]\s+/, '')), 'tick')
    }
    return p(lines.join('<br>'))
  }).join('')
}

// WHO SENT IT. Fabio, 29 Sep 2026, choosing between the two: "B match send and
// sognature" - so the name at the foot is the name in the From line, always.
export function signature(name: string, brandName: string, email: string,
                          phone: string, web: string): string {
  const line = (t: string, colour = BODY) =>
    `<div style="font-family:${FONT};font-size:14px;color:${colour};line-height:1.65;"><span style="color:${colour};">${t}</span></div>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;"><tr>
<td bgcolor="#ffffff" style="background-color:#ffffff;border-top:1px solid ${RULE};padding:15px 0 0;">
${line(`<b style="color:${INK};">${name}</b>`, INK)}
${line(brandName)}
${email ? line(`E ${email}`, MUTED) : ''}
${phone ? line(`M ${phone}`, MUTED) : ''}
${web ? line(`W ${web}`, MUTED) : ''}
</td></tr></table>`
}

// The same content as plain text, for the tiny number of clients that ask for
// it and for anything that indexes a message body. Never a second wording -
// built from the same pieces the HTML was.
export function plain(lines: (string | string[])[]): string {
  const out: string[] = []
  for (const l of lines) {
    if (Array.isArray(l)) { out.push(...l.map(x => `  - ${strip(x)}`)); out.push('') }
    else if (l) { out.push(strip(l)); out.push('') }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function strip(html: string): string {
  return String(html ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '—').replace(/&rsquo;/g, '’')
    .replace(/&amp;/g, '&').replace(/&#10003;/g, '')
    .replace(/\s+/g, ' ').trim()
}

// EVERY SPLIT, ONE ROW EACH - 3 Dec 2026.
//
// The block this replaces printed the FIRST split's rate, type and term and
// worked the repayment out on the whole balance, so a two split deal was told a
// rate that covered half its loan and a repayment $162 a month too high. See
// lib/every-split-in-the-email.ts for the arithmetic and the deal it came from.
//
// A deal with one split draws exactly what it drew before - the same five
// labels through detailTable() - so the email nearly everybody gets is
// unchanged. Only a deal that actually has splits grows rows.
export function splitTable(block: LoanBlock): string {
  if (block.lines.length === 0) return ''

  // ONE LOAN, AND NOTHING TO GROUP. The old shape, kept on purpose.
  if (block.single) {
    const l = block.lines[0]
    return detailTable([
      { label: 'Product', value: l.product },
      { label: 'Interest rate', value: l.rate > 0 ? `${String(Number(l.rate.toFixed(3)))}%` : '' },
      { label: 'Repayments', value: l.repayments },
      { label: 'Loan term', value: l.termYears > 0 ? `${l.termYears} years` : '' },
      { label: 'Monthly repayment', value: l.monthly === null ? '' : money(l.monthly) },
    ].filter(it => it.value))
  }

  const row = (l: SplitLine) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px">
<tr><td bgcolor="#ffffff" style="background-color:#ffffff;border-top:1px solid ${RULE};padding:9px 0 0;font-family:${FONT};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td bgcolor="#ffffff" valign="top" style="background-color:#ffffff;font-family:${FONT};font-size:14px;font-weight:bold;color:${INK};"><span style="color:${INK};">${l.label}</span></td>
<td bgcolor="#ffffff" align="right" valign="top" style="background-color:#ffffff;font-family:${FONT};font-size:15px;font-weight:bold;color:${INK};"><span style="color:${INK};">${money(l.amount)}</span></td>
</tr>
<tr><td bgcolor="#ffffff" colspan="2" style="background-color:#ffffff;padding-top:3px;font-family:${FONT};font-size:13px;line-height:1.6;color:${BODY};"><span style="color:${BODY};">${splitWords(l)}</span></td></tr>
${l.monthly === null ? '' : `<tr><td bgcolor="#ffffff" colspan="2" style="background-color:#ffffff;padding-top:2px;font-family:${FONT};font-size:13px;color:${BODY};"><span style="color:${BODY};">Monthly repayment <b style="color:${INK};">${money(l.monthly)}</b></span></td></tr>`}
</table>
</td></tr></table>`

  // A TOTAL MISSING ONE OF ITS PARTS IS A WRONG NUMBER, so where one split has
  // no repayment the total line simply does not say one.
  const total = (words: string, amount: number, monthly: number | null) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 0">
<tr><td bgcolor="${SAND}" style="background-color:${SAND};border-radius:9px;padding:10px 12px;font-family:${FONT};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td bgcolor="${SAND}" style="background-color:${SAND};font-family:${FONT};font-size:14px;font-weight:bold;color:${INK};"><span style="color:${INK};">${words}</span></td>
<td bgcolor="${SAND}" align="right" style="background-color:${SAND};font-family:${FONT};font-size:15px;font-weight:bold;color:${INK};"><span style="color:${INK};">${money(amount)}</span></td>
</tr>
${monthly === null ? '' : `<tr>
<td bgcolor="${SAND}" style="background-color:${SAND};padding-top:3px;font-family:${FONT};font-size:13px;color:${BODY};"><span style="color:${BODY};">Total monthly repayment</span></td>
<td bgcolor="${SAND}" align="right" style="background-color:${SAND};padding-top:3px;font-family:${FONT};font-size:14px;font-weight:bold;color:${INK};"><span style="color:${INK};">${money(monthly)}</span></td>
</tr>`}
</table>
</td></tr></table>`

  if (!block.byProperty) {
    return block.lines.map(row).join('') + total('Total lending', block.amount, block.monthly)
  }

  // GROUPED BY HOUSE, which is how the rest of a complex refinance email is
  // already grouped - so five splits over three properties reads like the page
  // above it rather than like a new idea.
  const address = (a: string) =>
    `<p style="margin:14px 0 6px;font-family:${FONT};font-size:14.5px;font-weight:bold;color:${INK};"><span style="color:${INK};">${a}</span></p>`

  return block.groups
    .map(g => address(g.property) + g.lines.map(row).join('')
      + total('Against this property', g.amount, g.monthly))
    .join('')
    + `<div style="height:8px;line-height:8px;font-size:8px;">&nbsp;</div>`
    + total('Total lending, all properties', block.amount, block.monthly)
}
