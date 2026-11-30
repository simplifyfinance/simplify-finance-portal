// WHO GETS A LINK, AND WHETHER THEY CAN BE SENT ONE.
//
// One link each, two doors, one room. Every applicant on the fact find with an
// email address gets their own address and their own code; what they walk into
// is the same list.
//
// WHY AN APPLICANT WITHOUT AN EMAIL IS NAMED RATHER THAN SKIPPED. A joint deal
// where only one of them has an address recorded would quietly send one link
// and nobody would notice the other person was never asked. The screen says
// who is missing one, by name, before anything goes.

import { fullName } from './fact-find'

export type Person = { applicantId: string; name: string; email: string }

export type WhoGets = {
  people: Person[]
  /** Named, so somebody can go and fix the fact find. */
  noEmail: string[]
}

const txt = (v: any) => String(v ?? '').trim()

// An address that is at least shaped like one. Not a full check - that is the
// email provider's job - but enough to stop a phone number being posted at.
export function looksLikeAnEmail(v: any): boolean {
  const s = txt(v)
  return s.length > 4 && s.includes('@') && !/\s/.test(s) && s.indexOf('@') < s.lastIndexOf('.')
}

export function whoGetsALink(deal: any): WhoGets {
  const applicants = Array.isArray(deal?.fact_find_data?.applicants)
    ? deal.fact_find_data.applicants : []

  const people: Person[] = []
  const noEmail: string[] = []

  for (const [i, a] of applicants.entries()) {
    const id = txt(a?.id) || `a${i + 1}`
    const name = fullName(a) || txt(a?.firstName) || `Applicant ${i + 1}`
    const email = txt(a?.emailPersonal) || txt(a?.email)
    if (looksLikeAnEmail(email)) people.push({ applicantId: id, name, email: email.toLowerCase() })
    else noEmail.push(name)
  }

  return { people, noEmail }
}

// One sentence, or nothing, about why nobody can be sent anything yet.
export function nobodyToSendTo(w: WhoGets): string {
  if (w.people.length) return ''
  if (w.noEmail.length) {
    return w.noEmail.length === 1
      ? `${w.noEmail[0]} has no email address on the fact find, so there is nobody to send a link to.`
      : `Nobody on this deal has an email address on the fact find: ${w.noEmail.join(' and ')}.`
  }
  return 'There are no applicants on the fact find yet.'
}
