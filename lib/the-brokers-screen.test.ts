// THE BROKER'S TODAY, AS IT WAS MOCKED AND APPROVED.
//
// 12 Nov 2026. Keanen and Justin had no screen of their own. Fabio approved
// the mock the same day, with three things named explicitly:
//
//   "New deal card must work, clickable client names, and That is my week
//    raises a red mark for admin."
//
// And the reason the page exists at all:
//
//   "The Monday ask is the whole point. His four answers are exactly what
//    fills your Simplify Finance Brokers section on the admin page - same
//    three buttons, same three answers, written to the same place."
//
// These tests hold the wiring. The rules themselves are in
// lib/the-brokers-monday.test.ts.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const TODAY = readFileSync('components/TodayPlan.tsx', 'utf8')
const WEEK = readFileSync('components/BrokerWeek.tsx', 'utf8')
// components/WhereMyDealsAre.tsx is still on disk and still used by nothing on
// Today - 3 Dec 2026. It is not read here any more; the test below is that it
// is not drawn.
const SEND = readFileSync('components/SendUsAFile.tsx', 'utf8')
const WAIT = readFileSync('components/WaitingOnYourClient.tsx', 'utf8')
const MORNING = readFileSync('lib/the-broker-morning.ts', 'utf8')
const HELP = readFileSync('components/WhatIsThisBox.tsx', 'utf8')
const PLAN = readFileSync('lib/the-days-plan.ts', 'utf8')
const DEALS = readFileSync('app/(app)/deals/page.tsx', 'utf8')

describe('the Monday ask', () => {
  it('is on the broker\'s page', () => {
    expect(TODAY).toContain('<BrokerWeek deals={askThisWeek} readOnly={readOnly} />')
  })

  // THE WHOLE POINT. A second copy of the write is how a broker's answer stops
  // reaching the meeting - the duplicate guard caught exactly that on 12 Nov.
  it('and writes through the same function the meeting reads', () => {
    expect(WEEK).toContain("from '@/lib/use-say-the-week'")
    expect(WEEK, 'the answer must not be written a second way here')
      .not.toContain('.update(')
  })

  it('with the same three answers', () => {
    expect(WEEK).toContain("const KEYS: AnswerKey[] = ['this', 'next', 'client']")
  })

  // Fabio, 12 Nov: "clickable client names".
  it('and the client names open the deal', () => {
    expect(WEEK).toContain('href={`/deals/${d.id}`}')
  })

  // NOTHING ON THIS PAGE PUSHES HIM. No target, no league table, no red.
  // Checked on the code rather than the file, because the note at the top of
  // that file says so in words and would match itself.
  it('and nothing on it chases him', () => {
    const code = WEEK.split('\n')
      .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n').toLowerCase()
      // 3 Dec 2026: the card has a search box now, and `e.target.value` is not
      // a sales target. The word is still banned; the DOM property is not.
      .replace(/e\.target\.value/g, '')
    expect(code).not.toContain('target')
    expect(code).not.toContain('overdue')
    expect(code).not.toContain('behind')
    // THE ONLY RED ON THE CARD IS A SAVE THAT FAILED, which is not a chase.
    //
    // 14 Nov 2026: this was "at most one". The card now makes two writes - the
    // three answers, and "That is my week" at the bottom, which until today
    // was a <span> that saved nothing at all. Two writes means two ways to be
    // refused, and a refused write has to be said out loud or the whole point
    // of recording it is lost.
    //
    // So the count went 1 -> 2, and the rule got stricter in the same move:
    // every red on this card must be a problem banner. A red that is not
    // attached to a failed save fails here whatever the count says.
    const chases = (WEEK.match(/text-chase/g) || []).length
    const banners = (WEEK.match(/\{(?:week\.)?problem && \(/g) || []).length
    expect(chases, 'a third red appeared on the broker\'s card').toBeLessThanOrEqual(2)
    expect(banners, 'every red here is a save that failed, or it does not belong')
      .toBe(chases)
  })
})

// ---------------------------------------------------------------------------
// WHERE MY DEALS ARE CAME OFF THE PAGE - 3 Dec 2026
// ---------------------------------------------------------------------------
//
// Two faults, one box, and the second is why it had to go rather than be fixed.
//
// It drew three of the portal's thirteen stages - only the ones he happened to
// have deals in - so an empty Compliance looked exactly like a Compliance that
// does not exist. Fabio: "no compliancd no LO nothing settled really struggling
// here."
//
// And it named a credit officer on files the CLIENT was sitting on. Tavia De
// Ruvo read "Mellissa Sedin has it, since 30 Oct" beside a box on the same
// screen saying the same deal had been with the client 34 days: "if something
// is 'with client' it cant show with melissa as it looks like shes not doing
// her job."
//
// Asked whether to fix it or drop it: "if justin or keanan need to know hwere a
// deal is at they can click 'delas' correct?... that section shouldnt exist do
// you agree". Deals draws it properly, with every stage, a filter and a search.
describe('where my deals are', () => {
  it('is not drawn, and not imported either', () => {
    expect(TODAY).not.toContain('<WhereMyDealsAre')
    expect(TODAY).not.toContain("from '@/components/WhereMyDealsAre'")
  })

  // ONE LINE AND A LINK. Everything that box was actually telling him.
  it('replaced by a line that says how big the book is, next to Deals', () => {
    expect(TODAY).toContain('openBook(wholeBook')
    expect(TODAY).toContain('See them all on Deals')
    expect(TODAY).toContain('href="/deals"')
  })

  // wholeBook stays: three of the new boxes are built from it.
  it('while his whole book is still what the new boxes read', () => {
    expect(TODAY).toContain('const wholeBook = useMemo(')
    expect(TODAY).toContain('toSendUs(wholeBook)')
    expect(TODAY).toContain('waitingOnTheClient(wholeBook)')
  })
})

// ---------------------------------------------------------------------------
// WHAT THE PAGE IS FOR - 3 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio, after I had drawn three versions of the wrong page: "this is to help
// us manage the credi workload how they communicate what is comming so we can
// manage the credit team."
//
// That is a test every box has to pass: does it tell us what work is coming, or
// tell the broker what is stuck and who is holding it? If neither, it is off.
describe('he sends us the file, we tell him what we did', () => {
  // THE BUTTON WAS NOT NEW. It has been on the deal page since 27 September,
  // one deal at a time, so a broker with four unsent files opened four deals.
  it('the send list uses the rule the deal page already had', () => {
    expect(TODAY).toContain('<SendUsAFile')
    expect(SEND).toContain("'/api/allocate-credit-officer'")
    expect(MORNING).toContain('export function notSentToUsYet')
  })

  // NOBODY FROM THIS OFFICE IS NAMED ON A FILE THE CLIENT IS SITTING ON. That
  // is the whole reason this box exists.
  it('and a file the client is holding names nobody in credit', () => {
    expect(TODAY).toContain('<WaitingOnYourClient')
    expect(WAIT).not.toContain('officerName')
    expect(WAIT).not.toContain('creditHasIt')
  })

  // RED AT A FORTNIGHT. Fabio's number, asked for and given: "2 weeks".
  it('red after a fortnight, which is his number', () => {
    expect(MORNING).toContain('export const RED_AFTER_DAYS = 14')
  })

  // NO DEAL IS ON THE SCREEN TWICE. The fault that started all of this was
  // Tavia De Ruvo appearing in two boxes with two different answers.
  it('and nothing the client box names is drawn again below it', () => {
    expect(TODAY).toContain('const chaseList = useMemo(')
    expect(TODAY).toContain('named.has(String(x.deal?.id))')
  })
})

// Fabio, 12 Nov: the New deal card "must work".
describe('starting one', () => {
  it('the button is on his page', () => {
    expect(TODAY).toContain('href="/deals?new=1"')
    expect(TODAY).toContain('+ New deal card')
  })

  // Read on mount rather than with useSearchParams(), which makes this page
  // un-prerenderable without wrapping the whole of it in Suspense. The build
  // refuses it outright - that is where this was caught.
  it('and arriving that way opens the form rather than a list to hunt through', () => {
    expect(DEALS).toContain("new URLSearchParams(window.location.search).get('new') === '1'")
    expect(DEALS).toContain('setShowModal(true)')
    // The note above the code explains why not, so the check reads the code.
    const code = DEALS.split('\n')
      .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n')
    expect(code, 'useSearchParams() breaks the build on this page')
      .not.toContain('useSearchParams')
  })
})

// AND IT IS HIS ANSWER, NOT SOMEBODY LOOKING AT HIS PAGE.
// 12 Nov 2026 - see lib/view-as.ts. Fabio can read this screen; he cannot
// answer it, because the answer is the broker's own.
// ---------------------------------------------------------------------------
// YOU SEE WHAT HE SEES - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// Until today, three boxes on this page swapped themselves for a grey summary
// when somebody was viewing as him, and a fourth vanished. That is how "It is
// Monday" survived on a Thursday: the real box had been reworded and the copy
// drawn for the viewer had not.
//
// Fabio: "I see what he sees. Otherwise there's no fucking point of me seeing
// what he sees if I'm seeing different things."
//
// THE RULE WAS ALREADY WRITTEN IN THIS FILE'S SUBJECT, in save():
//
//   "One guard, at the single door that every press goes through, rather than
//    a disabled attribute on each button - a disabled button is a style, and
//    this has to be a rule."
//
// Identical screen. Refused write.
describe('somebody looking at it sees exactly his page', () => {
  it('the ask is drawn whoever is looking, and told to refuse', () => {
    expect(TODAY).toContain("{view === 'broker' && <BrokerWeek deals={askThisWeek} readOnly={readOnly} />}")
    expect(TODAY, 'a second copy of a box is how its wording drifts')
      .not.toContain("{view === 'broker' && !readOnly && <BrokerWeek")
  })

  it('and so is sending us a file', () => {
    expect(TODAY).toContain('<SendUsAFile deals={toSend} readOnly={readOnly} whose={meName}')
    expect(SEND).toContain('if (readOnly) return')
  })

  // NOTHING ON A PERSON'S PAGE CARRIES ANYBODY ELSE'S NAME - 4 Dec 2026.
  //
  // The hover on the disabled send button had "Keanen" typed into it, because
  // Keanen was the name on the mock in front of me. Justin would have been
  // told that only Keanen can send Justin's files. Fabio: "the name in the
  // broker page to be attached to the particular broker, not keying into
  // everyone, because that was pretty dumb."
  it('and no broker is ever named on another broker\'s page', () => {
    // Read the CODE, not the file. The note above the fix quotes the name that
    // was wrong, and a check that reads prose as if it were instructions is a
    // mistake this suite has made before.
    const code = SEND.split('\n')
      .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*')
                   && !l.trim().startsWith('/*'))
      .join('\n')
    expect(code).not.toContain('Keanen')
    expect(code).toContain('whose.trim().split')
  })

  // THE NEW DEAL CARD IS A LINK, AND IT STAYS ONE.
  //
  // 4 Dec 2026, twice in an hour. It used to vanish for the viewer, so I drew
  // it; then Fabio pressed it while viewing as Justin, nothing happened, and I
  // took that as "broken" and greyed it out - which turned a live control into
  // one that looks dead: "ffs this button does work!!"
  //
  // It opens /deals?new=1, which opens the new-deal FORM. It creates nothing
  // and writes nothing, so there was never anything here to guard. The writes
  // on this page - the week answers and the send - are guarded at the write,
  // which is where guards belong.
  it('and the button that starts a new deal is a live link for everybody', () => {
    expect(TODAY, 'it used to disappear for the viewer')
      .not.toContain("{view === 'broker' && !readOnly && (")
    expect(TODAY).toContain('href="/deals?new=1"')
    expect(TODAY, 'a greyed-out link reads as a broken one')
      .not.toContain('can start one of their own')
  })

  // NO SECOND WORDING ANYWHERE. These are the two summaries that replaced the
  // real boxes, and neither may come back.
  it('with no grey summary standing in for a real box', () => {
    expect(TODAY).not.toContain('can answer these.')
    expect(TODAY).not.toContain('waiting to be sent. Only')
  })
})

// ---------------------------------------------------------------------------
// THE MOCK, FINISHED - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// The page shipped with a third of the approved mock missing and I reported it
// as done. Fabio: "see this si what we mocked!!!!! stop not copying the Mock!!!"
describe('the page matches what was mocked', () => {
  // EVERY BOX SAYS WHAT IS IN IT, in one line. The first attempt at these was
  // four paragraphs a box: "the ? are too long too much just say what sits on
  // that box dont overcomplicate."
  it('a question mark on every box, one line each', () => {
    expect((TODAY.match(/<WhatIsThisBox/g) || []).length).toBeGreaterThanOrEqual(5)
    expect(WEEK).toContain('<WhatIsThisBox')
    expect(HELP).toContain('says: string')
  })

  // AND ONE ON THE PAGE ITSELF, because nothing said why the page exists.
  it('and a line at the top saying what the page is for', () => {
    expect(TODAY).toContain('Send us your files. See what we did with them.')
  })

  // THE BOX I LEFT OUT ENTIRELY.
  it('what we finished this week, which was never built the first time', () => {
    expect(TODAY).toContain('What we finished this week')
    expect(TODAY).toContain('finishedBetween(wholeBook')
    expect(PLAN).toContain('export function finishedBetween')
  })

  // AND BOTH OF THEM ON THE RIGHT, which is where the mock put them. The page
  // reads left to right: what you do, then what we have done.
  it('with both of our boxes in the right-hand column', () => {
    const rail = TODAY.slice(TODAY.indexOf('lg:w-[330px] lg:flex-none'))
    expect(rail).toContain('What we did yesterday')
    expect(rail).toContain('What we finished this week')
  })

  // AND THE BOX THAT WAS NEVER ON THE MOCK IS NOT ON A BROKER'S PAGE.
  //
  // Fabio: "waiting on somebody outside. We never build that on the mock. The
  // mock is what we did yesterday and what we did this week. That's it. Remove
  // that section."
  it('and no chase box on a broker\'s page at all', () => {
    expect(TODAY).toContain("const waitingBox = view !== 'broker' && chaseList.length > 0 &&")
    expect(TODAY).not.toContain('Also waiting on somebody outside')
  })

  // THE QUESTION MARK HAS TO BE READABLE WHERE IT IS. The panel is 300px and
  // the right-hand column is 330px, so one opened in that column ran off the
  // edge of the screen: "when I press, it goes out of the screen."
  it('and a tooltip in the right-hand column opens inwards', () => {
    expect(HELP).toContain("align === 'right' ? 'right-0' : 'left-0'")
    const rail = TODAY.slice(TODAY.indexOf('lg:w-[330px] lg:flex-none'))
    expect((rail.match(/align="right"/g) || []).length).toBe(2)
  })
})
