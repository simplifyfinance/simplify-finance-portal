// WHAT A PERSON DECIDED ABOUT THE DOCUMENT LIST.
//
// The list itself is worked out fresh from the fact find every time - see
// document-rules.ts, which stores nothing. This is the other half: the small
// number of things a human decided that the fact find cannot know.
//
// Three kinds of decision, and nothing else:
//   - a row the fact find ticked that somebody untucked, or the reverse
//   - a document somebody added that no rule would ever produce
//   - which of the added ones they later removed
//
// Saved as one jsonb column on the deal, keyed by the item's stable key, the
// same shape handover_progress uses. A key that no longer appears in the list is
// simply ignored, so deleting a liability can never break the page - it just
// takes its row with it.

import type { DocItem, DocFor } from './document-rules'

export type Decision = { ticked: boolean; at: string; by: string }

export type AddedDoc = {
  key: string
  label: string
  detail?: string
  forWhat: DocFor
  at: string
  by: string
}

// One press of the request button. Append-only: a deal that had two rounds of
// requests keeps both, because "what did we ask this client for, and when" is a
// question somebody will ask in three months.
// WHO IT WENT TO, AS WELL AS WHO SENT IT.
//
// 11 Nov 2026. A round recorded the date, the person who pressed it and the
// documents - and nothing about where it went. The box could say "asked for on
// 9 Nov by Mellissa Sedin" and not answer the one question a client's "nobody
// asked me for that" actually raises.
//
// NOT THE CLIENT'S ADDRESS. These requests go to whoever is set to raise
// document requests, who asks the client - see docs_request_notification_user_id
// in lib/document-request.ts. Writing the client's address here would be a lie
// that reads like a fact. Optional, because every round recorded before today
// has no answer and inventing one would be worse.
export type RequestRound = { at: string; by: string; keys: string[]; to?: string }

// A CHASE IS NOT A SECOND REQUEST.
//
// Pressing request again would send the same list to the same person as though
// nobody had replied. A chase says what is STILL missing and how long it has
// been, and it never marks anything as newly asked for - the documents were
// asked for once, on the day they were asked for.
export type Chase = { at: string; by: string; keys: string[]; to?: string }

export type DocProgress = {
  decisions?: Record<string, Decision>
  added?: AddedDoc[]
  requests?: RequestRound[]
  chases?: Chase[]
  // Rows somebody chose not to ask for YET, which come back on their own later.
  // Only the discharge uses this today. Keyed the same way as everything else.
  deferred?: Record<string, { at: string; by: string }>
  /**
   * WHAT HAS ACTUALLY COME BACK, one entry per document.
   *
   * 28 Oct 2026. The client uploads to SalesTrekker, not to this portal - so
   * nothing here can find out on its own that a payslip arrived. Somebody who
   * can see it says so, and this is where they say it.
   *
   * ANYBODY MAY TICK IT. Fabio: "who ticks is Chris and credit. So allow
   * everyone to tick this." The person who can see the document is the person
   * who should be recording it, and a permission check here would mean a
   * document sitting in SalesTrekker marked outstanding because the only
   * person allowed to say otherwise is on leave.
   *
   * A key that is no longer on the list is ignored, like every other map here.
   */
  received?: Record<string, { at: string; by: string }>
  /**
   * WHICH OF THE LANE EMAILS HAVE ALREADY GONE.
   *
   * 30 Nov 2026, with the four lanes. "Every credit critical document is in"
   * stays true forever once it is true, so without this the portal would tell
   * credit the same thing every time anybody touched the deal.
   *
   * Keyed by what was said, not by when. Two entries, at most, for the life of
   * a deal - see which-lane.ts. Unticking a document that has come in does NOT
   * clear these: the email was sent, a person read it, and pretending it was
   * not sent would send it twice.
   */
  told?: Record<string, { at: string; by: string }>
}

// A row as the screen renders it: the rule's version, plus whether it is
// actually ticked and whether a person is the reason.
export type DocRow = DocItem & {
  ticked: boolean
  decidedBy?: string
  addedByHand?: boolean
  // When it was asked for, if it has been. A requested row is no longer a
  // decision to make; it is a thing being waited on.
  requestedAt?: string
  /** When somebody confirmed it had come in, and who. Absent means not here. */
  receivedAt?: string
  receivedBy?: string
}

const now = () => new Date().toISOString()

// Added rows carry a key of their own so a decision about one files the same way
// as a decision about a derived row. Time-based, because two people adding
// "accountant's letter" at once should get two rows, not one that overwrites.
export function addedKey(): string {
  return `added:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

export function progressOf(deal: any): DocProgress {
  const p = deal?.document_progress
  return (p && typeof p === 'object') ? p as DocProgress : {}
}

// THE ONE RULE THAT MATTERS HERE: a person's decision always beats the rule.
// If somebody unticked the bonus payslip, it stays unticked even though the fact
// find still says a bonus was recorded - they know something the fact find does
// not. And it stays unticked through every later change to the fact find,
// because the decision was about the document, not about the data.
export function rowsFor(items: DocItem[], progress: DocProgress, opts: RowOpts = {}): DocRow[] {
  const decisions = progress?.decisions || {}
  const asked = requestedAtByKey(progress)
  const got = progress?.received || {}

  const derived: DocRow[] = items
    // A deferred row is out of sight until the moment it was deferred TO. The
    // discharge somebody said "not yet" to comes back the day the loan is
    // formally approved, without anybody remembering to look for it.
    .filter(item => !progress?.deferred?.[item.key] || !!opts.formallyApproved)
    .map(item => {
      const d = decisions[item.key]
      const wasDeferred = !!progress?.deferred?.[item.key]
      const base = d
        ? { ...item, ticked: d.ticked, decidedBy: d.by }
        : { ...item, ticked: wasDeferred ? true : item.auto }
      if (wasDeferred) {
        return { ...base, askFirst: false, ticked: d ? d.ticked : true,
          why: 'Put off earlier — the loan is now formally approved', requestedAt: asked[item.key],
          receivedAt: got[item.key]?.at, receivedBy: got[item.key]?.by }
      }
      return {
        ...base,
        requestedAt: asked[item.key],
        receivedAt: got[item.key]?.at,
        receivedBy: got[item.key]?.by,
      }
    })

  const added: DocRow[] = (progress?.added || []).map(a => {
    const d = decisions[a.key]
    return {
      key: a.key,
      label: a.label,
      detail: a.detail,
      group: 'deal' as const,
      groupKey: 'deal',
      groupLabel: 'This deal',
      forWhat: a.forWhat,
      round: 'proceed' as const,
      auto: true,
      why: `Added by ${a.by}`,
      ticked: d ? d.ticked : true,
      decidedBy: d?.by,
      addedByHand: true,
      requestedAt: asked[a.key],
      receivedAt: got[a.key]?.at,
      receivedBy: got[a.key]?.by,
    }
  })

  return [...derived, ...added]
}

export type RowOpts = { formallyApproved?: boolean }

export function tickedCount(rows: DocRow[]): number {
  return rows.filter(r => r.ticked).length
}

// WHAT THE BUTTON WOULD ACTUALLY SEND.
//
// Ticked, and not already asked for. Without the second half, pressing request
// twice asks the client a second time for the payslips they have already sent -
// which is the thing this whole feature exists to stop.
export function toRequest(rows: DocRow[]): DocRow[] {
  return rows.filter(r => r.ticked && !r.requestedAt && !r.askFirst)
}

function requestedAtByKey(progress: DocProgress): Record<string, string> {
  const out: Record<string, string> = {}
  for (const round of progress?.requests || []) {
    for (const k of round.keys || []) if (!out[k]) out[k] = round.at
  }
  return out
}

export function requestRounds(progress: DocProgress): RequestRound[] {
  return progress?.requests || []
}

// WAITING ON DOCUMENTS IS WAITING ON THE CLIENT.
//
// 27 Oct 2026. Catherine, Operations Manager: "a deal can be with doc
// collection while the pipeline says it's with Credit." She is right, and the
// ladder cannot see it: once a client has agreed to the BC the next unticked
// step is the lending options, so the ladder says credit. In the office the
// deal is sitting still because nobody has sent their payslips.
//
// Documents were asked for, and "Docs received" has not been pressed. Those
// two facts together are the whole answer, and neither is new.
//
// IT LIVES HERE, not in who-has-it, since 19 Nov 2026 - lib/deal-status.ts
// needs the same answer to stop printing a credit assessor's name on a deal
// that is waiting on a client, and a second copy of this is the one thing
// lib/no-duplicate-logic.test.ts exists to prevent.
export function waitingOnDocuments(deal: any): boolean {
  if (!deal) return false
  if (deal.docs_received_at) return false
  return requestRounds(progressOf(deal)).length > 0
}

// --- writing ---------------------------------------------------------------
//
// Every one of these returns a NEW progress object rather than changing the one
// it was given, so a failed save can be rolled back by throwing away the result.

export function withTick(progress: DocProgress, key: string, ticked: boolean, by: string): DocProgress {
  return {
    ...progress,
    decisions: { ...(progress.decisions || {}), [key]: { ticked, at: now(), by } },
  }
}

export function withAdded(progress: DocProgress, label: string, forWhat: DocFor, by: string, detail?: string): DocProgress {
  const clean = String(label ?? '').trim()
  if (!clean) return progress
  const doc: AddedDoc = { key: addedKey(), label: clean, forWhat, at: now(), by }
  if (detail && detail.trim()) doc.detail = detail.trim()
  return { ...progress, added: [...(progress.added || []), doc] }
}

// A round of requests, recorded. Append-only - see RequestRound.
export function withRequest(
  progress: DocProgress, keys: string[], by: string, at?: string, to?: string,
): DocProgress {
  const clean = [...new Set(keys.filter(Boolean))]
  if (clean.length === 0) return progress
  const round: RequestRound = { at: at || now(), by, keys: clean }
  if (String(to || '').trim()) round.to = String(to).trim()
  return { ...progress, requests: [...(progress.requests || []), round] }
}

/** Recorded the same way, and deliberately not as a request. */
export function withChase(
  progress: DocProgress, keys: string[], by: string, at?: string, to?: string,
): DocProgress {
  const clean = [...new Set(keys.filter(Boolean))]
  if (clean.length === 0) return progress
  const chase: Chase = { at: at || now(), by, keys: clean }
  if (String(to || '').trim()) chase.to = String(to).trim()
  return { ...progress, chases: [...(progress.chases || []), chase] }
}

export function chases(progress: DocProgress): Chase[] {
  return progress?.chases || []
}

/** The last time anybody chased, or null - which is the usual answer. */
export function lastChase(progress: DocProgress): Chase | null {
  const all = chases(progress)
  return all.length ? all[all.length - 1] : null
}

// "Not yet." The row disappears and comes back at formal approval, ticked.
// Fabio, 3 Sep 2026: "if it's no, please make sure that is part of the formal
// approval process when a loan is formally approved."
export function withDeferred(progress: DocProgress, key: string, by: string): DocProgress {
  const decisions = { ...(progress.decisions || {}) }
  delete decisions[key]
  return {
    ...progress,
    decisions,
    deferred: { ...(progress.deferred || {}), [key]: { at: now(), by } },
  }
}

/**
 * IT TURNED UP.
 *
 * Recorded against the document's own key, with who said so and when, because
 * "when did that come in" is a question an audit asks and a memory does not
 * answer. Nothing is deleted anywhere - a document that arrived is history.
 */
export function withReceived(progress: DocProgress, key: string, by: string): DocProgress {
  const k = String(key ?? '').trim()
  if (!k) return progress
  return {
    ...progress,
    received: { ...(progress.received || {}), [k]: { at: now(), by } },
  }
}

/**
 * AND TAKING IT BACK, because somebody will press the wrong row.
 *
 * A tick that cannot be undone is a tick people are afraid to use, and a
 * document wrongly marked in is a document nobody ever chases again. The entry
 * is removed rather than flagged: the question is only ever "is it here now".
 */
export function withUnreceived(progress: DocProgress, key: string): DocProgress {
  const received = { ...(progress.received || {}) }
  delete received[String(key ?? '').trim()]
  return { ...progress, received }
}

/**
 * RECORDING THAT A LANE EMAIL WENT OUT.
 *
 * Written AFTER the email is away, never before. If it were written first and
 * the send then failed, the deal would believe credit had been told and nobody
 * would ever find out. The other way round sends a duplicate at worst, which a
 * person can read and ignore.
 */
export function withTold(progress: DocProgress, what: string, by: string): DocProgress {
  const k = String(what ?? '').trim()
  if (!k) return progress
  if (progress?.told?.[k]) return progress
  return { ...progress, told: { ...(progress.told || {}), [k]: { at: now(), by } } }
}

export function alreadyTold(progress: DocProgress, what: string): boolean {
  return !!progress?.told?.[String(what ?? '').trim()]
}

// Only a row somebody added can be removed - a derived row is a fact about the
// deal, and the way to say no to one is to untick it.
export function withoutAdded(progress: DocProgress, key: string): DocProgress {
  const decisions = { ...(progress.decisions || {}) }
  delete decisions[key]
  return {
    ...progress,
    added: (progress.added || []).filter(a => a.key !== key),
    decisions,
  }
}

// --- the extras somebody can pick from -------------------------------------
//
// Free text alone gives you nine spellings of "accountant's letter", which is
// unreadable in an email and uncountable afterwards. This is the list of
// suggestions; typing something not on it is always allowed.
//
// THE LIST IS NOT CONDITIONAL, AND THAT IS THE POINT.
//
// It used to hold only documents the automatic rules never produce. So anything
// the rules produce CONDITIONALLY could not be added by hand on a deal where the
// condition did not hold: no discharge of mortgage on a purchase, no company
// financials on a PAYG-only file, no SMSF deed on an ordinary one. Twenty-four
// documents the system knows about, none of them offerable.
//
// Fabio, 10 Sep 2026: "The manual Add Document dropdown should NOT be
// conditional. This screenshot is a purchase so Discharge Form shouldn't be
// automatically requested, but I should still be able to manually select it."
//
// So it now carries everything the portal knows about. What the RULES put on the
// list automatically has not changed at all - only what a person can reach for.
// document-progress.test.ts asserts every label document-rules.ts can produce
// appears here, so a new rule cannot quietly go missing from this list again.
const EXTRAS: { label: string; forWhat: DocFor; detail?: string }[] = [
  // Not produced by any rule - one-offs an assessor asks for.
  { label: "Accountant's letter", forWhat: 'lodge' },
  { label: 'Bank statements — older period', forWhat: 'compliance', detail: 'say which months' },
  { label: 'Letter of employment', forWhat: 'lodge' },
  { label: 'Contract of employment', forWhat: 'lodge' },
  { label: 'Statement of position', forWhat: 'lodge' },
  { label: 'Trust deed', forWhat: 'lodge', detail: 'signed and certified' },
  { label: 'Separation or divorce papers', forWhat: 'compliance' },
  { label: 'Child support assessment', forWhat: 'compliance' },
  { label: 'Visa grant notice', forWhat: 'lodge' },
  { label: 'Sale contract — property being sold', forWhat: 'lodge' },

  // Per applicant.
  { label: 'ID — licence, Medicare, passport', forWhat: 'lodge' },
  { label: 'Salary credit account', forWhat: 'lodge', detail: 'the account the salary is paid into' },
  { label: 'Superannuation statement', forWhat: 'lodge', detail: 'most recent' },
  { label: 'Payslips × 2', forWhat: 'lodge' },
  { label: 'Income statement', forWhat: 'lodge', detail: 'full financial year' },
  { label: 'Bonus payslip', forWhat: 'lodge' },
  { label: 'Personal tax returns × 2', forWhat: 'lodge', detail: 'most recent two' },
  { label: 'Notices of assessment × 2', forWhat: 'lodge' },
  { label: 'Company tax returns × 2', forWhat: 'lodge' },
  { label: 'Company financials × 2', forWhat: 'lodge', detail: 'accountant prepared' },
  { label: 'BAS × 3', forWhat: 'lodge' },
  // FOUR ON A LOW DOC ASSESSMENT. The lender is not chosen when the list is
  // built, and La Trobe wants four where everybody else wants two - so the
  // rule asks for four and covers both. See lib/document-rules.ts.
  //
  // It is here because document-progress.test.ts holds the rule that anything
  // a RULE can produce must also be addable BY HAND: a deal where the rules
  // did not ask for it is exactly where somebody needs to add it themselves.
  // That test caught this one, which is what it is for.
  { label: 'BAS × 4', forWhat: 'lodge', detail: 'last four quarters' },
  { label: 'HECS balance', forWhat: 'lodge' },
  { label: 'Living at home rent free letter', forWhat: 'compliance' },
  { label: 'Tenancy agreement', forWhat: 'compliance' },

  // Per property.
  { label: 'Council rates notice', forWhat: 'compliance' },
  { label: 'Rental statement', forWhat: 'lodge' },

  // The deal.
  { label: 'Discharge of mortgage', forWhat: 'compliance' },
  { label: 'Gift letter', forWhat: 'lodge', detail: 'our template' },
  { label: 'Updated contract of sale', forWhat: 'lodge' },
  { label: 'Insurance — certificate of currency', forWhat: 'lodge' },
  { label: 'SMSF trust deed', forWhat: 'lodge', detail: 'signed and certified' },
  { label: 'SMSF tax returns × 2', forWhat: 'lodge' },
  { label: 'Bare trust deed', forWhat: 'lodge', detail: 'signed and certified' },
  { label: 'Expenses account', forWhat: 'compliance' },

  // Statements. The rules append the bank to each of these when there is one -
  // "Credit card statement — ANZ" - and they only appear when that liability or
  // loan is on the fact find. The plain label is offered here so one can be
  // asked for on a deal where nothing matching is recorded.
  { label: 'Credit card statement', forWhat: 'compliance', detail: 'last 3 months' },
  // 27 Oct 2026, with the BNPL liability type. Caught by the test above this
  // list, which holds that anything a rule can ask for must also be addable by
  // hand - a document somebody can be asked for automatically but cannot add
  // themselves is a dead end on the one deal where the rules did not fire.
  { label: 'Buy now pay later statement', forWhat: 'compliance', detail: 'last 3 months' },
  { label: 'Car loan statement', forWhat: 'compliance', detail: 'last 6 months' },
  { label: 'Personal loan statement', forWhat: 'compliance', detail: 'last 6 months' },
  { label: 'Home loan statement', forWhat: 'lodge', detail: 'last 6 months' },
]

// ALPHABETICAL, because a list of thirty-four is scanned, not read.
//
// Sorted here rather than by hand, so adding one is a single line in whatever
// group it belongs to and the order looks after itself. The input it feeds is a
// datalist, so typing filters it as you go. Fabio, 10 Sep 2026: "alphabetical
// and ability to type and search."
export const COMMON_EXTRAS: { label: string; forWhat: DocFor; detail?: string }[] =
  [...EXTRAS].sort((a, b) => a.label.localeCompare(b.label, 'en'))

// WHAT IS LEFT TO OFFER, given what is already on the list.
//
// COMMON_EXTRAS carries everything the portal knows about so that anything can be
// added by hand on a deal where the rules did not ask for it. On a deal where
// they DID ask for it, offering it again is an invitation to a double-up.
// Fabio, 10 Sep 2026: "why would payslips be there if I am already requesting -
// eliminate double ups."
//
// Statements carry the bank on the end - "Credit card statement — ANZ" - so the
// plain label is matched as a prefix as well, or a deal with a credit card would
// still be offered a second credit card statement.
export function extrasNotAlreadyListed(existingLabels: string[]) {
  const here = (existingLabels || []).map(l => String(l ?? '').trim().toLowerCase())
  return COMMON_EXTRAS.filter(e => {
    const label = e.label.trim().toLowerCase()
    return !here.some(h => h === label || h.startsWith(`${label} — `))
  })
}
