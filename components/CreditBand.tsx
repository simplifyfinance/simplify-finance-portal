'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import SetHerOrder from '@/components/SetHerOrder'
import { seenState, orderFrom } from '@/lib/the-order-from-above'
import { creditMorning, othersFor, type CreditPerson } from '@/lib/the-credit-morning'
import { OFFICE } from '@/lib/same-date-everywhere'
import { bandState, dayLabel, dayWord } from '@/lib/the-credit-day'

// THE CREDIT QUEUE, OUT OF THE RAIL AND ON THE PAGE.
//
// 18 Nov 2026. Fabio: "the whole point of today for admin which is me Kylie Mark
// Alan and Catherine was so we can see credits queue and reallocate." And, of
// the old rail: "see Catherines screenshot... its cutting out."
//
// THREE THINGS CHANGED AND NOTHING ELSE.
//  1. Both assessors are open all the time. No button stands between management
//     and the work - which is why his screen and Catherine's looked different
//     when they were the same screen with one panel closed.
//  2. It is full width, so a name is a name. "Jam..." and "Dal..." were the
//     316px column, not the data.
//  3. Reallocating happens on the row. Moving a file off Katie used to mean
//     leaving the page for Team workload and coming back.
//
// IT IS THE SAME EDITOR. components/SetHerOrder.tsx, unframed and unscrolled -
// not a second one written for this bar. The order it writes, who it stamps and
// what the assessor sees are all unchanged.
//
// NO EMAIL ON A MOVE. 18 Nov, asked whether a move should mail her: "we spoken
// about this you have a warning sign on their Today." So the move is quiet and
// her own screen does the telling.

const KEY = 'text-[10px] font-extrabold tracking-[0.13em] uppercase text-[#9A948C]'
const DIM = 'text-[11px] text-[#9A948C]'

// ---------------------------------------------------------------------------
// ONE BAND EACH, THREE DAYS ACROSS - 3 Dec 2026
// ---------------------------------------------------------------------------
//
// Fabio: "I want Dinisha Mel and Katie to be horizontal one after the other as
// we would like the ability of viewing and allocating their next 3 days (today
// tomorrow and day after, excluding weekend)".
//
// Three people beside each other with three days each is nine columns and
// nobody reads it. One person a band, three days across, is three glances down
// the page - and a day column is wide enough for a name.
export default function CreditBand({ team, me, days, plansByDay, history = {},
                                    myKey = '', myAsk = null,
                                    brokerNames = {}, brokerColours = {} }: {
  team: Array<CreditPerson & { plan?: any; yesterdayPlan?: any; openDeals?: any[]
                               onLeave?: boolean
                               flags?: Record<string, { by: string; why: string }> }>
  me: { id?: any; name?: any }
  /** Today and the next two working days, from the server. See threeDays(). */
  days: string[]
  /** officerId -> plan_date -> her row for that day. */
  plansByDay: Record<string, Record<string, any>>
  /** officerId -> her earlier rows, for "moved 3 times". */
  history?: Record<string, any[]>
  /** The viewer's own broker key, so the flags on these rows can be pressed.
    * 3 Dec 2026 - see components/FlagItUrgent.tsx. */
  myKey?: string
  /** Which deal the viewer's one slot is on today, wherever it is. */
  myAsk?: { id: string; name: string; why: string } | null
  /** broker key -> their name, so a row can say whose file it is. 3 Dec 2026. */
  brokerNames?: Record<string, string>
  /** broker key -> their colour, the same one they wear on the Deals board. */
  brokerColours?: Record<string, string>
}) {
  const s = creditMorning(team)
  const now = new Date()
  const router = useRouter()

  // TWO PEOPLE, ONE QUEUE.
  //
  // 18 Nov 2026. Fabio, comparing his screen with Catherine's: "the point of
  // the TODAY page is for us to work collaboratively." The figures matched -
  // but only because both tabs had just been opened. Reorder Katie's list from
  // one screen and the other keeps yesterday's order with nothing to say so.
  //
  // SO THE CHAPTER RE-READS ITSELF. Ninety seconds, and only while the tab is
  // actually being looked at - a background tab costs the database a thousand
  // rows for nobody. router.refresh() re-runs the server component and leaves
  // scroll position and anything half-typed alone.
  useEffect(() => {
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        router.refresh()
      }
    }
    const id = setInterval(tick, 90_000)
    // AND THE MOMENT SOMEBODY COMES BACK TO THE TAB - 4 Dec 2026.
    //
    // The ninety seconds only ever ran while the tab was in front, which is
    // right - a tab behind Outlook asking for the whole book all day is load
    // for nobody. But it meant a tab that had been behind something came back
    // showing whatever it held when it was last looked at, and somebody read
    // it before the next tick.
    //
    // So returning to the tab is itself a tick. It fires once, when a person
    // is actually about to read the screen.
    const back = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        router.refresh()
      }
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', back)
    return () => {
      clearInterval(id)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', back)
    }
  }, [router])

  // NO ASSESSORS, NO BAR. An empty black bar is furniture.
  if (team.length === 0) return null

  return (
    <>
      <div className="bg-[#1E1E1C] rounded-xl mb-3 overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-2 bg-white/[0.055] border-b border-white/10">
          <span className="inline-block w-[8px] h-[8px] rounded-sm bg-[#6FD3FF]" />
          <span className="text-[11px] font-extrabold tracking-[0.12em] uppercase text-page">
            Credit
          </span>
          <span className={DIM}>this morning</span>
          <span className={`ml-auto ${DIM}`}>
            {s.sent} of {s.team} sent their day
          </span>
        </div>

        <div className="px-4 py-3.5 flex items-center gap-6 flex-wrap">
          <div>
            <div className={KEY}>On today</div>
            <div className="text-[26px] font-extrabold leading-none text-[#6FD3FF] mt-1">{s.onToday}</div>
            <div className={`${DIM} mt-1`}>across the team</div>
          </div>
          <div className="text-[#56504A] text-[20px] font-light">&middot;</div>
          <div>
            <div className={KEY}>Done yesterday</div>
            <div className="text-[26px] font-extrabold leading-none text-[#64E8BB] mt-1">{s.doneYesterday}</div>
            <div className={`${DIM} mt-1`}>came off their list</div>
          </div>
          <div className="text-[#56504A] text-[20px] font-light">&middot;</div>
          <div>
            {/* THE NUMBER NOBODY WAS LOOKING AT. Open, and on no day at all. */}
            <div className={KEY}>Nobody is on</div>
            <div className="text-[26px] font-extrabold leading-none text-page mt-1">{s.unwatched}</div>
            <div className={`${DIM} mt-1`}>of {s.openTotal} open files</div>
          </div>

          {/* NO "CARRYING THE MOST". 18 Nov 2026 - taken off with the box on
            * the run-through above, and for the same reason: a count of open
            * files is not a measure of somebody's week while the portal still
            * cannot tell a file waiting on a lender from one waiting on her.
            * The numbers are on Credit team workload, in context. */}
          <div className="ml-auto text-right">
            <div className={DIM}>
              <Link href="/credit-team-workload" className="text-[#6FD3FF]">
                The whole team &rarr;
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ONE BAND EACH, THREE DAYS ACROSS. */}
      {team.map(t => {
        const st = seenState(t.plan, now)
        const mine = plansByDay[t.id] || {}
        const band = bandState(mine[days[0]], t.yesterdayPlan)
        return (
          <div key={t.id} className="mb-3 rounded-xl border border-card-line bg-card px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-bold">{t.name}</span>
              {/* AWAY, NOT GONE. Her queue can be stacked and waiting; she is
                  not being asked for a plan this morning, and nothing is
                  counted against her. */}
              {t.onLeave ? (
                <span className="rounded-full border border-line bg-page px-2 py-px
                                 text-[10.5px] font-bold text-muted">On leave</span>
              ) : band.setTheirDay ? (
                <span className="rounded-full border border-done-edge bg-done-bg px-2 py-px
                                 text-[10.5px] font-bold text-done">
                  {t.informedAt
                    ? `Set her day ${new Date(t.informedAt).toLocaleTimeString('en-AU',
                        { timeZone: OFFICE, hour: 'numeric', minute: '2-digit' })}`
                    : 'Day set'}
                </span>
              ) : (
                <span className="rounded-full border border-chase-edge bg-chase-bg px-2 py-px
                                 text-[10.5px] font-bold text-chase">Has not set her day</span>
              )}
              {/* THE FACT THAT IS INVISIBLE TODAY. Nobody has to chase for it;
                  it is on the screen management already opens. */}
              {!t.onLeave && (band.closedOff ? (
                <span className="rounded-full border border-done-edge bg-done-bg px-2 py-px
                                 text-[10.5px] font-bold text-done">Closed off yesterday</span>
              ) : band.leftOpen > 0 ? (
                <span className="rounded-full border border-chase-edge bg-chase-bg px-2 py-px
                                 text-[10.5px] font-bold text-chase">
                  {band.leftOpen} left open yesterday
                </span>
              ) : null)}
              {!st.none && (
                <span className={`rounded-full border px-2 py-px text-[10.5px] font-bold ${st.seen
                  ? 'border-done-edge bg-done-bg text-done'
                  : 'border-info-edge bg-info-bg text-brand-ink'}`}>{st.words}</span>
              )}
              <span className="ml-auto text-[11.8px] text-muted">
                <b className="text-ink">{band.onToday}</b> on today &middot;{' '}
                <b className="text-ink">{t.yesterdayCount ?? 0}</b> done yesterday &middot;{' '}
                <b className="text-ink">{t.open ?? 0}</b> files open
              </span>
            </div>

            <div className="mt-2.5 grid gap-2.5 lg:grid-cols-3">
              {days.map((d, i) => (
                <div key={d}
                     className={`rounded-xl border px-3 py-2.5 ${i === 0
                       ? 'border-info-edge bg-info-bg' : 'border-line bg-card'}`}>
                  <div className="mb-1 flex items-baseline gap-2">
                    <span className={`text-[9.5px] font-extrabold uppercase tracking-[0.09em] ${
                      i === 0 ? 'text-brand-ink' : 'text-muted'}`}>
                      {dayLabel(d, days[0])}
                    </span>
                    {/* THE NUMBER IS THE LIST, OR IT IS NOT A NUMBER - 4 Dec 2026.
                      *
                      * This counted deal_ids - every file on her day. The rows
                      * underneath draw the ORDER when one has been sent, which
                      * is a shorter list. So the corner said 8 over 3 rows,
                      * and two people comparing screens had no way to tell
                      * which number was the real one.
                      *
                      * It counts what is drawn. When an order has been sent it
                      * says so, rather than leaving the rest of her day
                      * invisible and uncounted. */}
                    <span className="ml-auto text-[10.5px] text-faint">
                      {(() => {
                        const all = (mine[d]?.deal_ids || []).length
                        const sent = orderFrom(mine[d])?.dealIds?.length
                        if (!all) return ''
                        if (typeof sent === 'number' && sent !== all) {
                          return `${sent} of ${all}`
                        }
                        return all
                      })()}
                    </span>
                  </div>
                  <SetHerOrder
                    officerId={t.id}
                    name={t.name}
                    planDate={d}
                    plan={mine[d] || null}
                    deals={t.openDeals || []}
                    me={me}
                    others={othersFor(team, t.id)}
                    framed={false}
                    history={history[t.id] || []}
                    flags={t.flags || {}}
                    myKey={myKey}
                    myAsk={myAsk}
                    brokerNames={brokerNames}
                    brokerColours={brokerColours}
                    isToday={i === 0}
                    dayWords={i === 0 ? 'today' : dayWord(d)}
                    takenElsewhere={days.filter(x => x !== d)
                      .flatMap(x => (mine[x]?.deal_ids || []).map(String))}
                    onDone={() => router.refresh()}
                  />
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}
