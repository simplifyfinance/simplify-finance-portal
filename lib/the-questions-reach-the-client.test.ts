// THE QUESTIONS GET TO THE CLIENT, AND THE DATE GETS RECORDED.
//
// 27 Oct 2026, and this file read: "I want that added to the BC email and then
// to the LO email for the ones that are still unanswered after BC email".
//
// 1 DEC 2026, AND THEY GO SOMEWHERE ELSE NOW. Fabio: the questions move into
// the portal with the documents. They sat on the BC tab and the lending options
// tab and rode out as prose below the figures in both emails - where a busy
// person skims past them, nothing records that they did not answer, nothing
// chases them, and two weeks later credit asks the same thing.
//
// They are asked on the client's own document page now: behind their code, one
// at a time, each saying why, counted in the same total and chased on the same
// cycle as the documents.
//
// THIS FILE WAS NOT DELETED, IT WAS TURNED ROUND. It used to insist the two
// emails carried the questions. It now insists they do not, and that the page
// that replaced them does - which is the same guard pointed at the truth.
//
// It reads source rather than running the screens, for the same reason
// lib/the-split-travels.test.ts does: the fault being guarded against is a
// shape, and a shape is held in place by naming it.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const BC_ROUTE = readFileSync('app/api/generate-email/route.ts', 'utf8')
const LO_ROUTE = readFileSync('app/api/generate-lo-email/route.ts', 'utf8')
const BC_FORM = readFileSync('app/(app)/deals/[id]/BCForm.tsx', 'utf8')
const LO_FORM = readFileSync('app/(app)/deals/[id]/LOForm.tsx', 'utf8')
const PANEL = readFileSync('components/WhatWeStillNeed.tsx', 'utf8')
const BOX = readFileSync('components/DocumentsBox.tsx', 'utf8')
const PAGE = readFileSync('app/documents/[token]/page.tsx', 'utf8')
const ACTIONS = readFileSync('app/documents/[token]/actions.ts', 'utf8')

const codeOnly = (src: string) =>
  src.split('\n').filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*')).join('\n')

describe('neither email carries them any more', () => {
  for (const [name, src] of [['the BC', BC_ROUTE], ['the lending options', LO_ROUTE]] as const) {
    it(`${name} email does not build the block`, () => {
      expect(codeOnly(src), `${name} email is still asking questions`)
        .not.toContain('stillNeedFor(')
    })
  }

  // The block builder is still in the repository and still tested. Nothing
  // calls it from an email; if something starts to, this fails.
  it('and nothing else quietly picks it up', () => {
    for (const [name, src] of [['BC form', BC_FORM], ['LO form', LO_FORM]] as const) {
      expect(codeOnly(src), `${name} is building the questions block`)
        .not.toContain('stillNeedFor(')
    }
  })
})

describe('neither tab manages them any more', () => {
  for (const [name, src] of [['the BC tab', BC_FORM], ['the lending options tab', LO_FORM]] as const) {
    it(`${name} does not draw the panel`, () => {
      expect(codeOnly(src), `${name} still has the questions panel on it`)
        .not.toContain('<WhatWeStillNeed')
    })
  }

  // ONE HOME. A question managed in two places is a question worded one way on
  // one screen and another way on the other.
  it('the Documents tab does', () => {
    expect(BOX).toContain('<WhatWeStillNeed')
    expect(BOX).toContain("variant === 'tab'")
  })
})

describe('and the asking is no longer done by an email', () => {
  for (const [name, src] of [['the BC', BC_FORM], ['the lending options', LO_FORM]] as const) {
    it(`sending ${name} email does not mark a question as asked`, () => {
      // The date measures how long a client has been waiting on a QUESTION.
      // Stamping it when a figures email goes out would start that clock on
      // something the client was never shown.
      expect(codeOnly(src), `${name} still stamps questions as asked`)
        .not.toContain('askedPatch(')
    })
  }
})

describe('the page that replaced them', () => {
  it('asks the same questions, from the same list', () => {
    expect(PAGE).toContain('questionsForDeal')
    expect(PAGE).toContain('<AnswersForm')
  })

  // THE SAME FORM THE SIGNED-LINK PAGE USES. Two forms means a question is
  // worded one way on one page and another way on the other, and every kind of
  // answer - an address, a job, a car - handled twice.
  it('with the form that has been in front of real clients since October', () => {
    expect(PAGE).toContain("from '@/app/answers/[token]/AnswersForm'")
  })

  it('and saves them the same way, onto the same deal', () => {
    expect(ACTIONS).toContain('saveAnswersForDeal')
  })

  // BEHIND THE CODE. The old answers page is an open link - anybody holding it
  // is in. That is the thing being replaced, so the replacement must not have
  // the same hole.
  it('behind the client’s own code, not on an open link', () => {
    expect(PAGE).toContain('CodeScreen')
    expect(PAGE).toContain('phoneIsRemembered')
  })
})

describe('the panel itself still works, wherever it is drawn', () => {
  it('unticking drops a question from one ask and does not answer it', () => {
    expect(PANEL).toContain('dropped')
    expect(PANEL).toContain('onDropped')
  })
})
