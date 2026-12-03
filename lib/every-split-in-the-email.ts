// EVERY SPLIT, NOT THE FIRST ONE.
//
// 3 Dec 2026. Mark sent a formal approval on Ashleigh & Tamara Austin. Two
// splits: $250,000 at 6.54% principal and interest over 30 years, and $250,000
// at 6.84% interest only for five. The email said:
//
//     Loan amount        $500,000
//     Interest rate      6.54%
//     Repayments         Principal and interest
//     Loan term          30 years
//     Monthly repayment  $3,174
//
// Every line of that is the FIRST split, and the repayment is the first split's
// rate and type applied to the WHOLE balance. The real figure is $3,012 -
// $1,587 on the first and $1,425 on the second - so the email overstated their
// repayment by $162 a month and quoted a rate that covers half their loan. The
// second split's rate and its five interest only years appeared nowhere.
//
// IT WAS NEVER RIGHT, AND IT GOT WORSE. The block has read splits[0] since the
// email was written at the end of September. Before 21 October it at least
// refused to print a rate when the splits disagreed, and took the repayment
// off the lending option; on 21 October lib/the-loan-now.ts took over and
// started printing the first split's rate and a repayment worked out on the
// whole balance. A gap gets noticed. A confident wrong number does not.
//
// Fabio: "most of the time we have multiple splits... what would happen if I do
// a complex refinance formal approval that has 3 properties with 5 splits?"
//
// So this answers it once, for any number of splits across any number of
// securities, and both emails that quote a rate read it.
//
// NOTHING IS INVENTED. A split with no rate, or a principal and interest split
// with no term, gets no monthly figure - and then there is no total either,
// because a total missing one of its parts is a wrong number rather than an
// incomplete one. Fabio, 21 Oct: "my fear is you always using 30 years on your
// calculations."

import { splitsOf, PURPOSE_LABEL, isInterestOnly } from './deal-structure'
import { propertyOf } from './complex-refinance'
import { minimumRepayment } from './repayment-analysis'
import { INTEREST_ONLY, PRINCIPAL_AND_INTEREST } from './the-loan-now'

// "IO", "Fixed IO", "Interest only" all mean one thing to a client, and so do
// "P&I" and "Principal and interest". The deal stores whichever the broker
// picked; the email says the words.
const normaliseType = (raw: any): string => {
  const t = String(raw ?? '').trim()
  if (!t) return ''
  return isInterestOnly(t) ? INTEREST_ONLY : PRINCIPAL_AND_INTEREST
}

const txt = (v: any): string => String(v ?? '').trim()

const num = (v: any): number => {
  const n = Number(String(v ?? '').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

export type SplitLine = {
  /** "Split 2 - Equity access", or "Loan" where a deal has only the one. */
  label: string
  /** The address this split is secured by. Empty where the deal has none. */
  property: string
  amount: number
  /** 0 where nobody has recorded one - and then there is no repayment either. */
  rate: number
  product: string
  /** "Principal and interest" or "Interest only". Empty where not recorded. */
  repayments: string
  termYears: number
  /** Interest only years, 0 on a principal and interest split. */
  ioYears: number
  purpose: string
  /** Null where it cannot be worked out without inventing something. */
  monthly: number | null
}

/**
 * THE MONTHLY REPAYMENT OF ONE SPLIT.
 *
 * Interest only is the balance times the rate over twelve - the term does not
 * enter it, because nothing is coming off the balance. Principal and interest
 * goes through the same function as the repayment analysis and the calculator
 * on the website.
 */
export function monthlyForSplit(line: {
  amount: number; rate: number; termYears: number; repayments: string
}): number | null {
  if (line.amount <= 0 || line.rate <= 0) return null
  if (isInterestOnly(line.repayments)) {
    return Math.round((line.amount * (line.rate / 100)) / 12)
  }
  if (line.termYears <= 0) return null
  const m = minimumRepayment(line.amount, line.rate, line.termYears * 12)
  return Number.isFinite(m) && m > 0 ? Math.round(m) : null
}

/**
 * ONE LINE PER SPLIT, IN THE ORDER THE DEAL CARRIES THEM.
 *
 * Splits with no money in them are the empty rows the form always holds and
 * are not loans. A split tagged `staying` is the borrower's EXISTING loan,
 * carried as a split so the LVR counts it - it is not part of what is being
 * approved, so it is not listed as one. See lib/top-up.ts.
 */
export function splitLines(deal: any): SplitLine[] {
  const bc = deal?.bc_data || {}
  const all = (splitsOf(deal) || []).filter(s => num(s?.amount) > 0 && !s?.staying)
  const many = all.length > 1

  return all.map((s, i) => {
    const type = normaliseType(s?.repaymentType)
    const repayments = type
    // "SPLIT 1" IS NOT A NAME, IT IS A POSITION. splitsOf() fills an unnamed
    // split with exactly that, so taking it as the broker's own words gave a
    // one-split deal the heading "Split 1" and a two-split deal "Split 1 -
    // Split 1". Only words somebody typed count as a name.
    const raw = txt(s?.label)
    const named = /^split\s*\d+$/i.test(raw) ? '' : raw
    const line = {
      // A deal with one loan does not need it numbering.
      label: many ? `Split ${i + 1}${named ? ` — ${named}` : ''}` : (named || 'Loan'),
      property: propertyOf(s, bc),
      amount: num(s?.amount),
      rate: num(s?.rate),
      product: txt(s?.productType),
      repayments,
      termYears: num(s?.termYears),
      ioYears: type === INTEREST_ONLY ? num(s?.ioYears) : 0,
      purpose: PURPOSE_LABEL[txt(s?.purpose)] || '',
      monthly: null as number | null,
    }
    line.monthly = monthlyForSplit(line)
    return line
  })
}

export type PropertyGroup = { property: string; lines: SplitLine[]; amount: number; monthly: number | null }

export type LoanBlock = {
  lines: SplitLine[]
  /** More than one address on the deal, so the email groups by house. */
  groups: PropertyGroup[]
  byProperty: boolean
  amount: number
  monthly: number | null
  /** One split: the email prints what it always printed. */
  single: boolean
}

/** A total that is missing one of its parts is a wrong number. */
function addUp(lines: SplitLine[]): number | null {
  if (lines.length === 0) return null
  let out = 0
  for (const l of lines) {
    if (l.monthly === null) return null
    out += l.monthly
  }
  return out
}

export function loanBlock(deal: any): LoanBlock {
  const lines = splitLines(deal)
  const named = lines.filter(l => l.property)
  const addresses: string[] = []
  for (const l of named) if (!addresses.includes(l.property)) addresses.push(l.property)

  // GROUPED ONLY WHERE GROUPING SAYS SOMETHING. One house, or splits with no
  // house recorded against them, is a flat list - a heading repeated over every
  // row is noise, and a heading on some rows and not others is worse.
  const byProperty = addresses.length > 1 && named.length === lines.length
  const groups: PropertyGroup[] = byProperty
    ? addresses.map(property => {
        const mine = lines.filter(l => l.property === property)
        return {
          property,
          lines: mine,
          amount: mine.reduce((t, l) => t + l.amount, 0),
          monthly: addUp(mine),
        }
      })
    : []

  return {
    lines,
    groups,
    byProperty,
    amount: lines.reduce((t, l) => t + l.amount, 0),
    monthly: addUp(lines),
    single: lines.length === 1,
  }
}

/** "Offset Home Loan · 6.84% · Interest only · 5 years interest only · 30 year term" */
export function splitWords(l: SplitLine): string {
  const bits: string[] = []
  if (l.product) bits.push(l.product)
  if (l.rate > 0) bits.push(`${String(Number(l.rate.toFixed(3)))}%`)
  if (l.repayments) bits.push(l.repayments)
  if (l.ioYears > 0) bits.push(`${l.ioYears} ${l.ioYears === 1 ? 'year' : 'years'} interest only`)
  if (l.termYears > 0) bits.push(`${l.termYears} year term`)
  return bits.join(' · ')
}
