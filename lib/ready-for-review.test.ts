// READY FOR REVIEW - the step before the compliance pack goes overseas.
//
// 1 Dec 2026. Fabio: "my credit team is not completing all the boxes. For
// example, employment history, ABN, employer details, address for the
// employer... when we're generating these documents, they're going to the
// overseas staff blank. So when they input the data into SalesTrekker, they
// need to manually keep chasing things."
//
// So the pack stops being the first thing they see: they are asked to open the
// deal, close the gaps, and push it through themselves.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { stillToConfirm } from './fact-find'

const NOTIFY = readFileSync('lib/salestrekker-notify.ts', 'utf8')
const ROUTE = readFileSync('app/api/notify-salestrekker/route.ts', 'utf8')
const FORM = readFileSync('app/(app)/deals/[id]/ComplianceForm.tsx', 'utf8')
const PAGE = readFileSync('app/(app)/deals/[id]/page.tsx', 'utf8')
const CLIENT = readFileSync('app/(app)/deals/[id]/DealPageClient.tsx', 'utf8')

// A WORKING APPLICANT WITH NOTHING FILLED IN BUT A NAME.
const bare = {
  fact_find_data: {
    applicants: [{
      firstName: 'Nicholas', lastName: 'Grant',
      dob: '1/1/1990', phoneMobile: '0400000000',
      addresses: [{ isCurrent: true, residentialStatus: 'Own home' }],
      employment: [{ isCurrent: true, employmentType: 'PAYG', startDate: '1/1/2020',
                     occupation: 'Electrician', employmentBasis: 'Full time',
                     employerName: 'Acme' }],
      income: [{ baseAmount: '100000', frequency: 'Annually' }],
    }],
  },
  bc_data: {},
}

describe('the two fields the overseas team chase most', () => {
  it('a blank employer ABN is a gap', () => {
    expect(stillToConfirm(bare)).toContain('Nicholas Grant — employer ABN')
  })

  it('and so is a blank employer address', () => {
    expect(stillToConfirm(bare)).toContain('Nicholas Grant — employer address')
  })

  it('filled in, neither is asked for', () => {
    const done = JSON.parse(JSON.stringify(bare))
    done.fact_find_data.applicants[0].employment[0].employerAbn = '51 824 753 556'
    done.fact_find_data.applicants[0].employment[0].employerAddress = '1 Market St, Sydney'
    const left = stillToConfirm(done)
    expect(left.some(x => /ABN|employer address/.test(x))).toBe(false)
  })

  it('NOT ASKED OF SOMEBODY WHO DOES NOT WORK', () => {
    const idle = JSON.parse(JSON.stringify(bare))
    idle.fact_find_data.applicants[0].employment[0].employmentType = 'Not working'
    expect(stillToConfirm(idle).some(x => /ABN|employer address/.test(x))).toBe(false)
  })
})

describe('the review email', () => {
  it('lists what is blank rather than asking for a review', () => {
    expect(NOTIFY).toContain('export async function notifyReadyForReview')
    expect(NOTIFY).toContain('blank on the Fact Find')
  })

  it('and still sends when nothing is missing', () => {
    expect(NOTIFY, 'a button that refuses is a button somebody presses twice')
      .toContain('Nothing is missing on the Fact Find.')
  })

  it('the link opens the Fact Find, not wherever the deal was left', () => {
    expect(NOTIFY).toContain('/deals/${dealId}?stage=FactFind')
    expect(NOTIFY).toContain('Open the Fact Find')
  })

  it('it generates nothing and marks nothing complete', () => {
    const fn = NOTIFY.slice(NOTIFY.indexOf('export async function notifyReadyForReview'),
                            NOTIFY.indexOf('export async function notifyDocsToFile'))
    expect(fn).not.toMatch(/attachments/)
    expect(fn).not.toMatch(/compliance_completed_at/)
  })
})

describe('the route', () => {
  it('has its own trigger', () => {
    expect(ROUTE).toContain("| 'ready_for_review'")
    expect(ROUTE).toContain("if (trigger === 'ready_for_review') {")
  })

  it('works the gaps out from the same place the documents do', () => {
    expect(ROUTE).toContain('const gaps = stillToConfirm(deal)')
  })

  it('and refuses out loud when nobody is set to receive it', () => {
    expect(ROUTE).toContain('Nobody is set in Settings to receive the compliance pack')
  })

  // THE SAME DESK AS THE PACK, BY THE SAME RULE - 2 Dec 2026.
  //
  // The first cut sent this to "when a new deal is created", which is a
  // different person in Settings. Fabio: "it should push to salestrekker and it
  // goes to the person as per screenshot we did 5 to Ellesse and then Ria if we
  // hit 5 in a day... that will be the same rule when we press push to review."
  it('goes to whoever the compliance pack goes to', () => {
    const block = ROUTE.slice(ROUTE.indexOf("if (trigger === 'ready_for_review')"),
                              ROUTE.indexOf("if (trigger === 'changed_after_compliance')"))
    expect(block).toContain('recipientEmail: packEmail')
    expect(block).toContain('recipientName: packName')
    // The words survive in the note explaining why they went - that is what
    // the note is for - so this looks for the code, not the name.
    expect(block, 'this is the new-deal recipient, a different person in Settings')
      .not.toMatch(/recipient(Email|Name): ellie/)
  })

  it('and claims the deal, so the push lands on the same desk', () => {
    const block = ROUTE.slice(ROUTE.indexOf("if (trigger === 'ready_for_review')"),
                              ROUTE.indexOf("if (trigger === 'changed_after_compliance')"))
    expect(block).toContain('compliance_pack_user_id: packChosenId')
    expect(block, 'a claim that does not count lets the cap be walked past')
      .toContain('compliance_pack_at')
  })

  it('claiming it twice does not spend a second slot', () => {
    const block = ROUTE.slice(ROUTE.indexOf("if (trigger === 'ready_for_review')"),
                              ROUTE.indexOf("if (trigger === 'changed_after_compliance')"))
    expect(block).toContain('if (!mine?.compliance_pack_user_id)')
  })
})

describe('the button', () => {
  it('sits beside Push to SalesTrekker, not instead of it', () => {
    expect(FORM).toContain('Send for review')
    expect(FORM).toContain('Push to SalesTrekker')
  })

  it('sends the review trigger and nothing else', () => {
    expect(FORM).toContain("trigger: 'ready_for_review'")
  })

  it('and says how many gaps went with it', () => {
    expect(FORM).toContain('Push to SalesTrekker once they are done.')
  })
})

// A LINK THAT NAMES A TAB OPENS ON THAT TAB.
//
// It did not. The page read the tab out of the URL, passed it in, and the
// component ignored it - so every ?stage= link the portal has ever sent landed
// on whatever stage the deal had reached instead.
describe('the tab in the link', () => {
  it('is passed through exactly as it arrived', () => {
    expect(PAGE).toContain('initialStage={stage}')
    expect(PAGE, 'a fallback here hides "no tab asked for" from the page')
      .not.toContain("initialStage={stage || 'FactFind'}")
  })

  it('and the page opens on it', () => {
    expect(CLIENT).toMatch(/const asked = String\(initialStage \|\| ''\)\.trim\(\)/)
    expect(CLIENT).toContain('validStages.includes(asked) ? asked : currentStage(deal)')
  })

  it('an unknown tab is no tab, never a blank page', () => {
    expect(CLIENT).toContain('validStages.includes(asked)')
  })

  it('and with no tab named it still opens where the work is', () => {
    expect(CLIENT).toContain(': currentStage(deal)')
  })
})
