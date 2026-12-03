'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { useSayTheWeek } from '@/lib/use-say-the-week'
import { ANSWERS, answerOf, type AnswerKey } from '@/lib/lodging-when'
import {
  CARRIED_WORDS, SEATS, SEAT_LABEL, SHOW_AT_ONCE, STAGE_TONE, carriedOver, inTeam, isSlipping,
  matches, notInTeam, readTarget, runThrough, seatCounts, theirOwnBook, unansweredDays,
  weekSoFar, whereItIs, worthOf, type BrokerRun, type Seat,
} from '@/lib/the-run-through'
import { monthOf, monthName, monthLodged, lodgedTarget,
         money as compactMoney } from '@/lib/the-month-so-far'
import { todayYmd } from '@/lib/periods'
import { shareOf } from '@/lib/who-gets-paid-on-this'
import { NO_TEAM_NAME } from '@/lib/which-team'
import { dayMonthTime, OFFICE } from '@/lib/same-date-everywhere'
import { seenState } from '@/lib/the-order-from-above'
import { initialsOf } from '@/lib/deal-labels'
import FlagItUrgent from '@/components/FlagItUrgent'

// THE MONDAY MEETING, ON A SCREEN.
//
// 12 Nov 2026. Fabio: "We have a meeting every Monday, and then we check in on
// Wednesday and we check in on Friday... Right now is an Excel spreadsheet. I
// want that gone."
//
// You go down it broker by broker and each one answers: this week, next week,
// or waiting on the client. It writes the same three answers the Due to lodge
// panel has always written - see lib/lodging-when.ts - so the meeting and the
// deal card can never disagree about what was said.
//
// IT OPENS ON "NOBODY HAS SAID", because those are the ones the meeting exists
// to decide. Everything else is there to look at, not to work through.

const money = (n: number) => n > 0 ? `$${n.toLocaleString('en-AU')}` : ''

const CAP = 'text-[10.5px] font-bold tracking-[0.08em] uppercase text-muted'

// THE MARK IS ONLY EVER HERE, on the people running the meeting's screen.
// Nothing on a broker's own page goes red - see lib/the-brokers-monday.ts.

export default function RunThrough({
  deals, brokerNames, brokerRows, secondTeam = 'Simplify Finance Brokers',
  target: savedTarget, canSetTarget = false, firstTeam = 'Simplify Finance',
  team = [], stuckPushes = [],
  meName = '',
  todayWords = '', now,
  openOn = null,
  myFiles = [], myKey = '', myAsk = null,
}: {
  deals: any[]
  brokerNames: Record<string, string>
  /** The register, for each broker's group. See lib/which-team.ts. */
  brokerRows: Array<{ broker_key?: any; name?: any; team?: any; last_in_list?: any }>
  /** The group whose deals fill the main box. */
  firstTeam?: string
  /** The group that gets its own section at the bottom. */
  secondTeam?: string
  /** What the business is aiming at this week. Editable on the bar. */
  target?: { floor?: any; ceiling?: any } | null
  canSetTarget?: boolean
  /** The credit assessors and whether they have told management their day. */
  team?: Array<{ name: string; informedAt?: any; yesterdayCount?: number; todayCount?: number
                 open?: number
                 /** Her credit_officers id, so an order can be written to her row. */
                 id?: string
                 /** Her daily_plans row for today, order and all. */
                 plan?: any
                 /** Her open files, which is what an order is chosen from. */
                 openDeals?: Array<{ id: string; deal_name?: string; where?: string }> }>
  /** THE VIEWER'S OWN FILES THAT CREDIT IS CARRYING. 3 Dec 2026.
    * Empty for somebody who carries no files of their own, which is most of
    * this screen's audience. See the card below the credit team. */
  myFiles?: Array<{ id: string; name: string; officer: string; onToday: boolean
                    flag: { by: string; why: string } | null }>
  /** The viewer's broker key, so the flags on those rows can be pressed. */
  myKey?: string
  /** Which deal the viewer's one slot is on today. */
  myAsk?: { id: string; name: string; why: string } | null
  /** Named only when one assessor is carrying far more than the rest. */
  /** Deals pushed to SalesTrekker over an hour ago that never arrived. */
  stuckPushes?: Array<{ id: string; name: string; line: string; at: string }>
  meName?: string
  todayWords?: string
  /**
   * WHETHER EACH BROKER HAS BEEN THROUGH HIS WEEK, keyed by broker key.
   *
   * It is the broker's own user_profiles row, which is where the press is
   * written - see lib/went-through-the-week.ts. A missing key simply means
   * he has not pressed it, which is the whole thing the mark exists to say.
   */
  /** Kept so the dashboard can keep passing it. Nothing draws it since the
    * badge that nagged about it came off - 3 Dec 2026. */
  weekDone?: Record<string, { week_done_at?: string | null }>
  /**
   * WHICH TAB TO OPEN ON - this person's last one, off their login.
   *
   * 25 Nov 2026. This used to be hard-coded to 'nobody' and reset on every
   * load, for everybody. Two admins looking at the same shared list from
   * different tabs is how "my screen and Alan's screen are different" happens
   * on data that is identical. See the note in app/(app)/dashboard/page.tsx.
   *
   * Null is a real answer and means "never chosen one" - first tab, as before.
   * An unrecognised value is treated the same way rather than trusted, because
   * it arrives from a database column that nothing else validates.
   */
  /**
   * WHICH TAB THE WHOLE ADMIN TEAM IS ON. One value, out of settings, shared
   * by everybody - see the note in app/(app)/dashboard/page.tsx. Null means
   * nobody has moved it yet and the first tab stands.
   */
  openOn?: string | null
  now?: Date
}) {
  const router = useRouter()
  const when = now || new Date()
  const supabase = createSupabaseBrowser()
  // THEIR LAST TAB, OR THE FIRST ONE. Checked against SEATS rather than cast -
  // this comes out of a database column, and a tab name that is not a tab would
  // draw an empty meeting with every count still showing at the top, which is
  // the worst of both.
  const [seat, setSeat] = useState<Seat>(
    () => (SEATS.includes(openOn as Seat) ? (openOn as Seat) : 'nobody'))

  // ONE TAB, FOR EVERYONE, AND FIRE AND FORGET.
  //
  // Through set_the_week_tab rather than at the table: there is no UPDATE
  // policy on settings for ordinary staff, so a direct write would be refused
  // by matching zero rows - silently - and the tab would move on this screen
  // and nowhere else. The function writes one column and checks the value is
  // one of the five tabs; settings also holds the rate notice and the brands,
  // and a function that could write those would let any login change what every
  // client email says.
  //
  // IT MOVES FOR EVERYBODY, INCLUDING WHILE LOOKING AT SOMEBODY. That is the
  // point rather than a side effect - there is one meeting and one place the
  // team is standing in it.
  //
  // Fire and forget: a refused write leaves the tab where it is for this
  // session. Nothing here may interrupt a Monday meeting because a preference
  // did not save.
  const chooseSeat = (s: Seat) => {
    setSeat(s)
    supabase.rpc('set_the_week_tab', { p_tab: s }).then(() => {})
  }

  // ONE SEARCH FOR THE WHOLE LIST - 3 Dec 2026.
  //
  // It was one field per broker, which is five search boxes on a screen that
  // has five people on it, and the heading stopped reading as a person. Then it
  // was a magnifier per broker, which is five buttons doing one job.
  //
  // It is one field at the top of the card now, the same field as the broker's
  // own Today, and it searches across every broker on the list - which is what
  // somebody in a meeting actually wants: the name, not whose name it is under.
  const [look, setLook] = useState<Record<string, string>>({})
  const [showAll, setShowAll] = useState<Record<string, boolean>>({})
  const { say, busy, problem, setProblem, withAnswers } = useSayTheWeek(when)

  const all = useMemo(() => withAnswers(deals || []), [deals, withAnswers])

  const teamOf = useMemo(() => {
    const by = new Map<string, string>()
    for (const b of brokerRows || []) {
      const k = String(b?.broker_key || '').toLowerCase()
      if (k) by.set(k, String(b?.team || '').trim() || NO_TEAM_NAME)
    }
    return (key: string) => by.get(String(key || '').toLowerCase()) || NO_TEAM_NAME
  }, [brokerRows])

  const names = (key: string) =>
    brokerNames[String(key || '').toLowerCase()] || String(key || '')

  // THE NAMES THAT APPEAR WHETHER THEY HAVE ANYTHING OR NOT - the brokers who
  // run the business between them. Kylie is on this list with nothing under
  // her today, on purpose.
  // Fabio, 13 Nov 2026: "Kylie always last one within that box."
  const lastBrokers = useMemo(() => (brokerRows || [])
    .filter(b => String(b?.last_in_list ?? '') === 'true'
      || String(b?.name || '').toLowerCase().startsWith('kylie'))
    .map(b => String(b?.broker_key || '').toLowerCase())
    .filter(Boolean), [brokerRows])

  // EVERY BROKER IN THE REGISTER, ON EVERY TAB.
  //
  // 18 Nov 2026. This left out the second team, so Justin and Keanen appeared
  // only when they happened to have something on the seat being looked at - and
  // with nothing there, they had no row, and no search box to look anything up
  // in. The same "ask the question anyway" that put Kylie on the list with
  // nothing under her applies to them.
  const ourBrokers = useMemo(() => (brokerRows || [])
    .map(b => String(b?.broker_key || '').toLowerCase())
    .filter(Boolean), [brokerRows])

  const [target, setTarget] = useState(() => readTarget(savedTarget))
  const [editing, setEditing] = useState(false)

  const counts = useMemo(() => seatCounts(all, when), [all])

  // WHOSE LOAD THE WEEK'S TARGET COUNTS, off the deal's own split.
  //
  // 13 Nov 2026. Fabio: "the 50/50 is ours, remember, sits on our load." So a
  // deal Justin writes on a 50/50 arrangement counts towards the ten to twelve
  // Mark, Fabio and Kylie are measured on; one he takes 80 of does not. It is
  // read off the deal's own copy of the terms, so it stays right when a split
  // is renegotiated later - see lib/who-gets-paid-on-this.ts.
  //
  // THIS DECIDES THE COUNT, NOT THE BOX. Which section a broker's name appears
  // in is their group and nothing else.
  const shareFor = (d: any) => {
    const who = names(String(d?.assigned_broker || ''))
    return shareOf({ lines: d?.commission_split_lines }, who)?.upfront ?? null
  }
  const ourLoad = useMemo(
    () => all.filter(d => !theirOwnBook(shareFor(d))), [all, brokerNames])
  const week = useMemo(() => weekSoFar(ourLoad, when, target), [ourLoad, target])

  // WHICH BOX A BROKER'S DEALS SIT IN IS THE BROKER'S GROUP. FULL STOP.
  //
  // 13 Nov 2026. Fabio: "Justin and Keanen NEED TO BE ON THEIR OWN BOX under
  // label Simplify Brokers, NOT with me and Mark - the data comes FROM THEM."
  //
  // I had used the 80/20-versus-50/50 split to decide the box. That rule says
  // whose LOAD a deal counts against for the week's target; it was never about
  // which section a broker's name appears in. A broker is in one box, the one
  // their record says - see lib/which-team.ts.
  const everyone = useMemo(
    () => runThrough(all, seat, names, teamOf, when, ourBrokers, lastBrokers),
    [all, seat, teamOf, ourBrokers, lastBrokers])
  const mine = useMemo(() => notInTeam(everyone, secondTeam), [everyone, secondTeam])
  const theirs = useMemo(() => inTeam(everyone, secondTeam), [everyone, secondTeam])

  // THE MONTH'S DOLLARS, BESIDE THE WEEK'S DEALS. See lib/the-month-so-far.ts.
  const thisMonth = useMemo(() => monthOf(todayYmd()), [])
  const monthLodgedNow = useMemo(() => monthLodged(deals, thisMonth), [deals, thisMonth])
  const [monthTarget, setMonthTarget] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    // The row Settings already keeps under Targets. Nothing is written here.
    supabase.from('pipeline_targets').select('metric, month, broker_key, amount')
      .then(({ data }: any) => { if (alive) setMonthTarget(lodgedTarget(data || [], thisMonth)) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thisMonth])

  const [savingTarget, setSavingTarget] = useState(false)

  // ONE ROW, ONE NUMBER PAIR. The target is the business's, not one person's,
  // so it lives in settings beside the brands rather than on a profile.
  async function saveTarget() {
    const next = readTarget(target)
    setSavingTarget(true)
    const { error } = await supabase.from('settings')
      .upsert({ id: 'singleton', week_target: next }).select('id')
    setSavingTarget(false)
    if (error) { setProblem('The target was not saved: ' + error.message); return }
    setTarget(next)
    setEditing(false)
  }

  const row = (d: any) => {
    const answer = answerOf(d, when)
    const slipping = isSlipping(d, when)
    // Promised at an earlier meeting, so worth asking about twice.
    const carried = carriedOver(d, when)
    const where = whereItIs(d)
    const days = unansweredDays(d, when)
    const amount = Number(d?.loan_amount ?? d?.amount) || 0
    return (
      <div key={d.id}
        className="flex items-center gap-2.5 py-2 border-b border-line-soft last:border-b-0
          flex-wrap">
        <Link href={`/deals/${d.id}`}
          className="flex-1 min-w-[180px] text-[13.5px] font-semibold hover:underline truncate">
          {d.deal_name}
        </Link>

        {/* WHY THIS ONE IS THE PROBLEM, not a red dot that says nothing. */}
        {carried ? (
          <span className={`text-[10.5px] rounded-full px-2 py-[1px] whitespace-nowrap border ${
            carried === 'slipped'
              ? 'text-chase bg-chase-bg border-chase-edge'
              : 'text-brand-ink bg-info-bg border-info-edge'}`}>
            {CARRIED_WORDS[carried]}
          </span>
        ) : slipping ? (
          <span className="text-[10.5px] text-chase bg-chase-bg border border-chase-edge
            rounded-full px-2 py-[1px] whitespace-nowrap">
            {days} days, nobody has said
          </span>
        ) : null}

        {/* WHERE IT IS: one blue, three depths, darker is closer to lodging.
          * See STAGE_TONE in lib/the-run-through.ts for why it is not a status
          * colour. */}
        {where && (
          <span className={`text-[10.5px] font-bold rounded-full px-2.5 py-[2px] border
            whitespace-nowrap ${STAGE_TONE[where] || 'border-line text-muted'}`}>
            {where.charAt(0).toUpperCase() + where.slice(1)}
          </span>
        )}

        {d.lender && (
          <span className="text-[11px] text-faint whitespace-nowrap">{d.lender}</span>
        )}


        {/* A BLANK AMOUNT IS A GAP, NOT A ZERO.
          * 13 Nov 2026, Fabio: "why Makeham is there if there's not even a
          * loan amount?" Because the list is chosen by stage, not by amount -
          * and a deal at compliance with no amount recorded is somebody's
          * oversight, which is worth saying out loud rather than leaving as an
          * empty column. */}
        <span className={`text-[13px] whitespace-nowrap ${amount > 0
          ? 'font-bold tabular-nums' : 'text-[11px] text-faint italic'}`}>
          {amount > 0 ? money(amount) : 'no amount yet'}
        </span>

        {seat !== 'lodged' && (
          <span className="flex gap-1 flex-none">
            {ANSWERS.map(a => (
              <button key={a.key} onClick={() => void say(d.id, a.key as AnswerKey)}
                disabled={busy === d.id}
                className={`text-[11.5px] font-semibold rounded-lg px-2.5 py-[3px] border
                  disabled:opacity-40 ${
                  answer === a.key
                    ? a.key === 'this' ? 'bg-done border-done text-page'
                      : a.key === 'next' ? 'bg-brand-ink border-brand-ink text-page'
                      : 'bg-waiting-bg border-waiting-edge text-waiting'
                    : 'border-line bg-card text-muted hover:bg-page'}`}>
                {a.label}
              </button>
            ))}
          </span>
        )}
      </div>
    )
  }

  // TEN DEEP, AND IT SCROLLS.
  //
  // 13 Nov 2026. Fabio: "roll the list up and down for Mark and Fabio". The
  // first version put the rest behind a "17 more" button, which is a click
  // between a meeting and the deal it is looking for.
  // ONE FIELD ABOVE THE LIST, searching across every broker on it. In a
  // meeting somebody says a client's name, not whose client it is.
  const searchBox = (scope: string) => (
    <div className="relative mb-2">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}
           strokeLinecap="round"
           className="pointer-events-none absolute left-[11px] top-[11px] h-[13px] w-[13px] text-faint">
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" />
      </svg>
      <input value={look[scope] || ''}
        onChange={e => setLook(x => ({ ...x, [scope]: e.target.value }))}
        onKeyDown={e => { if (e.key === 'Escape') setLook(x => ({ ...x, [scope]: '' })) }}
        placeholder="Find a client…"
        className="w-full rounded-[9px] border border-field bg-page py-2 pl-8 pr-3
                   text-[13px] text-ink placeholder:text-faint" />
    </div>
  )

  const section = (list: BrokerRun[], canSearch: boolean, scope = 'mine') => {
  const q = canSearch ? (look[scope] || '') : ''
  const searching = q.trim().length >= 2
  const rows = list.map(r => {
    const found = searching ? r.all.filter(d => matches(d, q)) : null
    const deals = found ?? r.deals
    // MID-SEARCH, A BROKER WITH NO MATCH IS NOT DRAWN AT ALL. Five headings
    // each saying "nothing matches" is not an answer, it is five answers.
    if (found && found.length === 0) return null
    // A BROKER WITH NOTHING ON THIS LIST IS ONE LINE, NOT A BLOCK.
    //
    // Kylie and Justin have nothing on "this week" and were drawn exactly as
    // loudly as Mark, who has $1.38m on it. A search that found nothing is a
    // different thing and keeps its full heading, because you are mid-task.
    const bare = deals.length === 0 && !found
    return (
      <div key={r.key}>
        {/* THE BROKER'S HEADING - 3 Dec 2026.
          *
          * Fabio: "the brokers its not very clear so without more colour
          * suggest a way to stand out between fabio mark and kylie and justin
          * and keanen its too blended."
          *
          * It was 11px grey uppercase - the quietest treatment in the whole
          * design - directly above deal rows that are black and bold. So the
          * eye read the deals and skated over whose they were.
          *
          * NO NEW COLOUR. He asked for a way to separate five people without
          * one, so this is a tile, a weight and a rule. A shape is read before
          * a word is: after a week nobody reads "Mark Gallo", they see MG.
          * See initialsOf() in lib/deal-labels.ts.
          *
          * AND THE TILE STAYS BLACK WHEN THE LIST IS EMPTY. Greyed out, Fabio:
          * "why Kylie and Justing sqaures are not black". They are brokers with
          * nothing on one filter, not brokers who are switched off. */}
        {/* EVERY BROKER IS THE SAME SIZE - 3 Dec 2026, within the hour.
          *
          * The first version drew a broker with nothing at 30px and the rest at
          * 38px, on the reasoning that a quiet one should take less room.
          * Fabio, looking at it live: "wtf why are these all different sizes
          * from each other???"
          *
          * He is right twice over. Five people in four sizes is a worse wall
          * than five people in one, and the size was being used to say
          * something the words already say. One tile, one weight, every time -
          * the only difference is what the right-hand side reads. */}
        <div className="flex flex-wrap items-center gap-3 border-t-2 border-ink/[0.12]
                        pb-2 pt-3.5 first:border-t-0 first:pt-1">
          <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px]
                           bg-ink text-[14px] font-extrabold tracking-[.5px] text-page">
            {initialsOf(r.name)}
          </span>
          <span className="min-w-0 text-[18px] font-bold leading-tight tracking-[-.25px] text-ink">
            {r.name}
          </span>
          {/* THE SEARCH IS A BUTTON UNTIL SOMEBODY WANTS IT.
            *
            * It was a bordered field beside the name, which is part of why five
            * headings read as five search boxes and not five people. So I made
            * it borderless and put it under the name - and a line of grey text
            * under somebody's name reads as a description of them. Fabio:
            * "'find one of theirs' wtf why do you always do shit like that".
            *
            * A field that is empty has nothing to say, so it says nothing. It
            * is a magnifier until it is pressed, and a real bordered field once
            * it is - and a search already typed stays open, because a broker
            * mid-search must not lose the box. */}
          {/* NO "HAS NOT BEEN THROUGH IT" - 3 Dec 2026.
            * Fabio: "why 'has not been though' is there get rid of that." It
            * marked a broker who had not pressed "That is my week", which is a
            * fact about a button rather than about any deal on the list - and
            * it was in red, beside their name, every week. */}
          {/* THE MONEY IS THE BIG NUMBER AND THE COUNT IS THE SMALL ONE UNDER
            * IT. "2 · $819,000" in 11px faint was neither. */}
          <span className="ml-auto text-right">
            {bare ? (
              <span className="text-[12.5px] text-faint">nothing on this list</span>
            ) : (
              <>
                {worthOf(deals) > 0 && (
                  <span className="block text-[16px] font-extrabold tabular-nums text-ink">
                    {money(worthOf(deals))}
                  </span>
                )}
                <span className="block text-[12.5px] text-faint">
                  {found ? `${found.length} found`
                    : r.toDecide > 0 ? `${r.toDecide} to decide`
                    : r.total > 0 ? `${r.total} deal${r.total > 1 ? 's' : ''}` : '—'}
                </span>
              </>
            )}
          </span>
        </div>
        {deals.length === 0 ? (
          // ONLY A SEARCH THAT FOUND NOTHING SAYS SO HERE. For a broker whose
          // list is simply empty the heading has already said it, and saying it
          // twice is half of what made these take up a third of the card.
          found ? (
            <div className="pb-1 text-[12px] text-faint">Nothing of theirs matches that.</div>
          ) : null
        ) : (
          <div className={deals.length > SHOW_AT_ONCE
            ? 'max-h-[430px] overflow-y-auto pr-1 border-y border-line-soft' : ''}>
            {deals.map(row)}
          </div>
        )}
      </div>
    )
  }).filter(Boolean)
  return (
    <>
      {canSearch && searchBox(scope)}
      {rows}
      {searching && rows.length === 0 && (
        <p className="py-3 text-[12.5px] text-faint">No client on this list matches that.</p>
      )}
    </>
  )
  }

  return (
    <div className="mb-6">
      {/* ONE GREETING, THEN THE BAR. In that order, at the top of the page -
        * 12 Nov 2026, after the first attempt put the bar halfway down under
        * three panels that should not have been there at all. */}
      <div className="flex items-baseline gap-3 mb-2">
        <h1 className="text-[22px] font-semibold">
          Good morning{meName ? ` ${meName.split(' ')[0]}` : ''}</h1>
        <span className="text-[12px] text-muted">{todayWords}</span>
      </div>

      {/* ARE WE GOING TO MAKE TWELVE. The only question a Monday asks. */}
      {/* WHICH BAR IS THIS.
        *
        * 17 Nov 2026. Settlements gets a black bar of its own under this one,
        * and Fabio: "I know the bars are black, but just make sure it's pretty
        * clear that this is settlements and this is lodgement."
        *
        * A square, a word and the period. Nothing in the numbers has to carry
        * it, so neither bar has to explain itself. */}
      <div className="bg-[#17140F] rounded-xl mb-3 overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-2 bg-white/[0.055] border-b border-white/10">
        <span className="inline-block w-[8px] h-[8px] rounded-sm bg-[#6FD3FF]" />
        <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-page">Lodging</span>
        <span className="text-[11px] text-[#9A948C]">this week</span>
      </div>
      <div className="px-4 py-3.5 flex items-center gap-6 flex-wrap">
        <div>
          <div className="text-[10px] font-extrabold tracking-[0.13em] uppercase text-[#9A948C]">
            Lodged</div>
          <div className="text-[26px] font-extrabold leading-none text-[#64E8BB] mt-1">
            {week.lodged}</div>
          <div className="text-[11px] text-[#9A948C] mt-1">this week, so far</div>
        </div>
        <div className="text-[#56504A] text-[20px] font-light">+</div>
        <div>
          <div className="text-[10px] font-extrabold tracking-[0.13em] uppercase text-[#9A948C]">
            Promised</div>
          <div className="text-[26px] font-extrabold leading-none text-[#6FD3FF] mt-1">
            {week.promised}</div>
          <div className="text-[11px] text-[#9A948C] mt-1">brokers said yes</div>
        </div>
        <div className="text-[#56504A] text-[20px] font-light">=</div>
        <div>
          <div className="text-[10px] font-extrabold tracking-[0.13em] uppercase text-[#9A948C]">
            On track for</div>
          <div className="text-[26px] font-extrabold leading-none text-page mt-1">
            {week.onTrack}</div>
          <div className="text-[11px] text-[#9A948C] mt-1">{week.words}</div>
        </div>
        {/* THE PROGRESS ITSELF. Green is in, blue is promised, the rest is
          * what the week still has to find. */}
        <div className="flex-1 min-w-[150px]">
          <div className="h-[9px] rounded-full bg-[#2E2A24] overflow-hidden flex mb-1.5">
            <div className="bg-[#64E8BB]"
              style={{ width: `${Math.min(100, (week.lodged / week.ceiling) * 100)}%` }} />
            <div className="bg-[#6FD3FF]"
              style={{ width: `${Math.min(100 - (week.lodged / week.ceiling) * 100,
                (week.promised / week.ceiling) * 100)}%` }} />
          </div>
          <div className="flex gap-3.5 text-[10.5px] text-[#9A948C] flex-wrap">
            <span><span className="inline-block w-[7px] h-[7px] rounded-sm bg-[#64E8BB] mr-1" />
              {week.lodged} lodged</span>
            <span><span className="inline-block w-[7px] h-[7px] rounded-sm bg-[#6FD3FF] mr-1" />
              {week.promised} promised</span>
            <span><span className="inline-block w-[7px] h-[7px] rounded-sm bg-[#56504A] mr-1" />
              {week.words}</span>
          </div>
        </div>

        <div className="ml-auto text-right">
          <div className="text-[10px] font-extrabold tracking-[0.13em] uppercase text-[#9A948C]">
            Target</div>
          {/* EDITABLE, BECAUSE A TARGET IS A DECISION AND NOT A FACT.
            * Fabio, 12 Nov 2026: "if we want to target, let's say we start
            * wanting to lodge 15, 20... it's just the target week for the bar." */}
          {editing ? (
            <div className="flex items-center gap-1 justify-end mt-1">
              {(['floor', 'ceiling'] as const).map((k, i) => (
                <span key={k} className="flex items-center gap-1">
                  {i === 1 && <span className="text-[#9A948C] text-[18px]">&ndash;</span>}
                  <input type="number" min={1} max={999} value={target[k]}
                    onChange={e => setTarget(t => ({ ...t, [k]: e.target.value }))}
                    className="w-[58px] text-[20px] font-extrabold bg-[#2E2A24] text-page
                      rounded-md px-2 py-1 text-right" />
                </span>
              ))}
            </div>
          ) : (
            <div className="text-[26px] font-extrabold leading-none text-page mt-1">
              {week.floor}&ndash;{week.ceiling}</div>
          )}
          {canSetTarget ? (
            <button onClick={() => void (editing ? saveTarget() : setEditing(true))}
              disabled={savingTarget}
              className="text-[11px] text-[#6FD3FF] font-semibold mt-1 disabled:opacity-50">
              {savingTarget ? 'Saving...' : editing ? 'Save' : 'a week — change'}
            </button>
          ) : (
            <div className="text-[11px] text-[#9A948C] mt-1">a week</div>
          )}
          {/* AND THE MONTH, QUIETLY.
            *
            * Fabio, 17 Nov 2026: "we always focus on a weekly basis how many
            * deals are we lodging, because we can control that. Okay, but it's
            * also good to know how are we tracking against our target, which is
            * a dollar figure."
            *
            * So the week stays the hero and the month is one line under it. A
            * second full-size number would compete with the thing he asked to
            * be the focus.
            *
            * THE TARGET IS THE ONE IN SETTINGS. Monthly, in dollars, under
            * Targets - the same row the settlements screen and the pipeline
            * read. Nothing is kept here. */}
          {monthTarget !== null && (
            <div className="text-[11px] text-[#9A948C] mt-1.5">
              {monthName(thisMonth)} so far{' '}
              <span className="text-page font-bold">{compactMoney(monthLodgedNow)}</span>
              {' '}of {compactMoney(monthTarget)}
              {monthTarget > 0 && <> &middot; {Math.round((monthLodgedNow / monthTarget) * 100)}%</>}
            </div>
          )}
        </div>
      </div>
      </div>

      <div className="flex gap-4 items-start flex-wrap lg:flex-nowrap">
      <div className="flex-1 min-w-[420px]">
      <div className="bg-card border border-card-line rounded-xl px-4 py-3.5 mb-3">
        {/* THE BOX IS NAMED FOR THE GROUP IT HOLDS. 13 Nov 2026, Fabio: "the
          * box needs to read Simplify Finance, the bottom box Simplify Finance
          * Brokers." The meeting is what the screen is; the group is whose
          * deals are in it, and that is the heading. */}
        <div className={`${CAP} mb-3 flex items-center gap-2`}>
          {firstTeam}
          <span className="ml-auto text-faint tracking-[0.06em] normal-case font-semibold
            text-[10.5px]">what are we lodging this week</span>
        </div>

        <div className="flex gap-1.5 flex-wrap mb-3">
          {SEATS.map(s => (
            <button key={s} onClick={() => { chooseSeat(s); setProblem('') }}
              className={`text-[12px] font-semibold rounded-lg px-3 py-[5px] border ${
                seat === s ? 'bg-ink border-ink text-page' : 'border-line bg-card text-muted'}`}>
              {SEAT_LABEL[s]}
              <span className="font-extrabold ml-1.5">{counts[s]}</span>
            </button>
          ))}
        </div>

        {problem && <p className="text-[12px] text-chase mb-2 leading-relaxed">{problem}</p>}

        {mine.length === 0 && theirs.length === 0 ? (
          <div className="bg-page border border-dashed border-card-line rounded-xl py-7
            text-center text-[12.5px] text-faint">
            {seat === 'nobody'
              ? 'Every deal has an answer. That is the meeting done.'
              : `Nothing on ${SEAT_LABEL[seat].toLowerCase()}.`}
          </div>
        ) : section(mine, true, 'mine')}
      </div>
      {/* A DEAL NOBODY HAS. That is all this box is now.
        *
        * 18 Nov 2026. It used to carry a second line naming whoever had the
        * most files open. Fabio: "remove this for now, it wont work until we
        * work on next project with getting the system to really understand
        * where files are sitting, as a lot of the time its not their fault."
        *
        * He is right, and the line was a verdict dressed as a measurement: a
        * count of open files cannot tell a file waiting on a lender from a
        * file waiting on her. Credit team workload still has the numbers, on a
        * screen somebody goes to and reads in context. */}
      {stuckPushes.length > 0 && (
        <div className="bg-chase-bg border border-chase-edge rounded-xl px-4 py-3.5 mb-3">
          <div className={`${CAP} mb-2 text-chase`}>One thing is out of shape</div>

          {/* A DEAL NOBODY HAS, ABOVE A HEAVY WEEK. 14 Nov 2026 - somebody
              believes they have handed this over and nobody has it, which is
              worse than one assessor carrying more than the rest. It leaves on
              its own the moment the push goes. See lib/the-push-leaves-a-mark.ts. */}
          {stuckPushes.map(s => (
            <div key={s.id} className="bg-card border-l-4 border-chase rounded-lg px-3 py-2.5 flex
              items-center gap-3 flex-wrap mb-[7px]">
              <span className="text-[13px] font-bold w-[150px] flex-none">{s.name}</span>
              <span className="text-[11.5px] text-muted leading-snug">
                <b className="text-ink">{s.line}</b>
                <br />Pressed {dayMonthTime(s.at)}. No email was sent.
              </span>
              <Link href={`/deals/${s.id}`}
                className="ml-auto text-[11px] font-semibold text-brand-ink border border-info-edge
                  bg-info-bg rounded-lg px-2.5 py-[3px] whitespace-nowrap">
                Open the deal &rarr;
              </Link>
            </div>
          ))}

        </div>
      )}

      {/* THE OTHER GROUP, AT THE BOTTOM AND ON ITS OWN.
        *
        * Fabio, 12 Nov 2026: "Justin and Keanen are also brokers. So is there
        * any way to have a section for simplify brokers... just a section at
        * the bottom?" It is the group on the broker's own record - see
        * lib/which-team.ts - not a brand, and not a guess from the name. */}
      {(
        <div className="bg-card border border-card-line rounded-xl px-4 py-3.5 mb-3">
          <div className={`${CAP} mb-1 flex items-center gap-2`}>
            {secondTeam}
            <span className="ml-auto text-faint tracking-[0.06em] normal-case font-semibold
              text-[10.5px]">what they think is coming</span>
          </div>
          {theirs.length === 0
            ? <div className="text-[12px] text-faint pt-2">
                Nothing from them on this list.
              </div>
            /* A SEARCH BOX FOR THEM TOO. 18 Nov 2026 - this section was
                built with search switched off, so Justin and Keanen were the
                only two brokers who could not look anything up. */
            : section(theirs, true, 'theirs')}
        </div>
      )}
      </div>

      {/* THE TEAM, BESIDE THE MEETING. One box: who has told management their
        * day. What is settling belongs to the Settlements chapter. */}
      <div className="w-full lg:w-[316px] lg:flex-none">
        {/* ALWAYS ON THE PAGE, EVEN WITH NOBODY IN CREDIT. 13 Nov 2026, on the
          * box that used to sit under this one: "if no deal, no deals, but box
          * is there." A missing box tells you nothing at all and makes the page
          * move around week to week. */}
        {(
          <div className="bg-card border border-card-line rounded-xl px-4 py-3.5 mb-3">
            <div className={`${CAP} mb-3 flex items-center gap-2`}>
              The credit team this morning
              <span className="ml-auto text-faint tracking-[0.06em] normal-case font-semibold
                text-[10.5px]">
                {team.filter(t => t.informedAt).length} of {team.length}
              </span>
            </div>
            {team.length === 0 ? (
              <div className="text-[12px] text-faint">No credit assessors set up.</div>
            ) : team.map(t => (
              <div key={t.name}
                className={`rounded-lg px-3 py-2.5 mb-1.5 last:mb-0 border-l-4 ${
                  t.informedAt ? 'bg-done-bg border-done' : 'bg-chase-bg border-chase'}`}>
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-bold">{t.name}</span>
                  {/* THE ORDER IS NOT SET HERE ANY MORE.
                      18 Nov 2026. It was, and it opened inside this 316px
                      column: "see Catherines screenshot... its cutting out."
                      Worse, it was shut by default, so two admins looking at
                      the same screen saw different things - Fabio: "why my view
                      is not the same as catherine."
                      It is now open all day in the Credit band below. This box
                      went back to being what it says it is: who has sent their
                      day. See components/CreditBand.tsx. */}
                </div>
                {t.id && (() => {
                  const st = seenState(t.plan, now || new Date())
                  if (st.none) return null
                  return (
                    <div className={`mt-1 inline-block rounded-full border px-2 py-px
                      text-[10.5px] font-bold ${st.seen
                        ? 'border-done-edge bg-done-bg text-done'
                        : 'border-chase-edge bg-chase-bg text-chase'}`}>
                      {st.words}
                    </div>
                  )
                })()}
                <div className="text-[11px] text-muted leading-snug mt-[1px]">
                  {t.informedAt ? (
                    <>
                      <b className="text-ink">Sent {new Date(t.informedAt)
                        .toLocaleTimeString('en-AU', { timeZone: OFFICE, hour: 'numeric', minute: '2-digit' })}</b>
                      <br />{t.yesterdayCount ?? 0} done yesterday &middot; {t.todayCount ?? 0} on today
                    </>
                  ) : (
                    <>
                      <b className="text-ink">Nothing yet</b>
                      <br />{t.open ?? 0} files, none planned
                    </>
                  )}
                </div>
              </div>
            ))}
            {team.length > 0 && (
              <p className="mt-2 mb-0 text-[11px] text-faint">
                Their queues, and moving a file between them, are in the Credit
                band below.
              </p>
            )}
          </div>
        )}

        {/* YOUR OWN FILES, FOR THE PEOPLE WHO ARE BOTH. 3 Dec 2026.
          *
          * Fabio: "I am admin but I am ALSO A BROKER. Kylie is the same, Mark is
          * the same." The portal gives an admin the admin screen, so the card a
          * broker gets - what credit is carrying for me - has never been on the
          * screen these three actually open.
          *
          * It draws nothing at all for Catherine and Alan, who carry no files.
          * In this column it costs the page no length. */}
        {myFiles.length > 0 && (
          <div className="bg-card border border-card-line rounded-xl px-4 py-3 mt-3">
            <div className={CAP}>Your files with credit
              <span className="ml-auto font-normal tracking-normal normal-case text-[11.5px] text-faint">
                {myFiles.length}
              </span>
            </div>
            <div className="max-h-[230px] overflow-y-auto">
              {myFiles.map(f => (
                <div key={f.id} className="border-b border-line-soft py-1.5 last:border-b-0">
                  <div className="flex items-center gap-2">
                    <FlagItUrgent dealId={f.id} dealName={f.name} flag={f.flag} myKey={myKey}
                      mine={Boolean(myAsk && myAsk.id === f.id)} alreadyOn={myAsk}
                      onDone={() => router.refresh()} />
                    <Link href={`/deals/${f.id}`}
                      className="min-w-0 flex-1 truncate text-[12.4px] font-semibold hover:underline">
                      {f.name}
                    </Link>
                    <span className="text-[11px] text-faint whitespace-nowrap">{f.officer}</span>
                    <span className={`rounded-[6px] border px-1.5 text-[10px] whitespace-nowrap ${
                      f.onToday ? 'border-done-edge bg-done-bg text-done'
                                : 'border-line bg-page text-muted'}`}>
                      {f.onToday ? 'On her day' : 'Not on today'}
                    </span>
                  </div>
                  {f.flag && (
                    <p className="mb-0 mt-[1px] pl-[30px] text-[10.5px] text-chase">
                      {f.flag.by} &mdash; &ldquo;{f.flag.why}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-2 mb-0 text-[11px] text-faint">
              Click a flag to ask for one next. One a day, and it clears overnight.
            </p>
          </div>
        )}

        {/* SETTLING THIS WEEK IS NOT A LODGING QUESTION.
          * 18 Nov 2026. Fabio: "why is settling this week showing there when we
          * also have a settlements tab?" It was the last survivor of the old
          * admin page, and the Settlements chapter below - and the settlements
          * screen itself - both answer it properly. Two answers to one question
          * is how two screens start to disagree. */}
      </div>
      </div>
    </div>
  )
}
