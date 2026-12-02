// WHAT THIS SETTLEMENT IS WAITING ON, AS THINGS RATHER THAN A SENTENCE.
//
// 2 Dec 2026. The Outstandings box was one line of typed text - "PEXA TOL,
// pending OFI" - and two things were in it that the portal could not tell
// apart. It could not count them, could not say which one had been cleared or
// by whom, and clearing one meant retyping the line without it.
//
// THIS REVERSES A DECISION, DELIBERATELY. Fabio's spec of 17 November said of
// this step: "No checklist. Clear the field and move on", and lib/the-step-
// checklists.ts still carries that as the one step with an empty list. What
// changed is the settlements board: it shows outstandings from outside the
// deal now, and "2 left" is something a card can say where a typed line is not.
// Fabio, 2 Dec: "the actual outstandings box is a line we type things, can we
// make that more of a checklist".
//
// THE TEXT COLUMN STAYS, AND STAYS CORRECT.
//
// Four things read deals.outstandings today - the client settlement email
// through outstandingLines(), the quick look, and the two screens that edit it.
// Pulling it out from under them to make room would be a large change for a
// small gain, so instead the list is the truth and the text column is kept as
// the things still OPEN, written every time the list changes.
//
// That has a second effect worth having: a cleared item leaves the client email
// by itself, because the email reads the text and the text is only what is
// left. Nobody has to remember to take it out.
const txt = (v: any) => String(v ?? '').trim()

export type Outstanding = {
  /** Stable across edits, so a tick cannot land on the wrong row. */
  id: string
  what: string
  addedBy?: string
  addedAt?: string
  /** Set when it is cleared. Absent while it is still outstanding. */
  doneBy?: string
  doneAt?: string
}

export function isDone(o: Outstanding): boolean {
  return !!txt(o?.doneAt)
}

function newId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `o${Date.now()}${Math.random().toString(36).slice(2, 7)}`
}

/**
 * READING THE LINE SOMEBODY ALREADY TYPED.
 *
 * Lines and bullets first - the same split lib/settlement-emails.ts has always
 * used, because people type a list however the box is shaped.
 *
 * AND THEN COMMAS, BUT ONLY ON A SINGLE LINE. "PEXA TOL, pending OFI" is two
 * things. A deliberate multi-line list is not re-cut at its commas, because
 * somebody who typed lines meant those lines - and "Rates notice, signed, from
 * CBA" is one thing with commas in it.
 */
export function parseTyped(raw: any): string[] {
  const s = txt(raw)
  if (!s) return []
  const lines = s
    .split(/\r?\n|^\s*[-•*]\s+/m)
    .map(l => l.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean)
  if (lines.length > 1) return lines
  return (lines[0] || '')
    .split(',')
    .map(p => p.trim())
    .filter(Boolean)
}

/**
 * THE ITEMS ON A DEAL.
 *
 * The list where there is one. Otherwise the typed line, read into items on the
 * spot - so a deal nobody has touched since this shipped shows its ticks
 * immediately rather than looking empty.
 */
export function outstandingsOf(deal: any): Outstanding[] {
  const list = deal?.outstandings_list
  if (Array.isArray(list)) {
    return list
      .filter(o => o && txt(o.what))
      .map((o: any) => ({
        id: txt(o.id) || newId(),
        what: txt(o.what),
        addedBy: txt(o.addedBy) || undefined,
        addedAt: txt(o.addedAt) || undefined,
        doneBy: txt(o.doneBy) || undefined,
        doneAt: txt(o.doneAt) || undefined,
      }))
  }
  return parseTyped(deal?.outstandings).map(what => ({ id: newId(), what }))
}

export function stillOpen(items: Outstanding[]): Outstanding[] {
  return (items || []).filter(o => !isDone(o))
}

/** "2 left", "All clear", or nothing at all where none was ever recorded. */
export function countLabel(items: Outstanding[]): string {
  const all = items || []
  if (all.length === 0) return ''
  const left = stillOpen(all).length
  return left === 0 ? 'All clear' : `${left} left`
}

/**
 * THE TEXT COLUMN, REBUILT FROM THE LIST.
 *
 * Only what is still open, comma separated - which is the shape it was always
 * typed in, so every reader of deals.outstandings carries on unchanged and
 * quietly stops mentioning the things that have been done.
 */
export function summaryText(items: Outstanding[]): string {
  return stillOpen(items).map(o => o.what).join(', ')
}

/** Both fields to write. The list is the truth; the text is kept in step. */
export type OutstandingsPatch = {
  outstandings_list: Outstanding[]
  outstandings: string
}

function patch(items: Outstanding[]): OutstandingsPatch {
  return { outstandings_list: items, outstandings: summaryText(items) }
}

export function addOutstanding(deal: any, what: any, by: any,
                               now: Date = new Date()): OutstandingsPatch | null {
  const w = txt(what)
  if (!w) return null
  return patch([...outstandingsOf(deal), {
    id: newId(), what: w, addedBy: txt(by) || undefined, addedAt: now.toISOString(),
  }])
}

/**
 * CLEARED, OR PUT BACK.
 *
 * Clearing records who and when. Putting it back removes both rather than
 * leaving a date on a thing that is outstanding again - a half-filled row is
 * how a record starts disagreeing with itself.
 */
export function toggleOutstanding(deal: any, id: any, by: any,
                                  now: Date = new Date()): OutstandingsPatch {
  const want = txt(id)
  return patch(outstandingsOf(deal).map(o => {
    if (o.id !== want) return o
    return isDone(o)
      ? { id: o.id, what: o.what, addedBy: o.addedBy, addedAt: o.addedAt }
      : { ...o, doneBy: txt(by) || undefined, doneAt: now.toISOString() }
  }))
}

/**
 * A ONE-TIME READ OF THE TYPED LINE, WRITTEN DOWN.
 *
 * Called the first time somebody touches the box on a deal that still has only
 * text. Nothing migrates in bulk and nothing is lost: until it is touched, the
 * deal reads its items from the text every time it is drawn.
 */
export function listFromText(deal: any): OutstandingsPatch | null {
  if (Array.isArray(deal?.outstandings_list)) return null
  const items = outstandingsOf(deal)
  if (items.length === 0) return null
  return patch(items)
}
