import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { dutyLooksWrong } from './contract-funding'

// A FIGURE YOU CANNOT CORRECT.
//
// 30 Nov 2026. The whole purchase price - $1,002,000 - was typed into the stamp
// duty box on the offer accepted panel. The box then disappeared, because it
// only ever drew while the field was empty, and no other screen in this portal
// writes that column. One keystroke, permanent, and funds to complete went on
// charging the client duty of a million dollars with a BC saying $42,000 four
// lines above it.
//
// Fabio, the same morning: "every 2-3 days I'm fixing something" on this panel.
//
// THE FAULT IS NOT THE TYPO. It is that a figure could be recorded once and
// never again. These tests are about that, not about duty.

const PANEL = readFileSync('components/OfferAccepted.tsx', 'utf8')

describe('a figure on the offer accepted panel can always be typed again', () => {
  it('the duty box is not hidden once duty has a value', () => {
    // The old shape: {stampDutyNeedsUpdating(d) && ( ...the only input... )}
    // That function is false the moment contract_stamp_duty is set, which is
    // exactly what made the figure permanent.
    expect(PANEL).not.toContain('stampDutyNeedsUpdating')
  })

  it('and the box is still there', () => {
    expect(PANEL).toContain('placeholder="duty on the price they paid"')
    expect(PANEL).toContain('onBlur={onDutyBlur}')
  })

  it('the deposit question is asked on every contract, not only a moved price', () => {
    // It used to be {moved && ( ... )}, so a contract landing on exactly the
    // assessed price asked nobody anything and recorded no name against the
    // deposit. Fabio, 30 Nov: "people change their minds".
    expect(PANEL).toContain('{onContract && (')
    expect(PANEL).toContain('const onContract = num(d.contract_price) > 0')
  })
})

describe('what cannot be stamp duty', () => {
  it('the price itself is refused, by name', () => {
    expect(dutyLooksWrong(1002000, 1002000)).toBe('That is the purchase price, not the duty.')
  })

  it('anything above the price is refused', () => {
    expect(dutyLooksWrong(1200000, 1002000)).toContain('purchase price')
  })

  it('more than a tenth of the price is refused', () => {
    expect(dutyLooksWrong(150000, 1002000)).toContain('a tenth of the price')
  })

  it('less than half a percent is refused', () => {
    expect(dutyLooksWrong(4200, 1002000)).toContain('half a percent')
  })

  // THE PORTAL DOES NOT WORK DUTY OUT AND THIS DOES NOT EITHER. Fabio, 28 Sep
  // 2026: "we will type duty". Anything that could be duty goes through with
  // nothing said about it - including a figure that is wrong for the state,
  // which is a person's job and not this function's.
  it('a real figure is allowed through in silence', () => {
    expect(dutyLooksWrong(42000, 1002000)).toBe('')
    expect(dutyLooksWrong(40090, 1002000)).toBe('')
  })

  it('and it says nothing at all when either figure is missing', () => {
    expect(dutyLooksWrong(0, 1002000)).toBe('')
    expect(dutyLooksWrong(42000, 0)).toBe('')
    expect(dutyLooksWrong(null, null)).toBe('')
  })
})
