// THE ORDER FROM ABOVE, ON SCREEN.
//
// 12 Nov 2026. Fabio: "the brokers and admin always dictate for Katie and Mel
// what they want to be done first."
//
// And on what happens at her end: "Credit never disagrees with the order...
// if I give the order, they follow the order."
//
// 14 Nov, after I offered a version where her confirmed day was reopened and
// she had to answer it again: "I don't want her to have to agree to it... she
// does confirm that she understands the changes."
//
// SO THE WHOLE LOOP ASKS ONE QUESTION: has she seen it. No accepting, no
// declining, no re-confirming her day. The rules are in
// lib/the-order-from-above.ts and its own 24 tests; this is the wiring.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const RUN = readFileSync('components/RunThrough.tsx', 'utf8')
const BAND = readFileSync('components/CreditBand.tsx', 'utf8')
const SET = readFileSync('components/SetHerOrder.tsx', 'utf8')
const CAME = readFileSync('components/TheOrderCame.tsx', 'utf8')
const TODAY = readFileSync('components/TodayPlan.tsx', 'utf8')
const PAGE = readFileSync('app/(app)/dashboard/page.tsx', 'utf8')

describe('management sets it', () => {
  // 18 Nov 2026. IT MOVED, AND IT MOVED FOR A REASON.
  //
  // It used to be a button in the 316px credit column of RunThrough, shut by
  // default. Two admins on the same screen therefore saw different things -
  // Fabio: "why my view is not the same as catherine" - and opened, it cut the
  // client names in half: "see Catherines screenshot... its cutting out."
  //
  // It is now open all day in the Credit band, full width, one column each.
  it('from the Credit band, on every admin\'s Today', () => {
    expect(BAND).toContain('<SetHerOrder')
    expect(PAGE).toContain('<CreditBand')
  })

  // NOTHING STANDS BETWEEN MANAGEMENT AND THE QUEUE. No button, no toggle: the
  // band maps the team and draws every one of them open.
  it('with both assessors open, not behind a button', () => {
    expect(BAND).toContain('team.map(')
    expect(BAND, 'a toggle would bring back the two different screens')
      .not.toContain('useState')
  })

  // AND THE RAIL KEEPS ITS JOB: who has sent their day, and nothing else.
  it('while the rail above only reports who has sent', () => {
    expect(RUN).toContain('The credit team this morning')
    expect(RUN).not.toContain('<SetHerOrder')
  })

  it('and the page gives each assessor her own open files to order', () => {
    expect(PAGE).toContain('openDeals:')
    expect(PAGE).toContain("d.assigned_credit_officer === o.id")
  })

  // IT IS HER OWN LIST, REORDERED - not a day invented for her.
  it('which is her list reordered, with the shared move/add/remove rules', () => {
    expect(SET).toContain('moveBy(')
    expect(SET).toContain('putOn(')
    expect(SET).toContain('takeOff(')
  })

  it('and the write is the one function that clears seen_at', () => {
    expect(SET).toContain('orderPatch(me, ids, note)')
    // A hand-rolled update here would be a second shape of the same row, and
    // would forget to clear seen_at - which is the entire loop.
    expect(SET).not.toContain('order_from: {')
  })

  // 14 Nov 2026: "I think the option to tell them why, but I don't want it to
  // be obligatory."
  it('the note is offered and never demanded', () => {
    expect(SET).toContain('Optional')
    // 3 Dec 2026: `!changed` joined this expression, so a button that would
    // write the same row and un-see her day for nothing stays dead. An empty
    // note still must not block it.
    expect(SET).toContain('disabled={busy || ids.length === 0 || !changed}')
    expect(SET, 'an empty note must not block sending').not.toContain('!note')
  })

  it('and the write is checked, because a blocked policy returns no rows', () => {
    expect(SET).toContain('checkedWrite(')
  })
})

describe('the loop closes on her screen', () => {
  it('she is told, above the day she was already going to answer', () => {
    expect(TODAY).toContain('<TheOrderCame plan={myRow}')
    const order = TODAY.indexOf('<TheOrderCame')
    const presses = TODAY.indexOf("{view === 'credit' && dayCard}")
    expect(order).toBeLessThan(presses)
  })

  // THE ONE RULE THAT MATTERS. Got it means seen.
  it('and the only thing she can press is that she has seen it', () => {
    expect(CAME).toContain('Got it')
    expect(CAME).toContain("seen_at:")
    for (const never of ['Accept', 'Decline', 'Agree', 'Reject']) {
      expect(CAME, `there is no ${never} button in this loop`).not.toContain(never)
    }
  })

  it('her day is not un-ticked by it', () => {
    expect(CAME).not.toContain('confirmed_at')
  })

  it('and somebody looking at her day cannot answer for her', () => {
    expect(TODAY).toContain("{view === 'credit' && !readOnly && meOfficerId && myRow && (")
  })
})

describe('and management can see whether she looked', () => {
  it('the pill is the shared rule, not a second idea of seen', () => {
    expect(RUN).toContain('seenState(t.plan')
    expect(RUN).toContain("from '@/lib/the-order-from-above'")
  })

  it('and it is red until she has, green after', () => {
    expect(RUN).toContain('border-done-edge bg-done-bg text-done')
    expect(RUN).toContain('border-chase-edge bg-chase-bg text-chase')
  })
})

// ---------------------------------------------------------------------------
// WHOSE FILE IS IT, AND WHICH ONE IS URGENT - 3 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio, looking at Katie's three days on the admin Today: "the flag inside a
// box is confusing it looks like a tick box", and "how we can idnetify on
// credit list whos the broker on file".
//
// Two faults, one row. The flag was an 11px glyph inside a 22px bordered
// square, which on the left of a list row is the universal sign for "tick this
// off" - the opposite of what it means. And the row said the client and the
// stage and never said whose file it was, so finding out who to ring meant
// opening the file.
describe('the row says who, and the flag looks like a flag', () => {
  const FLAG = readFileSync('components/FlagItUrgent.tsx', 'utf8')

  // THE BOX IS GONE. Not restyled - gone. A border and a background on a 22px
  // square is the tick box, whatever is drawn inside it.
  it('draws the flag with no box around it', () => {
    expect(FLAG).toContain('const BARE =')
    expect(FLAG, 'a rounded bordered square is a tick box')
      .not.toContain('place-items-center rounded-[6px]')
    // The box was a border and a wash on a 22px square. Both are gone from the
    // flag itself - the strings below still appear further down the file, on
    // the "why this one first" input, which is a field and should look like one.
    expect(FLAG).toContain('grid h-[22px] w-[19px] flex-none place-items-center')
    expect(FLAG).not.toContain('w-[22px] flex-none place-items-center')
    expect(FLAG).not.toContain('bg-chase-bg fill-chase')
  })

  // AND IT IS BIGGER, because it is now the only thing carrying the meaning.
  it('at 17px, not 11px', () => {
    expect(FLAG).toContain('h-[17px] w-[17px]')
    expect(FLAG).not.toContain('h-[11px] w-[11px]')
  })

  // RED ONLY WHEN IT IS ON. The house rule, on the smallest thing on the page:
  // outline while nobody has asked, filled red the moment somebody has.
  it('outlined until somebody sets it, then filled red', () => {
    expect(FLAG).toContain("fill-none stroke-faint")
    expect(FLAG).toContain("fill-chase stroke-chase")
  })

  // THE BROKER, ON BOTH LISTS. Her order and her other open files - a chip on
  // one and not the other is the same question asked twice.
  it('puts the broker on her order AND on her other open files', () => {
    expect(SET).toContain('function BrokerChip(')
    expect(SET.match(/<BrokerChip/g) || []).toHaveLength(2)
  })

  // ONE COLOUR PER BROKER IN THE WHOLE PORTAL. brokerColour() is what the
  // Deals board paints a card with. A second scheme invented here would mean
  // Mark is blue on one screen and green on the next.
  it('in the colour that broker already wears on the Deals board', () => {
    expect(SET).toContain("from '@/lib/deal-labels'")
    expect(SET).toContain('brokerColour(key, colours)')
    expect(PAGE).toContain('brokerColourMap(')
    expect(PAGE, 'the override lives on the broker row, beside the name')
      .toContain('broker_key, name, team, colour')
  })

  // THE KEY TRAVELS, NOT THE NAME. A broker renamed in Settings is renamed on
  // these rows at the same moment, because the row never stored the name.
  it('carrying the key down from the page, not a name', () => {
    expect(PAGE).toContain('broker: bk(d.assigned_broker)')
    expect(PAGE).toContain('brokerColours={brokerColours}')
    expect(BAND).toContain('brokerColours={brokerColours}')
  })

  // A FILE WITH NO BROKER DRAWS NOTHING. An empty grey chip is worse than the
  // gap it fills.
  it('and draws nothing at all when the file has no broker', () => {
    expect(SET).toContain('if (!key) return null')
  })
})


// ---------------------------------------------------------------------------
// IT IS HER DAY, NOT YOURS - 3 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio, on the admin Today: "whats the button 'send the order' is for??????
// I htought the credit girls show their day and we at amdin change if we
// wnat??"
//
// He had it right and the box said otherwise. "What you want first" and
// "Nothing chosen yet. Pick from her open files below" both read as an
// instruction to build her day from scratch. She builds it. You change it.
describe('the words say whose day it is', () => {
  it('names her and the day, instead of asking what you want', () => {
    // Both of the old lines still appear once each, quoted in the comment that
    // records why they went. What must not survive is the markup that drew
    // them - these two assertions are on the rendering, not on the words.
    expect(SET).not.toContain('{framed ? <>{name}&rsquo;s order</> : \'What you want first\'}')
    expect(SET).not.toContain('<p className="pb-2 text-[12.5px] italic text-faint">')
    expect(SET).toContain('has not set her day yet')
  })

  // THE REAL FACT, NOT A SCOLDING. An empty column on a Friday is normal; an
  // empty column today means she has not been in. Two different sentences.
  it('and says a different thing for today than for the other two days', () => {
    expect(SET).toContain('Nothing set for {dayWords}')
    expect(SET).toContain('Only worth setting if')
    expect(BAND).toContain('isToday={i === 0}')
    expect(BAND).toContain("dayWords={i === 0 ? 'today' : dayWord(d)}")
  })

  // WHEN SHE SET IT, FROM THE SAME COLUMN THE BAND ABOVE READS.
  it('shows when she set it herself', () => {
    expect(SET).toContain('plan?.informed_at')
    expect(SET).toContain('she set this at')
  })

  // THE BUTTON SAYS WHAT IT DOES. "Send the order" sounded like something you
  // wrote; you changed hers.
  it('and the button names the change, not an order', () => {
    expect(SET).not.toContain("'Send the order'")
    expect(SET).toContain('Send ${first} the change')
    expect(SET).toContain('nothing changed yet')
  })

  // NO DRAG. There is no drag handle in this component, so nothing may say
  // there is one.
  it('without promising a drag that does not exist', () => {
    expect(SET).not.toContain('drag')
  })
})

// ---------------------------------------------------------------------------
// THE PICKER IS SHUT UNTIL IT IS ASKED FOR - 3 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio: "se how the choice of clients is overpowering it looks stupid." Her
// whole book in a 296px box, drawn three times across, on a band where the day
// itself is two lines.
describe('her other open files', () => {
  it('is one line until it is pressed', () => {
    expect(SET).toContain('const [picking, setPicking] = useState(false)')
    expect(SET).toContain('!picking')
    expect(SET).toContain('border-dashed')
  })

  // THE NUMBER IS ON THE LINE, so you know what you are opening.
  it('and the line says how many are behind it', () => {
    expect(SET).toContain('{rest.length}')
  })
})

// ---------------------------------------------------------------------------
// FIVE BROKERS THAT READ AS FIVE PEOPLE - 3 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio: "the brokers its not very clear so without more colour suggest a way
// to stand out between fabio mark and kylie and justin and keanen its too
// blended."
describe('the lodging list tells the brokers apart', () => {
  it('with a tile of initials and the name in black', () => {
    expect(RUN).toContain('initialsOf(r.name)')
    expect(RUN).toContain('bg-ink')
    expect(RUN, 'the quietest treatment in the design is what caused this')
      .not.toContain("text-[11px] font-bold tracking-[0.07em] uppercase text-faint")
  })

  // AND NO NEW COLOUR, which is the condition he set.
  it('and no colour at all', () => {
    expect(RUN).not.toContain('brokerColour(')
  })

  // EVERY BROKER IS THE SAME SIZE. The first version drew a quiet broker
  // smaller, and Fabio, within the hour: "wtf why are these all different
  // sizes from each other???" Five people in four sizes is a worse wall than
  // five in one, and the size was saying what the words already say.
  it('at one size, whoever they are and whatever is on their list', () => {
    expect(RUN).toContain('const bare = deals.length === 0 && !found')
    expect(RUN).toContain('nothing on this list')
    expect(RUN, 'a second tile size is how this went wrong the first time')
      .not.toContain('h-[30px] w-[30px]')
    expect(RUN).not.toContain("bare ? 'text-[15.5px]' : 'text-[18px]'")
    expect(RUN, 'and the search belongs on every row, not only the busy ones')
      .not.toContain('canSearch && !bare')
  })

  // THE SEARCH IS NOT IN THE HEADING AT ALL ANY MORE.
  //
  // It was a bordered field beside the name - five people, five search boxes.
  // Then a borderless one under the name, which reads as a description of the
  // person: "'find one of theirs' wtf why do you always do shit like that".
  // Then a magnifier each, which is five buttons doing one job.
  //
  // It is one field above the list, searching every broker on it. In a meeting
  // somebody says a client's name, not whose client it is.
  it('with no search box in the heading at all', () => {
    expect(RUN).toContain('const searchBox = (scope: string)')
    expect(RUN).toContain('Find a client…')
    expect(RUN, 'a borderless input under a name is not a search box')
      .not.toContain('border-none bg-transparent p-0 text-[12.5px]')
    expect(RUN).not.toContain('const [openSearch, setOpenSearch]')
  })

  // MID-SEARCH, A BROKER WITH NO MATCH IS NOT DRAWN. Five headings each saying
  // "nothing matches" is not an answer, it is five answers.
  it('and a broker with no match drops out of the list while searching', () => {
    expect(RUN).toContain('if (found && found.length === 0) return null')
    expect(RUN).toContain('No client on this list matches that.')
  })

  // BUT THE TILE STAYS BLACK. Fabio: "why Kylie and Justing sqaures are not
  // black". They have nothing on one filter; they are not switched off.
  it('without greying their tile out', () => {
    expect(RUN).not.toContain('bg-line text-faint')
  })

  // A SEARCH THAT FOUND NOTHING IS A DIFFERENT THING and keeps its heading,
  // because you are mid-task.
  it('while a search that found nothing still says so', () => {
    expect(RUN).toContain('Nothing of theirs matches that.')
  })
})


// ---------------------------------------------------------------------------
// ONE FILE, ONE DAY - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio: "If I allocate a cliebnt on today they shouldnt be visieable on the
// next day."
//
// Rochelle Lyle was on Katie's Today and still sitting in Monday's list of
// files to add. Each column only knew about its own day, so a file already
// given to her read as unallocated everywhere else - and adding it again would
// have put one deal on two days, which is two people's idea of when it is
// being done.
describe('a file she already has a day for', () => {
  it('is not offered again on her other days', () => {
    expect(SET).toContain('takenElsewhere')
    expect(SET).toContain('!onAnotherDay.has(String(d.id))')
  })

  // THE BAND KNOWS ALL THREE DAYS; the column only ever knew its own. This is
  // the one place that can answer it, so this is where the answer comes from.
  it('because the band hands each day the other two', () => {
    expect(BAND).toContain('takenElsewhere={days.filter(x => x !== d)')
    expect(BAND).toContain("(mine[x]?.deal_ids || []).map(String)")
  })

  // GONE, NOT GREYED. It already has a day; there is nothing to decide.
  it('and it is taken out of the list rather than marked', () => {
    expect(SET).toContain('const rest = deals.filter(d =>')
  })
})


// ---------------------------------------------------------------------------
// AN ORDER REORDERS HER DAY. IT DOES NOT REPLACE IT - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// Katie's Friday had eight files on it. An order was sent at 8:52 naming
// three - and those three were literally the first three ids of the eight, in
// the same sequence. It was "do these first".
//
// The screen read the order as her whole day, so the other five vanished.
// Still on the row in the database, drawn nowhere, counted by nothing.
//
// Fabio, after two hours of comparing his screen with Kylie's while I guessed
// at caches and permissions: "Katie doesn't have 3 deals to do today. She has
// fucking 5." He was right, and the proof was one row - deal_ids had eight,
// order_from.dealIds had the first three of them.
describe('an order is the top of her day, not the whole of it', () => {
  it('keeps every file on her day, with the ordered ones first', () => {
    expect(SET).toContain('const savedIds: string[] = (() => {')
    expect(SET).toContain('...hers.filter(id => !named.has(id))')
  })

  // NOTHING ON HER DAY CAN BE MADE INVISIBLE by somebody sending an order
  // about part of it. The old line is what did that.
  it('and never treats the order as the list', () => {
    expect(SET, 'this is the line that lost five of her eight')
      .not.toContain("existing?.dealIds?.length ? existing.dealIds : (plan?.deal_ids || []).map(String)")
  })

  // HER DAY IS THE LIST OF RECORD. An order naming a file that has since come
  // off her day is dropped, not resurrected.
  it('and an order naming a file she no longer has does not bring it back', () => {
    expect(SET).toContain('told.filter(id => hers.includes(id))')
  })

  // AND THE COUNT IN THE CORNER SAYS BOTH NUMBERS rather than one of them.
  it('while the band says how many were ordered out of how many she has', () => {
    expect(BAND).toContain('orderFrom(mine[d])?.dealIds?.length')
    expect(BAND).toContain('`${sent} of ${all}`')
  })
})

// ---------------------------------------------------------------------------
// TODAY IS NEVER SERVED FROM A CACHE - 4 Dec 2026
// ---------------------------------------------------------------------------
//
// Kylie refreshed and was handed a screen that did not match the database.
// The page carried no cache instruction at all, so Next.js was free to return
// a copy it already had.
//
// Fabio: "It's the same portal. I do something, it updates for the whole
// fucking portal. So how does an old screen exist?"
describe('nobody reads an old screen', () => {
  const PAGE2 = readFileSync('app/(app)/dashboard/page.tsx', 'utf8')

  it('every load of Today goes to the database', () => {
    expect(PAGE2).toContain("export const dynamic = 'force-dynamic'")
    expect(PAGE2).toContain('export const revalidate = 0')
  })

  // AND COMING BACK TO THE TAB IS ITSELF A TICK. The ninety seconds only ever
  // ran while the tab was in front, so a tab that had been behind something
  // came back showing whatever it held when it was last looked at.
  it('and returning to the tab refreshes it before anybody reads it', () => {
    expect(BAND).toContain("addEventListener('visibilitychange', back)")
    expect(BAND).toContain("removeEventListener('visibilitychange', back)")
  })
})
