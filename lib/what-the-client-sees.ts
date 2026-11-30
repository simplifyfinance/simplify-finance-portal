// THE DOCUMENT LIST, AS THE CLIENT READS IT.
//
// The same list the Documents tab shows, with everything we think about it
// taken out. A client never sees "credit critical" or "SFG compliance" - those
// four decide what we chase and who we warn, and they stay on our side of the
// wall.
//
// NOR DOES ANYTHING ELSE ABOUT THE DEAL CROSS OVER. What a client component is
// given is printed into the page source, so this returns the name of each
// thing, one line about it, and whether it is in. No figures, no lender, no
// other applicant's details, no notes.
//
// TWO DOORS, ONE ROOM. The list is the DEAL's, not the person's: whoever opens
// their own link sees everything outstanding and can send any of it. A couple
// sort this out at the kitchen table - one finds the rates notice, the other
// photographs the licences - and neither should be told a document is not
// theirs to send.

import { documentsFor, formallyApproved } from './document-rules'
import { rowsFor, progressOf, type DocRow } from './document-progress'
import { dayMonth } from './same-date-everywhere'

export type ClientDoc = {
  key: string
  label: string
  detail?: string
  state: 'out' | 'in' | 'again'
  note?: string
}

export function whatTheClientSees(deal: any): ClientDoc[] {
  const list = documentsFor(deal)
  const rows = rowsFor(list.items, progressOf(deal), { formallyApproved: formallyApproved(deal) })

  return rows
    // ONLY WHAT WE ARE ACTUALLY ASKING FOR. A row somebody unticked is not
    // something to put in front of a client, and a row nobody has requested yet
    // is a decision we have not made.
    .filter(r => r.ticked && !!r.requestedAt)
    .map(toClient)
}

function toClient(r: DocRow): ClientDoc {
  if (r.receivedAt) {
    return {
      key: r.key,
      label: r.label,
      detail: r.detail,
      state: 'in',
      note: dayMonth(r.receivedAt),
    }
  }
  return { key: r.key, label: r.label, detail: r.detail, state: 'out' }
}

// How many are still to send, for the line at the top of their page.
export function stillToSend(docs: ClientDoc[]): number {
  return docs.filter(d => d.state !== 'in').length
}
