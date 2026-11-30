import { describe, it, expect } from 'vitest'
import { whatToCallIt, oneWord, tidy, extensionOf } from './what-to-call-the-file'

describe('what a file is called when it lands', () => {
  it('the index label, with the person in it', () => {
    expect(whatToCallIt({ itemKey: 'payslips:a1', personName: 'Sarah Chapman', fileName: 'IMG_4471.jpg' }))
      .toBe('Income_Sarah_Payslip.jpg')
    expect(whatToCallIt({ itemKey: 'id:a1', personName: 'Sean O’Brien', fileName: 'photo.PNG' }))
      .toBe('ID_Sean_DL.png')
    expect(whatToCallIt({ itemKey: 'noa:a2', personName: 'Michael', fileName: 'noa.pdf' }))
      .toBe('Income_Michael_NOA.pdf')
  })

  it('an item that belongs to no one reads properly', () => {
    expect(whatToCallIt({ itemKey: 'contract-of-sale', fileName: 'scan.pdf' }))
      .toBe('PPTY_COS.pdf')
    expect(whatToCallIt({ itemKey: 'gift-letter', fileName: 'letter.pdf' }))
      .toBe('FTC_Gift_Letter.pdf')
  })

  it('a second file against the same item is numbered, not overwritten', () => {
    expect(whatToCallIt({ itemKey: 'payslips:a1', personName: 'Sarah', fileName: 'a.pdf', copy: 2 }))
      .toBe('Income_Sarah_Payslip_2.pdf')
    expect(whatToCallIt({ itemKey: 'payslips:a1', personName: 'Sarah', fileName: 'a.pdf', copy: 1 }))
      .toBe('Income_Sarah_Payslip.pdf')
  })

  it('a kind the index has no row for falls back to its own name, tidied', () => {
    expect(whatToCallIt({ itemKey: 'mystery:a1', itemLabel: 'Credit card statement — AMEX', fileName: 'x.pdf' }))
      .toBe('Credit_card_statement_AMEX.pdf')
  })

  // THE CLIENT'S FILENAME IS NOT TRUSTED FOR ANYTHING BUT ITS EXTENSION, and
  // not even that unless it is one of the handful we accept.
  it('refuses an extension that is not on the list', () => {
    expect(extensionOf('payslip.exe')).toBe('')
    expect(extensionOf('payslip.pdf.exe')).toBe('')
    expect(extensionOf('payslip')).toBe('')
    expect(extensionOf('payslip.JPEG')).toBe('.jpg')
    expect(extensionOf(null)).toBe('')
  })

  it('a first name only, and nothing that breaks a filename', () => {
    expect(oneWord('Sarah Chapman')).toBe('Sarah')
    expect(oneWord("Sean O'Brien")).toBe('Sean')
    expect(oneWord('  mary-jane smith ')).toBe('Maryjane')
    expect(oneWord('')).toBe('')
    expect(oneWord(null)).toBe('')
  })

  it('tidies anything Windows would argue about', () => {
    expect(tidy('Credit card — AMEX #4321')).toBe('Credit_card_AMEX_4321')
    expect(tidy('  ...  ')).toBe('')
  })

  // A NAME IS NEVER A PATH. Everything that could climb out of the folder is
  // gone before this returns.
  it('cannot be made into a path', () => {
    for (const bad of ['../../etc/passwd', 'a/b/c.pdf', '..\\..\\x.pdf']) {
      const n = whatToCallIt({ itemKey: 'mystery:a1', itemLabel: bad, fileName: 'x.pdf' })
      expect(n).not.toContain('/')
      expect(n).not.toContain('\\')
      expect(n).not.toContain('..')
    }
  })
})
