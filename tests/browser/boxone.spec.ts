import { test, expect } from '@playwright/test'

// BOX ONE, PRESSED BY A ROBOT.
//
// Box one is composed rather than generated - lib/box-one.ts - and it has 36
// unit tests. None of those prove the button on the screen is wired to it, that
// the text lands in the box, or that the gap list appears. That is what this
// does: press the thing a person presses, read what a person reads.
//
// It writes to the test deal on purpose. That is what the test deal is for.

const DEAL = process.env.PORTAL_TEST_DEAL_ID || ''

test.describe('box one — primary reasons for seeking credit', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local, and run ./scripts/portal-login.sh once.')

  test('the button writes a paragraph built from the deal', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    // The page is HTML before it is a page. See data-ready in DealPageClient -
    // a click before this appears goes nowhere, which is a race, not a bug in
    // whatever was clicked.
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Needs & objectives/ }).click()

    const box = page.getByLabel(/Primary reasons for seeking credit/i)
    await expect(box).toBeVisible({ timeout: 20_000 })

    // Emptied first, so what we read afterwards cannot be what was already there.
    await box.click()
    await box.press('Meta+a')
    await box.press('Delete')
    expect(await box.inputValue()).toBe('')

    // The button no longer says "Generate with AI", because no AI writes this.
    // THREE BOXES, THREE BUTTONS, THE SAME WORDS ON EACH.
    //
    // It used to say "box one is the first one on the page", which was true
    // while Compliance was five tabs and only one was ever on screen. 6 Oct
    // 2026 it became one page, and "the first" stopped meaning box one in any
    // reliable way. It asks for the button under its own field now - the same
    // walk the boxes further down this file already use.
    await box.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()

    // Composed, so it is instant - no network call, nothing to wait for.
    await expect(box).not.toHaveValue('', { timeout: 5_000 })
    const text = await box.inputValue()

    // THE THINGS THAT MUST NEVER APPEAR IN A COMPLIANCE PARAGRAPH.
    //
    // Every one of these has been on a real file at some point: a raw database
    // key, an empty income, a placeholder, a dollar sign with nothing after it.
    expect(text).not.toMatch(/oo_purchase|lo_purchase|investment_equity|refinance_only|refinance_equity/)
    expect(text).not.toMatch(/\$XXX|\[calculated\]|\[Client|undefined|NaN/)
    expect(text).not.toMatch(/Income: \$ |\$ base|\$,|\$\./)
    expect(text).not.toMatch(/ {2}|\.\.|,,/)

    // It has to actually say something about this deal, not just be non-empty.
    expect(text.length).toBeGreaterThan(200)

    // A FIGURE, OR A REASON THERE ISN'T ONE.
    //
    // This asked flatly for a dollar amount, and failed on 10 Sep against a test
    // deal that has no loan amount recorded - where saying so loudly is the
    // correct answer and a figure would have been invented. So: a figure, or
    // the reason there is not one. Never silence.
    //
    // 17 Nov 2026: THE REASON MOVED. It used to print inside the paragraph as
    // "** NOT RECORDED — ... **" on a document that goes to a lender, and a
    // broker was deleting those by hand before sending. It is now on the red
    // list under the box - see lib/the-note-is-not-the-warning.ts - so this
    // reads the list rather than the prose, which is also what a person does.
    if (!/\$[\d,]{5,}/.test(text)) {
      const list = box.locator('xpath=following::*[@data-tofix][1]')
      await expect(list).toBeVisible({ timeout: 5_000 })
      await expect(list).toContainText(/loan amount|NOT RECORDED/i)
    }

    // AND THE WARNING IS NOT IN THE WORDS ANY MORE, on a box that says
    // something without it.
    expect(text).not.toContain('**')
  })

  test('the same deal writes the same words every time', async ({ page }) => {
    // The wording varies across the book and never within one file - otherwise
    // pressing the button twice rewords a file underneath the team.
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    // The page is HTML before it is a page. See data-ready in DealPageClient -
    // a click before this appears goes nowhere, which is a race, not a bug in
    // whatever was clicked.
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Needs & objectives/ }).click()
    const box = page.getByLabel(/Primary reasons for seeking credit/i)
    await expect(box).toBeVisible({ timeout: 20_000 })

    // WHO THE PAGE THINKS IS ON THIS DEAL, read off the screen at each press.
    //
    // 14 Sep 2026. This test has failed twice with the second press naming ONE
    // borrower where the first named two, and twice I have explained it from the
    // code and been wrong. So it reports rather than being reasoned about: the
    // applicant names the page itself is showing, at the moment of each click.
    // If they change, the deal changed under the button. If they do not, the
    // composer did, and that is a different fault entirely.
    const whoIsShowing = async () => {
      const t = await page.locator('body').innerText()
      const names = [...new Set((t.match(/[A-Z][a-zA-Z]+ [A-Z][a-zA-Z]+/g) || []))]
      // The applicant switcher, when there is one.
      const tabs = await page.getByRole('button').allTextContents().catch(() => [])
      return { names: names.slice(0, 12), tabs: tabs.filter(x => /^[A-Z][a-z]+$/.test(x.trim())).slice(0, 8) }
    }

    // WAIT FOR THE WRITING TO SETTLE, NOT FOR THE BOX TO BE NON-EMPTY.
    //
    // 29 Nov 2026, found on the first robot run against a full-sized copy of
    // production. This read `not.toHaveValue('')` after the click - and on a
    // deal whose box ALREADY HELD TEXT that is true before the button has done
    // anything. So the first read returned the previously SAVED sentence and
    // the second returned the newly written paragraph, and the test reported
    // that the same button wrote two different things.
    //
    // It did not. Every deal in the real book has these boxes filled in; only
    // the empty staging deal made this test look honest. A test that passes
    // because the data is thin is worse than no test.
    //
    // So: poll until two reads 300ms apart agree, which is "the writer has
    // finished", and do it the same way for both presses.
    const settled = async () => {
      let last = await box.inputValue()
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(300)
        const now = await box.inputValue()
        if (now === last && now !== '') return now
        last = now
      }
      return last
    }

    const before1 = await whoIsShowing()
    await box.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    const first = await settled()

    const before2 = await whoIsShowing()
    await box.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    const second = await settled()

    if (first !== second) {
      console.log('\n' + '='.repeat(70))
      console.log('THE SAME BUTTON WROTE TWO DIFFERENT THINGS')
      console.log('='.repeat(70))
      console.log('Applicant-looking names on screen BEFORE press 1:', JSON.stringify(before1.names))
      console.log('Applicant switcher tabs BEFORE press 1          :', JSON.stringify(before1.tabs))
      console.log('Applicant-looking names on screen BEFORE press 2:', JSON.stringify(before2.names))
      console.log('Applicant switcher tabs BEFORE press 2          :', JSON.stringify(before2.tabs))
      console.log('-'.repeat(70))
      console.log('FIRST  :', first.slice(0, 240))
      console.log('SECOND :', second.slice(0, 240))
      console.log('='.repeat(70) + '\n')
    }

    expect(second).toBe(first)
  })

  test('a gap is shouted, on the screen and in the text', async ({ page }) => {
    // Only meaningful when the test deal actually has a gap. When it has none,
    // the paragraph must not be shouting either - both directions are checked.
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    // The page is HTML before it is a page. See data-ready in DealPageClient -
    // a click before this appears goes nowhere, which is a race, not a bug in
    // whatever was clicked.
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Needs & objectives/ }).click()
    const box = page.getByLabel(/Primary reasons for seeking credit/i)
    await expect(box).toBeVisible({ timeout: 20_000 })

    // THREE BOXES, THREE BUTTONS, THE SAME WORDS ON EACH.
    // Boxes 2 and 3 got the same button on 10 Sep, and the header above all
    // three got "Write ALL THREE from the deal" on 6 Oct - which /Write from
    // the deal/i matches too. So this presses the first button AFTER box one,
    // the way every other test in this file already does.
    await box.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    await expect(box).not.toHaveValue('', { timeout: 5_000 })
    const text = await box.inputValue()
    const shouting = /\*\* NOT RECORDED|\*\* ONLY ONE LENDER|\*\* NO RECOMMENDED/.test(text)

    // AND READ INSIDE BOX ONE, NOT ACROSS THE PAGE.
    // All three boxes draw the same red block when they have a gap. Reading it
    // page-wide meant a gap in box two decided whether box one passed - and on
    // 7 Oct two boxes had one at the same time and the locator refused to
    // guess which was meant. ancestor::div[1] is the block the box lives in.
    const list = box.locator('xpath=ancestor::div[1]').getByText(/Recorded nowhere/)

    if (shouting) await expect(list).toBeVisible()
    else await expect(list).toHaveCount(0)
  })

  // 17 NOV 2026: IT DOES NOT TURN RED ANY MORE, AND THAT IS THE POINT.
  //
  // This section used to carry eleven red things saying one thing: a red slab,
  // three red boxes, three red lines under them, three red "Required" dots.
  // Fabio: "we spoke about this section specifically and we mocked that it is
  // a lot less intense than all the red."
  //
  // So it follows the rule the rest of the deal page follows - the triangle is
  // red, the sentence that says what is wrong is red, and nothing else is.
  //
  // WHAT THIS TEST IS FOR HAS NOT CHANGED: a broker who has not recorded the
  // purpose must be TOLD, on the screen, every time. Only the wording moved.
  test('the fact find says so when the purpose is missing', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    // The page is HTML before it is a page. See data-ready in DealPageClient -
    // a click before this appears goes nowhere, which is a race, not a bug in
    // whatever was clicked.
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Fact Find$/ }).click()
    const purpose = page.getByLabel(/Purpose of loan/i)
    await expect(purpose).toBeVisible({ timeout: 20_000 })

    const filled = (await purpose.inputValue()).trim().length > 0
    const underTheBox = page.getByText(/Compliance box 1 is written from this/)
    // "None of these three is recorded", "One of these three is not
    // recorded", "Two of these three are not recorded" - one phrase matches
    // all three without pinning the wording.
    const atTheTop = page.getByText(/of these three/)
    if (filled) {
      await expect(underTheBox).toHaveCount(0)
    } else {
      // Said twice, quietly: once at the top of the section with the red
      // triangle, once under the box it belongs to.
      await expect(underTheBox).toBeVisible()
      await expect(atTheTop.first()).toBeVisible()
    }
  })
})

// BOXES TWO AND THREE, PRESSED THE SAME WAY.
//
// Same button, same composer, same rules. This is deliberately short: the
// wording is covered by 28 unit tests in lib/box-goals.test.ts, and what a
// browser adds is proof that the button on the screen reaches them at all.
test.describe('boxes two and three', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local.')

  for (const [label, box] of [
    ['Immediate needs & objectives — next 2 years', 'two'],
    ['Longer term — 2 to 10 years', 'three'],
  ]) {
    test(`box ${box} writes a paragraph built from the deal`, async ({ page }) => {
      await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
      await page.getByRole('button', { name: /^Compliance$/ }).click()
      await page.getByRole('button', { name: /Needs & objectives/ }).click()

      const field = page.getByLabel(label)
      await expect(field).toBeVisible({ timeout: 20_000 })
      await field.click()
      await field.press('Meta+a')
      await field.press('Delete')

      // THE BUTTON DIRECTLY UNDER THIS FIELD, ASKED FOR THAT WAY.
      //
      // 6 Oct 2026, and this cost a ship. It used to count: .nth(1) for box two,
      // .nth(2) for box three, out of every "Write from the deal" on the page.
      //
      // That worked while Compliance showed one section at a time - three boxes,
      // three buttons. It is ONE PAGE now, so all five sections are in the DOM
      // together and the robot's own log says it: "Needs & objectives: 9 Write
      // from the deal button(s)". Index 1 of nine is not box two's button, so
      // the robot filled somebody else's box and then complained that this one
      // was empty. The portal was fine. The test was counting.
      //
      // Every other box in this file already walks forward from its own field.
      // These two were the last ones counting, and lib/tests-ask-by-name.test.ts
      // now fails the ship if a third one appears.
      await field.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
      await expect(field).not.toHaveValue('', { timeout: 5_000 })

      const text = await field.inputValue()
      expect(text).not.toMatch(/oo_purchase|investment_equity|undefined|NaN|\[calculated\]|\$XXX/)
      expect(text).not.toMatch(/ {2}|\.\.|,,/)
      expect(text.length).toBeGreaterThan(80)
    })
  }
})

// BOX FOUR, WHICH LIVES ON A DIFFERENT SUB-TAB.
//
// Analysis and assessment sits under Broker comments rather than Needs &
// objectives, so it needs its own walk through the screen.
test.describe('box four — analysis and assessment', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local.')

  test('the button writes a paragraph built from the deal', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Broker comments/ }).click()

    const field = page.getByLabel(/Analysis, assessment/i)
    await expect(field).toBeVisible({ timeout: 20_000 })
    await field.click()
    await field.press('Meta+a')
    await field.press('Delete')

    // THE BUTTON UNDER THIS FIELD, NOT THE FIRST ONE ON THE PAGE.
    //
    // 6 Oct 2026. Compliance stopped being five tabs and became one page, so
    // "Write from the deal" went from appearing once on screen to appearing
    // beside every note - and .first() started pressing the one in Needs &
    // objectives while this test waited for box four to fill. It never did.
    // Same walk the boxes below already use.
    await field.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    await expect(field).not.toHaveValue('', { timeout: 5_000 })

    const text = await field.inputValue()
    expect(text).toContain('ANALYSIS')
    expect(text).toContain('ASSESSMENT')
    // The three things this box used to do and must never do again.
    expect(text).not.toMatch(/APPLICANT EDUCATION|literacy|assumed to have/i)
    expect(text).not.toMatch(/typically|usually/i)
    expect(text).not.toMatch(/oo_purchase|undefined|NaN|\[calculated\]|\$XXX/)
    expect(text).not.toMatch(/ {2}|\.\.|,,/)
    expect(text).toMatch(/best interests/i)
    expect(text).toMatch(/conflicts of interest/i)
  })
})

// BOX SEVEN, PRESSED BY A ROBOT.
//
// Deposit / equity sits under Broker comments alongside credit history, and the
// two of them share one grid - so there are now several "Write from the deal"
// buttons on that panel and this one has to say which it means.
//
// The unit tests prove the wording against four deal shapes. None of them prove
// the button on the screen reaches lib/box-deposit.ts, that the text lands in the
// right box of the two, or that the gap list appears underneath. That is this.
// WHY THESE NAVIGATIONS DO NOT WAIT FOR "load".
//
// 12 Oct 2026. This spec failed a ship twice in two days, both times on
// page.goto itself - net::ERR_ABORTED after the full 60 seconds, before a line
// of the test ran. Nothing was broken: the deal page had rendered, but the
// `load` event waits for every last subresource, and near the end of a 40-test
// run against one server that can outlast the timeout.
//
// Every one of these navigations already waits for [data-ready="1"] on the very
// next line, which is the page saying it is ready in its own words. That is the
// real gate and it is unchanged. Waiting for `load` as well was waiting for
// something no test asserts on, at the price of a 7m47s ship.
test.describe('box seven — deposit and equity', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local.')

  test('the button writes the deposit paragraph from the deal', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Broker comments/ }).click()

    const field = page.getByLabel('Deposit / equity', { exact: true })
    await expect(field).toBeVisible({ timeout: 20_000 })
    await field.click()
    await field.press('Meta+a')
    await field.press('Delete')
    expect(await field.inputValue()).toBe('')

    // THE BUTTON THAT BELONGS TO THIS BOX, not the first one on the panel.
    // Analysis and assessment is above it with the same words on its button, so
    // the press is anchored to the deposit box's own container.
    await field.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    await expect(field).not.toHaveValue('', { timeout: 5_000 })

    const text = await field.inputValue()

    // THE TEST DEAL HAS NO MONEY ON IT.
    //
    // 10 Sep 2026: this demanded a dollar figure and failed, because the test
    // deal records no purchase price, no equity release and no debt being paid
    // out. Box seven said exactly that, correctly, and the test was wrong.
    //
    // So the shape is read first and only then judged. A deal with nothing on it
    // has one right answer and it is not a number.
    const nothingOnIt = /NOT RECORDED — this deal records neither a purchase price/.test(text)
    if (nothingOnIt) {
      expect(text).toMatch(/nothing to say about the deposit or the equity position/)
    } else {
      // One of the four shapes, and it names the money.
      expect(text).toMatch(/deposit|equity|dollar for dollar/i)
      expect(text).toMatch(/\$[\d,]{3,}/)
    }

    // The things this box must never do.
    // Fabio, 10 Sep 2026: "the equity figure is not necessary."
    expect(text).not.toMatch(/leaving equity|remaining equity/i)
    // The LVR comes off the deal structure block, never the 80/90/95 selector.
    if (!nothingOnIt) {
      expect(text).toMatch(/loan to value ratio is [\d.]+%|NOT RECORDED — the loan to value ratio/)
    }
    // No raw keys, no placeholders, no arithmetic that failed.
    expect(text).not.toMatch(/oo_purchase|refinance_only|undefined|NaN|\[object/)
    expect(text).not.toMatch(/ {2}|\.\.|,,| ,/)
    // Nothing about LMI unless the deal is over 80% - and then it is quoting the
    // LMI status box, not deciding for itself.
    if (/mortgage insurance/i.test(text)) {
      expect(text).toMatch(/is applicable|has been waived|NOT RECORDED — whether lenders mortgage insurance/)
    }

    // And it did not write into the box next door.
    const credit = page.getByLabel('Credit history', { exact: true })
    expect(await credit.inputValue()).not.toBe(text)
  })
})

// BOX EIGHT, PRESSED BY A ROBOT.
//
// Credit history sits beside deposit / equity in the same two-column grid, so
// this is also the test that the two buttons write into their own boxes.
//
// The one thing it guards above all: WE DO NOT PULL CREDIT REPORTS. Fabio,
// 10 Sep 2026: "stop asking me if we did a credit check. We don't do Equifax."
// If a bureau, a report or an "unverified" hedge ever appears on the screen,
// this fails.
test.describe('box eight — credit history', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local.')

  test('the button writes the credit history from the recorded answers', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Broker comments/ }).click()

    const field = page.getByLabel('Credit history', { exact: true })
    await expect(field).toBeVisible({ timeout: 20_000 })
    await field.click()
    await field.press('Meta+a')
    await field.press('Delete')
    expect(await field.inputValue()).toBe('')

    await field.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    await expect(field).not.toHaveValue('', { timeout: 5_000 })

    const text = await field.inputValue()

    // Never a bureau, a report, or the hedge that means the same thing.
    expect(text).not.toMatch(/equifax|experian|illion|veda|credit report|credit file|credit check|credit score|bureau/i)
    expect(text).not.toMatch(/unverified|rather than a verified|subject to a credit/i)
    // Never the four things this portal does not ask about.
    expect(text).not.toMatch(/\bdefaults?\b|credit enquir|credit impairment|payment history/i)
    // It is built from the five that it does ask about.
    expect(text).toMatch(/bankrupt|judgement|fixed commitments|liquidation|credit providers|NOT RECORDED/i)
    expect(text).not.toMatch(/declaredBankrupt|problemsMeeting|undefined|NaN|\[object/)
    expect(text).not.toMatch(/ {2}|\.\.|,,| ,/)

    // And it did not write into the box next door.
    const deposit = page.getByLabel('Deposit / equity', { exact: true })
    expect(await deposit.inputValue()).not.toBe(text)
  })
})

// BOX NINE, PRESSED BY A ROBOT. The last of them.
//
// Security sits on its own below the deposit / credit pair, with its own button.
// The one thing this guards that no unit test can: that the button on the screen
// is wired to lib/box-security.ts and writes into the security box and no other.
test.describe('box nine — security', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local.')

  test('the button writes the security from the deal structure', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Broker comments/ }).click()

    const field = page.getByLabel('Security comments', { exact: true })
    await expect(field).toBeVisible({ timeout: 20_000 })
    await field.click()
    await field.press('Meta+a')
    await field.press('Delete')
    expect(await field.inputValue()).toBe('')

    await field.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    await expect(field).not.toHaveValue('', { timeout: 5_000 })

    const text = await field.inputValue()

    // It says what the security is, or says plainly that nothing is recorded.
    expect(text).toMatch(/security|NOT RECORDED/i)
    // Never a doubled article or a doubled word - both happened on the first run.
    expect(text).not.toMatch(/\bthe an?\b/)
    expect(text).not.toMatch(/\b(\w[\w-]+) \1\b/)
    // Box four owns the fees. This must not repeat them.
    expect(text).not.toMatch(/application fee|annual fee|legal fee|government charges/i)
    expect(text).not.toMatch(/undefined|NaN|\[object|propertySubtype|ownershipType/)
    expect(text).not.toMatch(/ {2}|\.\.|,,| ,/)
  })
})

// BOX FIVE, PRESSED BY A ROBOT.
//
// Options presented sits directly under analysis and assessment in the Broker
// comments panel. The rule it guards: NEVER SAY SOMETHING IS CHEAPER WHEN IT IS
// NOT. A lender with blank fee boxes used to sum to $0 and be called the
// cheapest, and that sentence was going to a credit assessor.
test.describe('box five — options presented', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local.')

  test('the button writes the options and the recommendation', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Broker comments/ }).click()

    const field = page.getByLabel('Options presented & recommendation', { exact: true })
    await expect(field).toBeVisible({ timeout: 20_000 })
    await field.click()
    await field.press('Meta+a')
    await field.press('Delete')
    expect(await field.inputValue()).toBe('')

    await field.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    await expect(field).not.toHaveValue('', { timeout: 5_000 })

    const text = await field.inputValue()

    expect(text).toMatch(/lender option|NOT RECORDED/i)
    // Never a $0 fee quoted against a lender nobody priced.
    expect(text).not.toMatch(/at \$0\b|\$0 in upfront fees|\$0 a year/)
    // Never this box forming its own judgement about what outweighs what.
    expect(text).not.toMatch(/outweigh|more than offset|on balance|nonetheless/i)
    // The comparison library's raw turnaround line is replaced by the rule.
    expect(text).not.toMatch(/Fastest approval:/)
    expect(text).not.toMatch(/undefined|NaN|\[object|__other__|lenderName/)
    expect(text).not.toMatch(/ {2}|\.\.|,,| ,/)
  })
})

// BOX SIX, PRESSED BY A ROBOT. The ninth and last.
//
// The rule it guards: maximum borrowing capacity and debt-to-income are not
// recorded in this portal and must never appear - not stated, not estimated, and
// their absence not noted either. Fabio, 3 Sep 2026: "it's never gonna be
// present, so I don't want that to be part of the compliance notes."
test.describe('box six — borrowing power', () => {
  test.skip(!DEAL, 'Set PORTAL_TEST_DEAL_ID in .env.local.')

  test('the button writes the position from the deal', async ({ page }) => {
    await page.goto(`/deals/${DEAL}`, { waitUntil: 'domcontentloaded' })
    await page.locator('[data-ready="1"]').waitFor({ timeout: 20_000 })
    await page.getByRole('button', { name: /^Compliance$/ }).click()
    await page.getByRole('button', { name: /Broker comments/ }).click()

    const field = page.getByLabel('Borrowing power', { exact: true })
    await expect(field).toBeVisible({ timeout: 20_000 })
    await field.click()
    await field.press('Meta+a')
    await field.press('Delete')
    expect(await field.inputValue()).toBe('')

    await field.locator('xpath=following::button[contains(., "Write from the deal")][1]').click()
    await expect(field).not.toHaveValue('', { timeout: 5_000 })

    const text = await field.inputValue()

    expect(text).toMatch(/employed|not currently working|liabilit|assets|loan to value|NOT RECORDED/i)
    // The two that must never appear, in any form.
    expect(text).not.toMatch(/maximum borrowing|borrowing capacity/i)
    // It MAY say the lender's debt to income parameters are met - that follows
    // from the product having serviced on their calculator. It must never quote
    // a ratio, because ours would not match theirs.
    expect(text).not.toMatch(/\bDTI\b/i)
    expect(text).not.toMatch(/debt to income (of|is|ratio|at)\b/i)
    expect(text).not.toMatch(/\d+(\.\d+)?\s*(times|x)\b/)
    // And never a judgement.
    expect(text).not.toMatch(/\brobust|\bstrong\b|comfortabl|excellent|well within/i)
    // Nor living expenses, nor box four's serviceability conclusion.
    expect(text).not.toMatch(/living expense|\bHEM\b/i)
    // THE CALCULATOR AND THE BUFFERS BELONG HERE NOW, and are said once.
    // This line used to ban them, from the first draft where servicing was box
    // four's alone. Box six states it as the fact it is, so the ban became a
    // count: named once each, never twice.
    expect((text.match(/calculator/gi) || []).length).toBeLessThanOrEqual(1)
    expect((text.match(/buffer/gi) || []).length).toBeLessThanOrEqual(1)
    expect(text).not.toMatch(/undefined|NaN|\[object|assetType|employmentType/)
    expect(text).not.toMatch(/ {2}|\.\.|,,| ,/)
  })
})
