// WHAT A CLIENT IS ALLOWED TO SEND, AND WHETHER IT IS WHAT IT CLAIMS TO BE.
//
// 30 Nov 2026. Fabio's IT team asked whether somebody could drop a Trojan into
// the upload page and get into the portal. The answer is no by that route - a
// file goes from the browser straight into storage, which holds bytes and runs
// nothing, and the portal never opens what is inside a client's file.
//
// The real risk is somebody on the team opening it. This file is the first two
// layers of narrowing that down.
//
// LAYER ONE: ONLY A FEW KINDS GET IN.
//
//   Excel is blocked outright - Simplify does not accept them anyway, and
//   Fabio was explicit (30 Nov): "Excel is NOT allowed".
//
//   The OLD Word format is blocked too. `.doc` can carry a macro, which is the
//   ordinary way a Trojan arrives. `.docx` cannot, and Fabio needs Word.
//
// LAYER TWO: THE BROWSER CAN LIE ABOUT WHAT A FILE IS.
//
//   The guide this started from says the server should "re-read the real type
//   from storage". It does not. What is stored against a file is whatever the
//   browser claimed when it was sent, so reading it back reads back the claim.
//   A check that reads like a safety check and is not one is worse than none -
//   this portal has been hurt by exactly that shape of fault before.
//
//   So the bytes decide. A PDF starts "%PDF-". A JPEG starts FF D8 FF. Nothing
//   else gets a vote.
//
// AND THE FILENAME IS REBUILT, NOT CLEANED. There is a single invisible
// character - U+202E, right-to-left override - that reverses how text is
// displayed. A file genuinely named "statement<202E>gnp.exe" appears in every
// list, on every screen, as "statementexe.png". Somebody double-clicks what
// they are certain is a picture. Stripping "bad characters" is a game you lose;
// building the name out of the characters you allow is one you do not.

export const MAX_BYTES = 25 * 1024 * 1024

/** What the bytes at the front of a file say it actually is. */
export type Kind = 'pdf' | 'jpeg' | 'png' | 'heic' | 'webp' | 'zip' | 'unknown'

/** The ending a kind is written with, once we are sure of it. */
const ENDING: Record<Exclude<Kind, 'unknown' | 'zip'>, string> = {
  pdf: 'pdf', jpeg: 'jpg', png: 'png', heic: 'heic', webp: 'webp',
}

const starts = (b: ArrayLike<number>, sig: number[], at = 0): boolean => {
  for (let i = 0; i < sig.length; i++) if (b[at + i] !== sig[i]) return false
  return true
}

const ascii = (b: ArrayLike<number>, at: number, len: number): string => {
  let s = ''
  for (let i = 0; i < len; i++) s += String.fromCharCode(b[at + i] || 0)
  return s
}

/**
 * Read the opening bytes and say what the file is. Nothing here trusts a name
 * or a browser.
 *
 * Needs about the first 32 bytes. Give it more and it ignores them.
 */
export function whatTheBytesSay(bytes: ArrayLike<number> | null | undefined): Kind {
  const b = bytes
  if (!b || b.length < 4) return 'unknown'
  if (starts(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'       // %PDF-
  if (starts(b, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp'
  // An iPhone photo. The brand sits at offset 8, after the box length.
  if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') {
    const brand = ascii(b, 8, 4).toLowerCase()
    if (['heic', 'heix', 'heim', 'heis', 'hevc', 'mif1', 'msf1'].includes(brand)) return 'heic'
  }
  // EVERY OFFICE FILE IS A ZIP, AND SO IS EVERY OTHER ZIP.
  //
  // A .docx and a .xlsx open with the same four bytes, and so does a zip full
  // of anything at all. The bytes cannot tell them apart, so this says what it
  // honestly knows - zip - and theZipIsAWordFile() finishes the job from the
  // names inside the archive. Guessing "docx" here would be the browser's claim
  // wearing a different hat.
  if (starts(b, [0x50, 0x4b, 0x03, 0x04]) || starts(b, [0x50, 0x4b, 0x05, 0x06])) return 'zip'
  return 'unknown'
}

/**
 * A zip is a Word document when the archive holds a `word/` folder. An Excel
 * workbook holds `xl/`, and that is how a spreadsheet renamed to .docx is
 * caught.
 *
 * Takes the names inside the archive, so it stays pure and testable.
 */
export function theZipIsAWordFile(entryNames: string[] | null | undefined): boolean {
  const names = (entryNames || []).map(n => String(n || '').toLowerCase())
  if (!names.length) return false
  if (names.some(n => n.startsWith('xl/'))) return false          // a workbook
  if (names.some(n => n.startsWith('ppt/'))) return false         // a deck
  return names.some(n => n.startsWith('word/'))
}

export type Verdict =
  | { ok: true; kind: Exclude<Kind, 'unknown' | 'zip'> | 'docx'; name: string }
  | { ok: false; problem: string }

/**
 * THE SENTENCE A CLIENT READS WHEN IT IS REFUSED.
 *
 * Written for somebody standing in a kitchen, not for a log. It says what to do
 * next, because "unsupported file type" tells a person nothing they can act on.
 */
export function theFileIsAllowed(file: {
  name: string
  bytes: number
  firstBytes: ArrayLike<number> | null | undefined
  /** Only needed when the bytes say zip. The names inside the archive. */
  zipEntries?: string[] | null
}): Verdict {
  const name = String(file?.name ?? '')
  const size = Number(file?.bytes) || 0

  if (size <= 0) return { ok: false, problem: 'That file is empty. Try sending it again.' }
  if (size > MAX_BYTES) {
    return { ok: false, problem: 'That file is bigger than 25 MB. A photo of each page is usually smaller.' }
  }

  const kind = whatTheBytesSay(file?.firstBytes)

  if (kind === 'zip') {
    if (theZipIsAWordFile(file?.zipEntries)) {
      return { ok: true, kind: 'docx', name: rebuildTheName(name, 'docx') }
    }
    // A SPREADSHEET, SAID AS A SPREADSHEET. Fabio, 30 Nov: Excel is not
    // accepted, and a lender will not take one either. Refused here rather
    // than sent back by a person two days later.
    return {
      ok: false,
      problem: 'That looks like a spreadsheet. Lenders need the statement itself — the PDF from your bank, or a photo of the posted one.',
    }
  }

  if (kind === 'unknown') {
    return {
      ok: false,
      problem: 'We could not read that one. Send a PDF, a photo, or a Word document — and if it is an old Word file, save it as a PDF first.',
    }
  }

  return { ok: true, kind, name: rebuildTheName(name, kind) }
}

const KEEP = /[A-Za-z0-9 ._-]/

/**
 * Build the name out of the characters we allow, and put the ending on
 * ourselves.
 *
 * Nothing is "stripped" and nothing is "escaped". Anything not on the list
 * simply never reaches the output, which is why the invisible override
 * character cannot survive it - there is no rule about it to get wrong.
 *
 * The client's own name is still shown on screen as text, so nothing is lost
 * to the person reading it.
 */
export function rebuildTheName(original: string, kind: Exclude<Kind, 'unknown' | 'zip'> | 'docx'): string {
  const ending = kind === 'docx' ? 'docx' : ENDING[kind]
  const raw = String(original ?? '')

  // Drop the client's ending - ours is decided by the bytes, not by them.
  //
  // ONLY SOMETHING THAT LOOKS LIKE AN ENDING. The first version took everything
  // after the last full stop, so "../../etc/passwd" lost the whole name after
  // the second dot and came out as nothing useful. A name is not an extension
  // just because it contains a full stop.
  const stem = raw.replace(/\.[A-Za-z0-9]{1,8}$/, '')

  let out = ''
  for (const ch of stem) out += KEEP.test(ch) ? ch : ' '

  out = out.replace(/\s+/g, ' ').replace(/\.+/g, '.').trim()
  out = out.replace(/^[.\-_ ]+/, '').replace(/[.\-_ ]+$/, '')
  if (out.length > 80) out = out.slice(0, 80).trim()

  // A name made entirely of characters we do not allow is not an error - the
  // file is fine, it is the name that was nonsense.
  if (!out) out = 'document'

  return `${out}.${ending}`
}
