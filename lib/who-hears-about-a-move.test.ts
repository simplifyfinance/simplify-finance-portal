// THREE NOTIFICATIONS THAT WERE GOING TO THE WRONG PEOPLE, OR SAYING THE WRONG
// THING. 2 Dec 2026, all three from the team's own inboxes.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { creditNeedsToKnow, inTheSettlementRun, whoWasToldLine } from './whose-move-is-it'

// ---------------------------------------------------------------------------
// 1. "I DON'T THINK THE CM NEEDS THIS EMAIL?"
//
// Kylie, forwarding a moved-back email that went to a credit officer about a
// Settled -> Settlement booked move made by Julian in settlements.
// ---------------------------------------------------------------------------
describe('who hears about a deal moving back', () => {
  it('nobody in credit, for a move inside the settlement run', () => {
    expect(creditNeedsToKnow('settled', 'settlement_booked')).toBe(false)
    expect(creditNeedsToKnow('settlement_booked', 'contracts_returned')).toBe(false)
    expect(creditNeedsToKnow('contracts_returned', 'formal')).toBe(false)
  })

  it('but they ARE told when it lands back in their half', () => {
    expect(creditNeedsToKnow('settled', 'lodged')).toBe(true)
    expect(creditNeedsToKnow('formal', 'compliance')).toBe(true)
    expect(creditNeedsToKnow('offer_accepted', 'lodged')).toBe(true)
  })

  it('and about everything before formal approval, as before', () => {
    expect(creditNeedsToKnow('compliance_sent', 'lo')).toBe(true)
    expect(creditNeedsToKnow('lodged', 'compliance')).toBe(true)
  })

  it('the run starts at formal approval', () => {
    expect(inTheSettlementRun('formal')).toBe(true)
    expect(inTheSettlementRun('offer_accepted')).toBe(false)
  })

  it('LOST IS NOT A SETTLEMENT STAGE, whatever order it sits in', () => {
    expect(inTheSettlementRun('lost')).toBe(false)
    expect(creditNeedsToKnow('settled', 'lost')).toBe(true)
  })

  it('and whoever moved it is told who was told', () => {
    expect(whoWasToldLine('settled', 'settlement_booked'))
      .toContain('nobody in credit was emailed')
    expect(whoWasToldLine('settled', 'lodged', 'Mellissa Sedin'))
      .toBe('Mellissa Sedin has been told.')
  })

  it('the route asks before it sends', () => {
    const ROUTE = readFileSync('app/api/move-deal-back/route.ts', 'utf8')
    expect(ROUTE).toContain('creditNeedsToKnow(from, target)')
  })
})

// ---------------------------------------------------------------------------
// 2. "SAVE THE 0 ATTACHED PDFS TO ONEDRIVE"
//
// Belinda Benson, 1 Dec. All three PDFs failed, the catch was empty, and the
// email went out counting nothing.
// ---------------------------------------------------------------------------
describe('the compliance pack when nothing generated', () => {
  const MAIL = readFileSync('lib/salestrekker-notify.ts', 'utf8')
  const ROUTE = readFileSync('app/api/notify-salestrekker/route.ts', 'utf8')
  const FORM = readFileSync('app/(app)/deals/[id]/ComplianceForm.tsx', 'utf8')

  it('the email says so instead of counting nought', () => {
    expect(MAIL).toContain('The PDFs did not generate &mdash; nothing is attached')
    expect(MAIL).toContain('(attachments || []).length === 0')
  })

  it('and step 2 still stands - the boxes come off the portal, not the PDFs', () => {
    expect(MAIL).toContain('carry on with step 2')
  })

  it('THE FAILURE IS NO LONGER SWALLOWED', () => {
    expect(ROUTE, 'the catch was empty, so the reason was thrown away')
      .toContain("console.error('[notify-salestrekker] the compliance pack did not generate'")
    expect(ROUTE).toContain('packFailed =')
  })

  it('and the person who pressed the button is told', () => {
    expect(ROUTE).toContain('packProblem:')
    expect(FORM).toContain('said?.packProblem')
  })

  it('the push itself is still never blocked by it', () => {
    expect(ROUTE, 'a PDF is not worth refusing a compliance push over')
      .not.toMatch(/if \(packFailed\) return/)
  })
})

// ---------------------------------------------------------------------------
// 3. "WHY CREDIT ASSIGNED TO THE FILE NOT CC'D ON THIS?"
//
// The email that says a client has picked a bank went to the broker and info@,
// and to nobody else - including the assessor whose work it starts.
// ---------------------------------------------------------------------------
describe('the client chose a bank', () => {
  const FLOW = readFileSync('lib/proceed-flow.ts', 'utf8')

  it('the credit assessor is copied', () => {
    expect(FLOW).toContain('const onCredit = supabase ? await whoIsOnCredit(supabase, deal) : null')
    expect(FLOW).toContain('cc: copies,')
  })

  it('COPIED, NOT ADDRESSED - the broker owns the client', () => {
    expect(FLOW).toContain('to: brokerRecord.email,')
  })

  it('and info@ keeps its copy', () => {
    expect(FLOW).toContain("'info@simplifyfinance.com.au'")
  })

  it('no officer on the file is not a failure, just nobody copied', () => {
    const WHO = readFileSync('lib/who-is-on-credit.ts', 'utf8')
    expect(WHO).toContain('if (!id) return null')
    expect(WHO, 'a notification is never worth failing a deal over').toContain('catch {')
  })
})
