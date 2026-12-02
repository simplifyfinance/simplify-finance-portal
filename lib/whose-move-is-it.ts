// WHOSE MOVE IS IT, WHEN A DEAL GOES BACK A STAGE.
//
// 2 Dec 2026. Kylie Searle, forwarding one: "I don't think the CM needs this
// email?" The deal was Kelly Twyford, moved from Settled back to Settlement
// booked by Julian in settlements - and the email went to Mellissa, who is
// credit. Nothing on it was hers to act on. It even told her to "check with the
// broker whether this still needs working on", which is not her job either.
//
// She is right, and the rule was simply too blunt: the allocated credit officer
// was told about EVERY move back, at every stage.
//
// WHERE THE LINE IS. A credit assessor's work ends at formal approval. After
// that the deal is in the settlement run - Formal approval, Contracts returned,
// Settlement booked, Settled - which belongs to settlements.
//
//   A deal coming BACK to credit          they are told. It is theirs again.
//   A move inside the settlement run      they are not. It is housekeeping on
//                                         somebody else's board.
//
// NOT A LIST OF STAGES TO MAINTAIN. It reads PHASE_ORDER, so a stage added
// between lodgement and formal approval is on the credit side of this line
// without anybody remembering to come back here.
import { PHASE_ORDER, type Phase } from './deal-phase'

/** Everything from formal approval on is the settlement run. */
export function inTheSettlementRun(phase: any): boolean {
  const i = PHASE_ORDER.indexOf(phase as Phase)
  const formal = PHASE_ORDER.indexOf('formal')
  // 'lost' sits at the end of PHASE_ORDER and is not part of the run.
  return i >= formal && phase !== 'lost'
}

/**
 * DOES THE CREDIT ASSESSOR NEED TO HEAR ABOUT THIS MOVE?
 *
 * Only when it lands back in their half. Both ends inside the settlement run is
 * settlements tidying their own board.
 */
export function creditNeedsToKnow(from: any, to: any): boolean {
  return !(inTheSettlementRun(from) && inTheSettlementRun(to))
}

/** Said on screen to whoever moved it, so nobody wonders who was told. */
export function whoWasToldLine(from: any, to: any, name?: string | null): string {
  if (creditNeedsToKnow(from, to)) {
    return name ? `${name} has been told.` : ''
  }
  return 'This is a settlement move, so nobody in credit was emailed.'
}
