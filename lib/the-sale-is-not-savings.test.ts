import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { sourceFromTheBc, contributionWords } from './where-the-money-comes-from'

// $439,000 "COMING FROM YOUR SAVINGS", ON A DEAL PAYING OUT OF A HOUSE SALE.
//
// 30 Nov 2026, Stuart Hooper & Lauren Hooper. The BC said buy_sell, the sale
// price was $950,000, and the preapproval email told them their contribution
// was coming from savings - because two files had the word 'savings' typed
// into them rather than asking.
//
// The lending options email had the rule right since 7 October. That is the
// fault worth testing: one fact, three places, two of them guessing.

describe('a buy and sell pays out of the sale', () => {
  it('says sale proceeds, whatever the BC deposit source says', () => {
    // The Hooper deal's real shape: the BC asks depositSource on every
    // template, so somebody answered "Savings" on a deal where it is not a
    // free choice. Reading that field here is what caused this.
    expect(sourceFromTheBc({ template: 'buy_sell', depositSource: 'Savings', additionalSavings: 0 }))
      .toBe('sale proceeds')
  })

  it('and sale proceeds and savings when something was added on top', () => {
    expect(sourceFromTheBc({ template: 'buy_sell', depositSource: 'Savings', additionalSavings: '25,000' }))
      .toBe('sale proceeds and savings')
  })

  it('every other template uses what the BC recorded', () => {
    expect(sourceFromTheBc({ template: 'fhb', depositSource: 'Savings' })).toBe('Savings')
    expect(sourceFromTheBc({ template: 'oo_purchase', depositSource: 'a gift' })).toBe('a gift')
  })

  // EMPTY IS A REAL ANSWER. purchaseRows then prints "Your contribution
  // required" and names no source, which beats inventing one.
  it('and names nothing when nobody recorded anything', () => {
    expect(sourceFromTheBc({ template: 'oo_purchase' })).toBe('')
    expect(sourceFromTheBc(null)).toBe('')
  })
})

describe('what a person typed wins over the rule', () => {
  it('a deal nobody has touched uses the worked-out answer', () => {
    expect(contributionWords({ bc_data: { template: 'buy_sell', additionalSavings: 0 } }))
      .toBe('sale proceeds')
  })

  it('and what the team typed is used instead', () => {
    expect(contributionWords({
      contribution_source: 'the sale of the Newcastle unit',
      bc_data: { template: 'buy_sell' },
    })).toBe('the sale of the Newcastle unit')
  })

  // CHOOSING TO SAY NOTHING IS NOT THE SAME AS NEVER HAVING LOOKED. An empty
  // string is kept; the rule does not get to overrule somebody who decided.
  it('an empty string is a decision and is kept', () => {
    expect(contributionWords({
      contribution_source: '',
      bc_data: { template: 'buy_sell' },
    })).toBe('')
  })
})

// THE WORD ITSELF, GONE FROM THE TWO PLACES THAT HARDCODED IT.
describe('nothing says savings on its own again', () => {
  it('the milestone figures ask instead of saying', () => {
    const src = readFileSync('lib/milestone-figures.ts', 'utf8')
    expect(src).not.toContain("contributionFrom: 'savings'")
    expect(src).toContain('contributionFrom: contributionWords(deal)')
  })

  it('and so does the offer accepted panel', () => {
    const src = readFileSync('components/OfferAccepted.tsx', 'utf8')
    expect(src).not.toContain("contributionFrom: 'savings'")
    expect(src).toContain('contributionFrom: contributionWords(d)')
  })

  it('and the lending options email holds no second copy of the rule', () => {
    const src = readFileSync('lib/lo-purchase-block.ts', 'utf8')
    expect(src).toContain('sourceFromTheBc')
    expect(src).not.toContain("? 'sale proceeds and savings'")
  })
})
