import { describe, it, expect } from 'vitest'
import * as fs from 'fs'

// THE DOCUMENTS TAB IS NEVER LOCKED. NOT AT ANY STAGE. NOT EVER.
//
// 30 Nov 2026. The tab was built inside TabLock with the other six, which puts
// a real <fieldset disabled> around it the moment a deal is lodged - every tick
// box and every button switched off by the browser.
//
// That is wrong in a way that would have gone unnoticed for weeks, because it
// only shows on a lodged deal. The fourth lane of documents - SFG compliance -
// is chased by the settlements team AFTER lodgement, and documents keep
// arriving right up to settlement. Fabio: "we're going to add documents all the
// way to settlement. That documents tab is to stay open at all times. Always
// and always."
//
// A comment would not have held this. The fix is structural - the tab renders
// outside the lock - and this test is what keeps it there when somebody tidies
// the page up in six months.
const PAGE = fs.readFileSync('app/(app)/deals/[id]/DealPageClient.tsx', 'utf8')

describe('the documents tab is never locked', () => {
  it('renders outside TabLock, not inside it', () => {
    const docs = PAGE.indexOf("stage === 'Documents'")
    const lock = PAGE.indexOf('<TabLock')
    expect(docs, 'the Documents tab is not on the deal page').toBeGreaterThan(-1)
    expect(lock, 'TabLock is not on the deal page').toBeGreaterThan(-1)
    expect(docs,
      'the Documents tab is rendered inside TabLock, which disables every button '
      + 'on it once a deal is lodged - and documents keep arriving until settlement')
      .toBeLessThan(lock)
  })

  // The other six stay inside it. This is an exception for one tab, not a hole.
  //
  // Matched on the component each one renders, not on the stage name alone -
  // `stage === 'Statements'` appears earlier in the file for its own reasons,
  // and a prefix match here would have made this test pass or fail for the
  // wrong reason. The same trap as <FileNotes in three-boxes-in-order.
  it('and every other tab is still inside the lock', () => {
    const lock = PAGE.indexOf('<TabLock')
    const renders: [string, string][] = [
      ['FactFind', '<FactFindForm'], ['Statements', '<StatementAnalysis'],
      ['BC', '<BCForm'], ['LO', '<LOForm'],
      ['Compliance', '<ComplianceForm'], ['FileNotes', '<FileNotesTab'],
    ]
    for (const [tab, mark] of renders) {
      const at = PAGE.indexOf(mark)
      expect(at, `${tab} is not on the deal page`).toBeGreaterThan(-1)
      expect(at, `${tab} has escaped the lock`).toBeGreaterThan(lock)
    }
  })
})
