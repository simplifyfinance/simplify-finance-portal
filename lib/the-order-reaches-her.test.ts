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
    expect(SET).toContain('disabled={busy || ids.length === 0}')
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
