// THE MONTHLY DONATION RUN.
//
// 3 Dec 2026. Reviews come in all month and the portal keeps the tally. On the
// first of the month it emails Fabio one list; he makes one payment and presses
// one button.
//
// WHO IT GOES TO. Fabio asked for it by name - this is his job, not the
// settlements team's, because it is his money going out.
//
// AND IT DOES NOT LET A MONTH SLIDE. An unpaid October is still unpaid in
// December, so the email says so at the top rather than quietly listing only
// the newest month.
import { owed, owedForMonth, officeMonth, money, charityName, type ReviewRow } from './review-for-good'

export const DONATION_INBOX = 'fabio@simplifyfinance.com.au'

/** Every month with something still owed, newest first. */
export function monthsOwed(rows: ReviewRow[]): string[] {
  const set = new Set<string>()
  for (const r of rows || []) {
    if (r.reviewed_at && !r.donated_at) set.add(officeMonth(r.reviewed_at))
  }
  return [...set].sort().reverse()
}

export function monthLabel(ym: string): string {
  const [y, m] = String(ym || '').split('-').map(Number)
  if (!y || !m) return ym
  return new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, 1)))
}

export function subjectFor(rows: ReviewRow[], ym: string): string {
  const t = owedForMonth(rows, ym)
  const people = `${t.people} ${t.people === 1 ? 'client' : 'clients'}`
  return `${monthLabel(ym).split(' ')[0]} donations — ${money(t.cents)} for ${people}`
}

/** "Two months are still owed, $1,050 in all." Empty when only one month is due,
 *  because saying it then would be noise. */
export function overdueLine(rows: ReviewRow[]): string {
  const months = monthsOwed(rows)
  if (months.length < 2) return ''
  const all = owed(rows)
  return `${months.map(monthLabel).join(' and ')} are both still owed — ${money(all.cents)} in all.`
}

export function groupsFor(rows: ReviewRow[], ym: string, settings: any)
  : { heading: string; names: string[] }[] {
  const t = owedForMonth(rows, ym)
  return t.byCharity.map(c => ({
    heading: `${charityName(settings, c.charity)} — ${c.people} ${c.people === 1 ? 'client' : 'clients'}, ${money(c.cents)}`,
    names: t.rows.filter(r => String(r.charity || 'unallocated') === c.charity)
      .map(r => String(r.applicant_name || '').trim()).filter(Boolean),
  }))
}

export function totalLine(rows: ReviewRow[], ym: string): string {
  const t = owedForMonth(rows, ym)
  return `${money(t.cents)} for ${monthLabel(ym)}`
}
