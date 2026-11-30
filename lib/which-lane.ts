// WHICH OF THE FOUR LANES A DOCUMENT IS IN, AND WHO GETS TOLD WHEN ONE FILLS.
//
// Fabio, 30 November 2026, with the revised labelling index. Until this, the
// portal knew WHAT a client had to send and whether it was in. It did not know
// what any of it was FOR, so nothing could happen when the last one landed.
//
//   1. Credit Critical       all in -> to Lending options, credit can start
//   2. Simplify Compliance   1 and 2 both in -> the file can go to compliance
//   3. Lodgement             all in -> lodge
//   4. SFG Compliance        the settlements team chases these, later
//
// THE FIRST LANE IS NOT A NOTIFICATION. It is the board moving.
//
// The Lending options band has carried three lanes since 19 Nov 2026, and
// the-board-columns.ts says what they mean in Fabio's own words:
//
//   lo_docs     we have asked, nothing is back, credit cannot start
//   lo_us       the documents are in and credit is building the options
//   lo_client   the options have gone out and they are choosing a bank
//
// Read that against lane 1 and they are the same sentence. "Every credit
// critical document is in" IS the definition of lo_us. So when the last one
// lands the card moves itself, and credit's clock starts at the minute the
// documents actually arrived rather than whenever somebody next looked at the
// board. That was the whole reason the column was split in the first place -
// credit was wearing a wait it could not end.
//
// THE SECOND LANE MOVES NOTHING, and the difference is the point. Lanes 1 and
// 2 being in makes the file READY for compliance. Getting there also needs the
// client to have chosen a bank, and no document on earth tells you that. So it
// sends an email and a person still moves the card. Building it the other way
// walks deals into Compliance with no lender picked.
//
// NOTHING HERE READS A DATABASE OR A DEAL. It is given keys and a way to ask
// whether each one is in, and it answers. Everything that has to be remembered
// - what was already sent, who the credit officer is - belongs to the caller.

export type Lane =
  | 'credit_critical'
  | 'simplify_compliance'
  | 'lodgement'
  | 'sfg_compliance'

export const LANES: { key: Lane; number: number; label: string; whenAllIn: string }[] = [
  { key: 'credit_critical',     number: 1, label: 'Credit critical',     whenAllIn: 'To Lending options' },
  { key: 'simplify_compliance', number: 2, label: 'Simplify compliance', whenAllIn: 'To compliance' },
  { key: 'lodgement',           number: 3, label: 'Lodgement',           whenAllIn: 'Lodge' },
  { key: 'sfg_compliance',      number: 4, label: 'SFG compliance',      whenAllIn: 'Settlements chases' },
]

// Keyed on the kind, which is the part of a document-rules key before the
// colon. `payslips:abc-123` and `payslips:def-456` are both payslips, and a
// deal with two applicants must not need two entries here.
//
// FOUR OF THESE HAVE NO ROW IN THE INDEX AT ALL and were decided by Fabio on
// 30 Nov, because the index was written for filing and the portal asks for a
// few things the filing list never had to name:
//
//   rent-free         3, same job as the lease agreement
//   expenses-account  1, credit cannot assess servicing without it
//   discharge         4, that is settlement
//   insurance         4, settlement document, chased late
const LANE_BY_KIND: Record<string, Lane> = {
  // 1. CREDIT CRITICAL - what credit cannot start without.
  'payslips': 'credit_critical',
  'bonus-payslip': 'credit_critical',
  'income-statement': 'credit_critical',
  'lowdoc-bas': 'credit_critical',
  'bas': 'credit_critical',
  'personal-tax': 'credit_critical',
  'company-tax': 'credit_critical',
  'company-financials': 'credit_critical',
  'smsf-tax': 'credit_critical',
  'noa': 'credit_critical',
  'cc-statement': 'credit_critical',
  'bnpl-statement': 'credit_critical',
  'car-statement': 'credit_critical',
  'personal-statement': 'credit_critical',
  'home-loan-statement': 'credit_critical',
  'expenses-account': 'credit_critical',

  // 2. SIMPLIFY COMPLIANCE - our own file, before it goes to compliance.
  'rental-statement': 'simplify_compliance',
  'hecs': 'simplify_compliance',

  // 3. LODGEMENT - what the lender has to see.
  'id': 'lodgement',
  'tenancy': 'lodgement',
  'rent-free': 'lodgement',
  'lowdoc-letter': 'lodgement',
  'gift-letter': 'lodgement',
  'smsf-deed': 'lodgement',
  'bare-trust-deed': 'lodgement',
  'contract-of-sale': 'lodgement',

  // 4. SFG COMPLIANCE - the settlements team's list, chased later.
  'salary-account': 'sfg_compliance',
  'super': 'sfg_compliance',
  'rates': 'sfg_compliance',
  'discharge': 'sfg_compliance',
  'insurance': 'sfg_compliance',
}

export function kindOf(key: string): string {
  const i = String(key || '').indexOf(':')
  return i === -1 ? String(key || '') : String(key).slice(0, i)
}

// null, never a guess. A document nobody has placed is reported, not quietly
// dropped into a lane that happens to be nearby.
export function laneOf(key: string): Lane | null {
  return LANE_BY_KIND[kindOf(key)] ?? null
}

export type LaneStanding = {
  lane: Lane
  number: number
  label: string
  total: number
  inHand: number
  complete: boolean
}

// A ROW SOMEBODY TYPED IN BY HAND HAS NO KIND TO LOOK UP.
//
// document-progress lets anyone add a document no rule would ever produce. Its
// key is `added:...` and there is nothing to map. But it does carry the one
// thing the person had to choose when they added it - whether it is for the
// lender or for our own file - and those are lanes 3 and 2 exactly. So an
// added row goes where the person who added it already said it goes.
export function laneOfItem(item: { key: string; forWhat?: string }): Lane | null {
  const direct = laneOf(item.key)
  if (direct) return direct
  if (kindOf(item.key) === 'added') {
    if (item.forWhat === 'lodge') return 'lodgement'
    if (item.forWhat === 'compliance') return 'simplify_compliance'
  }
  return null
}

export type TheLanes = {
  lanes: LaneStanding[]
  unmapped: string[]
  anyDocuments: boolean
}

// `isIn` is asked once per key. A lane with nothing on this deal is complete
// because there is nothing to wait for - which is right, and is also why
// `anyDocuments` exists below.
export function theLanes(keys: string[], isIn: (key: string) => boolean): TheLanes {
  const list = Array.isArray(keys) ? keys.filter(k => typeof k === 'string' && k !== '') : []
  return theLanesOf(list.map(key => ({ key })), isIn)
}

export function theLanesOf(
  items: { key: string; forWhat?: string }[],
  isIn: (key: string) => boolean,
): TheLanes {
  const list = Array.isArray(items)
    ? items.filter(i => i && typeof i.key === 'string' && i.key !== '')
    : []
  const unmapped: string[] = []
  const counts = new Map<Lane, { total: number; inHand: number }>()
  for (const l of LANES) counts.set(l.key, { total: 0, inHand: 0 })

  for (const item of list) {
    const lane = laneOfItem(item)
    if (!lane) { unmapped.push(item.key); continue }
    const c = counts.get(lane)!
    c.total += 1
    if (isIn(item.key)) c.inHand += 1
  }

  return {
    lanes: LANES.map(l => {
      const c = counts.get(l.key)!
      return {
        lane: l.key, number: l.number, label: l.label,
        total: c.total, inHand: c.inHand, complete: c.inHand === c.total,
      }
    }),
    unmapped,
    anyDocuments: list.length > unmapped.length,
  }
}

export function laneIsComplete(t: TheLanes, lane: Lane): boolean {
  return t.lanes.find(l => l.lane === lane)?.complete === true
}

export type WhatToTell = {
  // Only ever one. When both become true in the same moment - which happens
  // whenever Simplify compliance was already in and credit critical lands last
  // - the compliance one swallows the other. Nobody wants two emails a minute
  // apart about the same deal. Fabio, 30 Nov.
  tell: 'nobody' | 'credit_critical_in' | 'ready_for_compliance'
  // The board lane to move the card to, or null to leave it exactly where it
  // is. Only ever lo_us, and only from lo_docs.
  moveCardTo: 'lo_us' | null
  why: string
}

export function whatToTell(args: {
  keys: string[]
  isIn: (key: string) => boolean
  // Where the card is sitting right now, from the-board-columns.
  boardLane: string | null | undefined
}): WhatToTell {
  const t = theLanes(args.keys, args.isIn)

  // A deal with nothing asked of it has every lane trivially complete. Without
  // this, a brand new deal with an empty list would email credit the moment it
  // was created, which is the most embarrassing version of this bug.
  if (!t.anyDocuments) {
    return { tell: 'nobody', moveCardTo: null, why: 'nothing has been asked of this client yet' }
  }

  const one = laneIsComplete(t, 'credit_critical')
  const two = laneIsComplete(t, 'simplify_compliance')

  if (!one) {
    return { tell: 'nobody', moveCardTo: null, why: 'credit critical is not all in' }
  }

  // The card only moves out of the lane that means "we are waiting on the
  // client". If a person has already dragged it on, the email still goes and
  // the card stays where they put it - Pablo does not reverse a decision
  // somebody made.
  const moveCardTo = args.boardLane === 'lo_docs' ? 'lo_us' as const : null

  if (two) {
    return {
      tell: 'ready_for_compliance', moveCardTo,
      why: 'credit critical and simplify compliance are both in',
    }
  }
  return { tell: 'credit_critical_in', moveCardTo, why: 'credit critical is all in' }
}
