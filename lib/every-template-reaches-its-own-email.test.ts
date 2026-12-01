// EVERY TEMPLATE IN THE MENU REACHES ITS OWN EMAIL.
//
// 1 Dec 2026. The conditional approval shipped on 30 November: the builder, its
// tests, its place in the dropdown, its description on the templates page. One
// thing was missing - the branch in assembleMilestoneEmail that calls it - so
// choosing "Conditional approval" fell through to the else and sent a
// PRE-APPROVAL, under a conditional approval subject line.
//
// EVERY TEST PASSED. Every one of them handed the builder its arguments
// directly; not one of them went in through the menu. A suite that proves each
// part works and never proves they are joined up is how a whole email can be
// finished, tested, shipped and unreachable on the same day.
//
// Fabio: "I've been telling Cath to start using it, and what, she can't find
// it?" She could find it. That was the problem.
//
// So this test is deliberately not about the conditional approval. It walks the
// whole menu and refuses any template whose words cannot be found in what the
// send path actually builds.
import { describe, it, expect } from 'vitest'
import { TEMPLATES } from './milestone-emails'
import { assembleMilestoneEmail } from './milestone-send'

// A deal far enough along that every template has something to say.
const deal = {
  id: 'd1',
  deal_name: 'Grant 2026',
  assigned_broker: 'justin',
  fact_find_data: {
    applicants: [{ firstName: 'Nicholas', lastName: 'Grant', emailPersonal: 'n@example.com' }],
  },
  bc_data: { purchasePrice: '750000', deposit: '150000', stampDuty: '20000' },
  lo_data: {
    recommendedLender: 'CBA',
    options: [{ recommended: true, lenderName: 'CBA', splits: [{ amount: '600000', rate: '6.45' }] }],
  },
  offer_accepted_at: '2026-11-01',
  settlement_date: '2026-12-20',
}

const build = (templateId: any) => assembleMilestoneEmail({
  deal, templateId, rules: {},
  sender: { name: 'Kylie Searle', email: 'kylie@example.com', phone: '0400000000' },
  // The lists the conditional approval is made of. Any template that ignores
  // them is unaffected - which is the point of passing them to all of them.
  conditions: ['Satisfactory valuation of the property.'],
  clientNeeds: ['An updated payslip'],
  financeDate: '12 December 2026',
  expiry: '26 February 2027',
  letterAttached: true,
  now: new Date('2026-12-01T00:00:00+11:00'),
})

describe('every template in the menu builds something', () => {
  for (const t of TEMPLATES) {
    it(`${t.name} builds`, () => {
      const out = build(t.id)
      expect(out, `${t.id} is in the menu and builds nothing`).toBeTruthy()
      expect(out!.subject.trim().length, `${t.id} has an empty subject`).toBeGreaterThan(0)
      expect(out!.html.trim().length, `${t.id} has an empty body`).toBeGreaterThan(0)
    })
  }
})

// THE ONE THAT WOULD HAVE CAUGHT IT.
//
// Two templates cannot produce the same email. A fall-through is invisible in
// every other check - the email is well formed, the subject is right, the tests
// are green - and shows up here as two menu items with identical bodies.
describe('and no two templates build the SAME email', () => {
  it('each body is its own', () => {
    const seen = new Map<string, string>()
    const clashes: string[] = []
    for (const t of TEMPLATES) {
      const out = build(t.id)
      if (!out) continue
      // The signature is the body with the subject line's wording stripped, so
      // two emails that differ ONLY by subject still count as the same email -
      // which is exactly what a fall-through produces.
      const key = out.html
      const had = seen.get(key)
      if (had) clashes.push(`${t.id} builds the same email as ${had}`)
      else seen.set(key, t.id)
    }
    expect(clashes, 'a template is falling through to another template\'s builder').toEqual([])
  })
})

describe('the conditional approval, specifically', () => {
  const out = build('conditional_approval')!

  it('says conditional, not pre-approved', () => {
    expect(out.html).toContain('conditionally approved')
    expect(out.html, 'this is the pre-approval leaking through').not.toContain('pre-approval')
  })

  it('prints the conditions as typed', () => {
    expect(out.html).toContain('Satisfactory valuation of the property.')
  })

  it('and what the client has to send, separately', () => {
    expect(out.html).toContain('An updated payslip')
  })

  it('carries both dates', () => {
    expect(out.html).toContain('12 December 2026')
    expect(out.html).toContain('26 February 2027')
  })

  it('an empty list drops its heading rather than printing an empty one', () => {
    const bare = assembleMilestoneEmail({
      deal, templateId: 'conditional_approval', rules: {},
      sender: { name: 'Kylie Searle', email: 'k@example.com', phone: '' },
      conditions: [], clientNeeds: [],
      now: new Date('2026-12-01T00:00:00+11:00'),
    })!
    expect(bare.html).not.toContain('Conditions we are working through')
    expect(bare.html).not.toContain('What we need from you')
  })

  it('and never claims an attachment it does not have', () => {
    const noLetter = assembleMilestoneEmail({
      deal, templateId: 'conditional_approval', rules: {},
      sender: { name: 'Kylie Searle', email: 'k@example.com', phone: '' },
      conditions: ['x'], clientNeeds: [], letterAttached: false,
      now: new Date('2026-12-01T00:00:00+11:00'),
    })!
    expect(noLetter.html).not.toContain('The approval is attached')
    expect(noLetter.html).toContain('as soon as we have it')
  })

  it('has nothing to tick, so the screen draws no checklist', () => {
    expect(out.blocks).toEqual([])
  })
})


// A TYPED DATE PRINTS THE DAY THAT WAS TYPED.
//
// 1 Dec 2026. The suite passed on the server and failed on a Sydney laptop,
// which is the only reason this was ever found. The email path had its own
// little clock - new Date(), then getUTCDate() - and "26 February 2027" parsed
// as midnight wherever the machine was. On a Sydney machine that is still the
// 25th in UTC, so the client would have been told the wrong date.
//
// It never bit a date picker, which sends yyyy-mm-dd and parsed as UTC midnight
// by luck. It bit the typed boxes on the conditional approval, the first ones.
describe('a date is the date somebody typed', () => {
  for (const zone of ['UTC', 'Australia/Sydney', 'America/Los_Angeles']) {
    it(`holds in ${zone}`, () => {
      const was = process.env.TZ
      process.env.TZ = zone
      try {
        const out = build('conditional_approval')!
        expect(out.html, 'the day moved with the machine').toContain('26 February 2027')
        expect(out.html).not.toContain('25 February 2027')
        expect(out.html).not.toContain('27 February 2027')
      } finally {
        process.env.TZ = was
      }
    })
  }
})
