// THE TWO EMAILS A CREDIT DAY SENDS, WRITTEN DOWN.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  whoHasNotSet, notSetSubject, notSetLines, endOfDayFor, endOfDayLine,
  endOfDaySubject, draggingLine, worthSending, type Person,
} from './the-credit-day-emails'

const JOB = readFileSync(join(__dirname, '..', 'app', 'api', 'credit-day', 'route.ts'), 'utf8')
const CRON = JSON.parse(readFileSync(join(__dirname, '..', 'vercel.json'), 'utf8'))

const katie: Person = { id: 'k', name: 'Katie Amos', plan: null }
const mel: Person = { id: 'm', name: 'Mellissa Sedin',
  plan: { deal_ids: ['a', 'b', 'c'], tracking: { a: 'done', b: 'still', c: 'notime' },
          tracked_at: '2026-12-03T04:41:00Z' } }
const dinisha: Person = { id: 'd', name: 'Dinisha Devadason', onLeave: true, plan: null }

const nameOf = (id: string) => ({ a: 'Erin Boyling', b: 'Sandy Lui', c: 'Kevin Keys' } as any)[id] || id

describe('10:30 — nobody has set a day', () => {
  it('names the people with nothing set', () => {
    expect(whoHasNotSet([katie, mel, dinisha]).map(p => p.name)).toEqual(['Katie Amos'])
  })

  // Away is not gone. She is not asked for a plan and she is not reported for
  // failing to make one.
  it('never reports somebody on leave', () => {
    expect(whoHasNotSet([dinisha])).toEqual([])
  })

  it('a day with deals on it counts as set, even unconfirmed', () => {
    expect(whoHasNotSet([{ ...katie, plan: { deal_ids: ['a'] } }])).toEqual([])
  })

  it('says whose it is in the subject, by first name', () => {
    expect(notSetSubject(katie)).toBe('Katie has not set her day')
  })

  // Three facts, not a telling off. Catherine and Alan read it in four seconds.
  it('carries the open files, what is flagged and what was left', () => {
    expect(notSetLines({ person: katie, openFiles: 52,
      flagged: ['Jennifer Burke'], leftOpen: 3 })).toEqual([
      '52 files open',
      '1 flagged urgent — Jennifer Burke',
      '3 left open from her last day and not closed off',
    ])
  })

  it('leaves out the lines that have nothing in them', () => {
    expect(notSetLines({ person: katie, openFiles: 1, flagged: [], leftOpen: 0 }))
      .toEqual(['1 file open'])
  })
})

describe('4:00 — how the day went', () => {
  it('reads her answers back as a sentence', () => {
    expect(endOfDayLine(endOfDayFor(mel, nameOf)))
      .toBe('1 done · 1 still on it: Sandy Lui · 1 no time: Kevin Keys')
  })

  // The silence is the thing worth knowing, so it is said in words rather than
  // left as a gap.
  it('says plainly when somebody has not closed off', () => {
    const open = { ...mel, plan: { ...mel.plan, tracked_at: null } }
    expect(endOfDayLine(endOfDayFor(open, nameOf)))
      .toBe('Has not closed off — 1 done, 0 not answered for.')
  })

  it('and when somebody never set a day at all', () => {
    expect(endOfDayLine(endOfDayFor(katie, nameOf))).toBe('Never set a day.')
  })

  it('and leaves a person on leave alone', () => {
    expect(endOfDayLine(endOfDayFor(dinisha, nameOf))).toBe('On leave.')
  })

  it('counts the quiet ones in the subject', () => {
    const all = [katie, mel, dinisha].map(p => endOfDayFor(p, nameOf))
    expect(endOfDaySubject(all)).toBe('Credit, end of day — 1 not closed off')
  })

  it('and says so when everybody answered', () => {
    expect(endOfDaySubject([endOfDayFor(mel, nameOf), endOfDayFor(dinisha, nameOf)]))
      .toBe('Credit, end of day — all closed off')
  })
})

describe('the deal that keeps sliding', () => {
  // The one line in that email worth anybody's time, and nobody types it.
  it('names the worst one once it has moved three days', () => {
    expect(draggingLine([
      { name: 'Jennifer Burke', moved: 4, flagged: true },
      { name: 'Kevin Keys', moved: 3, flagged: false },
    ])).toBe('Jennifer Burke has now moved 4 days running, and is flagged urgent.')
  })

  it('says nothing at two', () => {
    expect(draggingLine([{ name: 'Kevin Keys', moved: 2, flagged: false }])).toBe('')
    expect(draggingLine([])).toBe('')
  })
})

describe('the job', () => {
  it('asks who is calling before it does anything', () => {
    expect(JOB.indexOf('onlyTheScheduler(req)')).toBeLessThan(JOB.indexOf('createSupabaseAdmin()'))
  })

  it('nothing waiting means no email', () => {
    expect(JOB).toContain('if (!worthSending(missing))')
    expect(worthSending([])).toBe(false)
  })

  // The failure that blanked Today: a read that could not finish is not an
  // empty book. Saying "everybody set their day" on a broken read skips a
  // morning and nobody ever knows.
  it('a read it could not finish is never reported as a quiet day', () => {
    expect(JOB).toContain('if (error || truncated)')
    expect(JOB.indexOf('if (error || truncated)')).toBeLessThan(JOB.indexOf('const plans ='))
  })

  it('writes nothing — a day is closed by the person whose day it is', () => {
    expect(JOB).not.toContain('.update(')
    expect(JOB).not.toContain('.insert(')
    expect(JOB).not.toContain('.upsert(')
  })

  it('never types a name into a cron', () => {
    expect(JOB).toContain('credit_day_watchers')
    expect(JOB).not.toMatch(/catherine|alan/i)
  })

  it('fires at half past ten and at four, Sydney time', () => {
    const morning = CRON.crons.find((c: any) => c.path === '/api/credit-day?at=morning')
    const end = CRON.crons.find((c: any) => c.path === '/api/credit-day?at=end')
    // 23:30 UTC is 10:30 the next morning in Sydney; 05:00 UTC is 4pm the same day.
    expect(morning.schedule).toBe('30 23 * * *')
    expect(end.schedule).toBe('0 5 * * *')
  })
})
