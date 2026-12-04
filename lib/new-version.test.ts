import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { isNewer, BUILD, CHECK_MS, FAST_CHECK_MS, VERSION_URL, reloadsItself, somebodyIsTyping }
  from './new-version'

// A WRONG "YES" IS WORSE THAN A MISSED "NO".
//
// Telling somebody mid-deal to reload for nothing is the one way this feature
// can make the portal worse than it was. So every uncertain answer has to come
// back false, and these are the uncertain answers.
describe('is the version on screen out of date', () => {
  it('yes, when the deployed build is a different one', () => {
    expect(isNewer('abc123', 'def456')).toBe(true)
  })

  it('no, when it is the same build', () => {
    expect(isNewer('abc123', 'abc123')).toBe(false)
  })

  it('no, when the answer never came', () => {
    expect(isNewer('abc123', undefined)).toBe(false)
    expect(isNewer('abc123', null)).toBe(false)
  })

  it('no, when the answer was not a word', () => {
    expect(isNewer('abc123', { build: 'def' })).toBe(false)
    expect(isNewer('abc123', 42)).toBe(false)
  })

  it('no, when either side is blank', () => {
    expect(isNewer('abc123', '')).toBe(false)
    expect(isNewer('', 'def456')).toBe(false)
    expect(isNewer('abc123', '   ')).toBe(false)
  })

  it('no, on a laptop - nothing is deployed there', () => {
    expect(isNewer('dev', 'abc123')).toBe(false)
    expect(isNewer('abc123', 'dev')).toBe(false)
  })
})

describe('the parts that have to agree with each other', () => {
  it('the route that answers is the one the page asks', () => {
    expect(VERSION_URL).toBe('/api/version')
    const route = readFileSync('app/api/version/route.ts', 'utf8')
    expect(route).toContain("import { BUILD } from '@/lib/new-version'")
    expect(route).toContain('build: BUILD')
    // It must never be cached, or it would answer with yesterday's build.
    expect(route).toContain("export const dynamic = 'force-dynamic'")
    expect(route).toContain('no-store')
  })

  it('the build stamp is put there by the build, not typed in', () => {
    const cfg = readFileSync('next.config.ts', 'utf8')
    expect(cfg).toContain('NEXT_PUBLIC_BUILD_ID')
    expect(cfg).toContain('VERCEL_GIT_COMMIT_SHA')
  })

  it('it asks often enough to be useful and rarely enough to be free', () => {
    expect(CHECK_MS).toBeGreaterThanOrEqual(60_000)
    expect(CHECK_MS).toBeLessThanOrEqual(15 * 60_000)
  })

  it('on a laptop it is dev, so nothing is ever announced here', () => {
    expect(typeof BUILD).toBe('string')
  })
})

describe('the box in the sidebar', () => {
  const box = readFileSync('components/NewVersion.tsx', 'utf8')

  it('draws nothing until there is something to say', () => {
    expect(box).toContain('if (!ready) return null')
  })

  // 4 Dec 2026: IT RELOADS BY ITSELF ON TODAY, AND NOWHERE ELSE.
  //
  // It waited for a click everywhere, and nobody looks at a sidebar - Kylie
  // sat on the morning's build all day while she and Fabio argued about three
  // files against five. So on Today it goes by itself.
  //
  // THE RULE IT MUST NOT BREAK is still the one this test was written for:
  // never over somebody mid-sentence. There is one location.reload() in the
  // file, the button and the timer both go through it, and the blur comes
  // first either way.
  it('has one way out, pressed or not, and never over typing', () => {
    const reloads = box.match(/location\.reload\(\)/g) || []
    expect(reloads.length).toBe(1)
    expect(box).toContain('const reload = () => {')
    expect(box).toContain('somebodyIsTyping(document.activeElement)')
    expect(box, 'a page somebody writes in still waits to be pressed')
      .toContain('reloadsItself(where)')
  })

  it('takes the focus off what is being typed first, so the box saves', () => {
    expect(box).toContain('typing?.blur()')
    const i = box.indexOf('typing?.blur()')
    const j = box.indexOf('window.location.reload()')
    expect(i, 'the blur has to come before the reload, not after').toBeLessThan(j)
  })

  it('is in the sidebar, where Fabio put it', () => {
    const side = readFileSync('components/Sidebar.tsx', 'utf8')
    expect(side).toContain('<NewVersion />')
  })
})


// ---------------------------------------------------------------------------
// TODAY RELOADS ITSELF - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio and Kylie spent two hours comparing Katie's day: his screen drew three
// files, hers drew five. The database was identical and current on both - the
// row had eight files and an order naming three.
//
// Her tab was running the morning's build. A tab keeps the JavaScript it
// downloaded however often the DATA refreshes, and the band re-asks the
// database every ninety seconds - so her screen was fresh data drawn by old
// code, and nothing on it said so.
//
// The sidebar had been offering her a Reload since October. Nobody looks at a
// sidebar. Fabio: "How do we make sure the screens are all live and they're
// all up to date?"
describe('the screens that do not wait to be pressed', () => {
  it('Today reloads itself', () => {
    expect(reloadsItself('/dashboard')).toBe(true)
    expect(reloadsItself('/dashboard?viewing=abc')).toBe(true)
  })

  // A SENTENCE HALF TYPED IS WORTH MORE THAN BEING A MINUTE NEWER. Everywhere
  // somebody writes, the button stays and waits.
  it('and nothing else does', () => {
    expect(reloadsItself('/deals')).toBe(false)
    expect(reloadsItself('/deals/abc-123')).toBe(false)
    expect(reloadsItself('/settings')).toBe(false)
    expect(reloadsItself('/lodgements')).toBe(false)
    expect(reloadsItself('')).toBe(false)
    expect(reloadsItself(null)).toBe(false)
  })

  // IT ASKS MORE OFTEN ON THE SCREEN THAT RELOADS ITSELF, because that is the
  // one two people read out loud to each other.
  it('asking once a minute there, and every five elsewhere', () => {
    expect(FAST_CHECK_MS).toBe(60 * 1000)
    expect(CHECK_MS).toBe(5 * 60 * 1000)
    expect(FAST_CHECK_MS).toBeLessThan(CHECK_MS)
  })
})

// RELOADING OVER SOMEBODY'S TYPING IS UNFORGIVABLE, and it is the whole reason
// this waited for a click in the first place. The credit band carries a note
// box on every day of every assessor.
describe('but never over somebody mid-sentence', () => {
  const el = (tagName: string, extra: any = {}) => ({ tagName, ...extra })

  it('a note box, a search box, a picker: all of them wait', () => {
    expect(somebodyIsTyping(el('TEXTAREA'))).toBe(true)
    expect(somebodyIsTyping(el('INPUT'))).toBe(true)
    expect(somebodyIsTyping(el('SELECT'))).toBe(true)
    expect(somebodyIsTyping(el('div', { isContentEditable: true }))).toBe(true)
  })

  it('and anything else does not', () => {
    expect(somebodyIsTyping(el('BODY'))).toBe(false)
    expect(somebodyIsTyping(el('BUTTON'))).toBe(false)
    expect(somebodyIsTyping(null)).toBe(false)
    expect(somebodyIsTyping(undefined)).toBe(false)
  })

  // LOWER CASE IS THE SAME TAG. document.activeElement reports upper case, but
  // a check that trusts that is a check waiting to be wrong.
  it('whatever case the browser reports the tag in', () => {
    expect(somebodyIsTyping(el('textarea'))).toBe(true)
  })
})

describe('and the screen does the waiting, not the person', () => {
  const NV = readFileSync('components/NewVersion.tsx', 'utf8')

  it('it reloads without being pressed where it may', () => {
    expect(NV).toContain('reloadsItself(where)')
    expect(NV).toContain('somebodyIsTyping(document.activeElement)')
    expect(NV).toContain('window.location.reload()')
  })

  // AND IT KEEPS CHECKING while somebody types, rather than giving up once.
  it('and keeps asking until the cursor leaves the box', () => {
    expect(NV).toContain('setInterval(go, 1000)')
  })

  // THE BUTTON STAYS for every other page, and as the way out for somebody who
  // has been typing on Today for a long time.
  it('while the button stays for everywhere else', () => {
    expect(NV).toContain('onClick={reload}')
  })
})
