import { describe, it, expect } from 'vitest'
import {
  whatTheBytesSay, theZipIsAWordFile, theFileIsAllowed, rebuildTheName, MAX_BYTES,
} from './a-file-is-what-it-says'

const b = (...n: number[]) => Uint8Array.from(n)
const fromAscii = (s: string) => Uint8Array.from([...s].map(c => c.charCodeAt(0)))
const join = (...parts: Uint8Array[]) => {
  const out: number[] = []
  for (const p of parts) out.push(...p)
  return Uint8Array.from(out)
}

const PDF = fromAscii('%PDF-1.7')
const JPEG = b(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0)
const PNG = b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
const ZIP = b(0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0)
const HEIC = join(b(0, 0, 0, 0x18), fromAscii('ftyp'), fromAscii('heic'))
const WEBP = join(fromAscii('RIFF'), b(0, 0, 0, 0), fromAscii('WEBP'))
// A Windows executable. The thing this is all for.
const EXE = join(fromAscii('MZ'), b(0x90, 0x00, 0x03, 0x00, 0x00, 0x00))

describe('the bytes decide, not the browser', () => {
  it('reads each kind off the front of the file', () => {
    expect(whatTheBytesSay(PDF)).toBe('pdf')
    expect(whatTheBytesSay(JPEG)).toBe('jpeg')
    expect(whatTheBytesSay(PNG)).toBe('png')
    expect(whatTheBytesSay(HEIC)).toBe('heic')
    expect(whatTheBytesSay(WEBP)).toBe('webp')
    expect(whatTheBytesSay(ZIP)).toBe('zip')
  })

  it('and an executable is not any of them', () => {
    expect(whatTheBytesSay(EXE)).toBe('unknown')
  })

  it('nothing at all is unknown, not a crash', () => {
    expect(whatTheBytesSay(null)).toBe('unknown')
    expect(whatTheBytesSay(b(0x25))).toBe('unknown')
  })

  // THE WHOLE POINT. An executable called payslip.pdf, sent as a PDF.
  it('an executable named payslip.pdf is refused', () => {
    const v = theFileIsAllowed({ name: 'payslip.pdf', bytes: 4096, firstBytes: EXE })
    expect(v.ok).toBe(false)
    expect(v.ok === false && v.problem).toContain('could not read that one')
  })
})

describe('a zip is not a Word document on its own', () => {
  it('word/ makes it one', () => {
    expect(theZipIsAWordFile(['[Content_Types].xml', 'word/document.xml'])).toBe(true)
  })

  // A SPREADSHEET RENAMED TO .docx. Same four bytes, different folder inside.
  it('xl/ does not, whatever it is called', () => {
    expect(theZipIsAWordFile(['[Content_Types].xml', 'xl/workbook.xml'])).toBe(false)
    const v = theFileIsAllowed({
      name: 'statements.docx', bytes: 9000, firstBytes: ZIP,
      zipEntries: ['[Content_Types].xml', 'xl/workbook.xml'],
    })
    expect(v.ok).toBe(false)
    expect(v.ok === false && v.problem).toContain('spreadsheet')
  })

  it('and a plain zip of anything is not one either', () => {
    expect(theZipIsAWordFile(['holiday.jpg', 'notes.txt'])).toBe(false)
    expect(theZipIsAWordFile([])).toBe(false)
    expect(theZipIsAWordFile(null)).toBe(false)
  })

  it('a real Word document goes through', () => {
    const v = theFileIsAllowed({
      name: 'letter from my accountant.docx', bytes: 22000, firstBytes: ZIP,
      zipEntries: ['[Content_Types].xml', 'word/document.xml'],
    })
    expect(v).toEqual({ ok: true, kind: 'docx', name: 'letter from my accountant.docx' })
  })
})

describe('size', () => {
  it('nothing empty', () => {
    const v = theFileIsAllowed({ name: 'a.pdf', bytes: 0, firstBytes: PDF })
    expect(v.ok === false && v.problem).toContain('empty')
  })

  it('and nothing over 25 MB, said in a way a person can act on', () => {
    const v = theFileIsAllowed({ name: 'a.pdf', bytes: MAX_BYTES + 1, firstBytes: PDF })
    expect(v.ok === false && v.problem).toContain('25 MB')
    expect(v.ok === false && v.problem).toContain('photo of each page')
  })

  it('exactly 25 MB is fine', () => {
    expect(theFileIsAllowed({ name: 'a.pdf', bytes: MAX_BYTES, firstBytes: PDF }).ok).toBe(true)
  })
})

describe('the name is rebuilt, not cleaned', () => {
  // THE TRICK THIS EXISTS FOR. U+202E reverses how the rest of the name is
  // drawn, so this file shows in every list as "statementexe.png".
  it('the right-to-left override cannot survive it', () => {
    const nasty = 'statement‮gnp.exe'
    const out = rebuildTheName(nasty, 'pdf')
    expect(out).not.toContain('‮')
    expect(out).toBe('statement gnp.pdf')
  })

  it('and neither can a path', () => {
    expect(rebuildTheName('../../etc/passwd', 'pdf')).toBe('etc passwd.pdf')
    expect(rebuildTheName('..\\..\\windows\\system32', 'png')).toBe('windows system32.png')
  })

  it('the ending comes from the bytes, never from the client', () => {
    expect(rebuildTheName('payslip.exe', 'pdf')).toBe('payslip.pdf')
    expect(rebuildTheName('photo.pdf', 'jpeg')).toBe('photo.jpg')
    expect(rebuildTheName('IMG_4821.HEIC', 'heic')).toBe('IMG_4821.heic')
  })

  it('ordinary names are left alone', () => {
    expect(rebuildTheName('Rates notice - 14 Example St.pdf', 'pdf'))
      .toBe('Rates notice - 14 Example St.pdf')
  })

  it('a name of nothing but rubbish still gets a file', () => {
    expect(rebuildTheName('???', 'pdf')).toBe('document.pdf')
    expect(rebuildTheName('', 'pdf')).toBe('document.pdf')
  })

  it('and a very long one is cut', () => {
    const out = rebuildTheName('a'.repeat(300) + '.pdf', 'pdf')
    expect(out.length).toBeLessThanOrEqual(85)
    expect(out.endsWith('.pdf')).toBe(true)
  })
})
