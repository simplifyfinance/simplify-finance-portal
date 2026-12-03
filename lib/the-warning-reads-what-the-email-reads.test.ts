// A WARNING THAT CANNOT SEE WHAT THE EMAIL SEES.
//
// 3 Dec 2026. Kevin Keys, Complex Refinance. The Preview screen said "One box
// on the BC is empty - Property, Loan splits, every split needs one", and the
// email underneath it printed four properly headed property cards with every
// split in them.
//
// Fabio: "that red sign makes no sense because all the splits are in the email."
//
// IT WAS NOT ONE BAD SPLIT. Asked of the deal, all seven splits came back with
// no property found. A split points at a property by id; propertyOf() resolves
// that id against bc.ffProperties; the email is handed that list in its payload
// and the readiness check never was. So the check had the answer sheet taken
// away and reported everything missing, on every deal of this kind since
// 12 October, which is how a warning stops being read at all.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { everySplitHasAProperty, propertyOf } from './complex-refinance'
import { missingForEmail } from './bc-ready'

const HOUSE_A = 'ab793f47-4a3b-48cc-a1eb-408758f87786'
const HOUSE_B = 'e116fa5e-721b-4ef1-b287-28e4b21a959d'

// Kevin Keys, trimmed to what this is about.
const bc = (over: any = {}) => ({
  template: 'complex_refinance',
  existingLoanBal: '1200000',
  splits: [
    { amount: '414300', rate: '5.84', purpose: 'owner_occupied', securityId: HOUSE_A },
    { amount: '175000', rate: '6.11', purpose: 'investment',     securityId: HOUSE_A },
    { amount: '286300', rate: '6.11', purpose: 'investment',     securityId: HOUSE_B },
  ],
  ffProperties: [
    { id: HOUSE_A, address: '57 Kingsclear Rd, Alexandria NSW 2015', value: '1850000' },
    { id: HOUSE_B, address: '9 Sandra St, Kingston QLD 4114',        value: '480000' },
  ],
  ...over,
})

describe('a split finding its property', () => {
  it('resolves the id against the list the email is given', () => {
    const d = bc()
    expect(propertyOf(d.splits[0], d)).toBe('57 Kingsclear Rd, Alexandria NSW 2015')
    expect(propertyOf(d.splits[2], d)).toBe('9 Sandra St, Kingston QLD 4114')
    expect(everySplitHasAProperty(d)).toBe(true)
  })

  it('finds nothing at all when the list is not there - which is the bug, not the fix', () => {
    // Left behaving exactly as it did. The fault was never here: it was the
    // caller handing this a deal with the list stripped out of it.
    const d = bc({ ffProperties: undefined })
    expect(everySplitHasAProperty(d)).toBe(false)
  })

  it('still says so when a split genuinely points at a property nobody has', () => {
    const d = bc()
    d.splits.push({ amount: '283300', rate: '6.11', purpose: 'investment',
                    securityId: '44210724-ed2e-4ed4-b0d4-1f3b77e97260' })
    expect(everySplitHasAProperty(d)).toBe(false)
  })

  it('ignores the empty row the form always carries', () => {
    const d = bc()
    d.splits.push({ amount: '', rate: '', purpose: 'investment', securityId: null } as any)
    expect(everySplitHasAProperty(d)).toBe(true)
  })
})

describe('what the broker is warned about', () => {
  it('says nothing about Property when every split has one', () => {
    const missing = missingForEmail('complex_refinance', bc())
    expect(missing.map((m: any) => m.label)).not.toContain('Property')
  })

  it('says it when the list is missing - so the check still bites', () => {
    const missing = missingForEmail('complex_refinance', bc({ ffProperties: undefined }))
    expect(missing.map((m: any) => m.label)).toContain('Property')
  })
})

describe('the screen that asks the question', () => {
  // The fix is at the call, so this is the only place it can be checked.
  it('hands the readiness check the same property list the email payload gets', () => {
    const form = readFileSync('app/(app)/deals/[id]/BCForm.tsx', 'utf8')
    expect(form).toContain('ffProperties: ffPropsForCheck')
    expect(form).not.toContain('missingForEmail(template, buildBcData())')
  })
})
