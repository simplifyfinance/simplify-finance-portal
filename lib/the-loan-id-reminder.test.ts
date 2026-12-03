// THE LOAN ID REMINDER.
//
// 2 Dec 2026, from settlements: "for some lenders we don't have that until 2
// days after settlement... add a reminder so the settlements team don't forget."
//
// The splitting they asked for already existed - "I don't have them yet" closes
// the box with the deal still settled. These ticks are about the half that did
// not: one email a morning, to the team, about the ones still waiting.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { stillWaiting, lineFor, subjectFor, QUIET_AFTER_SETTLEMENT } from './the-loan-id-reminder'
import { QUIET_DAYS } from './loan-id'

const NOW = new Date('2026-12-02T00:00:00Z')
const daysAgo = (n: number) =>
  new Date(NOW.getTime() - n * 86400000).toISOString()

const deal = (over: any = {}) => ({
  id: 'd1', deal_name: 'Fahey 2026',
  settled_at: daysAgo(5),
  settled_splits: [{ label: 'Home Loan', amount: '200000' }],
  ...over,
})

describe('who is waiting', () => {
  it('a settled deal with no Loan ID is waiting', () => {
    expect(stillWaiting([deal()], NOW)).toHaveLength(1)
  })

  it('and one with every ID in is not', () => {
    expect(stillWaiting([deal({
      settled_splits: [{ label: 'Home Loan', amount: '200000', loanId: '123456' }],
    })], NOW)).toHaveLength(0)
  })

  it('A DEAL THAT HAS NOT SETTLED IS NEVER ASKED. The bank has issued nothing', () => {
    expect(stillWaiting([deal({ settled_at: null })], NOW)).toHaveLength(0)
  })

  it('nor is one that settled yesterday - some lenders take two days', () => {
    expect(stillWaiting([deal({ settled_at: daysAgo(1) })], NOW)).toHaveLength(0)
    expect(stillWaiting([deal({ settled_at: daysAgo(2) })], NOW)).toHaveLength(0)
  })

  it('the third morning is the first one that asks', () => {
    expect(QUIET_AFTER_SETTLEMENT).toBe(3)
    expect(stillWaiting([deal({ settled_at: daysAgo(3) })], NOW)).toHaveLength(1)
  })

  it('part filled in still counts, and says how many are left', () => {
    const w = stillWaiting([deal({
      settled_splits: [
        { label: 'Split 1', amount: '100000', loanId: '111' },
        { label: 'Split 2', amount: '50000' },
        { label: 'Split 3', amount: '50000' },
      ],
    })], NOW)
    expect(w).toHaveLength(1)
    expect(w[0].missing).toBe(2)
    expect(w[0].total).toBe(3)
  })

  it('OLDEST FIRST, so the one closest to its RCTI is read first', () => {
    const w = stillWaiting([
      deal({ id: 'a', deal_name: 'New', settled_at: daysAgo(4) }),
      deal({ id: 'b', deal_name: 'Old', settled_at: daysAgo(20) }),
    ], NOW)
    expect(w.map(x => x.dealName)).toEqual(['Old', 'New'])
  })

  it('and past the quiet period it is urgent', () => {
    expect(stillWaiting([deal({ settled_at: daysAgo(QUIET_DAYS) })], NOW)[0].urgent).toBe(true)
    expect(stillWaiting([deal({ settled_at: daysAgo(QUIET_DAYS - 1) })], NOW)[0].urgent).toBe(false)
  })
})

describe('what it says', () => {
  it('names the wait and the count', () => {
    const w = stillWaiting([deal({ settled_at: daysAgo(4) })], NOW)[0]
    expect(lineFor(w)).toBe('Settled 4 days ago · 1 of 1')
  })

  it('and says the RCTI is due once it is close', () => {
    const w = stillWaiting([deal({ settled_at: daysAgo(18) })], NOW)[0]
    expect(lineFor(w)).toContain('RCTI is due')
  })

  it('one deal is not "1 deals"', () => {
    expect(subjectFor([{} as any])).toBe('1 deal waiting on a Loan ID')
    expect(subjectFor([{}, {}] as any)).toBe('2 deals waiting on a Loan ID')
  })
})

describe('the email and the job', () => {
  const MAIL = readFileSync('lib/salestrekker-notify.ts', 'utf8')
  const JOB = readFileSync('app/api/chase-loan-ids/route.ts', 'utf8')
  const CRON = readFileSync('vercel.json', 'utf8')

  it('goes to the settlements inbox, not to a person', () => {
    expect(MAIL).toContain("export const SETTLEMENTS_INBOX = 'settlements@simplifyfinance.com.au'")
    expect(MAIL).toContain('sendResendEmail(SETTLEMENTS_INBOX')
  })

  it('and opens to the team, never to a name', () => {
    const fn = MAIL.slice(MAIL.indexOf('export async function notifyLoanIdsWaiting'),
                          MAIL.indexOf('export async function notifyDocsToFile'))
    expect(fn).toContain('Morning team,')
    expect(fn, 'a name goes stale on the day somebody is away').not.toContain('greeting(')
  })

  it('nothing waiting means no email at all', () => {
    // 3 Dec 2026: Review for Good joined this email, so a quiet morning is now
    // "nothing on either half". The rule is unchanged - a daily email that is
    // usually empty is a daily email nobody opens.
    expect(JOB).toContain('if (waiting.length === 0 && due.length === 0)')
    expect(JOB).toContain('sent: false')
  })

  it('only the scheduler can set it off', () => {
    expect(JOB).toContain('onlyTheScheduler(req)')
  })

  it('it writes nothing - the Loan ID being typed in IS the answer', () => {
    expect(JOB).not.toMatch(/\.update\(|\.insert\(/)
  })

  it('and it runs every day', () => {
    expect(CRON).toContain('/api/chase-loan-ids')
  })
})
