// THE SETTLEMENT PANEL SAVES AS YOU TYPE, AND THE QUICK LOOK DOES THE WORK.
//
// 2 Dec 2026. Fabio: "any reason why this section only saves when we press Save
// at the bottom? we don't have that issue anywhere else in the portal."
//
// There was no reason. It was written on 2 September with a Save button and
// when the rest of the portal moved to saving as you type it was never brought
// across - and it was the only screen in the portal that worked that way, which
// is how he noticed.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const PANEL = readFileSync('app/(app)/deals/[id]/DealSettlementPanel.tsx', 'utf8')
const PEEK = readFileSync('components/DealPeek.tsx', 'utf8')
const STRIP = readFileSync('components/PeekSettlement.tsx', 'utf8')

describe('no Save button', () => {
  it('it is gone', () => {
    expect(PANEL).not.toMatch(/>\s*\{busy \? 'Saving…' : 'Save'\}\s*</)
    expect(PANEL).not.toMatch(/onClick=\{\(\) => save\(\)\}/)
  })

  it('and it writes after a pause instead', () => {
    expect(PANEL).toContain('setTimeout(() => { void save() }, 800)')
  })

  it('DRAWING A DEAL IS NOT EDITING IT. The first run never writes', () => {
    expect(PANEL, 'otherwise opening a deal stamps settlement_updated_at')
      .toContain('if (!settled.current) { settled.current = true; return }')
  })

  it('keyed on the answers, so a re-render cannot postpone the write', () => {
    expect(PANEL).toContain('}, [JSON.stringify(draft)])')
  })

  it('a refusal is still said out loud', () => {
    expect(PANEL).toContain("'NOT SAVED - '")
    expect(PANEL, 'a screen that saves by itself has to shout when it does not')
      .toMatch(/\{msg && \(/)
  })
})

// WHERE THIS DEAL IS, IN ONE LINE. Fabio: "a little more colour, give some love."
describe('the run along the top', () => {
  it('reads the same step the board columns read', () => {
    expect(PANEL).toContain('const here = stepOf(deal)')
  })

  it('done green, the one it is on red, the rest grey', () => {
    expect(PANEL).toContain("i < at ? 'bg-done' : i === at ? 'bg-chase' : 'bg-line'")
  })

  it('and it is not drawn on a settled deal, which has no run left', () => {
    expect(PANEL).toContain('{!d.settled_at && <TheRun deal={d} />}')
  })
})

// THE QUICK LOOK ANSWERS THE SETTLEMENT QUESTIONS WITHOUT OPENING THE DEAL.
describe('the quick look', () => {
  it('shows the outstandings, and they can be ticked from there', () => {
    expect(STRIP).toMatch(/<Outstandings\s/)
    expect(STRIP, 'it was a read-only line of what had been typed')
      .not.toContain('const waiting = String(d?.outstandings')
  })

  it('shows the LATEST update only, not the whole trail', () => {
    expect(PEEK).toContain('const latest = entries[0]')
    expect(PEEK).toContain('Latest update')
  })

  it('with the bar to write the next one, which adds rather than replaces', () => {
    expect(PEEK).toContain('addPatch(deal, w,')
    expect(PEEK).toContain('this is added to the trail')
  })

  it('and a way to the rest of them', () => {
    expect(PEEK).toMatch(/See all \{entries\.length\} updates/)
  })

  it('Open Statements is gone', () => {
    expect(PEEK, 'two buttons, and Open deal is the one anybody was going to press')
      .not.toContain('Open Statements')
  })

  it('it knows who is signed in, so a tick records a name', () => {
    expect(PEEK).toContain('const found = useWhoIAm()')
  })
})
