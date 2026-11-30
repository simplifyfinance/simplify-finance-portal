import { describe, it, expect } from 'vitest'
import { whereTheyLand, cannotSendTheLink, SUBFOLDER } from './where-the-documents-land'

const ok = (u: string) => whereTheyLand(u) as Extract<ReturnType<typeof whereTheyLand>, { ok: true }>
const no = (u: string) => whereTheyLand(u) as Extract<ReturnType<typeof whereTheyLand>, { ok: false }>

describe('reading the client folder out of what was pasted', () => {
  // The three ways SharePoint writes a path, depending how you got there.
  it('a plain path', () => {
    const r = ok('https://simplifyfinance-my.sharepoint.com/personal/mark/Documents/Clients/John Smith')
    expect(r.folder).toBe('John Smith')
    expect(r.path).toBe(`John Smith / ${SUBFOLDER}`)
  })

  it('an encoded path', () => {
    expect(ok('https://x-my.sharepoint.com/personal/mark/Documents/Clients/John%20Smith').folder)
      .toBe('John Smith')
  })

  it('the onedrive.aspx form, where the path is inside the query', () => {
    const r = ok('https://x-my.sharepoint.com/personal/mark/_layouts/15/onedrive.aspx?id=%2Fpersonal%2Fmark%2FDocuments%2FClients%2FJohn%20Smith&view=0')
    expect(r.folder).toBe('John Smith')
  })

  it('a site library rather than a personal one', () => {
    expect(ok('https://x.sharepoint.com/sites/Lending/Shared Documents/Clients/Jamielee Fort').folder)
      .toBe('Jamielee Fort')
  })

  it('ignores a trailing slash', () => {
    expect(ok('https://x.sharepoint.com/sites/L/Shared Documents/Clients/John Smith/').folder)
      .toBe('John Smith')
  })
})

describe('the four ways it refuses, each with a sentence a person can act on', () => {
  it('nothing linked at all', () => {
    expect(no('').kind).toBe('none')
    expect(no(null as any).why).toContain('nowhere for the documents to go')
  })


  it('the folder every client sits in, rather than one client', () => {
    const r = no('https://x-my.sharepoint.com/personal/mark/Documents/Clients')
    expect(r.kind).toBe('parent')
    expect(r.why).toContain("one client's folder")
  })

  it('and the same mistake however it is capitalised or spelt', () => {
    for (const p of ['Clients', 'clients', 'CLIENTS', 'Client', 'Client files', 'Client Folders']) {
      expect(no(`https://x.sharepoint.com/sites/L/Shared Documents/${p}`).kind).toBe('parent')
    }
  })

  it('an address with nothing but plumbing in it', () => {
    expect(no('https://x-my.sharepoint.com/personal/mark/Documents').kind).toBe('unreadable')
    expect(no('https://x-my.sharepoint.com/').kind).toBe('unreadable')
  })

  it('survives rubbish without throwing', () => {
    for (const junk of ['not a url', '   ', 'https://', '%%%%', undefined, 123]) {
      expect(() => whereTheyLand(junk as any)).not.toThrow()
      expect(whereTheyLand(junk as any).ok).toBe(false)
    }
  })
})

// 104 OF 115 DEALS HAVE ONE, because "Copy link" is what the button says. It
// is not a mistake and it is not refused: Microsoft resolve it, and the real
// folder name comes back from them rather than being read out of a URL.
describe('a sharing link', () => {
  it('is accepted, with the name left for Microsoft to answer', () => {
    const r = whereTheyLand('https://simplifyfinance-my.sharepoint.com/:f:/g/personal/mark_x/Ab12Cd34EfGh')
    expect(r.ok).toBe(true)
    expect((r as any).sharing).toBe(true)
    expect((r as any).path).toBe(null)
  })

  it('in every shape OneDrive makes one', () => {
    for (const u of [
      'https://x-my.sharepoint.com/:f:/g/personal/mark/Ab12',
      'https://x.sharepoint.com/:u:/s/Lending/Cd34',
      'https://x-my.sharepoint.com/:w:/r/personal/mark/Ef56',
    ]) expect(whereTheyLand(u).ok).toBe(true)
  })

  it('and does not stop a client being sent their link', () => {
    expect(cannotSendTheLink({ onedrive_link: 'https://x-my.sharepoint.com/:f:/g/personal/m/Ab12' }))
      .toBe('')
  })
})

describe('whether the client can be sent their link', () => {
  it('says nothing when the folder is good', () => {
    expect(cannotSendTheLink({ onedrive_link: 'https://x.sharepoint.com/sites/L/Shared Documents/Clients/John Smith' }))
      .toBe('')
  })

  it('and gives one sentence when it is not', () => {
    expect(cannotSendTheLink({})).toContain('No OneDrive folder is linked')
    expect(cannotSendTheLink(null)).toContain('No OneDrive folder is linked')
  })
})
