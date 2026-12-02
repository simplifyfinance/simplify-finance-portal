// OUTSTANDINGS ARE THINGS, NOT A SENTENCE.
//
// 2 Dec 2026. "PEXA TOL, pending OFI" was one typed line with two things in it
// that the portal could not tell apart. Fabio: "the actual outstandings box is
// a line we type things, can we make that more of a checklist".
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import {
  parseTyped, outstandingsOf, stillOpen, countLabel, summaryText,
  addOutstanding, toggleOutstanding, listFromText, isDone,
} from './outstandings'

const NOW = new Date('2026-12-02T00:00:00+11:00')

describe('reading the line somebody already typed', () => {
  it('splits one line on its commas', () => {
    expect(parseTyped('PEXA TOL, pending OFI')).toEqual(['PEXA TOL', 'pending OFI'])
  })

  it('A DELIBERATE LIST IS NOT RE-CUT. Lines mean lines', () => {
    expect(parseTyped('Rates notice, signed, from CBA\nPEXA TOL'))
      .toEqual(['Rates notice, signed, from CBA', 'PEXA TOL'])
  })

  it('reads bullets, because people type lists however the box is shaped', () => {
    expect(parseTyped('- PEXA TOL\n- pending OFI')).toEqual(['PEXA TOL', 'pending OFI'])
  })

  it('one thing is one thing', () => {
    expect(parseTyped('PEXA TOL')).toEqual(['PEXA TOL'])
  })

  it('and nothing is nothing', () => {
    expect(parseTyped('')).toEqual([])
    expect(parseTyped(null)).toEqual([])
    expect(parseTyped('  ,  , ')).toEqual([])
  })
})

describe('a deal nobody has touched since this shipped', () => {
  const old = { outstandings: 'PEXA TOL, pending OFI' }

  it('shows its ticks straight away, read off the text', () => {
    expect(outstandingsOf(old).map(o => o.what)).toEqual(['PEXA TOL', 'pending OFI'])
  })

  it('and nothing is migrated in bulk - the list is written when it is touched', () => {
    const patch = listFromText(old)!
    expect(patch.outstandings_list).toHaveLength(2)
    expect(listFromText({ outstandings_list: [] }), 'already a list').toBeNull()
    expect(listFromText({}), 'nothing to write down').toBeNull()
  })
})

describe('adding and clearing', () => {
  const deal = () => ({ outstandings_list: [
    { id: 'a', what: 'PEXA TOL', addedBy: 'Belle Nunez', addedAt: '2026-11-28T00:00:00Z' },
    { id: 'b', what: 'Pending OFI', addedBy: 'Belle Nunez', addedAt: '2026-11-28T00:00:00Z' },
  ] })

  it('adding records who and when', () => {
    const patch = addOutstanding(deal(), 'Rates notice', 'Julian Kok', NOW)!
    const last = patch.outstandings_list[2]
    expect(last.what).toBe('Rates notice')
    expect(last.addedBy).toBe('Julian Kok')
    expect(last.addedAt).toBe(NOW.toISOString())
  })

  it('nothing typed adds nothing', () => {
    expect(addOutstanding(deal(), '   ', 'Julian Kok', NOW)).toBeNull()
  })

  it('clearing records who cleared it', () => {
    const patch = toggleOutstanding(deal(), 'a', 'Julian Kok', NOW)
    const one = patch.outstandings_list.find(o => o.id === 'a')!
    expect(isDone(one)).toBe(true)
    expect(one.doneBy).toBe('Julian Kok')
  })

  it('AND PUTTING IT BACK LEAVES NO HALF-FILLED ROW', () => {
    const done = toggleOutstanding(deal(), 'a', 'Julian Kok', NOW)
    const back = toggleOutstanding({ outstandings_list: done.outstandings_list }, 'a', 'Belle', NOW)
    const one = back.outstandings_list.find(o => o.id === 'a')!
    expect(isDone(one)).toBe(false)
    expect(one.doneBy, 'a date on a thing that is outstanding again').toBeUndefined()
  })

  it('a tick lands on the row it was aimed at, never on the one beside it', () => {
    const patch = toggleOutstanding(deal(), 'b', 'Julian Kok', NOW)
    expect(isDone(patch.outstandings_list[0])).toBe(false)
    expect(isDone(patch.outstandings_list[1])).toBe(true)
  })

  it('cleared items are NOT deleted - they are the record of what we waited on', () => {
    const patch = toggleOutstanding(deal(), 'a', 'Julian Kok', NOW)
    expect(patch.outstandings_list).toHaveLength(2)
  })
})

// THE TEXT COLUMN IS KEPT, AND KEPT CORRECT.
//
// Four things read deals.outstandings, including the client settlement email
// through outstandingLines(). So the text is rewritten as the things still
// OPEN - which has a second effect worth having: a cleared item leaves the
// client email by itself.
describe('the text column stays true', () => {
  const deal = () => ({ outstandings_list: [
    { id: 'a', what: 'PEXA TOL' },
    { id: 'b', what: 'Pending OFI' },
  ] })

  it('is only what is still open', () => {
    const patch = toggleOutstanding(deal(), 'a', 'Julian Kok', NOW)
    expect(patch.outstandings).toBe('Pending OFI')
  })

  it('and empties when everything is cleared', () => {
    let list = toggleOutstanding(deal(), 'a', 'J', NOW).outstandings_list
    const patch = toggleOutstanding({ outstandings_list: list }, 'b', 'J', NOW)
    expect(patch.outstandings).toBe('')
  })

  it('adding one puts it back on the line', () => {
    expect(addOutstanding(deal(), 'Rates notice', 'J', NOW)!.outstandings)
      .toBe('PEXA TOL, Pending OFI, Rates notice')
  })

  it('summaryText and stillOpen cannot disagree', () => {
    const items = outstandingsOf(deal())
    expect(summaryText(items).split(', ').filter(Boolean)).toHaveLength(stillOpen(items).length)
  })
})

describe('what the label says', () => {
  it('counts what is left, not what there is', () => {
    expect(countLabel(outstandingsOf({ outstandings: 'a, b, c' }))).toBe('3 left')
  })

  it('says All clear rather than "0 left"', () => {
    expect(countLabel([{ id: 'a', what: 'x', doneAt: '2026-12-01T00:00:00Z' }])).toBe('All clear')
  })

  it('and says nothing at all where none was ever recorded', () => {
    expect(countLabel([]), 'nought of nought is not a number anybody needs').toBe('')
  })
})

describe('the screens', () => {
  const BOX = readFileSync('components/Outstandings.tsx', 'utf8')
  const PANEL = readFileSync('app/(app)/deals/[id]/DealSettlementPanel.tsx', 'utf8')
  const PEEK = readFileSync('components/PeekSettlement.tsx', 'utf8')
  const SCREEN = readFileSync('app/(app)/settlements/page.tsx', 'utf8')

  it('ONE COMPONENT, THREE PLACES - three copies would be three meanings of cleared', () => {
    for (const f of [PANEL, PEEK, SCREEN]) {
      expect(f).toMatch(/<Outstandings\s/)
    }
  })

  it('the box is round, and red only on the ring', () => {
    expect(BOX, 'a square on this portal means a step that is done').toContain('rounded-full')
    expect(BOX).toContain('border-chase')
    expect(BOX, 'no red container - Fabio: "no red box please"').not.toMatch(/bg-chase-bg/)
  })

  it('a cleared row goes soft green, so the done ones read as a block', () => {
    expect(BOX).toContain('bg-done-bg')
  })

  it('and it writes straight through rather than waiting on a debounce', () => {
    expect(PANEL).toContain('onWrite={patch => save(patch)}')
  })

  it('the typed line is gone from all three', () => {
    for (const f of [PANEL, SCREEN]) {
      expect(f, 'the old single input').not.toContain("placeholder=\"PEXA TOL, pending OFI\"")
    }
  })
})
