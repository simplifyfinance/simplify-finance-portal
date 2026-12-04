// TODAY IS NEVER SERVED FROM A CACHE - 4 Dec 2026.
//
// Kylie refreshed her Today and was handed a screen that did not match the
// database: five files on Katie's day where the row says eight, with an order
// of three on it. Two of the five were not on her day at all any more.
//
// This page had no cache instruction of any kind, so Next.js was free to hand
// back a copy it already had. A refresh that does not actually refresh is how
// two people in one office end up arguing about whose screen is right.
//
// Fabio: "It's the same portal. I do something, it updates for the whole
// fucking portal. So how does an old screen exist?"
//
// It does not any more. Every load of this page goes to the database.
export const dynamic = 'force-dynamic'
export const revalidate = 0

import { everyRow } from '@/lib/the-whole-book'
import { threeDays } from '@/lib/the-credit-day'
import { askOn } from '@/lib/a-slot-each'
import { stillCredits } from '@/lib/credits-open-files'
import { brokerKey as bk } from '@/lib/broker-key'
import { brokerColourMap } from '@/lib/board-settings'
import { createSupabaseServer } from '@/lib/supabase-server'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { realDealsOnly, REAL_DEALS_OR } from '@/lib/test-deal'
import { LIGHT_SELECT, HEAVY_SELECT, whoNeedsTheDetail, withTheDetail }
  from '@/lib/the-columns-a-screen-needs'
import { redirect } from 'next/navigation'
import { whichToday } from '@/lib/which-today'
import TodayPlan from '@/components/TodayPlan'
import TablesWithoutRls from '@/components/TablesWithoutRls'
import RunThrough from '@/components/RunThrough'
import CreditBand from '@/components/CreditBand'
import SettlementsBand from '@/components/SettlementsBand'
import RateNoticeNag from '@/components/RateNoticeNag'
import { todayYmd } from '@/lib/periods'
import { needsChasing, chaseLine, latest as latestPush, mineNotArrived } from '@/lib/the-push-leaves-a-mark'
import { whereItIs } from '@/lib/the-run-through'
import { OFFICE } from '@/lib/same-date-everywhere'
import { mayViewAs, lookingAt, isSomebodyElse, type Somebody, type Seat } from '@/lib/view-as'
import ViewAsPicker from '@/components/ViewAsPicker'
import ViewingAsStrip from '@/components/ViewingAsStrip'

export const metadata = { title: 'Today' }

export default async function Dashboard(
  { searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }
) {
  const supabase = await createSupabaseServer()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // LOOKING AT SOMEBODY ELSE'S TODAY.
  //
  // 12 Nov 2026. Fabio was approving mock-ups of screens he had no way to
  // open: "I cant see credit and broker how do I know what it looks like."
  // One account only - "the view as I dont want everyone to have it just me" -
  // so the other admins do not get it. See lib/view-as.ts.
  const params = (await searchParams) || {}
  const canLook = mayViewAs(user.email)
  const asked = lookingAt(Array.isArray(params.as) ? params.as[0] : params.as, canLook)
  const viewingId = isSomebodyElse(asked, user.id) ? asked : null

  // WHOSE DAY IS BEING DRAWN. Their own unless somebody is looking, and every
  // figure below is worked out from this rather than from the signed-in user.
  const whoseId = viewingId || user.id

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role, broker_key, full_name, no_today, sees_all_deals')
    .eq('id', whoseId)
    .single()

  // NOT EVERYBODY HAS A TODAY PAGE.
  //
  // 17 Nov 2026. Fabio: "not everyone needs a Today Page so deactive Today tab
  // from settlem ent staff for now - any chnace we can remove from the left
  // hand side so it doesnt confuse them?"
  //
  // HIDING THE TAB IS NOT ENOUGH. Everything lands on /dashboard - app/page.tsx
  // redirects there - so somebody with no Today tab would still open the portal
  // onto the one page they are not meant to use, every morning, with no way
  // back to it in the sidebar. So they are sent to the screen they do work out
  // of instead.
  //
  // ONLY WHEN THEY ARE LOOKING AT THEIR OWN. An admin viewing somebody else's
  // Today is reading a page about that person, not using their own, and must
  // not be bounced out of it.
  if (!viewingId && (profile as any)?.no_today) redirect('/settlements')

  const brokerKey = profile?.broker_key || null

  // ---------------------------------------------------------------------
  // VIEW AS SOMEBODY IS THEIR SCREEN. NOT A VERSION OF IT.
  // ---------------------------------------------------------------------
  //
  // 4 Dec 2026. Fabio, after I had spent an afternoon explaining which box
  // computed what: "When Kylie logs into today, she has her screen. I want her
  // screen when I press a button to see it as Kylie. Stop looking at rules.
  // Just share the same fucking screen."
  //
  // The page already took its SEAT from the person being looked at - their
  // profile, their credit officer id, their broker key. What it did not take
  // was their DATA. Every query below ran as whoever was signed in, so row
  // level security filtered the deals by the VIEWER before the page ever saw
  // them. Two admins could open the same person's Today and be shown two
  // different books, and neither screen said so.
  //
  // So when somebody is being looked at, the reads go through the admin
  // client: one set of rows, the same for every viewer, every time.
  //
  // WHO CAN DO THIS IS NOT WIDENED BY A SINGLE PERSON. lookingAt() returns
  // null unless mayViewAs() says yes, and that is a list of one. The picker
  // only ever offers people already on this screen. See lib/view-as.ts.
  const read = viewingId ? createSupabaseAdmin() : supabase

  const { data: creditOfficerRecord } = await supabase
    .from('credit_officers')
    .select('id')
    .eq('user_id', whoseId)
    .eq('active', true)
    .maybeSingle()
  const creditOfficerId = creditOfficerRecord?.id || null

  // THE PICKER'S LIST. Only asked for when somebody may actually look.
  let canPick: Somebody[] = []
  if (canLook) {
    const [{ data: profs }, { data: offs }] = await Promise.all([
      supabase.from('user_profiles').select('id, full_name, role, broker_key, no_today'),
      // ON LEAVE IS STILL CREDIT. 3 Dec 2026.
      //
      // This asked for active officers only, while the credit band twelve lines
      // further down asks for active OR on leave. Dinisha is on leave, so she was
      // in the band with her own section and in this list under "Everyone else".
      //
      // Fabio, looking at both at once: "Denisha is sitting under everyone else.
      // She's not everyone else. She's in fucking credit."
      //
      // Two questions that should have had one answer. Same test as the band.
      supabase.from('credit_officers').select('user_id')
        .or('active.eq.true,on_leave.eq.true'),
    ])
    const creditIds = new Set((offs || []).map((o: any) => o.user_id).filter(Boolean))
    canPick = (profs || [])
      // NOBODY WHOSE TODAY DOES NOT EXIST. 3 Dec 2026.
      //
      // no_today sends a person to Settlements when they open Today - they work
      // out of one screen and that is deliberate. Offering to look at their Today
      // offers a page that is not there.
      .filter((p: any) => p.id !== user.id && (p.full_name || '').trim() && !p.no_today)
      .map((p: any): Somebody => {
        // ADMIN BEATS BROKER, the same order as lib/which-today.ts.
        //
        // 15 Nov 2026. This asked about the broker key first, so Alan, Mark
        // and Kylie - who have one AND are admins - were listed under Brokers.
        // Fabio: "alan catherine not brokers admin". Keanen and Justin are
        // brokers and nothing else, so they are unaffected.
        const seat: Seat = creditIds.has(p.id) ? 'credit'
          : p.role === 'admin' ? 'admin'
          : p.broker_key ? 'broker' : 'staff'
        return {
          id: p.id,
          name: p.full_name,
          seat,
          group: seat === 'credit' ? 'Credit'
            : seat === 'broker' ? 'Brokers'
            : seat === 'admin' ? 'Admin' : 'Everyone else',
        }
      })
  }
  const viewing: Somebody | null =
    viewingId ? canPick.find(p => p.id === viewingId) || null : null


  // Who this person can see is decided by the database, not by a list in the code.
  // auth_visible_broker_keys() returns their own broker key plus any they have been
  // granted; auth_sees_all_deals() is the explicit flag. Row level security has
  // already applied both to the query below - this only decides what the screen offers.
  const [{ data: visibleKeys }, { data: seesAll }] = await Promise.all([
    supabase.rpc('auth_visible_broker_keys'),
    supabase.rpc('auth_sees_all_deals'),
  ])
  const keys: string[] = (visibleKeys as string[]) || []
  // WHICH SCREEN, AND IT IS THEIRS NOT MINE.
  //
  // 12 Nov 2026. auth_sees_all_deals() answers for whoever is SIGNED IN, so
  // looking at Katie's Today as Fabio would have drawn Fabio's run-through
  // with her name on it - the exact thing this feature exists to avoid. When
  // somebody is being looked at, the screen is chosen from THEIR seat.
  //
  // 15 Nov 2026: `!brokerKey` was in this line, which said "an admin, but only
  // if they are not also a broker". So looking at Mark drew a broker's screen
  // - a screen Mark has never seen, because when he signs in he gets the
  // run-through. Admin supersedes broker here too.
  // WHICH SCREEN THEY ACTUALLY GET WHEN THEY SIGN IN - 4 Dec 2026.
  //
  // This asked "is the person being looked at an admin", which is NOT the
  // question their own login asks. Their own login asks auth_sees_all_deals().
  //
  // Those two disagree for half the office. Belle, Cris, Ellie, Julian, Ria and
  // Wella are all role 'staff' with sees_all_deals true - so each of them signs
  // in and gets the run-through, and anybody looking at them through View as
  // was shown a broker's page instead. A screen none of them has ever seen.
  //
  // So it reads the same column their own session reads, off their row. One
  // question, one answer, whoever is asking it.
  const theirScreen = viewingId
    ? !!(profile as any)?.sees_all_deals
    : !!seesAll
  const hasTeamAccess = !!seesAll || keys.length > 1
  // WHICH OF THE THREE TODAYS THIS IS. The same answer TodayPlan draws from,
  // asked once - see lib/which-today.ts and the note at the top of it.
  const todayView = whichToday(creditOfficerId, theirScreen)

  // EVERY DEAL, A PAGE AT A TIME, AND THE TEST DEALS LEFT WHERE THEY ARE.
  // 2 Nov 2026 - this asked once and got the newest thousand of 1165 without
  // being told. See lib/the-whole-book.ts.
  // TWO ASKS, AND THE SECOND ONE IS SMALL.
  //
  // 18 Nov 2026. This said select('*'), which on 280 deals is 3,575 kB - and
  // 3,099 kB of that is five JSON columns this page reads four facts out of.
  // Fabio: "when I press today, it takes a good 10 seconds."
  //
  // So: every column but those five, for every deal. Then the five, only for
  // the deals anybody can still act on. See lib/the-columns-a-screen-needs.ts.
  const { rows: rawLight } = await everyRow<any>((from, to) => read
    .from('deals')
    .select(`${LIGHT_SELECT}, clients(first_name, last_name)`)
    .or(REAL_DEALS_OR)
    .order('created_at', { ascending: false }).order('id')
    .range(from, to))
  const needDetail = whoNeedsTheDetail(rawLight as any[])
  // PAGED LIKE EVERYTHING ELSE. 18 Nov 2026 - the first version asked for these
  // in one go with .in(), which is a list of deals read without paging: fine at
  // 88 ids and silently short at a thousand. scripts/check-the-whole-book.sh
  // caught it before it shipped, which is what it is for.
  const { rows: detail } = needDetail.length
    ? await everyRow<any>((from, to) => read.from('deals')
        .select(HEAVY_SELECT).in('id', needDetail).order('id').range(from, to))
    : { rows: [] as any[] }
  const rawDeals = withTheDetail(rawLight as any[], detail as any[])
  // TEST DEALS ARE NOT THE BUSINESS. One rule, in lib/test-deal.ts, asked by
  // every screen that counts - so the dashboard, the workload page and the
  // settlements list can never disagree about what is in the book.
  const deals = realDealsOnly(rawDeals as any[])

  // Broker names come from the register, never from the key stored on a deal.
  // The key is lower case by design and was being printed straight onto the
  // screen, so every broker read as "fabio" or "kylie".
  // THE WEEK TAB IS THE TEAM'S, AND THERE IS ONE OF IT.
  //
  // 25 Nov 2026, second attempt. The first stored it per login, which stopped
  // the resetting and left the actual complaint untouched: Alan on This week,
  // Fabio on Nobody has said, same meeting, two different screens.
  //
  // Fabio: "That box is a box that is shared with all admin people. Kylie,
  // Mark, Catherine, Alan, Fabio... The whole point of today as admin is
  // everyone has the same fucking information."
  //
  // So it comes out of settings, which is where this portal keeps the
  // one-of-everything. Nobody has a copy, so nobody can be looking at a
  // different one - including somebody being viewed, which is what makes
  // "view as Alan" worth having at all.
  const { data: oneSetting } = await supabase
    .from('settings').select('week_tab').eq('id', 'singleton').maybeSingle()
  const weekTab = (oneSetting as any)?.week_tab || null

  const { data: brokerRows } = await read.from('brokers').select('broker_key, name, team, colour')
  // WHAT THE BUSINESS IS AIMING AT THIS WEEK. One row, beside the brands.
  const { data: settingsRow } = await supabase.from('settings')
    .select('week_target').eq('id', 'singleton').maybeSingle()
  const weekTarget = (settingsRow as any)?.week_target || null
  const brokerNames: Record<string, string> = {}
  for (const b of (brokerRows || []) as any[]) {
    const k = String(b.broker_key || '').toLowerCase()
    const n = String(b.name || '').trim()
    if (k && n) brokerNames[k] = n
  }
  // WHOSE FILE IS IT, ON THE CREDIT LIST - 3 Dec 2026.
  //
  // Katie's and Mel's rows have always said the client and the stage, and never
  // said which broker the file belongs to. Fabio: "how we can idnetify on credit
  // list whos the broker on file". So the broker's name goes on the row, in the
  // colour that broker already wears on the Deals board - brokerColourMap reads
  // the same brokers.colour the board reads, so there is one colour per broker
  // in the whole portal and not a second one invented here.
  const brokerColours = brokerColourMap((brokerRows || []) as any[])

  // HAS EACH BROKER BEEN THROUGH HIS WEEK.
  //
  // 14 Nov 2026. "That is my week" at the bottom of the broker's Monday screen
  // was a <span> that saved nothing, so this question had no answer at all and
  // a broker with nothing coming looked exactly like a broker who never opened
  // the page. The press now writes user_profiles.week_done_at - see
  // lib/went-through-the-week.ts - and this is the meeting reading it.
  //
  // Keyed by broker key, lower case, the same way brokerNames is. A key that
  // is missing here means he has not pressed it, which is the answer.
  const { data: brokerLogins } = await read.from('user_profiles')
    .select('broker_key, week_done_at').not('broker_key', 'is', null)
  const weekDone: Record<string, { week_done_at?: string | null }> = {}
  for (const u of (brokerLogins || []) as any[]) {
    const k = String(u.broker_key || '').toLowerCase()
    if (!k) continue
    // Somebody with two logins counts as having been through it if either of
    // them did, and the later press is the one worth showing.
    const had = weekDone[k]?.week_done_at || ''
    const now = String(u.week_done_at || '')
    if (!had || now > had) weekDone[k] = { week_done_at: u.week_done_at || null }
  }

  const allowToggle = !!brokerKey && hasTeamAccess
  const defaultView: 'team' | 'mine' = creditOfficerId ? 'mine' : 'team'

  // TODAY, ABOVE EVERYTHING ELSE ON THIS PAGE.
  //
  // 22 Oct 2026. The morning email the credit team send, in the portal - see
  // components/TodayPlan.tsx. The date comes from the server so three people
  // in three places cannot disagree about which day it is.
  // THE SYDNEY DAY. toISOString() is the UTC day, and this server runs in UTC
  // - so for the first eleven hours of every Australian working day a plan
  // would have been filed against yesterday's date. Same fault as
  // lib/rate-notice.ts on 9 Oct. See todayYmd() in lib/periods.ts.
  const today = todayYmd()
  // Today and the next two working days. Weekends are not days - on a Thursday
  // the third column is Monday. See threeDays() in lib/the-credit-day.ts.
  const days = threeDays(today)
  const fourteenDaysBack = new Date(Date.parse(today + 'T00:00:00Z') - 14 * 86400000)
    .toISOString().slice(0, 10)
  const [{ data: officerRows }, { data: planRows }] = await Promise.all([
    // AWAY IS NOT GONE.
    //
    // 18 Nov 2026. Dinisha is on maternity leave, so she is inactive - which is
    // right, because inactive is what stops the round robin allocating files to
    // her. But it also took her off this board, and Fabio wants her queue
    // stacked and waiting: "Dinisha needs her today page even if its blank for
    // now built and ready to go."
    //
    // Ria is inactive and NOT on leave - she has left credit, and she stays off.
    // See docs/the-settlement-team.sql for the same mistake made the other way
    // round, where a permission was read as a job.
    read.from('credit_officers').select('id, name, active, on_leave')
      .or('active.eq.true,on_leave.eq.true').order('name'),
    // THREE DAYS, AND THE FORTNIGHT BEHIND THEM.
    //
    // 3 Dec 2026. The screen now shows today and the next two working days, and
    // a deal says how many earlier days carried it without being ticked off -
    // which is read off these same rows rather than stored. Fourteen days is
    // enough for that number and small enough to be one query.
    read.from('daily_plans')
      .select('officer_id, broker_key, plan_date, deal_ids, confirmed_at, notes, on_it_now, '
        + 'yesterday_ok_at, informed_at, yesterday_added, yesterday_removed, order_from, seen_at, '
        + 'tracking, tracked_at')
      .gte('plan_date', fourteenDaysBack).lte('plan_date', days[2]),
  ])
  const officers = (officerRows || []).map((o: any) => ({
    id: o.id, name: o.name, onLeave: !o.active && !!o.on_leave,
  }))
  // Today's row per officer, which is what everything that existed before this
  // still reads.
  const forToday = (planRows || []).filter((p: any) => p.plan_date === today)
  const byOfficer = new Map(forToday.map((p: any) => [p.officer_id, p]))
  // AND THE THREE DAYS, plus the fortnight behind them.
  const plansByDay: Record<string, Record<string, any>> = {}
  const planHistory: Record<string, any[]> = {}
  const yesterdayPlans = new Map<string, any>()
  for (const p of (planRows || []) as any[]) {
    if (!p.officer_id) continue
    const who = String(p.officer_id)
    if (days.includes(p.plan_date)) {
      plansByDay[who] = plansByDay[who] || {}
      plansByDay[who][p.plan_date] = p
    }
    if (p.plan_date < today) {
      ;(planHistory[who] = planHistory[who] || []).push(p)
      const at = yesterdayPlans.get(who)
      if (!at || String(at.plan_date) < String(p.plan_date)) yesterdayPlans.set(who, p)
    }
  }
  // One row per assessor whether they have a plan or not - the board is about
  // who HAS NOT, so somebody with no row has to appear on it.
  // AND THE BROKERS' OWN PLANS, which live in the same table keyed by broker
  // rather than by officer - see docs/brokers-plan-their-day.sql. Added 23 Oct
  // 2026, when Fabio opened his own Today page and found it empty.
  // TODAY'S ONLY. The query reads a fortnight now, for the credit bands; a
  // broker's Monday is still one day, and handing this the whole fortnight
  // would have put every past plan on his screen at once.
  const brokerPlans = forToday
    .filter((p: any) => p.broker_key)
    .map((p: any) => ({
      brokerKey: String(p.broker_key),
      confirmedAt: p.confirmed_at || null,
      dealIds: (p.deal_ids || []) as string[],
      notes: (p.notes || {}) as Record<string, string>,
      onItNow: p.on_it_now || null,
      yesterdayOkAt: p.yesterday_ok_at || null,
      informedAt: p.informed_at || null,
      yesterdayAdded: (p.yesterday_added || []) as any[],
      yesterdayRemoved: (p.yesterday_removed || []) as string[],
    }))

  const plans = officers.map(o => ({
    officerId: o.id,
    officerName: o.name,
    confirmedAt: byOfficer.get(o.id)?.confirmed_at || null,
    deals: (byOfficer.get(o.id)?.deal_ids || []).map((id: string) => ({
      id, name: '', stage: '', since: null,
    })),
    notes: (byOfficer.get(o.id)?.notes || {}) as Record<string, string>,
    onItNow: byOfficer.get(o.id)?.on_it_now || null,
    // WHAT SHE TICKED OFF ON HER LAST WORKING DAY.
    //
    // 3 Dec 2026. She ticks files off as she goes, and the next morning the
    // portal asked her the same question again. Fabio: "whats the rationale of
    // ticking something completed today and not prepopulating tomorrow??"
    // There wasn't one.
    //
    // The tick is on the DEAL, not on a stage - "finished with Erin Boyling" -
    // so what comes across is a deal id and nothing more. Which stage, if any,
    // the portal saw finish is a separate fact, and keeping them separate is
    // what makes the disagreement visible instead of invisible.
    yesterdayTicked: Object.entries(
      (yesterdayPlans.get(String(o.id))?.tracking || {}) as Record<string, string>)
      .filter(([, mark]) => mark === 'done')
      .map(([id]) => String(id)),
    yesterdayOkAt: byOfficer.get(o.id)?.yesterday_ok_at || null,
    informedAt: byOfficer.get(o.id)?.informed_at || null,
    yesterdayAdded: (byOfficer.get(o.id)?.yesterday_added || []) as any[],
    yesterdayRemoved: (byOfficer.get(o.id)?.yesterday_removed || []) as string[],
  }))

  // WHAT THE ADMIN PAGE NEEDS BESIDE THE MEETING.
  //
  // The credit team's morning, and what settles this week. Both are counted
  // from rows this page already has, so neither can disagree with the credit
  // assessor's own screen or with Settlements.
  const todayWords = new Date(today + 'T00:00:00').toLocaleDateString('en-AU', { timeZone: OFFICE,
    weekday: 'long', day: 'numeric', month: 'long',
  })

  // SAME QUESTION THE LIST ASKS. 3 Dec 2026 - this counted to settlement while
  // the rule is now formal, and a count that disagrees with the list beside it
  // is how "62 files open" stops being believed. See lib/credits-open-files.ts.
  const openFor = (officerId: string) => (deals || []).filter((d: any) =>
    d.assigned_credit_officer === officerId && stillCredits(d)).length

  // THE ONE SLOT THIS PERSON HAS USED TODAY, wherever it is.
  //
  // 3 Dec 2026. The flags on the credit band can now be pressed, and the rule
  // underneath them is one a day. A second press MOVES the slot rather than
  // giving somebody two, and the screen has to be able to say which file it is
  // coming off before it does - so the answer is worked out here, once, from
  // rows this page already holds.
  const myAsk = (() => {
    const me = bk(brokerKey)
    if (!me) return null
    const d = (deals || []).find((x: any) => askOn(x, today)?.by === me)
    if (!d) return null
    return { id: String(d.id), name: String(d.deal_name || ''), why: askOn(d, today)?.why || '' }
  })()

  // YOUR OWN FILES, ON YOUR OWN TODAY.
  //
  // 3 Dec 2026. Fabio, Kylie and Mark are brokers AND admins, and the portal
  // gives an admin the admin screen - so the card a broker gets, listing what
  // credit is carrying for them, has never been on the screen the three of them
  // actually open. Fabio: "I am admin but I am ALSO A BROKER."
  //
  // It is not the broker card moved. That one carries "Ask for this next",
  // which is the button nobody here can find. This is four rows and a flag, in
  // the column beside the credit team, so the page gets no longer.
  const myFiles = (() => {
    const me = bk(brokerKey)
    if (!me) return []
    const officerName = new Map(officers.map(o => [String(o.id), o.name as string]))
    return (deals || [])
      .filter((d: any) => bk(d.assigned_broker) === me)
      // AND IT ASKS THE SAME QUESTION. Once a file is past formal it is not
      // credit's any more, so "your files with credit" must not still be
      // listing it as though somebody there is working on it.
      .filter((d: any) => d.assigned_credit_officer && stillCredits(d))
      .map((d: any) => {
        const oid = String(d.assigned_credit_officer)
        const a = askOn(d, today)
        return {
          id: String(d.id),
          name: String(d.deal_name || ''),
          officer: officerName.get(oid) || '',
          // ON HER DAY, not "she has a plan". A file on nobody's list this
          // morning is the one worth knowing about.
          onToday: ((byOfficer.get(oid)?.deal_ids || []) as any[]).map(String).includes(String(d.id)),
          flag: a ? { by: brokerNames[a.by] || a.by, why: a.why } : null,
        }
      })
      .sort((x: any, y: any) => Number(Boolean(y.flag)) - Number(Boolean(x.flag)))
  })()

  const creditToday = officers.map(o => {
    const row: any = byOfficer.get(o.id)
    return {
      name: o.name,
      onLeave: (o as any).onLeave || false,
      informedAt: row?.informed_at || null,
      yesterdayCount: Array.isArray(row?.yesterday_added)
        ? (row.yesterday_added as any[]).length : 0,
      todayCount: Array.isArray(row?.deal_ids) ? (row.deal_ids as any[]).length : 0,
      open: openFor(o.id),
      // HER LAST DAY BEFORE THIS ONE - what "closed off yesterday" and "3 left
      // open yesterday" are read from. Not literally yesterday: a Monday looks
      // back at Friday, which is the day she actually last worked.
      yesterdayPlan: yesterdayPlans.get(String(o.id)) || null,
      // THE RED FLAGS, DRAWN ON HER ROWS. One slot per broker per day, with a
      // reason - lib/a-slot-each.ts, which has existed since 27 Oct and has
      // never been shown anywhere she looks.
      flags: Object.fromEntries(deals
        .filter((d: any) => d.assigned_credit_officer === o.id)
        .map((d: any) => [String(d.id), askOn(d, today)])
        .filter(([, a]: any) => a)
        .map(([id, a]: any) => [id, { by: brokerNames[a.by] || a.by, why: a.why }])),
      // MANAGEMENT SETS THE ORDER. 12 Nov 2026 - "the brokers and admin always
      // dictate for Katie and Mel what they want to be done first." Her id and
      // her row so an order can be written; her open files because an order is
      // her own list reordered, not a day invented for her.
      id: o.id,
      plan: row || null,
      openDeals: (deals || [])
        .filter((d: any) => d.assigned_credit_officer === o.id)
        .filter((d: any) => stillCredits(d))
        .map((d: any) => ({
          id: String(d.id),
          deal_name: d.deal_name,
          where: whereItIs(d),
          // The key, not the name. The component turns it into a name and a
          // colour, so a broker renamed in Settings is renamed everywhere at once.
          broker: bk(d.assigned_broker) || '',
        })),
    }
  })

  // NO "ONE ASSESSOR CARRYING FAR MORE THAN THE REST" ANY MORE.
  //
  // 18 Nov 2026. Fabio: "remove this for now, it wont work until we work on
  // next project with getting the system to really understand where files are
  // sitting, as a lot of the time its not their fault."
  //
  // The arithmetic was right and the conclusion was not: open files counts a
  // file waiting on a lender the same as one waiting on her. Credit team
  // workload still shows the numbers on a screen somebody reads in context -
  // and lib/allocate-officer.ts still uses the same threshold to decide who is
  // too loaded to take another file, which is a decision, not a verdict.

  // A PUSH THAT NEVER ARRIVED.
  //
  // 13 Nov 2026, Jayver Varghese. Somebody pressed the push to SalesTrekker
  // button, no email went, and nothing was written down - so the deal sat
  // there looking exactly like a deal nobody had touched. Credit were waiting,
  // the broker believed it was handed over, and the client was waiting on
  // both. It took until midnight and the Supabase request logs to find out.
  //
  // Fabio, 14 Nov: "run through on his own after 1 hours", and it belongs on
  // the admin Today, for every admin - not just his own login.
  //
  // A DEAL NOBODY HAS PUSHED IS NEVER HERE. That is a deal that is not ready,
  // which is not the same thing as a deal that is stuck.
  // A PUSH SHE MADE THAT NEVER ARRIVED, ON HER OWN SCREEN.
  //
  // 15 Nov 2026. The one-hour chase goes to the run-through, which is
  // management's screen. Katie pressed the button on 13 Nov, believed the deal
  // had gone, and was the only person the portal never told - while being the
  // one person who could have fixed it in thirty seconds.
  //
  // whoseId, not user.id, so looking at her Today through View as shows HER
  // stuck pushes rather than the viewer's. See lib/view-as.ts.
  const myStuckPushes = mineNotArrived(deals || [], whoseId, new Date())

  const stuckPushes = (deals || [])
    .filter((d: any) => needsChasing(d?.push_log, new Date()))
    .map((d: any) => ({
      id: String(d.id),
      name: `${d.clients?.last_name || d.deal_name || ''}${d.clients?.first_name ? ', ' + d.clients.first_name[0] : ''}`,
      line: chaseLine(d.push_log),
      at: String(latestPush(d.push_log)?.at || ''),
    }))

  // THE PORTAL CHECKS ITS OWN LOCKS - 18 Nov 2026.
  //
  // Admins only, and the function itself refuses anybody else rather than
  // trusting this line - see docs/every-table-is-locked.sql. A table with no
  // row level security is readable by anyone holding the public key, and the
  // one that prompted this held every client's name, email and phone.
  //
  // A FAILED CHECK IS NOT A FAILED PAGE. The function arrives with a migration
  // and this deploy can land first, so a missing function reads as "nothing to
  // report" rather than taking the dashboard down with it.
  let openTables: string[] = []
  try {
    const { data } = await supabase.rpc('tables_without_rls')
    openTables = ((data as any[]) || []).map(r => String(r?.table_name || '')).filter(Boolean)
  } catch { /* the band simply does not draw */ }

  return (
    <>
    <div className="px-6 pt-6">
      <TablesWithoutRls tables={openTables} />
      {/* ON EVERY TODAY PAGE, NOT INSIDE ONE PANEL.
        *
        * 12 Nov 2026. It lived inside DashboardClient, which stopped rendering
        * for admin when Today was rebuilt - so the one person who acts on an
        * overdue rate review would have been the one person who stopped seeing
        * it. It is only ever on screen when a notice has outstayed its review
        * date, so it is not furniture anywhere. */}
      {/* ONLY ON ONE ACCOUNT, AND LOUD WHEN IT IS IN USE.
        *  12 Nov 2026 - "the view as I dont want everyone to have it just me."
        *  See lib/view-as.ts. */}
      {viewing && (
        <ViewingAsStrip
          who={viewing}
          picker={canLook ? <ViewAsPicker people={canPick} meName={viewing.name} /> : null}
        />
      )}
      {canLook && !viewing && (
        <div className="mb-3 flex justify-end">
          <ViewAsPicker people={canPick} meName="Myself" />
        </div>
      )}
      <RateNoticeNag />
      {/* ADMIN'S TODAY IS THREE THINGS AND NOTHING ELSE.
        *
        * 12 Nov 2026. Fabio, looking at his own page after the first attempt:
        * "all this stuff, live deals, all the fucking stuff that I told you to
        * get out... Why there's so many fucking good mornings?"
        *
        * He had already said it and I left them on. What he asked for is the
        * meeting, the week's target and the team - components/RunThrough.tsx.
        *
        * SO FOR WHOEVER SEES ALL DEALS, THESE DO NOT RENDER AT ALL:
        *   This week          what lodged and settled - that is Lodged and settled
        *   Due to lodge       replaced by the run-through, which IS this as a meeting
        *   DashboardClient    the second greeting, Deals by broker, Needs your
        *                      action, the five stage tiles and Recent deals
        *
        * A broker's page keeps them until the broker view is designed; a credit
        * assessor never had them. */}
      {/* THIS WEEK AND DUE TO LODGE ARE NOT ON ANYBODY'S TODAY. 15 Nov 2026.
        *
        * They used to be drawn for whoever was not credit and not admin -
        * brokers and office staff. On 15 Nov I rewrote that condition as
        * "credit", which is its exact opposite: brokers correctly lost them
        * and Katie wrongly gained two business-wide lists she had never seen.
        * Shipped in 61f012b, and Fabio found it the same morning looking at
        * her screen.
        *
        * Neither belongs here for anyone. A broker's Today is his own book; a
        * credit assessor's Today is her own day. What lodged across the firm
        * is the Monday run-through, and the lodgement queue has its own page
        * at /lodgements, where it is somebody's job rather than scenery. */}
      {/* THE MONDAY MEETING, AND IT IS THE WHOLE ADMIN PAGE.
        *
        * 12 Nov 2026. Fabio, on what Today is for from an admin seat: "we go
        * one by one on the deals sitting there... Right now is an Excel
        * spreadsheet. I want that gone." And, on the first attempt, which left
        * every old panel in place above it: "look at the difference come on".
        *
        * So for whoever sees all deals this is the page - the greeting, the
        * week's bar, the run-through, the other group, and the credit team
        * beside it. TodayPlan does not render at all: its own day card is a
        * credit assessor's and a broker's, and every admin panel it used to
        * carry has been taken off. */}
      {theirScreen ? (
        <>
        <RunThrough
          deals={deals || []}
          brokerNames={brokerNames}
          brokerRows={(brokerRows || []) as any[]}
          target={weekTarget}
          canSetTarget
          meName={profile?.full_name || ''}
          todayWords={todayWords}
          team={creditToday}
          stuckPushes={stuckPushes}
          weekDone={weekDone}
          openOn={weekTab}
          myFiles={myFiles}
          myKey={brokerKey ? bk(brokerKey) : ''}
          myAsk={myAsk}
        />
        {/* THE CREDIT QUEUE, UNDER THE RUN-THROUGH.
          * 18 Nov 2026. Fabio: "the whole point of today for admin which is me
          * Kylie Mark Alan and Catherine was so we can see credits queue and
          * reallocate." Lodging is the week's number and comes first; credit is
          * what you act on once you have read it. See components/CreditBand.tsx.
          *
          * ME, NOT THE PERSON BEING VIEWED. An order written while looking at
          * Catherine's Today is signed by whoever actually wrote it. */}
        <CreditBand
          team={creditToday}
          me={{ id: user.id, name: profile?.full_name || '' }}
          days={days}
          plansByDay={plansByDay}
          history={planHistory}
          myKey={brokerKey ? bk(brokerKey) : ''}
          myAsk={myAsk}
          brokerNames={brokerNames}
          brokerColours={brokerColours}
        />
        {/* THE SECOND CHAPTER. 17 Nov 2026, Fabio: "the black bar for
          * settlements and all the boxes for settlements under it."
          *
          * Lodging is a weekly question and settlements is a monthly one.
          * Different clocks, different people, different targets - so they get
          * a bar each rather than one longer page that mixes them.
          * See components/SettlementsBand.tsx. */}
        <SettlementsBand deals={deals || []} brokerRows={(brokerRows || []) as any[]} />
        </>
      ) : (
      <TodayPlan
        deals={deals || []}
        officers={officers}
        plans={plans}
        brokerPlans={brokerPlans}
        meOfficerId={creditOfficerId}
        meName={profile?.full_name || ''}
        today={today}
        seesAll={theirScreen}
        myStuckPushes={myStuckPushes}
        readOnly={!!viewingId}
        brokerKey={brokerKey}
        brokerNames={brokerNames}
      />
      )}
    </div>
    {/* THE BUSINESS DASHBOARD IS NOT ON TODAY AT ALL. 15 Nov 2026.
      *
      * A second greeting, Deals by broker across the whole firm, Needs your
      * action, six counting tiles and Recent deals - bolted under whoever's
      * day happened to be above it.
      *
      * Admin lost it on 12 Nov, brokers on 15 Nov, and credit the same day
      * once Fabio saw Katie's screen: "Nothing else in today. Just what you're
      * showing me."
      *
      * TODAY IS ONE PERSON'S DAY. Credit's is the three numbered steps and the
      * box that sends them. A broker's is the Monday ask, where his deals are,
      * and a New deal card. Admin's is the run-through. None of them is a
      * place to park counts of the whole business. */}
    </>
  )
}
