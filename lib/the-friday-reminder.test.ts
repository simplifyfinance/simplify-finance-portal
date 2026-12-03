// FRIDAY: WHO HAS NOT HEARD FROM US.
//
// 4 Dec 2026. Fabio: "build a weekly reminder to remind Alan to send an email
// to our referral partners... point him to that page where he gets the emails."
//
// And on hard-coding his address, the way every other job in this portal
// hard-codes its inbox: "add somewhere in settign where we can change the
// person that gets that email just in case."
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import {
  partnersDue, worthSending, subjectFor, openingLine, sinceWords, LATE_AFTER_DAYS,
} from './the-friday-reminder'

const NOW = new Date('2026-12-04T00:00:00Z')
const WEEK = { from: '2026-11-30', to: '2026-12-04' }
const deal = (split: string, on: 'lodged' | 'settled', day: string, amount = 500_000) => ({
  id: `${split}-${day}-${on}`, deal_name: 'A deal', commission_split_id: split,
  [on === 'lodged' ? 'lodged_at' : 'settled_at']: day, loan_amount: amount,
})
const ago = (days: number) =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString()

describe('who has something to hear about', () => {
  const splits = [
    { id: 'a', name: 'Partner A', active: true, last_sent_at: ago(42) },
    { id: 'b', name: 'Partner B', active: true, last_sent_at: ago(3) },
    { id: 'c', name: 'Partner C', active: true, last_sent_at: null },
  ]

  it('counts what each partner lodged and settled this week', () => {
    const rows = partnersDue(splits, [
      deal('a', 'lodged', '2026-12-01'), deal('a', 'settled', '2026-12-02'),
      deal('b', 'lodged', '2026-12-03'),
    ], WEEK, NOW)
    const a = rows.find(r => r.id === 'a')!
    expect(a.lodged).toBe(1)
    expect(a.settled).toBe(1)
  })

  // A PARTNER WITH NOTHING IS NOT ON THE LIST, however long the silence. There
  // is no note to write, and a reminder to write nothing is noise.
  it('and leaves out a partner with nothing this week', () => {
    const rows = partnersDue(splits, [deal('a', 'lodged', '2026-12-01')], WEEK, NOW)
    expect(rows.map(r => r.id)).toEqual(['a'])
  })

  // WORST FIRST. The longest silence at the top, because that is the one to
  // write before Friday runs out.
  it('longest silence first', () => {
    const rows = partnersDue(splits, [
      deal('a', 'lodged', '2026-12-01'),
      deal('b', 'lodged', '2026-12-01'),
      deal('c', 'lodged', '2026-12-01'),
    ], WEEK, NOW)
    expect(rows.map(r => r.id)).toEqual(['c', 'a', 'b'])
  })

  // NEVER COUNTS AS LATE. A partner nobody has ever written to, who has just
  // sent us business, is the most overdue of the lot.
  it('a partner nobody has ever written to is overdue, not quiet', () => {
    const rows = partnersDue(splits, [deal('c', 'settled', '2026-12-01')], WEEK, NOW)
    expect(rows[0].late).toBe(true)
    expect(rows[0].lastWords).toBe('Never')
  })

  it('red past a month, and not before', () => {
    expect(LATE_AFTER_DAYS).toBe(28)
    const rows = partnersDue(splits, [
      deal('a', 'lodged', '2026-12-01'), deal('b', 'lodged', '2026-12-01'),
    ], WEEK, NOW)
    expect(rows.find(r => r.id === 'a')!.late).toBe(true)
    expect(rows.find(r => r.id === 'b')!.late).toBe(false)
  })

  it('and an inactive partner is nobody to write to', () => {
    const off = [{ id: 'a', name: 'Partner A', active: false, last_sent_at: null }]
    expect(partnersDue(off, [deal('a', 'lodged', '2026-12-01')], WEEK, NOW)).toEqual([])
  })
})

// NOTHING AT ALL IN A QUIET WEEK. The same rule the partner notes follow: a
// weekly email that is sometimes empty is a weekly email nobody opens, and
// then the one that matters is missed too.
describe('a quiet week sends nothing', () => {
  it('says so', () => {
    expect(worthSending([])).toBe(false)
  })
})

describe('the words', () => {
  it('say how long it has been, without a date to work out', () => {
    expect(sinceWords(null)).toBe('Never')
    expect(sinceWords(0)).toBe('Today')
    expect(sinceWords(1)).toBe('Yesterday')
    expect(sinceWords(5)).toBe('5 days ago')
    expect(sinceWords(42)).toBe('6 weeks ago')
    expect(sinceWords(90)).toBe('3 months ago')
  })

  it('and the subject says how many are overdue', () => {
    const rows = partnersDue(
      [{ id: 'a', name: 'A', active: true, last_sent_at: null }],
      [deal('a', 'lodged', '2026-12-01')], WEEK, NOW)
    expect(subjectFor(rows)).toBe('Friday - 1 referral partner to write to, 1 overdue')
    expect(openingLine(rows)).toContain('1 lodged')
  })
})

// ---------------------------------------------------------------------------
// WHO GETS IT IS A SETTING, NOT A NAME IN A FILE
// ---------------------------------------------------------------------------
//
// Every other scheduled email in this portal has its inbox as a constant.
// Fabio: "add somewhere in settign where we can change the person that gets
// that email just in case." People change jobs, and a name in code is a name
// nobody finds.
describe('who gets it', () => {
  const ROUTE = readFileSync('app/api/friday-reminder/route.ts', 'utf8')
  const SETTINGS = readFileSync('app/(app)/settings/SettingsClient.tsx', 'utf8')
  const CRON = readFileSync('vercel.json', 'utf8')

  it('comes out of settings, never a hard-coded address', () => {
    expect(ROUTE).toContain('partner_note_watchers')
    expect(ROUTE).not.toContain('@simplifyfinance.com.au')
    expect(SETTINGS).toContain('partnerNoteWatchers')
  })

  // NOBODY TICKED, NOTHING SENT. It never guesses, and never falls back.
  it('and nobody ticked means the email does not go', () => {
    expect(ROUTE).toContain("why: 'nobody is set to receive it'")
    expect(ROUTE).toContain("why: 'nobody set has an email address'")
  })

  // FRIDAY MORNING IN SYDNEY. Vercel runs UTC and a Friday evening here is a
  // Saturday there - the same lesson lib/the-credit-day.ts had to learn.
  it('fires Thursday 23:00 UTC, which is Friday morning here', () => {
    expect(CRON).toContain('/api/friday-reminder')
    expect(CRON).toContain('0 23 * * 4')
  })

  // AND IT NEVER WRITES TO A PARTNER. The automation is what was wrong with
  // the old Friday email: "the whole thing of the Friday email is shit."
  it('and it never writes to a partner itself', () => {
    expect(ROUTE).toContain('commission_splits')
    expect(ROUTE).not.toContain('contact_email')
    expect(ROUTE).not.toContain('.update(')
    expect(ROUTE).not.toContain('.insert(')
  })
})
