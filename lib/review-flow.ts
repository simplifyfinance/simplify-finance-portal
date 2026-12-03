import { createSupabaseAdmin } from './supabase-admin'
import { checkedWrite } from './checked-write'
import { everyRow } from './the-whole-book'
import { verifyReview, type ReviewPayload } from './review-link'
import {
  charitiesFrom, linksFor, counterIsPublic, counterLine,
  type Charity, type ReviewLinks, type ReviewRow,
} from './review-for-good'

// THE PAGE A CLIENT OPENS TO LEAVE A REVIEW.
//
// 3 Dec 2026. Read lib/the-client-pages-work-logged-out.test.ts before touching
// this. A CLIENT HAS NO SESSION - they have never logged in and never will - so
// the read AND the write both use createSupabaseAdmin(). Fixing one and not the
// other gives a client a page that looks fine and then tells them it could not
// be saved, which is exactly the 23 September bug.
//
// ONLY WHAT THE PAGE DRAWS.
//
// Reading with the admin key ignores row level security, so the SELECT is the
// only thing deciding what somebody holding a link could see. This page needs
// to know one thing about the row: has it already been answered. It never reads
// the deal at all - the greeting, the brand and the broker's name are inside the
// signed token, which is maths a stranger cannot forge.

const txt = (v: any) => String(v ?? '').trim()

export type ReviewView = {
  payload: ReviewPayload
  done: boolean
  stars: number | null
  charityChosen: string
  charities: Charity[]
  links: ReviewLinks
  counter: string          // '' when the total is switched off, which is the default
}

export type Loaded = { ok: true; view: ReviewView } | { ok: false }

async function settingsRow(admin: any) {
  const { data } = await admin.from('settings')
    .select('review_counter_public, review_charities, review_links')
    .eq('id', 'singleton').maybeSingle()
  return data || {}
}

export async function loadReview(token: string): Promise<Loaded> {
  const payload = verifyReview(token)
  if (!payload) return { ok: false }

  const admin = createSupabaseAdmin()
  const { data: row, error } = await admin.from('reviews')
    .select('id, reviewed_at, stars, charity, posted_to')
    .eq('id', payload.reviewId).maybeSingle()
  // A row that is not there is a link for a review somebody deleted or never
  // created. Fail closed - a blank greeting is worse than a 404.
  if (error || !row) return { ok: false }

  const settings = await settingsRow(admin)

  // THE COUNTER IS OFF UNTIL FABIO SAYS OTHERWISE, so this read only happens
  // when it is on. Paged, because scripts/check-the-whole-book.sh is right that
  // an unpaged read is fine at 88 rows and silently short at a thousand.
  let counter = ''
  if (counterIsPublic(settings)) {
    const { rows, error: countError } = await everyRow<ReviewRow>((from, to) => admin
      .from('reviews').select('reviewed_at, donation_cents')
      .not('reviewed_at', 'is', null).order('id').range(from, to))
    // A counter we cannot count is a counter we do not show. Never a zero -
    // "0 clients have done this" is worse than saying nothing at all.
    counter = countError ? '' : counterLine(rows)
  }

  return {
    ok: true,
    view: {
      payload,
      done: Boolean(row.reviewed_at),
      stars: row.stars ?? null,
      charityChosen: txt(row.charity),
      charities: charitiesFrom(settings),
      links: linksFor(settings, payload.brand),
      counter,
    },
  }
}

export type Submission = { charity: string; stars: number; words: string }

export type Saved = { ok: true } | { ok: false; error: string }

const TROUBLE = 'We could not save that. Give us a call and we will take it down ourselves.'

export async function saveReview(token: string, given: Submission): Promise<Saved> {
  const payload = verifyReview(token)
  if (!payload) return { ok: false, error: TROUBLE }

  const admin = createSupabaseAdmin()
  const settings = await settingsRow(admin)

  // A CHOICE THAT IS NOT ON THE PAGE IS NOT A CHOICE. The charity arrives from
  // a browser, so it is checked against the ones this portal actually offers
  // rather than written down as typed.
  const charity = charitiesFrom(settings).find(c => c.key === txt(given?.charity))
  if (!charity) return { ok: false, error: TROUBLE }

  const stars = Math.round(Number(given?.stars))
  if (!(stars >= 1 && stars <= 5)) return { ok: false, error: TROUBLE }

  const words = txt(given?.words).slice(0, 4000)

  // ONE USE, DECIDED BY THE ROW AND NOT BY THE LINK.
  //
  // `.is('reviewed_at', null)` is the whole of it. A forwarded link, a double
  // tap, a second person in the same inbox - all of them match the row that has
  // already been answered, update nothing, and checkedWrite says so rather than
  // reporting a success that did not happen.
  const trouble = await checkedWrite(
    admin.from('reviews')
      .update({ reviewed_at: new Date().toISOString(), stars, words, charity: charity.key })
      .eq('id', payload.reviewId)
      .is('reviewed_at', null),
    'Your review',
  )
  if (trouble) return { ok: false, error: TROUBLE }
  return { ok: true }
}

/**
 * WHICH DOOR THEY WENT OUT OF, recorded for the Reviews tab.
 *
 * Never blocks the client: if it fails they have already done the thing that
 * mattered. It writes one word to one column on one row, and only on a row that
 * has already been answered - the buttons do not exist before that, so a call
 * arriving any earlier is not a client.
 */
export async function recordPosted(token: string, where: 'google' | 'productreview'): Promise<void> {
  if (where !== 'google' && where !== 'productreview') return
  const payload = verifyReview(token)
  if (!payload) return
  const admin = createSupabaseAdmin()
  // fire-and-forget: which door they went out of is a note for the Reviews tab,
  // not a control. The client has already left for Google by the time this runs
  // and the review itself is safely recorded. A failure here loses one word of
  // reporting and costs the client nothing, so there is nobody to tell.
  await admin.from('reviews').update({ posted_to: where })
    .eq('id', payload.reviewId)
    .not('reviewed_at', 'is', null)
}
