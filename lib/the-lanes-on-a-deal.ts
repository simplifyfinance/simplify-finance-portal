// THE FOUR LANES, ON A REAL DEAL.
//
// which-lane.ts is pure: give it keys and a way to ask whether each one is in,
// and it answers. This is the piece that gets those two things from a deal, and
// it is the only place that knows where they come from.
//
// THREE THINGS IT HAS TO GET RIGHT, AND EACH ONE WOULD BE A FAULT:
//
// 1. ONLY WHAT WE ARE ACTUALLY ASKING FOR COUNTS. The list is derived fresh
//    from the fact find, and then a person ticks and unticks it. A row somebody
//    unticked is not a document we are waiting on, so it cannot hold a lane
//    open. document-rules.ts: "a person's decision always beats the rule."
//
// 2. A ROW PUT OFF UNTIL LATER DOES NOT COUNT EITHER. rowsFor already hides a
//    deferred discharge until the loan is formally approved. If it were counted
//    while it was out of sight, the credit lane would never fill and nobody
//    would be able to see why.
//
// 3. MOVING THE CARD IS NOT A NEW IDEA. the-board-columns.ts has read the
//    Lending options lane off `docs_received_at` since 19 Nov - one press, by a
//    person, that says the documents are in. Lane 1 filling IS that press, made
//    by the portal instead of a human. So nothing new is invented here; a
//    thing that already existed stops needing somebody to remember it.

import { documentsFor, formallyApproved } from './document-rules'
import { progressOf, rowsFor, alreadyTold, type DocRow } from './document-progress'
import { theLanesOf, whatToTell, type TheLanes, type WhatToTell } from './which-lane'
import { laneOf as boardLaneOf } from './the-board-columns'

// The rows this deal is genuinely waiting on: ticked, not deferred, whether or
// not anybody has pressed request yet. A document we have decided we need is
// outstanding from the moment we decide it.
export function rowsWeAreWaitingOn(deal: any): DocRow[] {
  const list = documentsFor(deal)
  const rows = rowsFor(list.items, progressOf(deal), { formallyApproved: formallyApproved(deal) })
  return rows.filter(r => r.ticked)
}

export function lanesOnADeal(deal: any): TheLanes {
  const rows = rowsWeAreWaitingOn(deal)
  const inHand = new Set(rows.filter(r => !!r.receivedAt).map(r => r.key))
  return theLanesOf(rows, k => inHand.has(k))
}

export type TellOnThisDeal = WhatToTell & {
  // True when this exact thing has already been said about this deal. The
  // caller sends nothing; everything else here is still worth reading, because
  // the screen shows the same standing whether or not an email went.
  alreadySaid: boolean
  // Lane 1 filling is the "docs received" press. Only ever true when the field
  // is empty, so pressing it twice is not possible and a date somebody set by
  // hand is never overwritten.
  setDocsReceivedAt: boolean
  lanes: TheLanes
}

export function whatToTellOnThisDeal(deal: any): TellOnThisDeal {
  const rows = rowsWeAreWaitingOn(deal)
  const inHand = new Set(rows.filter(r => !!r.receivedAt).map(r => r.key))
  const lanes = theLanesOf(rows, k => inHand.has(k))

  const w = whatToTell({
    keys: rows.map(r => r.key),
    isIn: k => inHand.has(k),
    boardLane: boardLaneOf(deal),
  })
  // whatToTell works off keys alone, so an added row would read as unplaced
  // there. Recompute the two answers from the lanes above, which do place it.
  const one = lanes.lanes.find(l => l.lane === 'credit_critical')?.complete === true
  const two = lanes.lanes.find(l => l.lane === 'simplify_compliance')?.complete === true
  const tell: WhatToTell['tell'] =
    !lanes.anyDocuments ? 'nobody'
    : !one ? 'nobody'
    : two ? 'ready_for_compliance'
    : 'credit_critical_in'

  const moveCardTo = tell === 'nobody' ? null : w.moveCardTo

  return {
    tell,
    moveCardTo,
    why: w.why,
    lanes,
    alreadySaid: tell !== 'nobody' && alreadyTold(progressOf(deal), tell),
    setDocsReceivedAt: moveCardTo === 'lo_us' && !deal?.docs_received_at,
  }
}
