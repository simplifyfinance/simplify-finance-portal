// REVIEW FOR GOOD.
//
// 3 Dec 2026. A client is asked how we did. Whatever they say, we donate $25 to
// a children's charity they choose. If they rated us four or five, we then ask
// them to post it on Google - or on ProductReview, for the half with no Gmail.
//
// Fabio, 2 Dec: "the donation happens regardless. I just want them to, if it's a
// 4 or more, to give us a shout out."
//
// ---------------------------------------------------------------------------
// NOTHING IN HERE SENDS ANYTHING
// ---------------------------------------------------------------------------
//
// Fabio, 3 Dec: "the trigger in formal and settlements is a reminder to the team
// to send as sometimes we dont want to send - message is our team will call
// always ask for reviews".
//
// So this file answers questions and the screens act on the answers. The portal
// reminds, shows and records; a person rings the client, decides it is a good
// idea, and presses the button. A deal nobody asks about goes quiet by itself
// after CHASE_DAYS and never turns red.
//
// ---------------------------------------------------------------------------
// ONE ROW PER ASK. ONE ASK PER ADDRESS.
// ---------------------------------------------------------------------------
//
// "per review so joint application email both applicants the same time" - so a
// couple asked at formal and again at settlement is four rows and four lots of
// $25, and the pair are written to at the same moment rather than one at a time.
//
// But two applicants who share one address are one inbox. Sending the same email
// twice to the same place, and owing $50 for the one reply that comes back, is
// not what "both applicants" meant. So the list is de-duplicated by address, the
// same way clientEmails() has done it for months, and the panel says so.
//
// ---------------------------------------------------------------------------
// ASKED TWICE IS NOT COUNTED TWICE
// ---------------------------------------------------------------------------
//
// "portal track if that person already did tho and flag so it doesnt affect
// coversion numbers per broker". A client who reviewed at formal is asked again
// at settlement and still earns their $25 - the money counts every ask. Their
// broker's conversion rate counts the person once, because asking a willing
// client a second time should not look like a miss.
import { reached } from './the-seven-steps'
import { looksLikeEmail } from './other-side'
import { OFFICE } from './same-date-everywhere'

const txt = (v: any) => String(v ?? '').trim()

/** $25, in cents, because money is never a float. */
export const DONATION_CENTS = 2500

/**
 * How long a deal stays on the morning list before it goes quiet.
 *
 * Fabio, 3 Dec: "if one of these is a client we would rather not ask, leave it".
 * A list that keeps naming a deal nobody intends to action is a list people stop
 * reading - the same reason QUIET_AFTER_SETTLEMENT exists on the loan id chase.
 */
export const CHASE_DAYS = 14

export type ReviewStage = 'formal' | 'settlement'

export type ReviewRow = {
  id?: string
  deal_id?: string
  client_id?: string | null
  applicant_name?: string
  applicant_email?: string
  brand?: string | null
  broker_key?: string | null
  stage?: string
  asked_at?: string
  asked_by?: string | null
  reviewed_at?: string | null
  stars?: number | null
  words?: string | null
  charity?: string | null
  posted_to?: string | null
  donation_cents?: number | null
  donated_at?: string | null
  donation_ref?: string | null
  repeat_of?: string | null
}

export type Recipient = { name: string; firstName: string; email: string }

/**
 * WHO GETS ASKED ON THIS DEAL.
 *
 * The fact find is where applicants live - applicantsOf() and clientEmails()
 * have both read it for months. This pairs the two, because an ask needs a name
 * AND an address on the same person, and neither of those functions carries both.
 */
export function reviewRecipientsOf(deal: any): Recipient[] {
  const ff = deal?.fact_find_data || {}
  const out: Recipient[] = []
  const seen = new Set<string>()

  const add = (first: any, last: any, email: any) => {
    const e = txt(email)
    if (!looksLikeEmail(e)) return
    const key = e.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    const firstName = txt(first)
    const name = `${firstName} ${txt(last)}`.trim()
    out.push({ name: name || firstName || e, firstName: firstName || name || e, email: e })
  }

  for (const a of (ff.applicants || [])) add(a?.firstName, a?.lastName, a?.emailPersonal)
  if (out.length === 0) add(deal?.clients?.first_name, deal?.clients?.last_name, deal?.clients?.email)
  return out
}

/** Two applicants, one inbox. Worth saying on the screen rather than silently halving. */
export function sharesAnAddress(deal: any): boolean {
  const ff = deal?.fact_find_data || {}
  const named = (ff.applicants || []).filter((a: any) => txt(a?.firstName) || txt(a?.lastName))
  return named.length > reviewRecipientsOf(deal).length
}

/** A calendar month in Sydney, as YYYY-MM. Vercel runs UTC; a December donation
 *  run must not land in November because the server is eleven hours behind. */
export function officeMonth(v: any, now: Date = new Date()): string {
  const d = v ? new Date(txt(v)) : now
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', { timeZone: OFFICE, year: 'numeric', month: '2-digit' })
    .format(d).slice(0, 7)
}

function daysBetween(from: any, to: Date): number | null {
  const a = new Date(txt(from))
  if (Number.isNaN(a.getTime())) return null
  return Math.floor((to.getTime() - a.getTime()) / 86400000)
}

// ---------------------------------------------------------------------------
// WHAT THE PANEL ON A DEAL SHOWS
// ---------------------------------------------------------------------------

export type PersonState = {
  recipient: Recipient
  asked: ReviewRow | null        // the ask for THIS stage, if it went out
  reviewed: ReviewRow | null     // the most recent review by this person, any stage
  alreadyReviewed: boolean       // reviewed at an earlier stage, so a second ask is a repeat
}

const sameAddress = (a: any, b: any) => txt(a).toLowerCase() === txt(b).toLowerCase()

export function panelFor(deal: any, rows: ReviewRow[], stage: ReviewStage): PersonState[] {
  const mine = (rows || []).filter(r => !r.deal_id || r.deal_id === deal?.id)
  return reviewRecipientsOf(deal).map(recipient => {
    const theirs = mine.filter(r => sameAddress(r.applicant_email, recipient.email))
    const asked = theirs.find(r => r.stage === stage) || null
    const reviewedRows = theirs.filter(r => r.reviewed_at)
      .sort((x, y) => txt(y.reviewed_at).localeCompare(txt(x.reviewed_at)))
    const reviewed = reviewedRows[0] || null
    const alreadyReviewed = reviewedRows.some(r => r.stage !== stage)
    return { recipient, asked, reviewed, alreadyReviewed }
  })
}

/** "Not asked yet" / "1 of 2 reviewed" / "Asked, nothing back". The one line at
 *  the top of the panel, which is what somebody reads before anything else. */
export function panelSummary(states: PersonState[]): string {
  if (states.length === 0) return 'No address on file'
  const asked = states.filter(s => s.asked).length
  const reviewed = states.filter(s => s.reviewed).length
  if (asked === 0) return 'Not asked yet'
  if (reviewed === 0) return states.length === 1 ? 'Asked, nothing back' : 'Asked, nothing back yet'
  return `${reviewed} of ${states.length} reviewed`
}

/** Which stage this deal is up to for the purposes of asking. Null until formal. */
export function stageOf(deal: any): ReviewStage | null {
  if (reached(deal, 'settled')) return 'settlement'
  if (reached(deal, 'formal')) return 'formal'
  return null
}

// ---------------------------------------------------------------------------
// THE MORNING LIST
// ---------------------------------------------------------------------------

export type DueRow = { deal: any; stage: ReviewStage; since: number }

/**
 * DEALS THAT REACHED A STAGE AND WERE NEVER ASKED.
 *
 * It names the deals. Never "3 reviews outstanding" - a count is a thing
 * somebody then has to go and investigate, which is the screen this replaces.
 */
export function dueForAsk(
  deals: any[],
  rowsByDeal: Record<string, ReviewRow[]>,
  today: Date = new Date(),
): DueRow[] {
  const out: DueRow[] = []
  for (const deal of deals || []) {
    const stage = stageOf(deal)
    if (!stage) continue
    const rows = rowsByDeal[txt(deal?.id)] || []
    if (rows.some(r => r.stage === stage)) continue          // already asked for this stage
    // NOBODY TO WRITE TO - but only when we actually looked.
    //
    // The morning list reads a few columns off every deal and deliberately does
    // NOT read fact_find_data: that blob is 3,575 kB across the book and this
    // list needs four facts. A deal row that was never given a fact find cannot
    // be judged on whether it has an address, so it stays on the list and the
    // panel says "no address on file" when somebody opens it. Judging it here
    // would silently empty the list for every caller that reads it cheaply.
    const looked = deal && Object.prototype.hasOwnProperty.call(deal, 'fact_find_data')
    if (looked && reviewRecipientsOf(deal).length === 0) continue
    // THE REAL COLUMNS, CHECKED AGAINST docs/deals-columns.txt. A date this
    // file invents reads as undefined, every deal falls back to the same
    // fallback, and the list quietly names the wrong things forever.
    const on = stage === 'settlement'
      ? (deal?.settled_at || deal?.confirmed_settlement_date || deal?.settlement_updated_at)
      : (deal?.formal_approval_at || deal?.settlement_updated_at)
    const since = daysBetween(on, today)
    if (since === null || since > CHASE_DAYS) continue        // gone quiet on its own
    out.push({ deal, stage, since: Math.max(since, 0) })
  }
  return out.sort((a, b) => b.since - a.since)
}

// ---------------------------------------------------------------------------
// THE MONEY
// ---------------------------------------------------------------------------

export const isOwed = (r: ReviewRow) => Boolean(r?.reviewed_at) && !r?.donated_at

export type Tally = {
  people: number
  cents: number
  byCharity: { charity: string; people: number; cents: number }[]
  rows: ReviewRow[]
}

const centsOf = (r: ReviewRow) => Number(r?.donation_cents ?? DONATION_CENTS) || 0

export function tally(rows: ReviewRow[]): Tally {
  const list = (rows || []).filter(Boolean)
  const by = new Map<string, { people: number; cents: number }>()
  let cents = 0
  for (const r of list) {
    cents += centsOf(r)
    const k = txt(r.charity) || 'unallocated'
    const at = by.get(k) || { people: 0, cents: 0 }
    at.people += 1
    at.cents += centsOf(r)
    by.set(k, at)
  }
  return {
    people: list.length,
    cents,
    byCharity: [...by.entries()].map(([charity, v]) => ({ charity, ...v }))
      .sort((a, b) => b.cents - a.cents),
    rows: list,
  }
}

/** Everything reviewed and not yet paid, whatever month it landed in. An unpaid
 *  October is supposed to keep showing up in December. */
export const owed = (rows: ReviewRow[]): Tally => tally((rows || []).filter(isOwed))

/** One month of it, read in Sydney. */
export const owedForMonth = (rows: ReviewRow[], ym: string): Tally =>
  tally((rows || []).filter(r => isOwed(r) && officeMonth(r.reviewed_at) === ym))

export function money(cents: number): string {
  const n = Math.round(Number(cents) || 0) / 100
  return '$' + n.toLocaleString('en-AU', { minimumFractionDigits: n % 1 ? 2 : 0,
                                           maximumFractionDigits: 2 })
}

// ---------------------------------------------------------------------------
// WHAT EACH BROKER IS GETTING
// ---------------------------------------------------------------------------

export type BrokerRate = {
  brokerKey: string; brand: string
  asked: number; reviewed: number; rate: number
  stars: number; cents: number
}

/**
 * COUNTED BY PERSON, NOT BY ASK.
 *
 * A client asked at formal and again at settlement is one person who was asked.
 * If they reviewed once, that broker is one from one - not one from two. Fabio
 * was explicit that a second ask must not drag the number down.
 */
export function brokerRates(rows: ReviewRow[]): BrokerRate[] {
  type Bucket = {
    asked: Set<string>; reviewed: Set<string>
    brand: string; stars: number[]; cents: number
  }
  const byBroker = new Map<string, Bucket>()
  for (const r of rows || []) {
    const k = txt(r.broker_key)
    if (!k) continue
    const who = txt(r.applicant_email).toLowerCase()
    if (!who) continue
    const at = byBroker.get(k)
      || { asked: new Set<string>(), reviewed: new Set<string>(), brand: '', stars: [], cents: 0 }
    at.asked.add(who)
    if (!at.brand) at.brand = txt(r.brand)
    if (r.reviewed_at) {
      at.reviewed.add(who)
      // RAISED COUNTS EVERY ASK, the rate counts every person. The money is per
      // review and the rate is per client - see the note at the top of this file.
      at.cents += centsOf(r)
      const n = Number(r.stars)
      if (n >= 1 && n <= 5) at.stars.push(n)
    }
    byBroker.set(k, at)
  }
  return [...byBroker.entries()]
    .map(([brokerKey, v]) => ({
      brokerKey,
      brand: v.brand,
      asked: v.asked.size,
      reviewed: v.reviewed.size,
      rate: v.asked.size ? Math.round((v.reviewed.size / v.asked.size) * 100) : 0,
      stars: v.stars.length
        ? Math.round((v.stars.reduce((a, b) => a + b, 0) / v.stars.length) * 10) / 10 : 0,
      cents: v.cents,
    }))
    .sort((a, b) => b.reviewed - a.reviewed || b.rate - a.rate)
}

// ---------------------------------------------------------------------------
// THE FOUR NUMBERS AT THE TOP
// ---------------------------------------------------------------------------

export type Headline = {
  asked: number          // people
  reviewed: number       // people
  rate: number
  stars: number
  posted: number
  google: number
  productreview: number
  donatedCents: number
  owedCents: number
  owedPeople: number
}

export function headline(rows: ReviewRow[]): Headline {
  const list = rows || []
  const asked = new Set<string>()
  const answered = new Set<string>()
  const stars: number[] = []
  let google = 0, productreview = 0, donated = 0, owedCents = 0, owedPeople = 0
  for (const r of list) {
    const who = txt(r.applicant_email).toLowerCase()
    if (who) asked.add(who)
    if (!r.reviewed_at) continue
    if (who) answered.add(who)
    const n = Number(r.stars)
    if (n >= 1 && n <= 5) stars.push(n)
    if (r.posted_to === 'google') google += 1
    if (r.posted_to === 'productreview') productreview += 1
    if (r.donated_at) donated += centsOf(r)
    else { owedCents += centsOf(r); owedPeople += 1 }
  }
  return {
    asked: asked.size,
    reviewed: answered.size,
    rate: asked.size ? Math.round((answered.size / asked.size) * 100) : 0,
    stars: stars.length
      ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10 : 0,
    posted: google + productreview,
    google, productreview,
    donatedCents: donated,
    owedCents, owedPeople,
  }
}

/** The names on your clipboard for the transfer reference, grouped by cause. */
export function namesForTransfer(rows: ReviewRow[], settings: any): string {
  const t = owed(rows)
  return t.byCharity.map(c => {
    const who = t.rows.filter(r => txt(r.charity || 'unallocated') === c.charity)
      .map(r => txt(r.applicant_name)).filter(Boolean)
    return `${charityName(settings, c.charity)} — ${money(c.cents)}\n${who.join(', ')}`
  }).join('\n\n')
}

// ---------------------------------------------------------------------------
// THE CHARITIES, AND WHERE THE REVIEW GOES
// ---------------------------------------------------------------------------
//
// Both are settings, not code. Fabio spent 3 Dec deciding whether Bear Cottage
// stays, and a charity swap should be a Tuesday afternoon rather than a ship.

export type Charity = { key: string; name: string; line: string; learnUrl: string; colour: string }

export const CHARITY_FALLBACK: Charity[] = [
  { key: 'bear_cottage', name: 'Bear Cottage, Manly',
    line: 'Australia’s only children’s hospice. Families stay free, for as long as they need.',
    learnUrl: 'https://bearcottage.schn.health.nsw.gov.au/', colour: '#FC0962' },
  { key: 'schf_randwick', name: 'Sydney Children’s Hospital, Randwick',
    line: 'Treatment, equipment and research for the kids who come through its doors.',
    learnUrl: 'https://www.schf.org.au/about-us', colour: '#8A2A82' },
]

// ---------------------------------------------------------------------------
// THEIR LOGO, NOT TWO LETTERS
// ---------------------------------------------------------------------------
//
// 3 Dec 2026. Fabio sent the Bear Cottage logo the day before - "cna you use
// their bear on the logo" - and the bear got as far as a mock and no further.
// The client page has been drawing the letters BC in a pink square ever since,
// which is the one screen a client actually sees.
//
// IT HANGS OFF THE KEY, IT IS NOT STORED. The charities are settings, which is
// right - swapping one should be a Tuesday afternoon, not a ship. But a file in
// public/ is not a setting, and a path saved in JSON is a path that outlives the
// file. So the picture is looked up by key in code: a charity somebody adds
// tomorrow has no file, gets no picture, and shows its colour, exactly as this
// screen did before there was a bear.

export const CHARITY_LOGOS: Record<string, string> = {
  bear_cottage: '/charity-bear-cottage.png',
}

export const logoFor = (key: any): string => CHARITY_LOGOS[String(key || '')] || ''


// AND THE LETTERS, FOR A CAUSE WE HAVE NO PICTURE OF.
//
// 3 Dec 2026. The screen Fabio approved had a purple square with SCHF written
// in it. Putting the bear in, I replaced those letters with an empty square and
// called it done. Fabio: "the letters you had on the mock was good".
//
// They are keyed the same way the pictures are, for the same reason: a charity
// is a setting and can be renamed, and initials worked out from a name give
// SCHR for "Sydney Children's Hospital, Randwick", which is not what anybody
// calls them. A cause nobody has written letters for still falls back to its
// initials, so a new one is never blank.

export const CHARITY_MARKS: Record<string, string> = {
  schf_randwick: 'SCHF',
}

/** The two or four letters on a cause with no picture. Never blank. */
export function markFor(key: any, name?: any): string {
  const set = CHARITY_MARKS[String(key || '')]
  if (set) return set
  const words = String(name || '').replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean)
  const letters = words.slice(0, 2).map(w => w[0].toUpperCase()).join('')
  return letters || '?'
}


// ---------------------------------------------------------------------------
// THE RUNNING TOTAL
// ---------------------------------------------------------------------------
//
// Fabio, 3 Dec: "Add the view to the portal how we track when we publish the
// donations on the bottom of the come."
//
// THREE NUMBERS AND THEY DO NOT MEAN THE SAME THING. Raised is what has been
// promised to a client, the moment they reviewed. Paid is what has left the
// bank. The gap between them is what Fabio owes right now, and it is the only
// one of the three anybody can be embarrassed by, so it is never folded in.
//
// IT COUNTS REVIEWS, NOT PAYMENTS - same rule as the line a client reads, so
// the screen and the page can never disagree about what has been raised.

export type RunningTotal = {
  people: number
  raisedCents: number
  paidCents: number
  owedCents: number
}

export function runningTotal(rows: ReviewRow[]): RunningTotal {
  const done = (rows || []).filter(r => r.reviewed_at)
  let paid = 0
  let owing = 0
  for (const r of done) {
    if (r.donated_at) paid += centsOf(r)
    else owing += centsOf(r)
  }
  return { people: done.length, raisedCents: paid + owing, paidCents: paid, owedCents: owing }
}


export function charitiesFrom(settings: any): Charity[] {
  const raw = settings?.review_charities
  const list = Array.isArray(raw) ? raw : []
  const clean = list
    .map((c: any, i: number) => ({
      key: txt(c?.key) || `charity_${i + 1}`,
      name: txt(c?.name),
      line: txt(c?.line),
      learnUrl: txt(c?.learnUrl),
      colour: txt(c?.colour) || '#107EA8',
    }))
    .filter((c: Charity) => c.name)
  return clean.length ? clean : CHARITY_FALLBACK
}

export const charityName = (settings: any, key: any): string =>
  charitiesFrom(settings).find(c => c.key === txt(key))?.name || txt(key)

export type ReviewLinks = {
  google: string
  productreview: string
  /** WHERE YOU GO TO REPLY, which is not where a client goes to write.
    *
    * 3 Dec 2026. The write links send a client to a review box. Replying
    * happens in the business dashboard, behind a login that is ours - a
    * different address entirely, and the reason a single link could not do
    * both. Blank falls back to the dashboard's front door, which still beats
    * hunting for it. */
  googleReplies: string
  productreviewReplies: string
}

/** Google Business Profile, and ProductReview's own business dashboard. Used
 *  when a brand has not been given its own, which is most of the time. */
export const REPLY_FALLBACK = {
  google: 'https://business.google.com/reviews',
  productreview: 'https://www.productreview.com.au/business',
}

/** Per brand, because Navigate has its own Google listing and its own
 *  ProductReview page. A brand with nothing set gets empty strings, and the
 *  screen that would have shown the button shows nothing instead. */
export function linksFor(settings: any, brand: any): ReviewLinks {
  const all = settings?.review_links || {}
  const one = all?.[txt(brand).toLowerCase()] || {}
  return {
    google: txt(one?.google),
    productreview: txt(one?.productreview),
    googleReplies: txt(one?.googleReplies) || REPLY_FALLBACK.google,
    productreviewReplies: txt(one?.productreviewReplies) || REPLY_FALLBACK.productreview,
  }
}

/**
 * ONE CLICK FROM A REVIEW TO THE PLACE YOU ANSWER IT.
 *
 * 3 Dec 2026. Fabio asked whether we can reply to a review. Publicly, not from
 * in here - that needs Google Business Profile API access, OAuth onto the
 * account and a verified listing, which is a project rather than a feature. So
 * this is the cheap half: the review says where it was posted, and this turns
 * that into a link straight to the dashboard where it can be answered.
 *
 * A REVIEW NOBODY POSTED HAS NOWHERE TO REPLY. Three stars and under are never
 * asked to post anywhere, so they return null - and the screen offers a phone
 * call instead, which is the right answer for one of those anyway.
 */
export function replyLink(settings: any, row: ReviewRow): { url: string; where: string } | null {
  const posted = txt(row?.posted_to)
  if (posted !== 'google' && posted !== 'productreview') return null
  const links = linksFor(settings, row?.brand)
  return posted === 'google'
    ? { url: links.googleReplies, where: 'Google' }
    : { url: links.productreviewReplies, where: 'ProductReview' }
}

// ---------------------------------------------------------------------------
// THE COUNTER ON THE CLIENT PAGE
// ---------------------------------------------------------------------------
//
// Off until Fabio says otherwise - "I want the donations to be meaningful enough
// to then start obviously promoting how much we have donated". It counts REVIEWS,
// not payments, so somebody who leaves one today is in the number today rather
// than after the month closes.

export const counterIsPublic = (settings: any): boolean => settings?.review_counter_public === true

export function counterLine(rows: ReviewRow[]): string {
  const done = (rows || []).filter(r => r.reviewed_at)
  if (done.length === 0) return ''
  const t = tally(done)
  const who = t.people === 1 ? '1 client has done this' : `${t.people} clients have done this`
  return `So far ${who} — ${money(t.cents)} between the two causes.`
}
