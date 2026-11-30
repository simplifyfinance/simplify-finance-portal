import { describe, it, expect } from 'vitest'
import { whoGetsALink, nobodyToSendTo, looksLikeAnEmail } from './who-gets-a-link'

const deal = (applicants: any[]) => ({ fact_find_data: { applicants } })
const person = (over: any = {}) => ({
  id: 'a1', firstName: 'Sarah', lastName: 'Chapman', emailPersonal: 'sarah@example.com', ...over,
})

describe('who gets a link', () => {
  it('one each, with their own name and address', () => {
    const w = whoGetsALink(deal([
      person(),
      person({ id: 'a2', firstName: 'Michael', emailPersonal: 'Michael@Example.com' }),
    ]))
    expect(w.people).toHaveLength(2)
    expect(w.people[0]).toEqual({ applicantId: 'a1', name: 'Sarah Chapman', email: 'sarah@example.com' })
    // Lower-cased, because somebody will type it two ways and they are one person.
    expect(w.people[1].email).toBe('michael@example.com')
  })

  // NAMED, NOT SKIPPED. A joint deal where one address is missing would
  // otherwise send one link and nobody would know the other was never asked.
  it('names anybody with no email rather than quietly leaving them out', () => {
    const w = whoGetsALink(deal([person(), person({ id: 'a2', firstName: 'Michael', emailPersonal: '' })]))
    expect(w.people).toHaveLength(1)
    expect(w.noEmail).toEqual(['Michael Chapman'])
  })

  it('falls back to the other email field', () => {
    const w = whoGetsALink(deal([person({ emailPersonal: '', email: 'sarah@example.com' })]))
    expect(w.people).toHaveLength(1)
  })

  it('refuses something that is not an address', () => {
    for (const bad of ['0412345678', 'sarah at example', 'sarah@example', '', null, 'a b@c.com']) {
      expect(looksLikeAnEmail(bad)).toBe(false)
    }
    expect(looksLikeAnEmail('sarah@example.com')).toBe(true)
  })

  it('says plainly when there is nobody to send to', () => {
    expect(nobodyToSendTo(whoGetsALink(deal([])))).toContain('no applicants')
    expect(nobodyToSendTo(whoGetsALink(deal([person({ emailPersonal: '' })]))))
      .toContain('Sarah Chapman has no email')
    expect(nobodyToSendTo(whoGetsALink(deal([person()])))).toBe('')
  })

  it('survives a deal with no fact find at all', () => {
    expect(() => whoGetsALink(null)).not.toThrow()
    expect(whoGetsALink(null).people).toEqual([])
  })
})
