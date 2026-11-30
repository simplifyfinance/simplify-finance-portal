// WHAT A FILE IS CALLED WHEN IT LANDS IN ONEDRIVE.
//
// Not IMG_4471.jpg. The labelling index is the house rule - Income_Sean_
// Payslip_1.1-31.1, ID_Sean_DL, Debt_AMEX_CC_#4321_Statement - and a document
// filed under the wrong name is a document nobody finds when a lender asks.
//
// WHAT THIS CAN KNOW, AND WHAT IT CANNOT.
//
// The portal knows which item a client sent a file against, and whose it is.
// That gives the front of the label, which is the part that decides where it
// sorts and whether anybody can find it: Income_Sarah_Payslip.
//
// It does NOT know the statement period, the last four digits of an account,
// the closing balance or the tax year, because those are inside the document
// and nothing has read it yet. That is Pablo's job, and he renames it properly
// when he checks it - which is the whole point of having him.
//
// So: named correctly on arrival, finished by Pablo. Never a guess at a figure.
//
// AND THE CLIENT'S OWN FILENAME IS NOT TRUSTED. It arrives from a phone and can
// be anything at all - see lib/a-file-is-what-it-says.ts, which rebuilds it
// from a short list of safe characters so a right-to-left override cannot make
// a .exe look like a .pdf.

import { kindOf } from './which-lane'

// The front of the label for each kind the portal asks for, straight from the
// index. Anything not here falls back to the item's own label, tidied - which
// is wrong-ish but readable, and Pablo fixes it.
const FRONT: Record<string, string> = {
  // Income
  'payslips': 'Income_{who}_Payslip',
  'bonus-payslip': 'Income_{who}_Payslip_Bonus',
  'income-statement': 'Income_{who}_Income_statement',
  'personal-tax': 'Income_{who}_TR',
  'company-tax': 'Income_Company_TR',
  'company-financials': 'Income_Company_Finance_Financials',
  'smsf-tax': 'Income_SMSF_TR',
  'noa': 'Income_{who}_NOA',
  'bas': 'Income_{who}_BAS',
  'lowdoc-bas': 'Income_{who}_BAS',
  'lowdoc-letter': 'Accountant_letter',
  'rental-statement': 'Income_Rental',
  'rent-free': 'Income_{who}_Letter_Living_Rent_Free',
  'salary-account': 'Income_Bank_Original_(Salary)',
  'expenses-account': 'FTC_Statements',

  // ID
  'id': 'ID_{who}_DL',

  // Funds to complete
  'gift-letter': 'FTC_Gift_Letter',

  // Debts
  'cc-statement': 'Debt_CC_Statement',
  'bnpl-statement': 'Debt_BNPL',
  'car-statement': 'Debt_CL_Statement',
  'personal-statement': 'Debt_PL_Statement',
  'home-loan-statement': 'Debt_HL_Statement',
  'hecs': 'Debt_{who}_HECS',
  'discharge': 'Debt_Discharge_of_mortgage',

  // Property
  'rates': 'PPTY_Rates_Notice',
  'contract-of-sale': 'PPTY_COS',
  'insurance': 'PPTY_Insurance',

  // General
  'super': 'Super_{who}',
  'smsf-deed': 'Trust_Deed_SMSF',
  'bare-trust-deed': 'Trust_Deed_Bare',
  'tenancy': 'Lease_agreement',
}

// ONE WORD, AND IT IS THEIR FIRST NAME. The index uses first names throughout -
// Income_Sean_Payslip - and a surname with a space or an apostrophe in it turns
// a filename into something nobody can type.
export function oneWord(name: any): string {
  const first = String(name ?? '').trim().split(/\s+/)[0] || ''
  const safe = first.replace(/[^A-Za-z0-9]/g, '')
  return safe.charAt(0).toUpperCase() + safe.slice(1)
}

// Anything that is not a letter, a number or an underscore becomes one, and a
// run of them collapses - so "Credit card statement — AMEX" does not arrive as
// a name with an em dash in it that Windows will argue about.
export function tidy(raw: any): string {
  return String(raw ?? '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
}

export function whatToCallIt(args: {
  /** The document-rules key, e.g. payslips:a1 */
  itemKey: string
  /** The row's own label, used when the kind is not in the index. */
  itemLabel?: string
  /** Whose it is, if the item belongs to a person. */
  personName?: string
  /** The name the client's file arrived with, for its extension only. */
  fileName?: string
  /** 2, 3... when a second file is sent against the same item. */
  copy?: number
}): string {
  const kind = kindOf(args.itemKey)
  const who = oneWord(args.personName)

  let front = FRONT[kind] || tidy(args.itemLabel || kind)
  front = front.replace('{who}', who || 'Client')
  // An item with no person on it still reads properly: Income__Payslip is not
  // a name, Income_Payslip is.
  front = front.replace(/_+/g, '_').replace(/^_|_$/g, '')

  const n = Number(args.copy)
  const copy = Number.isFinite(n) && n > 1 ? `_${n}` : ''

  const ext = extensionOf(args.fileName)
  return `${front}${copy}${ext}`
}

// THE EXTENSION, AND ONLY FROM A SHORT LIST. Taking whatever is after the last
// dot in a client's filename is how a .pdf.exe gets filed as something nobody
// looks twice at.
const ALLOWED = ['pdf', 'jpg', 'jpeg', 'png', 'heic', 'webp', 'docx']

export function extensionOf(fileName: any): string {
  const m = String(fileName ?? '').toLowerCase().match(/\.([a-z0-9]{1,5})$/)
  const ext = m ? m[1] : ''
  return ALLOWED.includes(ext) ? `.${ext === 'jpeg' ? 'jpg' : ext}` : ''
}
