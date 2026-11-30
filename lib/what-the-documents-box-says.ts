// WHAT THE DOCUMENTS BOX SAYS ABOUT THE FOUR LANES.
//
// The strip at the top of the box, and the one line under it saying who has
// been told. Pure, so the screen has no rules of its own to get wrong and the
// rules can be tested without rendering anything.
//
// WHY THE SCREEN WORKS THIS OUT AGAIN RATHER THAN BEING TOLD.
//
// app/api/lane-check/route.ts decides whether to send. It runs after a change,
// on a server, and answers one question once. The box is opened by people at
// all hours and has to answer a different question - where does this deal
// stand, right now, and has anybody been told. Reading a stored copy of the
// route's answer would be a second version of the truth that drifts the first
// time a send fails. Both read the same two things instead: the lanes, and
// `told` on the deal.

import { whatToTellOnThisDeal } from './the-lanes-on-a-deal'
import { progressOf } from './document-progress'
import type { TheLanes } from './which-lane'

export type BoxLine =
  | { kind: 'nothing' }
  | { kind: 'told'; what: 'credit_critical_in' | 'ready_for_compliance'; at: string }
  // Every document is in and the email has not gone, because there is nobody
  // to send it to. The deal is fine; it is waiting on us, not on the client.
  | { kind: 'held'; why: string }

export const TOLD_WORDS: Record<string, string> = {
  credit_critical_in: 'Credit has been told the documents are in.',
  ready_for_compliance: 'Credit and the broker have been told the file is ready for compliance.',
}

export function whatTheBoxSays(deal: any): { lanes: TheLanes; line: BoxLine } {
  const v = whatToTellOnThisDeal(deal)
  const told = progressOf(deal).told || {}

  // THE LATEST THING SAID, not the first. A deal that has had both emails
  // should read as ready for compliance, which is where it actually is.
  const latest = told['ready_for_compliance'] ? 'ready_for_compliance'
    : told['credit_critical_in'] ? 'credit_critical_in'
    : null
  if (latest) {
    return { lanes: v.lanes, line: { kind: 'told', what: latest as any, at: told[latest].at } }
  }

  if (v.tell !== 'nobody' && !deal?.assigned_credit_officer) {
    return { lanes: v.lanes, line: { kind: 'held',
      why: 'No credit assessor is allocated to this deal, so there is nobody to tell. The email will send itself the moment one is.' } }
  }

  return { lanes: v.lanes, line: { kind: 'nothing' } }
}
