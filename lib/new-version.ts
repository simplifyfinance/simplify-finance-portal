// IS THE PORTAL ON SCREEN STILL THE ONE WE SHIPPED?
//
// 6 Oct 2026. Fabio ships four or five times a day. A tab left open keeps
// running the version it loaded, and there is nothing on the screen to say so -
// which is how he spent an afternoon on a dark mode button that was already
// fixed, and why the answer to every report became "did you hard refresh?".
//
// Nobody should have to be told to hard refresh. The portal asks whether the
// version it is running is still the current one, and when it is not, the
// sidebar says so. See docs/approved-looks/one-new-version.html, layout C.
//
// NOTHING HERE TOUCHES REACT, so the rules can be tested without a browser.

/** Stamped into the build by next.config.ts. 'dev' on a laptop. */
export const BUILD = process.env.NEXT_PUBLIC_BUILD_ID || 'dev'

/** Ask again on this cycle, and whenever the tab is looked at again. */
export const CHECK_MS = 5 * 60 * 1000

/**
 * AND ONCE A MINUTE ON THE SCREENS THAT RELOAD THEMSELVES - 4 Dec 2026.
 *
 * Five minutes is right for a page somebody is working in: the line appears,
 * they finish the sentence, they press it. It is too long for Today, which is
 * the screen two people read out loud to each other.
 *
 * Fabio and Kylie spent two hours on three files against five. The data was
 * identical and current on both screens; her tab was running the morning's
 * build, because a tab keeps the code it downloaded however often the data
 * refreshes.
 */
export const FAST_CHECK_MS = 60 * 1000

/**
 * WHICH SCREENS RELOAD THEMSELVES RATHER THAN ASKING.
 *
 * Today only, for now. It is read rather than written, it is the one two
 * people compare, and nothing on it is lost by reloading - the note boxes are
 * covered by somebodyIsTyping() below.
 *
 * A fact find, a BC, a compliance pack: never. Those reload when somebody
 * presses the button, because a sentence half typed is worth more than being
 * a minute newer.
 */
export function reloadsItself(path: unknown): boolean {
  const p = String(path ?? '').trim()
  return p === '/dashboard' || p.startsWith('/dashboard?')
}

/**
 * IS SOMEBODY MID-SENTENCE.
 *
 * The credit band carries a note box on every day of every assessor, and the
 * whole reason the old behaviour waited for a click is that reloading over
 * somebody's typing is unforgivable. So the automatic reload asks this first
 * and keeps asking until the answer is no.
 */
export function somebodyIsTyping(el: unknown): boolean {
  const node = el as { tagName?: unknown; isContentEditable?: unknown } | null
  if (!node) return false
  const tag = String(node.tagName ?? '').toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return node.isContentEditable === true
}

/** Where the question is asked. */
export const VERSION_URL = '/api/version'

// THE RULE, AND EVERY WAY IT MUST SAY NO.
//
// A wrong "yes" is worse than a missed "no": it tells somebody mid-deal to
// reload for nothing. So anything uncertain - a missing answer, a blank, a
// laptop build, a request that came back as the login page - is NOT a new
// version.
export function isNewer(mine: unknown, theirs: unknown): boolean {
  if (typeof mine !== 'string' || typeof theirs !== 'string') return false
  const a = mine.trim(), b = theirs.trim()
  if (!a || !b) return false
  if (a === 'dev' || b === 'dev') return false   // nothing is shipped on a laptop
  return a !== b
}
