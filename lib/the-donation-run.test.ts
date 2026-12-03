// THE MONTHLY DONATION RUN, WRITTEN DOWN.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  DONATION_INBOX, monthsOwed, monthLabel, subjectFor, overdueLine, groupsFor, totalLine,
} from './the-donation-run'
import { type ReviewRow } from './review-for-good'

const JOB = readFileSync(join(__dirname, '..', 'app', 'api', 'donation-run', 'route.ts'), 'utf8')
const CRON = JSON.parse(readFileSync(join(__dirname, '..', 'vercel.json'), 'utf8'))

const r = (over: Partial<ReviewRow>): ReviewRow => ({
  id: Math.random().toString(36).slice(2), applicant_name: 'Sarah Whitfield',
  charity: 'bear_cottage', donation_cents: 2500, ...over,
})

const rows: ReviewRow[] = [
  r({ reviewed_at: '2026-11-12T00:00:00Z', applicant_name: 'Sarah Whitfield' }),
  r({ reviewed_at: '2026-11-18T00:00:00Z', applicant_name: 'Dean Okafor' }),
  r({ reviewed_at: '2026-11-20T00:00:00Z', charity: 'schf_randwick', applicant_name: 'Priya Nair' }),
  r({ reviewed_at: '2026-10-05T00:00:00Z', applicant_name: 'Tom Brennan' }),
  r({ reviewed_at: '2026-11-02T00:00:00Z', donated_at: '2026-11-03T00:00:00Z',
      applicant_name: 'Already Paid' }),
]

describe('which months are still owed', () => {
  it('newest first, and a paid one is not on the list', () => {
    expect(monthsOwed(rows)).toEqual(['2026-11', '2026-10'])
  })
  it('reads the month in Sydney', () => {
    // 11pm on 30 November Sydney is November, not December.
    expect(monthsOwed([r({ reviewed_at: '2026-11-30T12:00:00Z' })])).toEqual(['2026-11'])
  })
  it('says nothing when nothing is owed', () => {
    expect(monthsOwed([])).toEqual([])
    expect(monthsOwed([r({ reviewed_at: '2026-11-01T00:00:00Z', donated_at: '2026-12-01T00:00:00Z' })]))
      .toEqual([])
  })
})

describe('what the email says', () => {
  it('names the month, the money and the people', () => {
    expect(subjectFor(rows, '2026-11')).toBe('November donations — $75 for 3 clients')
    expect(totalLine(rows, '2026-11')).toBe('$75 for November 2026')
  })

  it('does not say "1 clients"', () => {
    expect(subjectFor(rows, '2026-10')).toBe('October donations — $25 for 1 client')
  })

  // The names are in it because the page told the client it is going in their
  // name. If the foundation ever asks whose gift it was, the list exists.
  it('groups the names under the charity they chose', () => {
    const g = groupsFor(rows, '2026-11', null)
    expect(g[0].heading).toContain('Bear Cottage')
    expect(g[0].heading).toContain('2 clients, $50')
    expect(g[0].names).toEqual(['Sarah Whitfield', 'Dean Okafor'])
    expect(g[1].names).toEqual(['Priya Nair'])
  })

  it('uses whatever the charities are called in settings', () => {
    const settings = { review_charities: [
      { key: 'bear_cottage', name: 'Somewhere Else', line: 'x', learnUrl: '', colour: '#000' }] }
    expect(groupsFor(rows, '2026-11', settings)[0].heading).toContain('Somewhere Else')
  })

  // An unpaid October is supposed to keep turning up in December.
  it('says at the top when a month has been left', () => {
    expect(overdueLine(rows)).toBe('November 2026 and October 2026 are both still owed — $100 in all.')
  })

  it('and says nothing of the sort when only one month is due', () => {
    expect(overdueLine([r({ reviewed_at: '2026-11-12T00:00:00Z' })])).toBe('')
  })

  it('writes a month the way a person says it', () => {
    expect(monthLabel('2026-11')).toBe('November 2026')
  })
})

describe('the job', () => {
  it('goes to Fabio, because it is his money going out', () => {
    expect(DONATION_INBOX).toBe('fabio@simplifyfinance.com.au')
    expect(JOB).toContain('DONATION_INBOX')
  })

  it('asks who is calling before it does anything', () => {
    // Measured against the CALL, not the import line at the top.
    expect(JOB.indexOf('onlyTheScheduler(req)'))
      .toBeLessThan(JOB.indexOf('await everyRow<ReviewRow>('))
  })

  it('nothing owed means no email at all', () => {
    expect(JOB).toContain('if (months.length === 0)')
    expect(JOB).toContain('sent: false')
  })

  // The failure this morning, in one rule: a read that failed is not an empty
  // month. Saying "nothing owed" on a broken read is how a month gets skipped.
  it('a read it could not finish is never reported as nothing owed', () => {
    expect(JOB).toContain('if (error || truncated)')
    // Measured against the CALL, not the import line at the top - an earlier
    // version of this compared against the import and could never have failed.
    expect(JOB.indexOf('if (error || truncated)'))
      .toBeLessThan(JOB.indexOf('const months = monthsOwed('))
  })

  it('writes nothing — a month is cleared by a person pressing the button', () => {
    expect(JOB).not.toContain('.update(')
    expect(JOB).not.toContain('.insert(')
  })

  it('no client words or addresses go into an email about money', () => {
    const select = JOB.slice(JOB.indexOf(".select('"), JOB.indexOf('.not('))
    expect(select).not.toContain('words')
    expect(select).not.toContain('applicant_email')
  })

  it('runs once a month, after the month has actually closed in Sydney', () => {
    const cron = CRON.crons.find((c: any) => c.path === '/api/donation-run')
    expect(cron).toBeTruthy()
    // 23:00 UTC on the 1st is 10am Sydney on the 2nd - the same hour as the
    // morning list, and late enough that a review left at 11pm on the 31st is in.
    expect(cron.schedule).toBe('0 23 1 * *')
  })
})
