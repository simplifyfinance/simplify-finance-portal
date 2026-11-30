import { describe, it, expect } from 'vitest'
import {
  makeToken, makeCode, makeDeviceKey, hashFor, sameSecret, tidyCode, looksLikeACode,
} from './the-client-link'

describe('the token in a client address', () => {
  it('is long, URL safe, and never the same twice', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 500; i++) {
      const t = makeToken()
      expect(t).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(t.length).toBeGreaterThanOrEqual(40)
      expect(seen.has(t)).toBe(false)
      seen.add(t)
    }
  })
})

describe('the six digit code', () => {
  it('is always six digits, leading zeros kept', () => {
    for (let i = 0; i < 2000; i++) expect(makeCode()).toMatch(/^\d{6}$/)
  })

  // A code that is never 000123 is a code with fewer than a million values.
  it('reaches the low numbers as well as the high ones', () => {
    let low = false
    for (let i = 0; i < 20000 && !low; i++) if (Number(makeCode()) < 100000) low = true
    expect(low).toBe(true)
  })

  it('tidies what people actually type', () => {
    expect(tidyCode(' 408 221 ')).toBe('408221')
    expect(tidyCode('408-221')).toBe('408221')
    expect(tidyCode('408221.')).toBe('408221')
    expect(tidyCode('4082219999')).toBe('408221')
    expect(tidyCode(null)).toBe('')
  })

  it('knows what is not one', () => {
    expect(looksLikeACode('408221')).toBe(true)
    expect(looksLikeACode('40822')).toBe(false)
    expect(looksLikeACode('abcdef')).toBe(false)
    expect(looksLikeACode(undefined)).toBe(false)
  })
})

describe('what is stored, and how it is compared', () => {
  const link = '5a1f0b2c-0000-4000-8000-000000000001'

  it('the same code hashes the same way every time', () => {
    expect(hashFor(link, '408221')).toBe(hashFor(link, '408221'))
  })

  // SALTED WITH THE LINK ID. Two clients with the same six digits must not
  // produce the same row, or a stolen database tells you which codes are live.
  it('the same code on a different link hashes differently', () => {
    expect(hashFor(link, '408221'))
      .not.toBe(hashFor('5a1f0b2c-0000-4000-8000-000000000002', '408221'))
  })

  it('the hash is not the code', () => {
    expect(hashFor(link, '408221')).not.toContain('408221')
    expect(hashFor(link, '408221')).toMatch(/^[0-9a-f]{64}$/)
  })

  it('matches the right one and refuses everything else', () => {
    const stored = hashFor(link, '408221')
    expect(sameSecret(link, '408221', stored)).toBe(true)
    expect(sameSecret(link, '408222', stored)).toBe(false)
    expect(sameSecret(link, '', stored)).toBe(false)
    expect(sameSecret(link, '408221', '')).toBe(false)
    expect(sameSecret(link, '408221', null)).toBe(false)
    expect(sameSecret(link, null, stored)).toBe(false)
  })

  // A STOLEN CODE FROM ANOTHER LINK IS STILL WRONG. Without the salt it would
  // not be - six digits is a small enough space that somebody would hit one.
  it('a code that is right for a different link is wrong here', () => {
    const other = '5a1f0b2c-0000-4000-8000-000000000002'
    expect(sameSecret(link, '408221', hashFor(other, '408221'))).toBe(false)
  })

  it('a remembered phone key is its own long secret, hashed the same way', () => {
    const key = makeDeviceKey()
    expect(key.length).toBeGreaterThanOrEqual(40)
    expect(sameSecret(link, key, hashFor(link, key))).toBe(true)
    expect(sameSecret(link, makeDeviceKey(), hashFor(link, key))).toBe(false)
  })
})
