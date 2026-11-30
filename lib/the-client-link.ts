// THE SECRETS BEHIND A CLIENT'S DOCUMENT LINK.
//
// Three different things, and each one is a key to somebody's financial
// paperwork. They are treated like keys.
//
//   the token     what is in the address a client is emailed
//   the code      six digits, texted to them, good for ten minutes
//   the device    "remember this phone for 30 days"
//
// NOTHING IS STORED IN A FORM THAT LETS IT BE USED. The token is stored as it
// is, because a client has to be able to arrive with it and be recognised -
// but the code and the device key are stored hashed, so a copy of the database
// is not a way in. The answers page does it differently and correctly for what
// it is: its link is SIGNED and carries its own expiry, with nothing stored at
// all. That works for four weeks of questions. It cannot do a code, a
// remembered phone, extending, closing, or taking a link back - which is why
// this one has rows.
//
// AND THE CODE IS NEVER COMPARED WITH ===. A string comparison stops at the
// first wrong character, and the time it takes says how much of the code was
// right. Six digits is a small enough space that it matters.

import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto'

// 32 bytes, URL safe. Long enough that guessing is not a strategy and short
// enough to survive an email client wrapping a line.
export function makeToken(): string {
  return randomBytes(32).toString('base64url')
}

// SIX DIGITS, EVENLY. Math.random() is not evenly distributed over a range and
// is predictable from previous values; randomInt is neither.
export function makeCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function makeDeviceKey(): string {
  return randomBytes(32).toString('base64url')
}

// Salted with the link's id, which is never in the address and never leaves the
// server. Two clients with the same code do not get the same hash.
export function hashFor(linkId: string, secret: string): string {
  return createHash('sha256').update(`${String(linkId)}:${String(secret)}`).digest('hex')
}

export function sameSecret(linkId: string, given: any, storedHash: any): boolean {
  const a = Buffer.from(hashFor(linkId, String(given ?? '')), 'utf8')
  const b = Buffer.from(String(storedHash ?? ''), 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

// A CODE IS SIX DIGITS AND NOTHING ELSE. People paste spaces in from a text
// message, and a phone keyboard will happily send a full stop.
export function tidyCode(raw: any): string {
  return String(raw ?? '').replace(/\D/g, '').slice(0, 6)
}

export function looksLikeACode(raw: any): boolean {
  return /^\d{6}$/.test(tidyCode(raw))
}

// WHAT A CLIENT IS TOLD WHEN A CODE DOES NOT WORK, and what they are not.
//
// Never "that code belongs to a different link" or "there is no such link".
// Somebody holding a stolen address learns nothing from any of these.
export const CODE_WRONG = 'That code is not right. Check the last message we sent you.'
export const CODE_OLD = 'That code has run out. We have sent you a new one.'
export const CODE_SPENT = 'Too many tries. We have sent you a new code.'
export const TOO_MANY_CODES = 'Too many codes asked for in the last hour. Try again shortly.'
