import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { TEMPLATES } from './milestone-emails'
import { assembleMilestoneEmail } from './milestone-send'

// THE CLIENT EMAILS ARE OUTSIDE THE LOCK, AND THE BROWSER NEVER WRITES ONE.
//
// Two separate promises, both of which have already been broken once in this
// codebase by somebody who meant well.
//
// THE LOCK. TabLock wraps a locked tab in `<fieldset disabled>`, which disables
// every control underneath it with no way to re-enable one by nesting. The three
// PDFs learned this on 29 Sep - a lodged deal could not open its own documents,
// and lodgement is exactly when they are wanted. A formal approval email has the
// same shape: the deal is nearly always lodged by the time the bank approves it,
// so an email button inside a tab would be dead on arrival.
//
// THE EMAIL. Everything that goes to a client under our licence number is built
// on the server from the deal. The browser posts which deal, which template,
// which blocks were ticked, the free text and the bank's letter - and nothing
// else. If the subject or the HTML could be posted, a stale tab could send a
// client last week's loan amount, and a developer console could send anything at
// all.

const page = readFileSync('app/(app)/deals/[id]/DealPageClient.tsx', 'utf8')
const ui = readFileSync('components/MilestoneEmails.tsx', 'utf8')
const lock = readFileSync('components/TabLock.tsx', 'utf8')
const route = readFileSync('app/api/send-milestone-email/route.ts', 'utf8')

describe('the emails are outside the lock', () => {
  it('the lock really does disable everything under it', () => {
    expect(lock).toContain('<fieldset disabled')
  })

  it('is on the page at all', () => {
    expect(page).toContain('<MilestoneEmails')
  })

  it('is drawn above the tabs, not inside one', () => {
    const emails = page.indexOf('<MilestoneEmails')
    const locked = page.indexOf('<TabLock')
    expect(emails).toBeGreaterThan(-1)
    expect(locked).toBeGreaterThan(-1)
    expect(emails, 'a client email inside TabLock is unreachable the moment the deal is lodged')
      .toBeLessThan(locked)
  })
})

describe('the buttons do not collide with the tabs', () => {
  // The same trap the PDFs fell into: two controls with one name, a centimetre
  // apart, and neither a robot nor a person can say which was meant.
  // The five tab names moved into components/DealTabCards.tsx when the tab
  // row became cards - 5 Oct 2026. Same list, read from its new home.
  const tabCards = readFileSync('components/DealTabCards.tsx', 'utf8')
  const tabLabels = [...tabCards.matchAll(/label: '([^']+)' \}/g)].map(m => m[1])

  it('found the tab labels, so the test below is testing something', () => {
    expect(tabLabels).toContain('Fact Find')
    expect(tabLabels.length).toBeGreaterThanOrEqual(5)
  })

  it('no email is named the same as a tab', () => {
    const clash = TEMPLATES.map(t => t.name).filter(n => tabLabels.includes(n))
    expect(clash).toEqual([])
  })
})

describe('the browser posts the deal, never the email', () => {
  // Everything the component puts on the form, read off the component itself.
  const posted = [...ui.matchAll(/body\.(?:set|append)\('([^']+)'/g)].map(m => m[1])

  it('found the send, so the test below is testing something', () => {
    expect(posted.length).toBeGreaterThan(3)
    expect(posted).toContain('dealId')
    expect(posted).toContain('template')
  })

  it('posts nothing but the deal, the choices and the letter', () => {
    // CHOICES AND ONE TYPED BOX, NEVER THE EMAIL.
    //
    // brokerKey and calendly joined this list on 9 Oct 2026 when the final
    // check-in gained a Sending as panel. Both belong to the same two classes
    // this list already allows and neither widens it:
    //
    //   brokerKey is an id, like brandId. The server looks it up in public.brokers
    //   and takes the NAME from there - a page that posted a made-up key gets a
    //   fallback to the logged-in user, not a made-up signature.
    //
    //   calendly is a link typed on the screen, like extra. It lands in an href
    //   and nowhere else; it cannot become a sentence.
    //
    // The words still come from the server. That is what the next two tests say.
    //
    // 21 OCT 2026. Five joined for the offer accepted email, and the first
    // version of them widened this rule rather than keeping it. `sentWith` was
    // a free text box whose contents landed in the middle of "This together
    // with ___ has been sent to Ubank", and `documents` posted the finished
    // bullet list. Both were a browser writing sentences in a client email,
    // which is exactly what this test exists to stop. It caught them.
    //
    // All five are now in the two classes this list already allows:
    //
    //   valuation is one of three ids, like brandId. Anything else falls back.
    //   sentWith and documents are KEYS. The route reads the deal's own
    //     outstanding list and takes the wording from there, so the sentence a
    //     client reads is the portal's whatever a browser sends.
    //   businessDays and fixedTerm are figures, like insuranceAmount. Digits
    //     are stripped out of both before either reaches a sentence.
    //   contacts is a list of user_profiles IDS, like brokerKey. The route
    //     looks each one up and takes the NAME from the table, so a browser can
    //     choose which colleague is introduced and cannot invent one. An id
    //     that matches nobody is dropped rather than printed.
    //
    // 22 NOV 2026. valuationAmount joined them, and it is a figure, like
    // businessDays: what a valuation came back at where it came back short. It
    // lands inside "come in short at ___, which means we will need to rework
    // your deposit", which is a sentence a client reads, so the route strips it
    // to digits and at most one decimal point before money() ever sees it. A
    // browser that posts words here gets no figure at all, not words in the
    // email - see lib/the-email-congratulates-the-right-house.test.ts.
    const allowed = ['dealId', 'template', 'overrides', 'extra', 'expiry',
                     'insuranceAmount', 'brandId', 'brokerKey', 'calendly', 'file',
                     'valuation', 'sentWith', 'documents', 'businessDays', 'fixedTerm',
                     'valuationAmount', 'contacts',
                     // 1 DEC 2026, AND THEY ARE A THIRD CLASS, SAID OUT LOUD.
                     //
                     // conditions and clientNeeds are the first things posted
                     // from this screen that are free text AND land inside the
                     // email's HTML. Fabio asked for it deliberately: "make
                     // sure we can change wording on conditions" - a lender's
                     // conditions are that lender's words and the portal has no
                     // list it could honestly generate them from.
                     //
                     // SO THE BROWSER MAY SEND WORDS AND MAY NOT SEND MARKUP.
                     // asWords() in lib/conditional-approval-email.ts escapes
                     // every one of them before it reaches the HTML, which is
                     // the test two lines below. Without that escaping these do
                     // not belong on this list at all.
                     //
                     // financeDate is a typed date, like expiry.
                     'conditions', 'clientNeeds', 'financeDate',
                     // Not a sentence and not a choice - 'yes' or 'no', and the
                     // SEND ignores it entirely and looks at the actual files.
                     'letterAttached']
    const extra = posted.filter(k => !allowed.includes(k))
    expect(extra, 'anything else on this form is something a browser could put in a client email')
      .toEqual([])
  })

  it('never posts the words that go to the client', () => {
    for (const forbidden of ['html', 'subject', 'text', 'to', 'cc', 'from', 'replyTo']) {
      expect(posted, `${forbidden} must be decided by the server, never sent up from a page`)
        .not.toContain(forbidden)
    }
  })

  // AND THE SERVER MUST NOT READ THEM EITHER. A route that accepted them would
  // make the guard above a formality - the next component could simply post one.
  it('and the route would not use them if they arrived', () => {
    for (const forbidden of ['html', 'subject', 'to', 'cc']) {
      expect(route.includes(`form.get('${forbidden}')`),
        `the send route reads ${forbidden} off the request`).toBe(false)
    }
    // The email itself comes from the one function the preview also calls.
    expect(route).toContain('assembleMilestoneEmail')
  })
})

describe('the letter is compulsory for the ones that promise it', () => {
  // THE RULE DID NOT CHANGE. WHAT IT ASKS DID.
  //
  // This read `if (!files.length)` - every milestone email announced something
  // the bank had put in writing, so the server refused all four without one.
  //
  // 9 Oct 2026: the final check-in promises nothing and carries nothing, and
  // the flat refusal meant it could not be sent AT ALL - Send was gated on a
  // file that does not exist. So the route asks the template's own
  // letterRequired instead of assuming, and WHICH templates promise an
  // attachment is pinned separately in lib/milestone-menu.test.ts.
  //
  // What this test still guards, unweakened: for a template that does promise
  // one, the refusal happens on the SERVER. A screen that greys a button out is
  // not a rule - the next component simply posts without one.
  it('is refused by the server, not only greyed out on the screen', () => {
    expect(route).toContain("form.getAll('file')")
    expect(route).toMatch(/if \(template\.letterRequired && !files\.length\)[\s\S]{0,400}status: 400/)
  })

  it('and the gate is the template record, not a list written here', () => {
    // A second list of ids in the route would rot the moment a fifth template
    // arrives. It reads the flag off the record it was given.
    expect(route).toContain('template.letterRequired')
    expect(route).not.toMatch(/templateId === 'final_checkin'/)
  })
})


// THE TWO FREE-TEXT LISTS CANNOT CARRY MARKUP.
//
// They are the only things a browser types that land inside a client email's
// HTML, so they are escaped at the point they are built - not sanitised later,
// and not trusted because the person typing is signed in.
describe('typed conditions are words, never markup', () => {
  it('a tag arrives as text', () => {
    const out = assembleMilestoneEmail({
      deal: {
        id: 'd1', deal_name: 'X 2026',
        fact_find_data: { applicants: [{ firstName: 'A', emailPersonal: 'a@b.com' }] },
        lo_data: { recommendedLender: 'CBA' },
        offer_accepted_at: '2026-11-01',
      },
      templateId: 'conditional_approval', rules: {},
      sender: { name: 'K', email: 'k@example.com', phone: '' },
      conditions: ['<script>alert(1)</script>'],
      clientNeeds: ['<a href="http://evil.example">click</a>'],
    })!
    expect(out.html).not.toContain('<script>')
    expect(out.html).not.toContain('<a href="http://evil.example"')
    expect(out.html).toContain('&lt;script&gt;')
  })
})
