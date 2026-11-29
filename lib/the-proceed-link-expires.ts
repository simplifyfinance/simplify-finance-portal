// A PROCEED LINK STOPS WORKING AFTER 60 DAYS.
//
// 27 Nov 2026. Lais dos Santos. The borrowing capacity email went out on
// 8 September. Kylie moved the deal back to Fact Find the same day and it sat
// there, parked, for eleven weeks. On 27 November at 4:14pm the client opened
// that September email and pressed Proceed.
//
// The portal did exactly what it was built to do: recorded her agreement, moved
// the deal to Lending Options, emailed the broker, and requested seven
// documents on SalesTrekker. Fabio: "How did that happen??? Nothing has been
// sent to her yet?"
//
// Something had been sent to her. Eleven weeks earlier.
//
// WHAT WAS ACTUALLY WRONG. The link never expired. A quote built in September,
// on September's rates, against September's figures, could still move a deal in
// late November - and the portal had no way to know the figures were stale,
// because nothing recorded that they were.
//
// Fabio chose 60 days.
//
// WHAT THIS DELIBERATELY DOES NOT DO.
//
// It does not refuse a client who has ALREADY agreed. Somebody re-opening their
// own confirmation months later still sees what they agreed to. Taking that
// away would be hiding a client's own record from them.
//
// It does not refuse the OFFICE. If a client rings in December about a
// September email, the team records it by hand exactly as before - they have
// spoken to the person, which is better evidence than a button press. Only the
// client-facing button is gated.
//
// It does not refuse a deal that was never sent one. No sent date means no
// email went out from here, so there is no link to expire and nothing to judge;
// behaviour is unchanged. A deal in that state has a different problem.
//
// AND IT WAS ASKED FOR WITHOUT THE OTHER HALF. The obvious companion rule -
// "a deal the team has moved backwards refuses an older link outright" - was
// offered and declined: "60 days dont worry about refusing". So a parked deal
// inside 60 days still accepts one. Written down because it is the next thing
// somebody will ask about.

export const PROCEED_LINK_DAYS = 60

const DAY = 24 * 60 * 60 * 1000

export type ProceedStage = 'BC' | 'LO'

/** When the email carrying this link was sent, or null if it never was. */
export function linkSentAt(deal: any, stage: ProceedStage): Date | null {
  const raw = stage === 'BC' ? deal?.bc_sent_at : deal?.lo_sent_at
  if (!raw) return null
  const d = new Date(String(raw))
  return Number.isNaN(d.getTime()) ? null : d
}

/** How many whole days ago it was sent. Null when it was never sent. */
export function daysSinceSent(deal: any, stage: ProceedStage, now: Date = new Date()): number | null {
  const sent = linkSentAt(deal, stage)
  if (!sent) return null
  return Math.floor((now.getTime() - sent.getTime()) / DAY)
}

/**
 * IS THIS LINK TOO OLD TO MOVE A DEAL?
 *
 * The 60 days are counted from the day the email was sent, not from when the
 * deal was built - the client's clock starts when it lands in their inbox.
 */
export function proceedLinkExpired(deal: any, stage: ProceedStage, now: Date = new Date()): boolean {
  const days = daysSinceSent(deal, stage, now)
  if (days === null) return false
  return days > PROCEED_LINK_DAYS
}

/**
 * THE WHOLE DECISION, IN ONE CALL, SO THE PAGE AND THE WRITE CANNOT DISAGREE.
 *
 * The page hides the button and the server refuses the press. Both ask this.
 * A screen that hides a button is a courtesy; the server refusing is the rule.
 */
export function proceedLinkIsLive(deal: any, stage: ProceedStage, by: 'client' | 'office',
                                  now: Date = new Date()): boolean {
  if (by === 'office') return true
  const already = stage === 'BC' ? !!deal?.client_proceeded : !!deal?.lo_client_proceeded
  if (already) return true
  return !proceedLinkExpired(deal, stage, now)
}

/** The month the email went out, as a client would say it. "September 2026". */
export function monthSent(deal: any, stage: ProceedStage): string {
  const when = linkSentAt(deal, stage)
  return when ? when.toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney', month: 'long', year: 'numeric',
  }) : ''
}

/**
 * WHAT THE CLIENT READS INSTEAD OF A BUTTON.
 *
 * Fabio's words, 29 Nov 2026, given verbatim and kept verbatim. Do not reword
 * this to sound friendlier: it is what the licensee is prepared to say to a
 * client about figures the business will not stand behind.
 *
 * NO FIGURE, NO BANK, NO LOAN AMOUNT. The page is reached by a link anybody
 * could be holding, and a stale quote is exactly the thing not to repeat on it.
 */
export function expiredWords(deal: any, stage: ProceedStage, now: Date = new Date()): {
  heading: string; body: string; action: string
} {
  const days = daysSinceSent(deal, stage, now)
  const month = monthSent(deal, stage)
  return {
    heading: 'These figures are out of date',
    body: `The figures were originally sent${month ? ` in ${month}` : ''}`
      + `${days !== null ? `, approximately ${days} days ago` : ''}. `
      + 'As interest rates and lender policies can change, we would prefer to review '
      + 'the numbers with you rather than have you rely on information that may no '
      + 'longer be current.',
    action: 'Please reply to the original email or give us a call, and we\u2019ll be '
      + 'happy to provide an updated assessment.',
  }
}

/**
 * AND THE OFFICE IS TOLD, BY EMAIL, NOT ONLY BY A FILE NOTE.
 *
 * Fabio, 29 Nov 2026: "draft a warning to us so we know she clicked on it".
 *
 * A client who presses Proceed and is turned away is the most interested
 * client on the book that day. A line in the file notes is a record; it is not
 * a prompt, and nobody reads the file of a deal that was parked in September.
 * This lands in an inbox while she is still at her desk.
 */
export function expiredBrokerEmail(deal: any, stage: ProceedStage, siteRoot: string,
                                   now: Date = new Date()): { subject: string; html: string } {
  const days = daysSinceSent(deal, stage, now)
  const month = monthSent(deal, stage)
  const what = stage === 'BC' ? 'borrowing capacity' : 'lending options'
  const name = String(deal?.deal_name || 'A deal').trim()
  const who = [deal?.clients?.first_name, deal?.clients?.last_name]
    .map((x: any) => String(x || '').trim()).filter(Boolean).join(' ') || 'The client'
  return {
    // THE SUBJECT IS THE NEWS. Somebody scanning an inbox has to see that a
    // live client is waiting, not that a system rejected something.
    subject: `${who} wants to go ahead \u2014 ${name} \u2014 call them`,
    html: `<p><strong>${who}</strong> pressed Proceed on the ${what} email`
      + `${month ? ` sent in ${month}` : ''}${days !== null ? `, ${days} days ago` : ''}.</p>`
      + `<p>It is more than ${PROCEED_LINK_DAYS} days old, so <strong>nothing on the deal `
      + `was changed</strong>. No stage moved, no documents were requested and no one else `
      + `was emailed. They were shown a page saying the figures are out of date and asking `
      + `them to call.</p>`
      + `<p><strong>They are waiting on us.</strong> Ring them and send fresh figures.</p>`
      + `<p><a href="${siteRoot}/deals/${deal?.id}">Open the deal</a></p>`,
  }
}

/** The line that goes on the deal when somebody is turned away. */
export function expiredFileNote(stage: ProceedStage, days: number | null): string {
  const what = stage === 'BC' ? 'borrowing capacity' : 'lending options'
  return `The client pressed Proceed on the ${what} email`
    + `${days !== null ? `, sent ${days} days ago` : ''}, and was shown the out-of-date page `
    + `instead. Nothing on the deal was changed. They were asked to call.`
}
