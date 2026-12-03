// WHAT THE REVIEW LINK CANNOT DO.
//
// 3 Dec 2026. Fabio: "make sure these links and all that are not an open gate
// back to the terminal. Remember, when we're building things, we need to lock
// them in to make sure they're safe and secure."
//
// The review page is the only page in this portal that a stranger can open
// while holding nothing but a URL. So this file is the list of things that URL
// cannot be made to do, and every one of them fails the ship.
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  signReview, verifyReview, hasExpired, daysOld, REVIEW_LINK_DAYS, type ReviewPayload,
} from './review-link'

beforeAll(() => {
  // The real secret is the service role key, which a test machine does not have
  // and must never need. Any secret proves the same thing: the signature holds
  // or it does not.
  process.env.READY_LINK_SECRET = process.env.READY_LINK_SECRET || 'test-secret-for-signing'
})

const root = join(__dirname, '..')
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8')
const flow = () => read('lib', 'review-flow.ts')

const payload = (over: Partial<ReviewPayload> = {}): ReviewPayload => ({
  reviewId: '11111111-1111-1111-1111-111111111111',
  dealId: '22222222-2222-2222-2222-222222222222',
  name: 'Sarah Whitfield', firstName: 'Sarah', email: 'sarah@example.com',
  brand: 'simplify', brokerKey: 'mark', brokerName: 'Mark Gallo',
  stage: 'formal', sentOn: new Date().toISOString().slice(0, 10),
  ...over,
})

describe('the link cannot be forged or edited', () => {
  it('a link we signed opens', () => {
    expect(verifyReview(signReview(payload()))?.reviewId).toBe(payload().reviewId)
  })

  it('changing one character kills it', () => {
    const token = signReview(payload())
    const bent = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a')
    expect(verifyReview(bent)).toBe(null)
  })

  // The whole point. Swap the row id for somebody else's and the signature no
  // longer matches, so a stranger cannot answer a review that is not theirs.
  it('pointing it at another row kills it', () => {
    const token = signReview(payload())
    const [body] = token.split('.')
    const other = Buffer.from(JSON.stringify(payload({ reviewId: 'someone-else' })))
      .toString('base64url')
    expect(verifyReview(`${other}.${token.split('.')[1]}`)).toBe(null)
    expect(body).not.toBe(other)
  })

  it('rubbish is rubbish', () => {
    for (const bad of ['', '.', 'a.b', 'not-a-token', '../../etc/passwd']) {
      expect(verifyReview(bad)).toBe(null)
    }
  })
})

describe('the link does not live forever', () => {
  it('is good for ninety days and no longer', () => {
    expect(REVIEW_LINK_DAYS).toBe(90)
    const now = new Date('2026-12-03T00:00:00Z')
    expect(hasExpired(payload({ sentOn: '2026-09-05' }), now)).toBe(false)   // 89 days
    expect(hasExpired(payload({ sentOn: '2026-09-04' }), now)).toBe(false)   // 90 days
    expect(hasExpired(payload({ sentOn: '2026-09-03' }), now)).toBe(true)    // 91 days
  })

  it('a link found in an old inbox opens nothing', () => {
    const old = signReview(payload({ sentOn: '2024-01-01' }))
    expect(verifyReview(old)).toBe(null)
  })

  // Unreadable is treated as expired, never as fresh. A date we cannot read is
  // a date we cannot trust, and failing open is how a link lives forever.
  it('a date we cannot read is expired', () => {
    expect(daysOld('not a date')).toBe(null)
    expect(hasExpired(payload({ sentOn: 'whenever' }))).toBe(true)
    expect(hasExpired(null)).toBe(true)
  })

  it('both checks are in one place, so no caller can forget the second', () => {
    const s = read('lib', 'review-link.ts')
    const verify = s.slice(s.indexOf('export function verifyReview'))
    expect(verify).toContain('hasExpired(')
  })
})

describe('what the page is allowed to read', () => {
  it('three columns off one row, and never the deal', () => {
    const s = flow()
    expect(s).toContain("select('id, reviewed_at, stars, charity, posted_to')")
    for (const forbidden of ['fact_find_data', 'bc_data', 'lo_data', 'compliance_data',
                             'internal_notes', 'commission', 'loan_amount']) {
      expect(s, `a stranger with a link must never read ${forbidden}`).not.toContain(forbidden)
    }
  })

  it('reads the settings row for three fields, not for all of it', () => {
    expect(flow()).toContain("select('review_counter_public, review_charities, review_links')")
    expect(flow()).not.toContain("from('settings').select('*')")
  })

  it('never hands the browser anything it did not already have', () => {
    // The payload is the client's own name and address, which they are holding
    // in their own inbox. Nothing about the deal, the lender or the money.
    const s = read('lib', 'review-link.ts')
    for (const forbidden of ['amount', 'lender', 'rate', 'commission', 'address']) {
      expect(s.toLowerCase(), `the token must not carry ${forbidden}`)
        .not.toContain(`${forbidden}:`)
    }
  })
})

describe('what the page is allowed to write', () => {
  it('three fields on one row, and only while it is unanswered', () => {
    const s = flow()
    const save = s.slice(s.indexOf('export async function saveReview'))
    expect(save).toContain('.update({ reviewed_at')
    expect(save).toContain(".eq('id', payload.reviewId)")
    expect(save).toContain(".is('reviewed_at', null)")
  })

  it('a rating that is not one to five is refused', () => {
    const save = flow().slice(flow().indexOf('export async function saveReview'))
    expect(save).toContain('stars >= 1 && stars <= 5')
  })

  it('a charity typed by a browser is checked against the ones we offer', () => {
    const save = flow().slice(flow().indexOf('export async function saveReview'))
    expect(save).toContain('charitiesFrom(settings).find')
  })

  it('what they wrote is capped, so a link cannot be used to fill the database', () => {
    expect(flow()).toMatch(/\.slice\(0, 4000\)/)
  })

  it('the only other write is one word on an answered row', () => {
    const s = flow()
    const posted = s.slice(s.indexOf('export async function recordPosted'))
    expect(posted).toContain("where !== 'google' && where !== 'productreview'")
    expect(posted).toContain(".not('reviewed_at', 'is', null)")
    // Nothing else. No other table, no other column.
    expect(posted.match(/\.from\(/g) || []).toHaveLength(1)
  })

  it('there is no other door - the page posts to server actions, not an open route', () => {
    const page = read('app', 'review', '[token]', 'actions.ts')
    expect(page).toContain("'use server'")
    // Everything it can do is these two, and both start by verifying the token.
    expect(page).toContain('saveReview')
    expect(page).toContain('recordPosted')
    const s = flow()
    expect(s.slice(s.indexOf('export async function saveReview')))
      .toContain('verifyReview(token)')
    expect(s.slice(s.indexOf('export async function recordPosted')))
      .toContain('verifyReview(token)')
  })
})

describe('nobody anonymous can reach the table directly', () => {
  it('the migration grants anon nothing', () => {
    const sql = read('docs', 'review-for-good.sql')
    expect(sql).toContain('enable row level security')
    // Every policy is `to authenticated`. There is no anon policy of any kind,
    // which is why the client's page has to come through a route that checks
    // the signature first.
    expect(sql).not.toMatch(/to\s+anon/)
    expect((sql.match(/for select to authenticated/g) || []).length).toBe(1)
  })

  it('and no policy lets anything be deleted', () => {
    const sql = read('docs', 'review-for-good.sql')
    expect(sql).not.toMatch(/for\s+delete/)
  })

  it('the staff route writes as the person pressing it, not as the admin key', () => {
    // The insert policy only means something if the insert goes through it. A
    // broker pressing this on somebody else's file must write nothing.
    const route = read('app', 'api', 'send-review-request', 'route.ts')
    expect(route).toContain('createSupabaseServer()')
    expect(route).not.toContain('createSupabaseAdmin')
    expect(route).toContain('auth.getUser()')
  })
})
