// TODAY IS THREE PAGES, NOT ONE.
//
// 23 Oct 2026. Fabio opened his own Today the morning after it shipped and
// sent a screenshot of it: "yeah look at mine!" It was empty. Every box on
// that page was written "only if you are a credit assessor", and four of the
// people who open it every day are not one.
//
// So: credit sees their day, a broker sees theirs and who in credit has their
// files, an admin sees the business. His rule where somebody is both, in his
// words: "a broker /admin, admin view supersedes".
//
// This file is the lock on all of it, and on the week - see lib/the-week.ts.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { LINE, splitAtLine, startingOrder } from './the-days-plan'
import { whichToday } from './which-today'
import { openWithSuggestion } from './the-credit-order'

const page = readFileSync('components/TodayPlan.tsx', 'utf8')
const dash = readFileSync('app/(app)/dashboard/page.tsx', 'utf8')
// 26 Oct 2026. The day itself moved into its own file when it grew a line, an
// order you can drag and a note on each row - see components/MyDay.tsx.
const day = readFileSync('components/MyDay.tsx', 'utf8')

describe('three views, and admin wins', () => {
  // 15 Nov 2026. These used to read the rule as a string out of TodayPlan.tsx,
  // because that is where it lived. It now lives in lib/which-today.ts, so the
  // dashboard page can ask the same question instead of inventing its own -
  // which is exactly how a broker ended up with the business dashboard bolted
  // under his Today. The rule is now exercised, not spelled.
  it('picks the view from who is looking', () => {
    expect(page).toContain('whichToday(meOfficerId, seesAll)')
    expect(whichToday('officer-1', false)).toBe('credit')
    expect(whichToday(null, true)).toBe('admin')
    expect(whichToday(null, false)).toBe('broker')
  })

  it('an admin who is also a broker gets the business, not their own list', () => {
    // Fabio, 23 Oct 2026: "a broker /admin, admin view supersedes". If admin
    // ever stopped beating broker he would get a broker's page again and the
    // business view would be unreachable for the five people it was built for.
    expect(whichToday(null, true)).toBe('admin')
  })

  it('and a credit assessor who is also an admin still gets their own day', () => {
    // She has a day to agree to and nobody else can do it for her.
    expect(whichToday('officer-1', true)).toBe('credit')
  })

  // ---------------------------------------------------------------------
  // WHAT A BROKER'S TODAY MUST NOT HAVE UNDER IT
  // ---------------------------------------------------------------------
  //
  // 15 Nov 2026. Keanen's Today carried the whole business dashboard beneath
  // it: a second greeting, Deals by broker across every broker in the firm,
  // Needs your action, five stage tiles and Recent deals - plus This week and
  // Due to lodge. None of it was in the screen approved on 12 Nov.
  //
  // It happened because the page asked "is this an admin" where it meant "is
  // this a credit assessor". Fabio had said it more than once before it was
  // found: "come on all this still showing in broker view I SAID multiple
  // types remove it."
  // 15 Nov 2026. The View as picker had its own seat ladder and it asked about
  // the broker key before the role, so Alan, Mark and Kylie - who have a broker
  // key AND are admins - were listed as brokers, and looking at one of them
  // drew a broker's screen they have never seen.
  describe('the picker seats people the same way Today does', () => {
    it('admin beats broker there too', () => {
      expect(dash).toContain("p.role === 'admin' ? 'admin'")
      const line = dash.split('\n').findIndex(l => l.includes("p.role === 'admin' ? 'admin'"))
      const brokerLine = dash.split('\n').findIndex(l => l.includes("p.broker_key ? 'broker'"))
      expect(line, 'admin must be asked before the broker key').toBeLessThan(brokerLine)
    })

    // 4 Dec 2026: IT READS THE SAME COLUMN THEIR OWN SESSION READS.
    //
    // This asked "is the person being looked at an admin", which is not the
    // question their own login asks - that one asks auth_sees_all_deals().
    // The two disagree for half the office: Belle, Cris, Ellie, Julian, Ria
    // and Wella are all role 'staff' with sees_all_deals true, so each of them
    // signs in to the run-through while anybody viewing them was shown a
    // broker's page. A screen none of them has ever seen.
    //
    // Fabio: "Every fucking time I press the button on any of these
    // motherfuckers on this list, I see their screen, their live screen, not a
    // version of it."
    it('and looking at somebody draws the screen their own login draws', () => {
      expect(dash, 'this said "an admin, but only if not also a broker"')
        .not.toContain("!creditOfficerId && !brokerKey && profile?.role === 'admin'")
      expect(dash, 'a role is not the question their own session asks')
        .not.toContain("!creditOfficerId && profile?.role === 'admin'")
      expect(dash).toContain("? !!(profile as any)?.sees_all_deals")
      expect(dash).toContain("sees_all_deals')")
    })

    // AND THEIR DATA, NOT THE VIEWER'S. Every read ran as whoever was signed
    // in, so row level security filtered the book by the VIEWER before the
    // page saw it - two admins could open one person's Today and be shown two
    // different books, with nothing on either saying so.
    it('and reads their rows, not the rows the viewer happens to be allowed', () => {
      expect(dash).toContain('const read = viewingId ? createSupabaseAdmin() : supabase')
      expect(dash).toContain("read.from('daily_plans')")
      expect(dash).toContain("read\n    .from('deals')")
    })
  })

  // ---------------------------------------------------------------------
  // TODAY IS ONE PERSON'S DAY - 15 Nov 2026
  // ---------------------------------------------------------------------
  //
  // The business dashboard was bolted under whoever's day happened to be
  // above it: a second greeting, Deals by broker across the firm, Needs your
  // action, six counting tiles, Recent deals. Admin lost it on 12 Nov,
  // brokers on 15 Nov, and credit the same day once Fabio saw Katie's screen:
  // "Nothing else in today. Just what you're showing me."
  //
  // It is now drawn for NOBODY. So is This week, and so is Due to lodge -
  // which had reached brokers and office staff for weeks, and reached Katie
  // for one day because I inverted the condition that kept them away.
  describe('and nobody has the business bolted under their day', () => {
    const DEAD = ['<DashboardClient', '<ThisWeek', '<DueToLodge']

    it('none of it is drawn on Today, for any seat', () => {
      const code = dash.split('\n')
        .filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('{/*')
                     && !l.trim().startsWith('//'))
        .join('\n')
      for (const gone of DEAD) {
        expect(code, `${gone} is back on somebody's Today`).not.toContain(gone)
      }
    })

    it('and it is not imported either, so it cannot creep back in', () => {
      for (const gone of ['DashboardClient', 'ThisWeek', 'DueToLodge']) {
        expect(dash, `${gone} is imported again`).not.toContain(`import ${gone} `)
      }
    })

    // The old condition read "not credit and not admin", which is how brokers
    // and staff got them in the first place.
    it('and the condition that let them through is gone', () => {
      expect(dash).not.toContain('!creditOfficerId && !theirScreen')
    })
  })

  // IT READS CODE, NOT COMMENTS. 15 Nov 2026: this list passed for a heading
  // that had already been deleted, because the comment explaining the deletion
  // still contained the old words. Third time tonight a check read prose as if
  // it were instructions - see scripts/check-one-clock.sh and the sweep guard.
  const CODE = page.split('\n')
    .filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*')
                 && !l.trim().startsWith('{/*'))
    .join('\n')

  it('each view draws something of its own', () => {
    expect(day, 'the day list has lost its heading').toContain('Today, in this order')
    // THREE OF THESE WERE DEAD. 15 Nov 2026: 'Where the book is this morning',
    // 'With us and on nobody' and 'By broker' were taken off the Today page on
    // 12 Nov - Fabio, looking at his own: "all these data..." - and this test
    // went on passing because the COMMENT recording their removal still spells
    // them out. A test that asserts the presence of something deliberately
    // deleted is worse than no test: it reads as cover.
    // 3 Dec 2026: two of these were renamed on the broker's page.
    //   "What credit is doing on your files today" -> "Files we are working on"
    //      Fabio: "'habe not finish' too negative files we are working on".
    //   "Chase these - waiting on somebody outside" -> "Also waiting on
    //      somebody outside", because the client half of it became its own box
    //      and "somebody outside" meant the client nearly every time.
    for (const want of [
      'Files we are working on',                   // broker
      // 4 Dec 2026: gone from the broker's page. It was never on the mock,
      // and its question mark said "a lender or a valuer" over rows that read
      // "With client". Credit and admin keep their own version.
      'Lodged, waiting on the bank',                // credit
      'Send us a file',                            // broker, new
      'Waiting on your client',                    // broker, new
      'The team today',                            // admin only, as of 15 Nov
    ]) {
      expect(CODE, `the page no longer says "${want}"`).toContain(want)
    }
  })

  // ---------------------------------------------------------------------
  // AND WHAT A BROKER NO LONGER CARRIES - 15 Nov 2026
  // ---------------------------------------------------------------------
  it('a broker has no day list, because nobody assigns him a day', () => {
    expect(CODE, 'the day list is back on the broker screen')
      .not.toContain("{view === 'broker' && dayCard}")
  })

  it('and the credit roster is admin\'s, not his', () => {
    // It used to read `view === 'credit' ? tellBox : teamBox`, so everybody
    // who was not credit got the roster - brokers included.
    expect(CODE).toContain("view === 'credit' ? tellBox : view === 'admin' ? teamBox : null")
  })

  it('and the chase list carries ages, oldest first', () => {
    // 3 Dec 2026: the list it sorts is chaseList, which is `elsewhere` with
    // anything the new client box already named taken out - so no deal is on a
    // broker's screen twice. The ordering rule is unchanged.
    expect(CODE).toContain('oldestFirst(chaseList')
    expect(CODE).toContain('const chaseList = useMemo(')
    expect(CODE).toContain('waitedWords(daysWaiting(deal, now))')
  })
})

describe('a file is never on two people’s day at once', () => {
  it('a broker’s own list leaves out what credit is carrying', () => {
    expect(page, 'the broker day no longer filters out credit-held deals')
      .toContain('.filter(d => !creditHasIt(d))')
  })

  it('and the question is asked per stage, not per deal', () => {
    const lib = readFileSync('lib/the-days-plan.ts', 'utf8')
    expect(lib).toContain('export function creditHasIt')
    // assigned_credit_officer is the deal-wide column that caused the problem
    // this replaced - a broker who did the BC himself could not be told apart
    // from one whose whole file sits with credit.
    const fn = lib.slice(lib.indexOf('export function creditHasIt'))
      .slice(0, lib.slice(lib.indexOf('export function creditHasIt')).indexOf('\n}'))
    expect(fn, 'creditHasIt is back to reading the deal-wide officer')
      .not.toContain('assigned_credit_officer')
    expect(fn).toContain('ownerOf(deal, stage)')
  })
})

describe('the week', () => {
  // 15 Nov 2026. This used to assert `if (whyNoPlan(today)) return null` - the
  // whole page came off on a weekend or a public holiday. That was survivable
  // only while the business dashboard still drew underneath it. The day that
  // dashboard came off every Today, Fabio opened Katie's screen on a Sunday
  // and found nothing on it at all:
  //
  //   "I want all the boxes there. And if it's blank, it's blank, but the
  //    boxes are there. The screen is never blank."
  //
  // So the boxes stay and the CHASING stops, which was the only thing the
  // blank page was ever protecting anybody from.
  it('the boxes are drawn on a weekend, and nobody is chased', () => {
    expect(page).toContain("import { whyNoPlan, lastWorkdayBefore } from '@/lib/the-week'")
    expect(page, 'the page throws itself away again on a weekend')
      .not.toContain('if (whyNoPlan(today)) return null')
    expect(page).toContain('const noPlanToday = whyNoPlan(today)')
    // The "you have not told the brokers your day yet" banner, silenced.
    expect(page).toContain("{!noPlanToday && meOfficerId && !saved && mineLate")
  })

  it('and it says why it is quiet, and which day is below', () => {
    expect(page).toContain('Nothing to plan')
    expect(page).toContain('the last day anybody was at work')
  })

  it('and yesterday means the last day anybody was at work', () => {
    expect(page).toContain('lastWorkdayBefore(today)')
    // A word boundary, because "lastWorkdayBefore(today)" has
    // "dayBefore(today)" inside it and a plain contains() reads the right
    // answer as the wrong one.
    expect(page, 'Monday is looking at Sunday again').not.toMatch(/\bdayBefore\(today\)/)
  })

  it('the flag does not count the weekend either', () => {
    const lib = readFileSync('lib/the-days-plan.ts', 'utf8')
    expect(lib).toContain('if (!isWorkday(day)) return []')
  })
})

describe('the page is given what the three views need', () => {
  // 12 Nov 2026: seesAll={!!seesAll} became seesAll={theirScreen}.
  //
  // auth_sees_all_deals() answers for whoever is SIGNED IN. Once Fabio could
  // look at somebody else's Today, that flag was his, not theirs - so opening
  // Katie's day would have drawn HIS run-through with her name on it, which is
  // the one thing that feature exists to avoid. theirScreen is worked out from
  // the seat of the person being drawn. See lib/view-as.ts.
  it('the dashboard passes the flag, the key and the brokers’ plans', () => {
    for (const want of ['seesAll={theirScreen}', 'brokerKey={brokerKey}',
                        'brokerNames={brokerNames}', 'brokerPlans={brokerPlans}']) {
      expect(dash, `the dashboard stopped passing ${want}`).toContain(want)
    }
  })

  // AND THE SCREEN IS CHOSEN THE SAME WAY EVERYWHERE ON THE PAGE. A page that
  // picked the run-through from one flag and the panels from another would
  // draw half of each.
  it('and chooses every panel from the same flag', () => {
    // Which PANEL is drawn comes from the seat being looked at...
    expect(dash).toContain('{theirScreen ? (')
    expect(dash).not.toContain('!creditOfficerId && !seesAll')
    expect(dash).not.toContain('{!seesAll && (')
    // There used to be a third assertion here, on Due to lodge's canSet prop:
    // what the SIGNED-IN person may change comes from their own permission and
    // is off while they are looking at somebody else's day. Due to lodge left
    // Today on 15 Nov, so the assertion went with it rather than being kept
    // alive against a panel nobody draws. The rule itself still holds on the
    // run-through's target - see RunThrough's canSetTarget.
  })

  it('and reads the brokers’ half of the plans table', () => {
    // The exact column list is checked once, further down, where the day's
    // notes are. Two tests naming the same string is how the first run of
    // this ship failed: the query grew a column and this line still wanted
    // the old one.
    // 14 Nov 2026: plan_date went in between them, because an order is written
    // to a row keyed by officer AND date and the write needs the date it is
    // amending. See lib/the-order-from-above.ts.
    expect(dash).toContain('broker_key, plan_date, deal_ids')
  })

  it('a broker’s plan is saved against their key, not an officer id', () => {
    expect(page).toContain('row.broker_key = brokerKey')
    expect(page).toContain("onConflict: meOfficerId ? 'officer_id,plan_date' : 'broker_key,plan_date'")
  })

  it('and a write that saves nothing is still treated as a failure', () => {
    // RLS refuses by returning no rows and no error. Every write in this
    // portal checks the rows, not the error.
    expect(page).toContain('if (error || !data?.length)')
  })
})

describe('it is still the portal’s own colours', () => {
  it('no amber, anywhere', () => {
    expect(page).not.toMatch(/amber|yellow|orange/)
  })

  it('and the brokers’ keys are never printed at a person', () => {
    // assigned_broker holds 'fabio', not 'Fabio De Castro'. Every screen that
    // shows a broker reads the register - see brokerNames on the dashboard.
    expect(page).toContain('brokerNames[String(key || \'\').toLowerCase()]')
  })
})

// ---------------------------------------------------------------------------
// A DAY THAT IS A DAY
// ---------------------------------------------------------------------------
//
// 26 Oct 2026. Fabio, after a week of the first version: "we should be able to
// remove from list as everything that is allocated is being allocated to be
// done in one day". The draft listed everything sitting with a person. On his
// own book that is fifty-eight deals.

describe('the line', () => {
  it('the day is drawn from one order with the line in it', () => {
    expect(page).toContain('startingOrder(')
    expect(page).toContain('drafted.map(d => d.id)')
    expect(page).toContain('splitAtLine(dayOrder).today')
  })

  // 12 Nov 2026, on an assessor holding fourteen files: "14 is too many...
  // they will pick the ones that they're doing today." So her day opened with
  // NOTHING above the line and she pulled up what she was doing.
  //
  // 16 Nov 2026 it opened with TEN ticked, because by then something could say
  // which ten - lib/the-credit-order.ts, compliance first, because a file at
  // compliance is the closest one to a deal this week.
  //
  //   "If someone is at compliance, I want that to be sitting on the top of
  //    the list for credit, because that means we're going to get a deal that
  //    week."
  //
  // 17 Nov 2026 the ticks came out again and the ORDER stayed. Fabio: "max
  // things you cna do a day 4-5... all boxes next to it a unticked so when we
  // tick starts arranging in order THEN we confirm this is my day." Ten is
  // twice a day's work, and a screen that ticks ten things on somebody's
  // behalf has decided their morning for them.
  it('a credit assessor opens with nothing ticked, in that order', () => {
    expect(page).toContain("view === 'credit'")
    expect(page).toContain('openWithSuggestion(')
    expect(page).toContain('creditDay(')
    // 17 Nov 2026: the ten that were ticked came out. The ORDER stayed.
    expect(splitAtLine(openWithSuggestion(['a', 'b', 'c'], null)))
      .toEqual({ today: [], queue: ['a', 'b', 'c'] })
  })

  // AND A DAY SHE HAS ALREADY CONFIRMED IS NEVER REOPENED BY THE SUGGESTION.
  it('her saved day still wins over anything the portal would offer', () => {
    expect(splitAtLine(openWithSuggestion(['a', 'b', 'c'], ['c'], 2)))
      .toEqual({ today: ['c'], queue: ['a', 'b'] })
  })

  // AND A BROKER'S DAY IS UNCHANGED. Only the credit view asked for this.
  it('leaves every other view exactly as it was', () => {
    expect(startingOrder(['a', 'b'])).toEqual(['a', 'b', LINE])
  })

  it('and only what is above it is saved as the day', () => {
    // Saving the queue as the plan is how a day became a book in the first
    // place, and it would put every deal on the admin "planned" list too.
    expect(page).toContain('deal_ids: todayIds')
    expect(page, 'the whole draft is being saved as the day again')
      .not.toContain('deal_ids: mine.map(d => d.id)')
  })

  it('the line is dragged like anything else in the list', () => {
    expect(day).toContain('onDragStart={() => setDrag(LINE)}')
    expect(day).toContain('moveInOrder(items, drag, before)')
  })

  it('and the cross is a move, never a delete', () => {
    // It drops the deal below the line. It is on the list again tomorrow.
    expect(day).toContain('setOrder(moveInOrder(items, id, null))')
    expect(day, 'something is being deleted off a day')
      .not.toMatch(/\.filter\(x => x !== id\)[\s\S]{0,40}setOrder/)
  })
})

describe('what a person can write and mark', () => {
  it('a note on a deal, for today', () => {
    expect(day).toContain('setNote(id, e.target.value)')
    expect(page).toContain('setNotes(n => withNote(n, id, text))')
    expect(page).toContain('notes, on_it_now: onItNow')
  })

  it('and one deal marked as the one they are on', () => {
    expect(day).toContain('setOnItNow(now ? null : id)')
    expect(day).toContain('On it now')
  })

  it('every row says why it is where it is', () => {
    // The draft's reason, not the person's - drag it anywhere and the tag
    // still says what put it there.
    //
    // 27 Oct 2026. This used to look for "S NEXT", off a chip that read
    // "MARK'S NEXT". It now reads "MARK ASKED FOR THIS" - the words changed
    // with Catherine's item 2, because a broker marking a file is now an ASK
    // with a reason on it rather than a flag, and three of them on one day
    // have to be told apart. See lib/a-slot-each.ts.
    expect(day).toContain('askChip(d.priority')
    expect(day).toContain("'oldest · '")
  })

  it('and whose file it is, which it never said until today', () => {
    // Catherine, Operations Manager, 27 Oct 2026: "The deal lists the credit
    // managers send don't show which broker each deal belongs to."
    expect(day).toContain('brokerLabel(d.broker).toUpperCase()')
  })
})

describe('the plan table is asked for all of it', () => {
  it('the day, the notes and the one they are on', () => {
    for (const col of ['officer_id', 'broker_key', 'deal_ids', 'confirmed_at', 'notes', 'on_it_now']) {
      expect(dash, `the plan row is read without ${col}`).toContain(col)
    }
  })

  // THE MORNING IS THREE PRESSES - 12 Nov 2026. A row read without these comes
  // back looking like somebody who has confirmed nothing, every morning, for
  // ever. See lib/the-morning-three.ts.
  it('and what she confirmed, and whether management has been told', () => {
    for (const col of ['yesterday_ok_at', 'informed_at', 'yesterday_added', 'yesterday_removed']) {
      expect(dash, `the plan row is read without ${col}`).toContain(col)
    }
  })

  it('and the columns exist to put them in', () => {
    const sql = readFileSync('docs/a-day-is-a-day.sql', 'utf8')
    expect(sql).toContain('add column if not exists notes')
    expect(sql).toContain('add column if not exists on_it_now')
    // The afternoon of 23 Oct 2026, in one line.
    expect(sql, 'a foreign key is back on a hot table').not.toContain('references public.deals')
  })
})
