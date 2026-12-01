// THE DEAL CHANGED AFTER IT WENT TO COMPLIANCE. TELL SOMEBODY.
//
// Kimberly Hennessy & Rhys Campbell 2026, 1 Dec 2026. The deal was unlocked and
// edited after pre-approval because the clients wanted a larger amount - and
// then there was nothing to press. Compliance had already been pushed, so the
// button that does it was inert, and nothing anywhere could say "this is not
// the deal you were given".
//
// Cath's workaround was three people and a phone call: she told Mel, Mel
// checked the documents, Mel told Ellesse, Ellesse pulled the new handover out
// of the portal. It worked, and it worked because Cath was watching.
//
// WHY THE BUTTON WAS INERT, AND WHY IT STAYS THAT WAY. Pressing push a second
// time asks SalesTrekker to CREATE the card, which is how a deal ends up on two
// cards and two people work it. So that one still only fires once.
//
// This is a different thing with a different sentence: nothing is created,
// nobody is allocated, and the person already holding the pack is told that
// what they are holding is out of date. Cath's own words: "a changes push that
// notifies offshore of changes only".
//
// IT SAYS WHAT WE KNOW AND NOT WHAT WE DO NOT. The portal records that a deal
// was touched, not what was typed. So the email says when it changed and asks
// them to pull the handover again - it does not invent a list of changes it
// cannot see.

const txt = (v: any) => String(v ?? '').trim()
const at = (v: any): number | null => {
  const s = txt(v)
  if (!s) return null
  const t = new Date(s).getTime()
  return Number.isFinite(t) ? t : null
}

export type Changed =
  | { changed: false; why: string }
  | { changed: true; completedAt: string; touchedAt: string; tellName: string; tellId: string }

// A MINUTE OF SLACK, because marking compliance complete IS a change to the
// deal. Without it every deal would claim it had changed the moment it was
// pushed, and a warning that is always on is a warning nobody reads.
const SETTLE_MS = 60_000

export function changedSinceCompliance(deal: any): Changed {
  const completed = at(deal?.compliance_completed_at)
  if (completed === null) {
    return { changed: false, why: 'compliance has not been pushed yet' }
  }

  const touched = at(deal?.last_touched_at)
  if (touched === null) {
    return { changed: false, why: 'nothing has been touched since' }
  }

  if (touched <= completed + SETTLE_MS) {
    return { changed: false, why: 'nothing has been touched since' }
  }

  return {
    changed: true,
    completedAt: txt(deal?.compliance_completed_at),
    touchedAt: txt(deal?.last_touched_at),
    // WHOEVER IS HOLDING THE PACK, not whoever pushed it. The pack moves
    // between people - see app/api/reassign-compliance-pack - and telling the
    // person who pushed it a fortnight ago tells nobody useful.
    tellName: txt(deal?.compliance_pack_user_name),
    tellId: txt(deal?.compliance_pack_user_id),
  }
}

// THE BUTTON'S OWN SENTENCE, or empty when there is no button.
export function tellThemItChanged(deal: any): string {
  const c = changedSinceCompliance(deal)
  if (!c.changed) return ''
  return c.tellName
    ? `This deal has been edited since compliance was pushed. Tell ${c.tellName}.`
    : 'This deal has been edited since compliance was pushed, and nobody is holding the pack.'
}

// What the email says, built here so the route and the screen cannot disagree
// about it. Never a list of changes: the portal knows a deal was touched, not
// what was typed in it.
export function whatToSay(deal: any, dealName: string): { subject: string; lines: string[] } {
  const c = changedSinceCompliance(deal)
  const when = c.changed ? friendly(c.touchedAt) : ''
  return {
    subject: `Changed since handover — ${dealName}`,
    lines: [
      'This deal has been edited since the handover you were given.',
      when ? `The last change was ${when}.` : '',
      'Please pull the handover documents again from the portal before you finish the '
        + 'compliance. The ones you have are out of date.',
      'Nothing else has moved. The deal is still yours and nothing has been reallocated.',
    ].filter(Boolean),
  }
}

function friendly(iso: string): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  return d.toLocaleString('en-AU', {
    day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
    timeZone: 'Australia/Sydney',
  })
}
