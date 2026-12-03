'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import AskForThisNext from '@/components/AskForThisNext'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { dayMonth, dayMonthTime, OFFICE } from '@/lib/same-date-everywhere'
import BrokerWeek from '@/components/BrokerWeek'
import SendUsAFile from '@/components/SendUsAFile'
import WaitingOnYourClient from '@/components/WaitingOnYourClient'
import WhatIsThisBox from '@/components/WhatIsThisBox'
import { toSendUs, waitingOnTheClient, openBook, shortMoney } from '@/lib/the-broker-morning'
import { askAbout } from '@/lib/the-brokers-monday'
import { mondayOf } from '@/lib/lodging-when'
import TheOrderCame from '@/components/TheOrderCame'
import { whoHasIt, holderLabel } from '@/lib/who-has-it'
import { isFinished, phaseOf, PHASE_LABEL, amountOf } from '@/lib/deal-phase'
import { whereItIs } from '@/lib/the-run-through'
import { whichToday, type TodayView } from '@/lib/which-today'
import TheCheckIn from '@/components/TheCheckIn'
import { creditDay, openWithSuggestion, PRE_TICKED } from '@/lib/the-credit-order'
import { lodgingThisWeek, theWeeksPriority, weekWords } from '@/lib/the-weeks-priority'
import { daysWaiting, waitedWords, oldestFirst } from '@/lib/how-long-waiting'
// A broker is never matched by lower-casing a name - brokerKey() takes the
// first word, so "Fabio De Castro".toLowerCase() never equals "fabio".
// See scripts/check-broker-keys.sh, which failed this file on the first run.
import { sameBroker } from '@/lib/broker-key'
import { stillCredits, waitingOnTheBank } from '@/lib/credits-open-files'
import { whyNoPlan, lastWorkdayBefore } from '@/lib/the-week'
import YesterdayDid from '@/components/YesterdayDid'
import {
  stillOwed, whereSheIsUpTo, yesterdayShown, withAdded, keyOf, type Added as DoneAdded,
} from '@/lib/the-morning-three'
import {
  draftDay, finishedOn, finishedAcross, finishedBetween, planBoard, notTold, stageWaitingOn, stageOrClient,
  WITH_THE_CLIENT, creditHasIt,
  reworkWaiting, askWaiting, stageOpenedAt,
  startingOrder, splitAtLine, withNote,
  type PlanDeal, type Plan,
} from '@/lib/the-days-plan'
import MyDay, { type DayDeal } from '@/components/MyDay'
import { dayHasChanged } from '@/lib/a-day-can-change'
import PickTheDay from '@/components/PickTheDay'

// THE MORNING, WITHOUT THE EMAIL.
//
// 22 Oct 2026. What this replaces: the credit team write an email every
// morning listing yesterday's work and today's, brokers reply with an order of
// priority, and everybody copies names between an inbox and the portal by
// hand. Every one of those names is already on a deal here.
//
// Fabio: "We have a portal, we have an ability to make these a lot easier."
//
// NOBODY TYPES A PLAN. The portal drafts it from the queue. The only thing a
// person does is agree with it, or change it and then agree.
//
// AND NOTHING BLOCKS. A locked screen gets worked around by lunchtime. What
// makes it stick is one line nobody wants beside their name: "You have not
// told the brokers your day yet." See notTold() in lib/the-days-plan.ts.
//
// ---------------------------------------------------------------------------
// THREE PEOPLE OPEN THIS PAGE, AND IT WAS ONLY EVER BUILT FOR ONE.
//
// 23 Oct 2026, the morning after it shipped. Fabio opened his own Today and
// sent a screenshot: "yeah look at mine!" Every box on the page was written
// "only if you are a credit assessor", and he is not one. He got a greeting, a
// team panel floating on the right, and half a screen of nothing.
//
// So there are three views now, and they answer three different questions:
//
//   CREDIT  - what am I doing today, and what did I finish yesterday
//   BROKER  - what is sitting with me, and who in credit has my files
//   ADMIN   - where is the book, and what is nobody doing anything about
//
// ADMIN WINS WHERE SOMEBODY IS BOTH. Fabio, Mark and Kylie are brokers who are
// also admins; his words, 23 Oct: "a broker /admin, admin view supersedes".
// A credit assessor who is also an admin still gets the credit view, because
// they have a day of their own to agree to and nobody else can do it for them.

type Officer = { id: string; name: string }

/** A broker's own plan row. Same table as credit's, keyed by broker instead. */
export type BrokerPlan = {
  brokerKey: string
  yesterdayOkAt?: string | null
  informedAt?: string | null
  yesterdayAdded?: Array<{ id: string; name: string; what: string }>
  yesterdayRemoved?: string[]
  confirmedAt: string | null
  dealIds: string[]
  notes?: Record<string, string>
  onItNow?: string | null
}

const SOFT = 'text-[12px] text-muted'
const CAP = 'text-[10.5px] font-bold tracking-[0.08em] uppercase text-muted mb-3'
const PILL = 'text-[10.5px] font-bold rounded-full px-2 py-0.5 whitespace-nowrap border'
const PILL_US = `${PILL} bg-info-bg text-info border-info-edge`
const PILL_OK = `${PILL} bg-done-bg text-done border-done-edge`
const PILL_NOT = `${PILL} bg-chase-bg text-chase border-chase-edge`
// THE WEEK'S CHIP IS BLACK, AND THAT IS NOT A DECORATION.
//
// 19 Nov 2026. Every colour on this screen is spoken for - red is chase,
// purple is the client, green is done, blue is work in hand. A fifth meaning
// needs a fifth colour, and the portal has one already: the ink the board's
// stage bars are drawn in, which is the business talking rather than a deal's
// own state. See lib/colours.ts.
const WEEK_ON  = 'text-[9.5px] font-extrabold uppercase tracking-[0.05em] rounded-full px-2 py-[2px] whitespace-nowrap border border-ink bg-ink text-page'
const WEEK_OFF = `${PILL} bg-waiting-bg text-waiting border-waiting-edge`

function Row({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-2.5 py-2 border-b border-line-soft last:border-b-0 text-[13.5px]">{children}</div>
}

function Card({ children, live }: { children: React.ReactNode; live?: boolean }) {
  return (
    <div className={`bg-card rounded-xl px-5 py-4 mb-3 ${live ? 'border-2 border-ink' : 'border border-card-line'}`}>
      {children}
    </div>
  )
}

// ONE TEST FOR "IS THIS DEAL STILL ALIVE", AND IT IS NOT THIS FILE'S OWN.
//
// 12 Nov 2026. This file had its own: status is not 'completed' and not
// 'lost'. Nothing has ever written 'completed', so it only ever excluded lost
// deals and every settled deal went on being counted as work. Meanwhile the
// deal board four inches above used isFinished(), which reads the timestamps.
// One page, two answers, eleven deals apart.
//
// Fabio, on being shown it: "we're now working on building statistics and
// analysis for the business... this needs to be 100% accurate."
//
// isFinished() is the honest one and it is now the only one.
const live = (d: any) => !isFinished(d)

// THE PERSON ON THE DEAL, for the search box. Same two columns
// components/MilestoneFromTemplates.tsx reads, in the same order.
const clientName = (d: any) =>
  `${d?.clients?.first_name || ''} ${d?.clients?.last_name || ''}`.trim()

export default function TodayPlan({
  deals, officers, plans, brokerPlans = [], meOfficerId, meName, today,
  seesAll = false, brokerKey = null, brokerNames = {}, greeting = true,
  readOnly = false, myStuckPushes = [], myPlanRow = null, nowIso = '',
}: {
  deals: any[]
  officers: Officer[]
  plans: Plan[]
  /** The brokers' own plans for today. See docs/brokers-plan-their-day.sql. */
  brokerPlans?: BrokerPlan[]
  /** Set when the person looking is a credit assessor. */
  meOfficerId: string | null
  meName: string
  /** ISO date, from the server, so the browser's clock cannot disagree. */
  today: string
  /** auth_sees_all_deals() - the admin flag, already asked by the page. */
  seesAll?: boolean
  /**
   * PUSHES THIS PERSON MADE THAT NEVER ARRIVED.
   *
   * 15 Nov 2026. The one-hour chase goes to management's run-through. This is
   * the same fault told to the person who pressed the button - the only one
   * who can fix it, and the only one who was never told.
   * See lib/the-push-leaves-a-mark.ts.
   */
  myStuckPushes?: Array<{ id: string; name: string; at: string; line: string }>
  /** Her own daily_plans row, raw, for the 3:30 check-in. Null for anybody who
    * is not a credit assessor - they are never asked. */
  myPlanRow?: any
  /** The server's clock. A laptop set wrong must not bring 3:30 on early. */
  nowIso?: string
  /** Their broker key, when they are a broker. */
  brokerKey?: string | null
  /** key -> proper name. The key is lower case by design and is never shown. */
  brokerNames?: Record<string, string>
  /** False where the page has already said good morning. */
  greeting?: boolean
  /** Somebody is LOOKING at this person's day rather than living it.
   *  12 Nov 2026 - the three presses are an answer a credit assessor gives
   *  management about her own morning. Pressing one as her would file a plan
   *  she never agreed to. See lib/view-as.ts. */
  readOnly?: boolean
}) {
  const supabase = createSupabaseBrowser()
  // THE RULE IS IN ONE PLACE NOW - lib/which-today.ts. It used to live on
  // this line, and the dashboard page could not reach it, so it guessed with
  // a different question and bolted the business dashboard under a broker's
  // Today. 15 Nov 2026.
  const view: TodayView = whichToday(meOfficerId, seesAll)
  const myPlan = brokerKey ? brokerPlans.find(p => p.brokerKey === brokerKey) : undefined
  // THE ROW THAT IS THEIRS, whichever table it came from.
  const myRow: any = meOfficerId ? plans.find(p => p.officerId === meOfficerId) : myPlan

  const [saved, setSaved] = useState<string | null>(
    (meOfficerId ? plans.find(p => p.officerId === meOfficerId)?.confirmedAt : myPlan?.confirmedAt) || null)
  // THE OTHER TWO OF THE THREE. See lib/the-morning-three.ts.
  const [yOk, setYOk] = useState<string | null>(myRow?.yesterdayOkAt || null)
  const [informed, setInformed] = useState<string | null>(myRow?.informedAt || null)
  const [yAdded, setYAdded] = useState<DoneAdded[]>(myRow?.yesterdayAdded || [])
  const [yRemoved, setYRemoved] = useState<string[]>(myRow?.yesterdayRemoved || [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const now = new Date()

  // THE DAY, AS THIS PERSON HAS ARRANGED IT.
  //
  // One array with the line in it - see LINE in lib/the-days-plan.ts. Starts
  // as everything drafted with the line at the bottom, and from there it is
  // theirs: drag a deal, drag the line, cross one off. Nothing is deleted.
  const mySaved = meOfficerId
    ? plans.find(p => p.officerId === meOfficerId)
    : myPlan ? { deals: myPlan.dealIds.map(id => ({ id })), notes: myPlan.notes, onItNow: myPlan.onItNow } : undefined
  // WHAT SHE LAST TOLD THEM.
  //
  // 18 Nov 2026. Until today the screen had no idea: it knew WHEN she confirmed
  // and not WHAT, so a day that moved afterwards looked identical to one that
  // had not. See lib/a-day-can-change.ts.
  const [daySent, setDaySent] = useState<{ dealIds: string[]; notes: any; onItNow: string | null } | null>(
    (mySaved as any)?.deals || (mySaved as any)?.notes || (mySaved as any)?.onItNow
      ? {
        dealIds: ((mySaved as any)?.deals || []).map((d: any) => String(d.id)),
        notes: (mySaved as any)?.notes || {},
        onItNow: (mySaved as any)?.onItNow || null,
      }
      : null)
  const [order, setOrder] = useState<string[] | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>((mySaved as any)?.notes || {})
  const [onItNow, setOnItNow] = useState<string | null>((mySaved as any)?.onItNow || null)

  const named = (key: any) => brokerNames[String(key || '').toLowerCase()] || String(key || '')

  // MINE, DRAFTED. Only the deals where somebody here has to do something -
  // a deal sitting with a client is not today's work, and the column on the
  // right is where it goes instead.
  //
  // A BROKER'S DAY LEAVES OUT WHAT CREDIT IS CARRYING. If Katie has the BC,
  // that deal is on Katie's list, and putting it on the broker's as well would
  // have the same file counted twice on one screen by two people.
  const mine = useMemo<PlanDeal[]>(() => {
    const base = meOfficerId
      // PAST FORMAL IS NOT HERS. 3 Dec 2026 - the same rule her band and her
      // count use, so her own screen cannot show a file the board has dropped.
      // See lib/credits-open-files.ts.
      ? deals.filter(d => d.assigned_credit_officer === meOfficerId).filter(stillCredits)
      : brokerKey
        ? deals.filter(d => sameBroker(d.assigned_broker, brokerKey))
               .filter(d => !creditHasIt(d))
        : []
    return draftDay(base
      .filter(live)
      .map(d => ({
        id: d.id, name: d.deal_name,
        // WITH THE CLIENT IS ON HER LIST TOO - 19 Nov 2026, see stageOrClient().
        // A broker's own day is unchanged: his client deals are on the right of
        // this page already, and putting them here as well would list one file
        // twice on one screen.
        stage: (meOfficerId ? stageOrClient(d) : stageWaitingOn(d)) || '',
        // WHAT THE CLIENT IS SITTING ON, in the portal's own word. "documents"
        // and "signing" come from whoHasIt(); step 3 and step 6 of the ladder
        // are the client responding, which lib/deal-status.ts has always
        // called "respond".
        why: whoHasIt(d)?.holder === 'client' ? (whoHasIt(d)!.why || 'to respond') : undefined,
        // ONE OF THE WEEK'S LODGEMENTS. Read off the week somebody already
        // set - see lib/the-weeks-priority.ts. Nothing new is stored.
        thisWeek: lodgingThisWeek(d, now),
        // CHRONOLOGICAL BY WHEN THE STAGE OPENED, not by when the deal was
        // handed to this person. See stageOpenedAt() - 12 Nov 2026.
        since: stageOpenedAt(d) || d.credit_assigned_at || d.created_at,
        // TODAY'S ASK ONLY. Yesterday's slot is not today's - see askOn() in
        // lib/a-slot-each.ts, which is also why this stopped being d.priority.
        priority: askWaiting(d, today),
        broker: d.assigned_broker || '',
        client: clientName(d),
        // A DEAL A BROKER SENT BACK GOES TO THE TOP. See draftDay().
        rework: reworkWaiting(d),
      }))
      .filter(x => x.stage))
  }, [deals, meOfficerId, brokerKey])

  // THE REST OF THE BOOK, REACHABLE BY SEARCH ONLY.
  //
  // 17 Nov 2026. Fabio, on the credit day: "we can still search a deal not
  // there". A credit assessor sometimes picks up a file that is not assigned
  // to her, and before this the screen had no way to say so - she worked on it
  // and the day she told the brokers did not mention it.
  //
  // It is NOT a suggestion and it is not in any list. It is only ever found by
  // typing a name. Nothing from here is ticked for her.
  //
  // AND IT IS THE WHOLE BOOK, NOT THE PART OF IT SITTING WITH US.
  //
  // 19 Nov 2026. Fabio: "the 'today' section for credit mellissa Katie and
  // Dinisha the search button is not working". It was working, on a quarter of
  // the book. stageWaitingOn() answers "which stage is waiting on US", and it
  // is null on every deal that is with the client, with the lender, lodged or
  // settled - so the line that threw away a deal with no stage threw away most
  // of what a credit assessor types a name into a box to find. Typing a real
  // client's name and reading "Nothing matches" is the whole complaint.
  //
  // A deal with no stage waiting on us is labelled with where it actually is -
  // Lodged, Settled, Compliance sent - read off phaseOf(), the one function
  // every screen in the portal asks that question of.
  //
  // NOTHING NEW IS SUGGESTED. This list is still reached only by typing; it is
  // in no band, it is ticked for nobody, and the day she is shown is unchanged
  // until she goes and finds something herself.
  const otherFiles = useMemo<PlanDeal[]>(() => {
    if (!meOfficerId) return []
    const hers = new Set(mine.map(d => d.id))
    return deals
      .filter(live)
      .filter(d => !hers.has(d.id))
      .map(d => ({
        id: d.id, name: d.deal_name,
        stage: stageWaitingOn(d) || PHASE_LABEL[phaseOf(d)],
        since: stageOpenedAt(d) || d.credit_assigned_at || d.created_at,
        priority: null, broker: d.assigned_broker || '', rework: null,
        client: clientName(d),
      }))
  }, [deals, mine, meOfficerId])

  // AND ONE SHE PICKED UP YESTERDAY IS STILL HERS TODAY.
  //
  // Without this, a deal she ticked off somebody else's book is dropped the
  // next time the page loads - openWithSuggestion() keeps only the saved ids
  // it can still find, and that one is not on her list. A deal that vanishes
  // out of a saved day is the one bug this screen must never have.
  const minePlusPicked = useMemo<PlanDeal[]>(() => {
    if (!meOfficerId) return mine
    const hers = new Set(mine.map(d => d.id))
    const kept = new Set((mySaved?.deals || []).map((d: any) => String(d.id)))
    const extra = otherFiles.filter(d => !hers.has(d.id) && kept.has(d.id))
    return extra.length ? [...mine, ...extra] : mine
  }, [mine, otherFiles, mySaved, meOfficerId])

  // CREDIT'S DRAFT IS ORDERED BY HOW CLOSE EACH FILE IS TO LODGING.
  //
  // 16 Nov 2026. Fabio: "if someone is at compliance, I want that to be
  // sitting on the top of the list for credit, because that means we're going
  // to get a deal that week... everything that we do in this business is to
  // get deals that particular week."
  //
  // A rework sent back and a broker's ask keep their place above it - those
  // are people giving instructions, and this is the portal making a
  // suggestion. See lib/the-credit-order.ts.
  //
  // A BROKER'S DRAFT IS UNTOUCHED. His day is his own book in the order
  // draftDay() already puts it in.
  const drafted = useMemo(
    () => (meOfficerId ? creditDay(minePlusPicked) : mine), [minePlusPicked, mine, meOfficerId])

  // THE DRAFT, THEN WHATEVER THEY HAVE DONE TO IT SINCE.
  // A CREDIT ASSESSOR'S DAY OPENS EMPTY and she pulls up what she is doing.
  // See startingOrder() - 12 Nov 2026, on an assessor holding fourteen files.
  // WHERE THE DAY OPENS. 16 Nov 2026.
  //
  // It opens EMPTY for credit - everything below the line, and she ticks what
  // she is doing. For a few days in November it opened with ten already
  // ticked; that came out on 17 Nov 2026. Ten is twice what anybody finishes,
  // and what the portal is good for is the ORDER she reads the list in, not
  // deciding her morning. See lib/the-credit-order.ts.
  //
  // A DAY SHE HAS ALREADY SAID YES TO STILL WINS, in both of these.
  const dayOrder = order ?? (view === 'credit'
    ? openWithSuggestion(drafted.map(d => d.id), mySaved?.deals?.map(d => d.id) || null, PRE_TICKED)
    : startingOrder(drafted.map(d => d.id), mySaved?.deals?.map(d => d.id) || null, false))
  const todayIds = splitAtLine(dayOrder).today

  // YESTERDAY IS THE LAST DAY ANYBODY WAS AT WORK, which on a Monday is
  // Friday. See lib/the-week.ts - this used to be one calendar day back, so
  // every Monday looked at a Sunday and reported that nothing had happened.
  const yesterdayDate = useMemo(() => lastWorkdayBefore(today), [today])
  const yesterday = useMemo(
    () => meOfficerId ? finishedOn(deals, meOfficerId, yesterdayDate) : [],
    [deals, meOfficerId, yesterdayDate])

  // WHAT SHE ALREADY SAID, CARRIED OVER INSTEAD OF ASKED AGAIN.
  //
  // 3 Dec 2026. Fabio: "whats the rationale of ticking something completed
  // today and not prepopulating tomorrow??" There was none. She ticks files off
  // through the day and the next morning the portal asked her the same question
  // from scratch, which is how a routine stops getting done.
  //
  // THE TICK AND THE RECORD ARE STILL TWO FACTS. The tick is hers - "finished
  // with this file". The list below it is what the portal watched finish on the
  // deals. Where they agree there is nothing to do. Where she ticked something
  // the deal does not show, that is the one row worth her attention, and until
  // today nobody could see it at all.
  const tickedYesterday = useMemo(() => {
    const ids: string[] = ((myRow?.yesterdayTicked || []) as any[]).map(String)
    const byName = new Map(deals.map(d => [String(d.id), String(d.deal_name || '')]))
    return ids.map(id => ({ id, name: byName.get(id) || '' })).filter(x => x.name)
  }, [myRow, deals])

  // ONLY UNTIL SHE HAS AGREED. Once the day is confirmed the list is a record,
  // and a record that keeps growing on its own is not one.
  useEffect(() => {
    if (yOk) return
    const sawIt = new Set(yesterday.map(d => String(d.id)))
    const gone = new Set(yRemoved)
    const extra = tickedYesterday
      .filter(t => !sawIt.has(t.id))
      .map(t => ({ id: t.id, name: t.name, what: 'ticked off' }))
      .filter(a => !gone.has(keyOf(a.id, a.what)))
    if (!extra.length) return
    setYAdded(prev => {
      const next = extra.reduce((acc, a) => withAdded(acc, a), prev)
      return next.length === prev.length ? prev : next
    })
  }, [tickedYesterday, yesterday, yOk, yRemoved])

  const elsewhere = useMemo(() => deals
    .filter(d => meOfficerId
      ? d.assigned_credit_officer === meOfficerId
      : sameBroker(d.assigned_broker, brokerKey))
    // LODGED AND WAITING ON THE BANK, FOR CREDIT - 4 Dec 2026.
    //
    // This box drew nineteen of Katie's at 63, 49 and 48 days. Fabio: "I don't
    // understand why are we putting deals for 63 days, 48 days... anything
    // that is formal disappears... that box is really for the MIRs. So deals
    // that have been lodged, and then they're waiting to be approved. That's
    // the only thing that shows in that box for Katie, for Mel, and for
    // Dinisha."
    //
    // It was filtered on live() - not settled, not lost - which is a different
    // rule from the one her own list uses, so a deal that went formal weeks ago
    // stayed here with nothing for her to do. Her list and this box now ask the
    // same question. See waitingOnTheBank() in lib/credits-open-files.ts.
    //
    // A BROKER'S BOX IS NOT THIS BOX. His still shows anything outside the
    // business, because for him a valuation sitting for a fortnight is a phone
    // call. Hers is the lodgement window and nothing else.
    .filter(d => meOfficerId ? waitingOnTheBank(d) : live(d))
    .map(d => ({ deal: d, has: whoHasIt(d) }))
    // THE CLIENT ONES MOVED TO HER LIST - 19 Nov 2026.
    //
    // This box held 54 of Mellissa's deals, with-client and with-lender mixed
    // together, while the list below drew four. The client ones are hers to
    // chase, so they are a band on the list now - see stageOrClient(). Leaving
    // them here as well would put one deal in two boxes on one screen, which
    // is how a count stops being believed.
    //
    // A BROKER'S BOX IS UNCHANGED: his client deals are not on his list.
    .filter(x => x.has && x.has.holder !== 'us')
    .filter(x => !(meOfficerId && x.has!.holder === 'client')),
    [deals, meOfficerId, brokerKey])

  const board = planBoard(plans)
  const late = notTold(plans, now, today)
  const mineLate = late.find(l => l.officerId === meOfficerId)

  // WHAT IS ON SOMEBODY'S PLAN TODAY. One set, asked by both new views.
  const plannedIds = useMemo(() => {
    const out = new Set<string>()
    for (const p of plans) if (p.confirmedAt) for (const d of p.deals) out.add(d.id)
    for (const p of brokerPlans) if (p.confirmedAt) for (const id of p.dealIds) out.add(id)
    return out
  }, [plans, brokerPlans])

  // A BROKER'S FILES THAT CREDIT IS CARRYING, and whether the person carrying
  // one has put it in their day. The red chip is the whole point of the box.
  const withCredit = useMemo(() => deals
    .filter(d => sameBroker(d.assigned_broker, brokerKey))
    .filter(live)
    .map(d => ({ deal: d, credit: creditHasIt(d), stage: stageWaitingOn(d) }))
    .filter(x => x.credit && x.stage), [deals, brokerKey])

  // ---- the admin view -----------------------------------------------------
  const book = useMemo(() => {
    const all = deals.filter(live).map(d => ({ d, has: whoHasIt(d) })).filter(x => x.has)
    const us = all.filter(x => x.has!.holder === 'us')
    return {
      us: us.length,
      client: all.filter(x => x.has!.holder === 'client').length,
      lender: all.filter(x => x.has!.holder === 'lender').length,
      unplanned: us.filter(x => !plannedIds.has(x.d.id)).map(x => x.d),
    }
  }, [deals, plannedIds])

  const byBroker = useMemo(() => {
    // FACT FIND WAS COUNTED AND NEVER SHOWN.
    //
    // 12 Nov 2026. stageWaitingOn() returns 'Fact Find' as well as BC, LO and
    // Compliance, and the total counted all four while the line printed three.
    // So the row could read "BC 21 - LO 0 - Compliance 0" beside "22 with us".
    // A row that does not add up teaches people to distrust the whole panel.
    //
    // Counted by its own name now, and only the stages with something in them
    // are printed - two permanent noughts across two thirds of the line was
    // the other half of why nobody read it.
    const out = new Map<string, {
      name: string; stages: Record<string, number>; total: number
    }>()
    for (const d of deals.filter(live)) {
      const stage = stageWaitingOn(d)
      if (!stage) continue
      const key = String(d.assigned_broker || '').toLowerCase()
      if (!key) continue
      const row = out.get(key) || { name: named(key), stages: {}, total: 0 }
      row.stages[stage] = (row.stages[stage] || 0) + 1
      row.total++
      out.set(key, row)
    }
    return [...out.values()].sort((a, b) => b.total - a.total)
  }, [deals, brokerNames])

  const longest = useMemo(() => book.unplanned
    .map(d => ({ d, since: d.credit_assigned_at || d.created_at }))
    .sort((a, b) => new Date(a.since || 0).getTime() - new Date(b.since || 0).getTime())
    .slice(0, 5), [book.unplanned])

  const businessYesterday = useMemo(
    () => view === 'admin' ? finishedAcross(deals, yesterdayDate) : [],
    [deals, yesterdayDate, view])

  const brokerYesterday = useMemo(
    () => view === 'broker'
      ? finishedAcross(deals.filter(d => sameBroker(d.assigned_broker, brokerKey)), yesterdayDate)
      : [], [deals, brokerKey, yesterdayDate, view])

  // WHOLE DAYS. 4 Dec 2026 - it was rounded to one decimal, so a deal that had
  // been sitting a fortnight read "15.2 days". Nobody waits 15.2 days; a
  // decimal here reads as a measurement rather than a wait, and the tenth of a
  // day it buys is worth nothing to anybody reading the row.
  const daysSince = (v: any) => {
    const t = v ? new Date(v).getTime() : 0
    if (!t) return null
    return Math.max(0, Math.round((now.getTime() - t) / 86_400_000))
  }

  // ONE WRITE, THREE REASONS TO MAKE IT.
  //
  // 12 Nov 2026. The morning is three presses now, and all three land on the
  // same daily_plans row - so they go through one function rather than three
  // that each have their own idea of what the key is. See
  // lib/the-morning-three.ts for why they are separate at all.
  // HIS WHOLE BOOK, AND THE PART OF IT WORTH ASKING ABOUT.
  //
  // NOT `mine` above. That one deliberately leaves out whatever credit is
  // carrying, so a file is not counted twice on one screen. Where my deals are
  // is the opposite question - it exists to show him which of our credit team
  // is holding each file, which is what he currently rings up to ask.
  const wholeBook = useMemo(
    () => brokerKey ? deals.filter(d => sameBroker(d.assigned_broker, brokerKey)) : [],
    [deals, brokerKey])
  const askThisWeek = useMemo(
    () => askAbout(deals, brokerKey, sameBroker), [deals, brokerKey])

  // ---- the broker's three new questions - 3 Dec 2026 ----------------------
  //
  // Fabio, after I had drawn three versions of the wrong page: "this is to help
  // us manage the credi workload how they communicate what is comming so we can
  // manage the credit team." Every one of these answers that or is not here.
  // See lib/the-broker-morning.ts.

  /** His clients we have not started on. The whole signal, and a real button. */
  const toSend = useMemo(() => toSendUs(wholeBook).map(d => ({
    id: String(d.id), deal_name: d.deal_name, where: whereItIs(d),
  })), [wholeBook])

  /** Files his client is sitting on. NOBODY from this office is named on one. */
  const clientHas = useMemo(() => waitingOnTheClient(wholeBook), [wholeBook])

  /** The one line that replaced the whole "Where my deals are" box. */
  const myBook = useMemo(() => openBook(wholeBook, d => amountOf(d) || 0), [wholeBook])

  /**
   * WHAT WE FINISHED THIS WEEK - 4 Dec 2026.
   *
   * Fabio, on what a broker's right-hand side is for: "like the right hand
   * side saying we did this yesrfay or completed this week kind of thning."
   *
   * Monday to today, from the same three stamps "What we did yesterday" reads.
   * It is us reporting back; there is nothing in it to answer.
   */
  const finishedWeek = useMemo(
    () => view === 'broker' ? finishedBetween(wholeBook, mondayOf(now), today) : [],
    [wholeBook, now, today, view])

  /**
   * NO DEAL IS ON THIS SCREEN TWICE - 3 Dec 2026.
   *
   * The chase card below and the new client box are both "waiting on somebody
   * outside". Whatever the client box has named is taken out of the chase card,
   * so what is left there is the lender and the valuer. Fabio, on the old page:
   * Tavia De Ruvo appeared in two boxes at once, with two different answers
   * about who was holding her.
   */
  const chaseList = useMemo(() => {
    if (view !== 'broker') return elsewhere
    const named = new Set(clientHas.map(c => String(c.id)))
    return elsewhere.filter(x => !named.has(String(x.deal?.id)))
  }, [elsewhere, clientHas, view])
  const officerName = (id: any) =>
    officers.find(o => o.id === String(id ?? ''))?.name || ''

  async function save(patch: Record<string, any>): Promise<boolean> {
    // NOT YOUR DAY, NOT YOUR ANSWER. One guard, at the single door that every
    // press goes through, rather than a disabled attribute on each button -
    // a disabled button is a style, and this has to be a rule.
    if (readOnly) return false
    if (busy || (!meOfficerId && !brokerKey)) return false
    setBusy(true); setErr('')
    const row: Record<string, any> = { plan_date: today, updated_at: new Date().toISOString(), ...patch }
    if (meOfficerId) row.officer_id = meOfficerId
    else row.broker_key = brokerKey
    // A blocked policy returns no rows and no error, so the row is the proof.
    const { data, error } = await supabase.from('daily_plans')
      .upsert(row, { onConflict: meOfficerId ? 'officer_id,plan_date' : 'broker_key,plan_date' })
      .select('id')
    setBusy(false)
    if (error || !data?.length) {
      setErr(error?.message || 'That was not saved — nothing reached the database.')
      return false
    }
    return true
  }

  // 1 - WHAT SHE DID YESTERDAY. Her corrections are stored AS corrections,
  // never written over what the portal saw, so the two can be compared.
  async function confirmYesterday() {
    const when = new Date().toISOString()
    if (await save({
      yesterday_ok_at: when, yesterday_added: yAdded, yesterday_removed: yRemoved,
    })) setYOk(when)
  }

  // 3 - AND MANAGEMENT HEARS ABOUT IT. Not the brokers: Fabio, 12 Nov 2026,
  // "I never say tell the brokers, it's inform management."
  async function inform() {
    const when = new Date().toISOString()
    if (await save({ informed_at: when })) setInformed(when)
  }

  // 2 - AND THIS IS MY DAY.
  //
  // ABOVE THE LINE ONLY. What is below it is the queue, not the day, and
  // saving the queue as the plan is how a day became a book in the first
  // place. See splitAtLine() in lib/the-days-plan.ts.
  async function confirm() {
    const when = new Date().toISOString()
    if (await save({ deal_ids: todayIds, notes, on_it_now: onItNow, confirmed_at: when })) {
      setSaved(when)
      // AND WHAT WAS SENT, so the button goes quiet until something moves again.
      setDaySent({ dealIds: todayIds.map(String), notes, onItNow })
    }
  }

  // NOTHING ON A SATURDAY, AND NOTHING ON A PUBLIC HOLIDAY.
  //
  // Fabio, 23 Oct 2026: "there is weekends. So don't do that on the weekend.
  // So it's 7:30 Monday to Friday." Asked what a weekend should show, he chose
  // nothing at all - so the whole morning plan comes off the page and the
  // dashboard underneath carries on as normal. Without this, Saturday morning
  // tells four people they have not told the brokers their day, and keeps
  // counting how late they are until Monday. See lib/the-week.ts.
  // THE SCREEN IS NEVER BLANK. 15 Nov 2026.
  //
  // whyNoPlan() used to end this component right here, returning nothing at
  // all on a Saturday, Sunday or public holiday. That was fine while the
  // business dashboard still rendered underneath it. On 15 Nov that dashboard
  // was taken off every Today, and Fabio opened Katie's screen on a Sunday to
  // find nothing at all on it but the Viewing as strip.
  //
  // Fabio: "even if something has nothing there, Sunday pushes for Friday,
  // right?... I want all the boxes there. And if it's blank, it's blank, but
  // the boxes are there. The screen is never blank."
  //
  // He is right twice. An empty box says nothing is there, which is worth
  // knowing; a missing box says nothing at all. And lastWorkdayBefore() has
  // always answered Friday for a Sunday - the page was working that out
  // correctly and then throwing itself away.
  //
  // WHAT THE WEEKEND STILL TURNS OFF IS THE CHASING, which is the only reason
  // the blank page existed: "Saturday morning tells four people they have not
  // told the brokers their day, and keeps counting how late they are until
  // Monday." The boxes stay. Nobody is chased on a day they are not working.
  const noPlanToday = whyNoPlan(today)


  // TWO BOXES FOR CREDIT, ONE LIST FOR EVERYBODY ELSE.
  //
  // 16 Nov 2026. Fabio, watching the single list with a line through it as a
  // credit assessor would: "it's going to confuse my staff... as the credit
  // assessor is selecting the ones that they're doing today, that generates
  // the actual box that becomes, this is my day."
  //
  // Same order, same storage, same save - ticked still means above the line.
  // See components/PickTheDay.tsx.
  const DayComponent = view === 'credit' ? PickTheDay : MyDay

  const dayCard = (
    <DayComponent
      deals={drafted.map(d => ({ ...d, days: daysSince(d.since) })) as DayDeal[]}
      others={otherFiles
        .filter(d => !drafted.some(m => m.id === d.id))
        .map(d => ({ ...d, days: daysSince(d.since) })) as DayDeal[]}
      order={dayOrder}
      setOrder={setOrder}
      notes={notes}
      setNote={(id, text) => setNotes(n => withNote(n, id, text))}
      onItNow={onItNow}
      setOnItNow={setOnItNow}
      saved={saved}
      busy={busy}
      onConfirm={confirm}
      changed={dayHasChanged(daySent, { dealIds: todayIds.map(String), notes, onItNow })}
      heading={view === 'credit' ? 'Everything with you' : 'Today, in this order'}
    />
  )

  const teamBox = (
    <Card>
      <div className={CAP}>The team today</div>
      {board.length === 0 ? <div className={SOFT}>No credit assessors set up.</div> : board.map(r => {
        const l = late.find(x => x.officerId === r.officerId)
        return (
          <div key={r.officerId}
            className={`rounded-lg px-3 py-2.5 mb-1.5 last:mb-0 border-l-4 ${
              r.confirmedAt ? 'bg-done-bg border-done' : l?.level === 'flag' ? 'bg-chase-bg border-chase' : 'bg-line-soft border-faint'}`}>
            <div className="text-[13.5px] font-semibold">{r.name}{r.officerId === meOfficerId ? ' — you' : ''}</div>
            <div className="text-[11.5px] text-muted leading-snug">
              {r.confirmedAt
                ? `Told the brokers ${new Date(r.confirmedAt).toLocaleTimeString('en-AU', { timeZone: OFFICE, hour: 'numeric', minute: '2-digit' })} · ${r.count} deals`
                : l?.theirs || `${r.name} has not started yet`}
            </div>
          </div>
        )
      })}
    </Card>
  )

  // TELL MANAGEMENT, NOT WATCH THE TEAM.
  //
  // 12 Nov 2026. Fabio: "the team today, you don't need to show Mellissa and
  // anyone else. So a credit assessor just works on their file. There should
  // be something on the right-hand side that says to remind them to share
  // their day with management."
  //
  // The board of who has and has not told the brokers is a management view and
  // it stays on the admin screen. What an assessor needs here is whether SHE
  // has, and the button that does it is on the left.
  const where = whereSheIsUpTo({
    yesterdayOkAt: yOk, daySavedAt: saved, sentAt: informed,
  })
  const owed = stillOwed(where)

  // THREE - AND IT NEVER INVITES A PRESS IT WOULD REFUSE.
  //
  // 12 Nov 2026. Fabio: "there should be something on the right-hand side that
  // says to remind them to share their day with management... make it fucking
  // intuitive." The reminder is not a sentence telling her off - it is a list
  // of what is still owed and a button that says, truthfully, that nothing has
  // gone anywhere yet.
  const tellBox = (
    <Card>
      <div className={CAP}>3 &mdash; Inform management</div>
      {[
        { n: '1', label: 'Yesterday', done: where.yesterday, at: yOk },
        { n: '2', label: 'Today', done: where.today, at: saved },
      ].map(step => (
        <div key={step.n}
          className="flex items-center gap-2.5 py-2.5 border-b border-line-soft last:border-b-0">
          <span className={`w-5 h-5 rounded-full text-[11px] font-bold leading-5 text-center
            flex-none ${step.done ? 'bg-done text-white' : 'bg-line-soft text-faint'}`}>
            {step.done ? '\u2713' : step.n}
          </span>
          <span className="text-[12.5px] text-muted">
            <b className="text-ink font-semibold">{step.label}</b>
            {step.done && step.at
              ? ` — confirmed ${new Date(step.at).toLocaleTimeString('en-AU', { timeZone: OFFICE, hour: 'numeric', minute: '2-digit' })}`
              : ' — not confirmed'}
          </span>
        </div>
      ))}
      {where.sent ? (
        <div className="mt-3 text-[13px] text-done bg-done-bg border border-done-edge rounded-[10px]
          px-3 py-2.5 text-center font-semibold">
          &#10003; {where.label} &mdash;{' '}
          {new Date(informed!).toLocaleTimeString('en-AU', { timeZone: OFFICE, hour: 'numeric', minute: '2-digit' })}
        </div>
      ) : (
        <button onClick={() => void inform()} disabled={!where.ready || busy}
          className={`mt-3 w-full text-[13.5px] font-bold rounded-[10px] px-3 py-2.5 ${
            where.ready ? 'bg-ink text-page' : 'bg-line-soft text-faint border border-line'}`}>
          {busy ? 'Sending...' : where.label}
        </button>
      )}
      {owed.length > 0 && (
        <div className="mt-2 text-[11.5px] text-faint leading-relaxed">
          Still to do: {owed.join(', ').toLowerCase()}.
        </div>
      )}
    </Card>
  )

  // PRIORITY FOR THE WEEK. 19 Nov 2026 - see lib/the-weeks-priority.ts.
  //
  // Fabio: "I'd rather a new box that shows deals that are on our today and
  // they update as we update... just a box saying priority for the week."
  //
  // It is HER deals, lodging this week, and whether she has put each one in
  // her day. A deal the week is counting on that is not in anybody's day is
  // the one thing on this screen worth a box of its own.
  //
  // CREDIT ONLY. Fabio: "this is for Katie Mel and Dinsiha."
  const weekRows = useMemo(() => theWeeksPriority(
    drafted
      .filter(d => (d as any).thisWeek)
      .map(d => ({
        id: d.id,
        name: d.name,
        where: d.stage === WITH_THE_CLIENT && (d as any).why
          ? `With client \u00b7 ${(d as any).why}`
          : d.stage,
        days: daysSince(d.since),
      })),
    todayIds.map(String),
  ), [drafted, todayIds])

  const weekBox = view === 'credit' && (
    <div className="mb-3 rounded-xl border-[1.5px] border-ink bg-card overflow-hidden">
      <div className="flex items-center gap-2 bg-ink px-5 py-2.5">
        <span className="text-[10.5px] font-bold tracking-[0.08em] uppercase text-page">
          Priority for the week
        </span>
        <span className="flex-1" />
        <span className="text-[15px] font-extrabold text-page">{weekRows.length}</span>
      </div>
      <div className="px-5 py-3">
        {/* THE SCREEN IS NEVER BLANK. 15 Nov 2026, Fabio: "if it's blank, it's
          * blank, but the boxes are there." A week with nothing of hers in it
          * is an answer, and a box that vanishes is a box nobody trusts. */}
        {weekRows.length === 0 ? (
          <div className={SOFT}>{weekWords(weekRows)}</div>
        ) : (
          <>
            {weekRows.map(r => (
              <div key={r.id}
                className="flex items-start gap-2.5 py-2 border-b border-line-soft last:border-b-0">
                <div className="min-w-0">
                  <Link href={`/deals/${r.id}`}
                    className="block truncate text-[13px] font-semibold text-ink hover:underline">
                    {r.name}
                  </Link>
                  <div className="mt-[2px] text-[11.5px] tabular-nums text-faint">
                    {r.where}{r.days !== null ? ` \u00b7 ${r.days} days` : ''}
                  </div>
                </div>
                <span className="flex-1" />
                <span className={r.onToday ? WEEK_ON : WEEK_OFF}>
                  {r.onToday ? 'On today' : 'Not on today'}
                </span>
              </div>
            ))}
            {/* "YOU SAID" WAS NOT TRUE ON HER SCREEN - 4 Dec 2026.
                A broker or management set the lodgement week on the run-through.
                Katie did not, and the line read as though she had made a promise
                she was being held to. The box is hers to work; the week on it is
                somebody else's word. */}
            <p className="mt-2.5 text-[11px] leading-relaxed text-faint">
              These are the ones we are counting on to lodge this week. Moved to next
              week on the run-through and it drops off here by itself. Nothing to tidy up.
            </p>
          </>
        )}
      </div>
    </div>
  )

  // IT IS chaseList, NOT elsewhere - 4 Dec 2026.
  //
  // The list it DRAWS was narrowed so no deal sits on a broker's screen twice,
  // and this guard was left reading the old unfiltered count - so the box drew
  // itself with nothing in it and a zero on the heading: "ALSO WAITING ON
  // SOMEBODY OUTSIDE - 0". "The screen is never blank" means a box that says
  // something when it is empty, not a box that draws when it has nothing.
  // NOT ON A BROKER'S PAGE AT ALL - 4 Dec 2026.
  //
  // It was never on the mock. Fabio: "waiting on somebody outside. We never
  // build that on the mock. The mock is what we did yesterday and what we did
  // this week. That's it. Remove that section."
  //
  // And it was wrong as well as unwanted: its question mark said "deals with a
  // lender or a valuer, nobody here can move them" while the row underneath
  // read "With client" - because Waiting on your client only counts files with
  // DOCUMENTS outstanding, so a file sitting with a client for any other
  // reason fell through into this one. One box answering two questions, which
  // is the exact fault this page was rebuilt to stop.
  //
  // Credit and admin keep theirs. For them it duplicates nothing.
  const waitingBox = view !== 'broker' && chaseList.length > 0 && (
    <Card>
      {/* WHOSE DEALS. 12 Nov 2026: this counts only the deals of whoever is
        * signed in, while "Where the book is" four inches above counts the
        * whole team - and neither said so, so the two numbers looked like
        * they disagreed. They never did; they were answering different
        * questions with the same words. */}
      {/* A CHASE LIST, AND IT NEEDS AGES. 15 Nov 2026.
        *
        * These are the deals nobody inside the business can move - they are
        * with a client, a valuer or a lender. Only the broker can shift them,
        * which makes this a chase list rather than a status list.
        *
        * It said "Client" and nothing else. "Client" is a category. "Client,
        * 6 days" is a phone call. A broker chases on age, not on kind.
        *
        * OLDEST FIRST AND NOTHING RED. A deal eleven days with a valuer is
        * not his fault, and a red chip reads as though it were. The order
        * carries the same information without the accusation.
        * See lib/how-long-waiting.ts. */}
      {/* "CHASE THESE" BECAME TWO BOXES FOR A BROKER - 3 Dec 2026.
        *
        * "Waiting on somebody outside" was the client nearly every time, and
        * saying "somebody outside" when you mean the client is how the same
        * deal ended up in two boxes on one screen. The documents his client
        * owes us are their own box now, with the days on the row and a way to
        * ask again - see components/WaitingOnYourClient.tsx.
        *
        * WHAT IS LEFT HERE IS THE LENDER AND THE VALUER, which nobody inside
        * the business can move either, and which that box deliberately does not
        * cover. Anything already named above is filtered out below, so no deal
        * is on this screen twice. */}
      <div className={CAP}>
        {/* THE TITLE SAYS WHAT IS IN IT NOW. "Yours, with the lender" was true
            of everything from lodgement to settlement; this is the window
            between lodgement and formal, which is a different thing and the
            only thing she can act on. */}
        {/* No broker case any more - the box is credit's and admin's. */}
        {meOfficerId ? 'Lodged, waiting on the bank' : 'Your deals, waiting on someone else'}
        {' '}&mdash; {chaseList.length}
      </div>
      {oldestFirst(chaseList, r => r.deal, now).slice(0, 6).map(({ deal, has }) => (
        <Row key={deal.id}>
          <Link href={`/deals/${deal.id}`} className="flex-1 font-semibold hover:underline">{deal.deal_name}</Link>
          <span className={`${PILL} ${has!.style}`}>{has!.label}</span>
          <span className="whitespace-nowrap text-[11.5px] tabular-nums text-muted">
            {waitedWords(daysWaiting(deal, now))}
          </span>
        </Row>
      ))}
    </Card>
  )

  return (
    <div className="mb-6">
      {/* ONE GREETING A PAGE. 12 Nov 2026, Fabio: "Why there's so many
        * fucking good mornings?" On an admin page the greeting is rendered
        * once, above the week's bar, and this one stands down. */}
      {greeting && (
        <div className="mb-1 flex flex-wrap items-center gap-3">
          <h1 className="text-[22px] font-semibold">Good morning{meName ? ` ${meName.split(' ')[0]}` : ''}</h1>
          <span className={SOFT}>{dayMonth(today)}</span>
          {/* WHAT THIS PAGE IS FOR, IN ONE LINE - 4 Dec 2026.
            * A broker opens this once a morning and nothing on it said why it
            * exists. Every box explains itself; this explains the page. */}
          {view === 'broker' && (
            <span className="ml-auto flex items-center gap-2 rounded-full border border-line
                             bg-card px-3.5 py-1.5 text-[12.5px] text-muted">
              <span className="grid h-[17px] w-[17px] flex-none place-items-center rounded-full
                               border border-brand bg-info-bg text-[10px] font-extrabold text-brand-ink">
                ?
              </span>
              Send us your files. See what we did with them.
            </span>
          )}
        </div>
      )}

      {/* HALF PAST THREE. Credit only, on her own screen, and only once there
        * is something to answer for. See components/TheCheckIn.tsx. */}
      {meOfficerId && myPlanRow && nowIso && (
        <TheCheckIn
          officerId={meOfficerId}
          planDate={today}
          plan={myPlanRow}
          deals={deals}
          now={nowIso}
        />
      )}

      {/* WHY TODAY IS QUIET, said once, where the chasing used to be. */}
      {noPlanToday && (
        <p className="mb-3 mt-1 text-[12.5px] text-muted">
          Nothing to plan &mdash; it is {noPlanToday}. Below is {dayMonth(yesterdayDate)},
          the last day anybody was at work.
        </p>
      )}

      {/* A PUSH YOU MADE THAT NEVER ARRIVED.
        *
        * ABOVE EVERYTHING, because the whole fault is that she did not know.
        * It is not red at her - the software failed, not the person - so it
        * carries the same blue the portal uses for work in hand, and the words
        * say what happened and nothing about whose fault it was.
        *
        * Only shown to the person who pressed it, and only after an hour, on
        * the same clock the run-through chases on. */}
      {myStuckPushes.length > 0 && (
        <div className="mb-3 rounded-xl border border-info-edge bg-info-bg px-4 py-3">
          <div className={`${CAP} mb-2 text-info`}>
            {myStuckPushes.length === 1
              ? 'A push you made never arrived'
              : `${myStuckPushes.length} pushes you made never arrived`}
          </div>
          {myStuckPushes.map(s => (
            <div key={s.id}
                 className="flex flex-wrap items-center gap-2.5 border-b border-info-edge py-1.5
                            text-[13.5px] last:border-b-0">
              <Link href={`/deals/${s.id}`} className="font-semibold hover:underline">{s.name}</Link>
              <span className="text-[12px] text-muted">{s.line}</span>
              <span className="ml-auto whitespace-nowrap text-[11.5px] text-faint">
                pressed {dayMonthTime(s.at)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* WHAT THE PERSON THEMSELVES READS. Pointed on purpose: "not planned
          yet" sounds like untidiness, and this is about somebody waiting. */}
      {!noPlanToday && meOfficerId && !saved && mineLate && mineLate.level !== 'quiet' && (
        <div className={`mb-3 rounded-xl px-4 py-3 text-[13.5px] border ${
          mineLate.level === 'flag' ? 'bg-chase-bg border-chase-edge text-chase' : 'bg-info-bg border-info-edge text-info'}`}>
          <b>{mineLate.mine}</b>
        </div>
      )}
      {err && <div className="mb-3 rounded-xl px-4 py-3 text-[13.5px] bg-chase-bg border border-chase-edge text-chase">{err}</div>}

      <div className="flex gap-4 items-start flex-wrap lg:flex-nowrap">
        <div className="flex-1 min-w-[420px]">

          {view === 'credit' && (
            <YesterdayDid
              found={yesterday as any}
              deals={deals.map(d => ({ id: d.id, deal_name: d.deal_name }))}
              added={yAdded}
              removed={yRemoved}
              setAdded={setYAdded}
              setRemoved={setYRemoved}
              savedAt={yOk}
              busy={busy}
              ticked={tickedYesterday.map(t => t.id)}
              onConfirm={() => void confirmYesterday()}
              dayWords={dayMonth(yesterdayDate)}
            />
          )}
          {/* MANAGEMENT CHANGED YOUR ORDER.
            *
            * 12 Nov 2026, Fabio: "Credit never disagrees with the order... if
            * I give the order, they follow the order." And 14 Nov, on what she
            * does about it: "I don't want her to have to agree to it... she
            * does confirm that she understands the changes."
            *
            * So Got it means SEEN. Her day keeps whatever tick it had and
            * there is nothing to accept. It sits above the three presses
            * because it is part of the day she was already going to answer,
            * not a notification beside it. See components/TheOrderCame.tsx. */}
          {view === 'credit' && !readOnly && meOfficerId && myRow && (
            <TheOrderCame plan={myRow} hers={(myRow?.dealIds || []).map(String)}
              officerId={meOfficerId} onSeen={() => window.location.reload()} />
          )}
          {view === 'credit' && dayCard}

          {/* THE MONDAY ASK, AND IT IS THE WHOLE POINT OF THIS PAGE.
            *
            * 12 Nov 2026, mocked and approved. His answers are exactly what
            * fills the Simplify Finance Brokers section of the run-through -
            * same three buttons, same three answers, written by the same
            * function. Nobody types anything twice.
            * See components/BrokerWeek.tsx and lib/the-brokers-monday.ts. */}
          {/* SEND US A FILE - 3 Dec 2026, and it is the top of the page.
            *
            * Fabio, describing the page he wanted after I had drawn three he
            * did not: "Justin logs in he see a list of his clients and he sends
            * the file to us."
            *
            * The button is not new - components/WhoIsDoingTheBc.tsx has had it
            * on the deal page since 27 September, one deal at a time, so a
            * broker with four unsent files opened four deals. Here it is the
            * list, and the list IS the signal: no date typed, no promise made,
            * a real file landing in our queue. */}
          {view === 'broker' && toSend.length > 0 && (
            <div className="mb-3 rounded-xl border-2 border-ink bg-card px-4 py-3.5">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[15.5px] font-bold tracking-[-.2px] text-ink">Send us a file</span>
                <span className="rounded-full bg-ink px-2 py-px text-[12px] font-extrabold text-page">
                  {toSend.length}
                </span>
                <WhatIsThisBox says="Your deals that have not been sent to credit yet." />
              </div>
              <p className="mb-2.5 text-[12.6px] text-muted">
                Your clients we have not started on. One press puts it in front of credit today.
              </p>
              {/* YOU SEE WHAT HE SEES - 4 Dec 2026.
                *
                * This box used to swap itself for a grey summary when somebody
                * was viewing as him. Fabio: "I see what he sees. Otherwise
                * there's no fucking point of me seeing what he sees if I'm
                * seeing different things."
                *
                * He is right, and the rule was already written in save() forty
                * lines up: one guard at the single door every press goes
                * through, never a different screen. The box is identical; the
                * send refuses. */}
              <SendUsAFile deals={toSend} readOnly={readOnly} whose={meName}
                onSent={() => window.location.reload()} />
            </div>
          )}

          {/* ONE BOX, NOT TWO - 4 Dec 2026. There was a second copy of this
            * drawn for anybody viewing as him, with its own wording, which is
            * how "It is Monday" survived on a Thursday after the real box had
            * been reworded. Same box now; the answer refuses. */}
          {view === 'broker' && <BrokerWeek deals={askThisWeek} readOnly={readOnly} />}

          {/* "WHERE MY DEALS ARE" CAME OFF THIS PAGE - 3 Dec 2026.
            *
            * It drew his book by stage, with a row per deal naming the credit
            * officer on it. Two faults, one box.
            *
            * It showed three of the portal's thirteen stages - only the ones he
            * happened to have deals in - so an empty Compliance looked exactly
            * like a Compliance that does not exist. And it named the credit
            * officer on files the CLIENT was sitting on: Tavia De Ruvo read
            * "Mellissa Sedin has it, since 30 Oct" beside a box on the same
            * screen saying the same deal had been with the client 34 days.
            * Fabio: "if something is 'with client' it cant show with melissa as
            * it looks like shes not doing her job."
            *
            * Asked whether it should be fixed or removed: "if justin or keanan
            * need to know hwere a deal is at they can click 'delas' correct?...
            * that section shouldnt exist do you agree". Deals draws it properly,
            * with every stage, a filter and a search. So it is one line and a
            * link, at the bottom of this column. */}

          {/* NO DAY LIST FOR A BROKER. 15 Nov 2026.
            *
            * Credit has one because the business assigns them a day and they
            * confirm it. Nobody assigns Keanen a day - he is self-employed.
            * So it was a to-do list he had to maintain himself, on a screen
            * that should be read rather than managed. */}
          {view === 'broker' && (
            <Card>
              {/* 15 Nov 2026: was "With credit today - your files on somebody's plan",
                which does not say whose files or what is happening to them. This
                card exists to stop the "is anyone actually on this?" phone call.

                3 Dec 2026: and it is "Files we are working on" now. Fabio, on
                the old wording: "'habe not finish' too negative files we are
                working on". A file on somebody's desk is work in progress, not
                a thing we have failed to finish. */}
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[15.5px] font-bold tracking-[-.2px] text-ink">
                  Files we are working on
                </span>
                <span className="rounded-full border border-line bg-page px-2 py-px
                                 text-[12px] font-extrabold text-muted">{withCredit.length}</span>
                <WhatIsThisBox says="Files you have sent us that we are working on." />
              </div>
              <p className="mb-2 text-[12.6px] text-muted">
                Sent, and on somebody&rsquo;s desk. Flag one if it has to jump the queue.
              </p>
              {withCredit.length === 0
                ? <div className={SOFT}>We are not carrying anything of yours.</div>
                : withCredit.map(({ deal, credit, stage }) => (
                  <Row key={deal.id}>
                    <Link href={`/deals/${deal.id}`} className="flex-1 font-semibold hover:underline">{deal.deal_name}</Link>
                    <span className={SOFT}>{credit!.name}</span>
                    <span className={SOFT}>{stage}</span>
                    <span className={plannedIds.has(deal.id) ? PILL_OK : PILL_NOT}>
                      {plannedIds.has(deal.id) ? 'On their plan' : 'Not on today’s plan'}
                    </span>
                    {/* ASK FOR THIS ONE NEXT. 27 Oct 2026, Catherine's item 2.
                        It belongs here because this box is already the list of
                        your files somebody else is carrying - the exact moment
                        a broker thinks "that one, today". One a day; see
                        lib/a-slot-each.ts. */}
                    {brokerKey && (
                      <AskForThisNext deal={deal} deals={deals} brokerKey={brokerKey}
                        onDone={() => window.location.reload()} />
                    )}
                  </Row>
                ))}
            </Card>
          )}

          {/* WAITING ON YOUR CLIENT - 3 Dec 2026.
            *
            * The box that fixes the fault at the top of this file. A file his
            * client is sitting on is not credit being slow, so it is counted
            * here, with nobody from this office named on it, and it is counted
            * nowhere else on the page. See lib/the-broker-morning.ts.
            *
            * RED AT A FORTNIGHT - Fabio's number, asked for and given: "2
            * weeks". */}
          {view === 'broker' && clientHas.length > 0 && (
            <div className="mb-3 rounded-xl border border-chase-edge bg-card px-4 py-3.5">
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[15.5px] font-bold tracking-[-.2px] text-ink">
                  Waiting on your client
                </span>
                <span className="rounded-full border border-chase-edge bg-chase-bg px-2 py-px
                                 text-[12px] font-extrabold text-chase">{clientHas.length}</span>
                <WhatIsThisBox says="We asked the client for documents and nothing has come back. Red at two weeks." />
              </div>
              <p className="mb-2 text-[12.6px] text-muted">
                Nobody here can move these. Only you can ask.
              </p>
              <WaitingOnYourClient rows={clientHas} />
            </div>
          )}

          {/* AND THE LINE THAT REPLACED A WHOLE BOX. Everything "Where my
            * deals are" was actually telling him, in a sentence, beside the
            * page that does it properly. */}
          {view === 'broker' && myBook.count > 0 && (
            <p className="mb-3 px-1 text-[13.5px] text-muted">
              <b className="text-ink">
                {myBook.count} deal{myBook.count === 1 ? '' : 's'} open
                {myBook.total > 0 ? `, ${shortMoney(myBook.total)}` : ''}.
              </b>{' '}
              <Link href="/deals" className="font-bold text-brand-ink hover:underline">
                See them all on Deals &rarr;
              </Link>
            </p>
          )}

          {/* THREE ADMIN PANELS WENT FROM HERE ON 12 Nov 2026.
            *
            * Where the book is this morning, With us and on nobody's plan, and
            * By broker. Fabio, looking at his own Today page: "all these data,
            * I don't know if I like it. It's just a data overload... Live
            * deals 130, fact find 13. It's just a waste of time."
            *
            * He is right, and the reason is sharper than taste: none of the
            * three was a thing you could do anything about at 9am. Counting
            * the book is what Pipeline is for; counting what lodged is what
            * Lodged and settled is for. Today is for running today - the
            * meeting, the target, and the team. See components/RunThrough.tsx.
            *
            * The one number worth acting on is still here: somebody carrying
            * far more than the team average, which shows as one line and only
            * when it is true. */}
        </div>

        <div className="w-full lg:w-[330px] lg:flex-none">
          {/* WHAT WE DID, ON THE RIGHT - 4 Dec 2026.
            *
            * These two were approved on the mock as the right-hand column and
            * I built one of them, in the wrong column. Fabio: "see this si what
            * we mocked!!!!! stop not copying the Mock!!!"
            *
            * The page reads left to right: what you do, then what we have done.
            * Putting our half underneath his made it look like more of his
            * list. */}
          {view === 'broker' && (
            <Card>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[15.5px] font-bold tracking-[-.2px] text-ink">
                  What we did yesterday
                </span>
                {brokerYesterday.length > 0 && (
                  <span className="rounded-full border border-done-edge bg-done-bg px-2 py-px
                                   text-[12px] font-extrabold text-done">{brokerYesterday.length}</span>
                )}
                <WhatIsThisBox says="What we did on your files yesterday." align="right" />
              </div>
              {brokerYesterday.length === 0
                ? <div className={SOFT}>Nothing closed on {dayMonth(yesterdayDate)}.</div>
                : brokerYesterday.slice(0, 8).map((y, i) => (
                  <Row key={i}>
                    <span className="text-done">&#10003;</span>
                    <Link href={`/deals/${y.id}`} className="flex-1 font-semibold hover:underline">{y.name}</Link>
                    <span className={SOFT}>{y.what}{y.who ? ` · ${y.days !== null ? `${y.days} days on ` : ''}${y.who}` : ''}</span>
                  </Row>
                ))}
            </Card>
          )}

          {/* AND THE WEEK. Monday to today, the same three stamps. */}
          {view === 'broker' && (
            <Card>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[15.5px] font-bold tracking-[-.2px] text-ink">
                  What we finished this week
                </span>
                {finishedWeek.length > 0 && (
                  <span className="rounded-full border border-done-edge bg-done-bg px-2 py-px
                                   text-[12px] font-extrabold text-done">{finishedWeek.length}</span>
                )}
                <WhatIsThisBox says="Your files we finished and handed back this week." align="right" />
              </div>
              {finishedWeek.length === 0
                ? <div className={SOFT}>Nothing of yours has come back to you yet this week.</div>
                : finishedWeek.slice(0, 8).map((y, i) => (
                  <Row key={i}>
                    <span className="text-done">&#10003;</span>
                    <Link href={`/deals/${y.id}`} className="flex-1 font-semibold hover:underline">{y.name}</Link>
                    <span className={SOFT}>{y.what}{y.who ? ` · ${y.who}` : ''}</span>
                  </Row>
                ))}
            </Card>
          )}
          {/* START SOMETHING. 12 Nov 2026, Fabio: the New deal card button
            * "must work" - so it opens the form rather than dropping somebody
            * on the deals list to hunt for it. See app/(app)/deals/page.tsx. */}
          {/* DRAWN WHILE YOU WATCH, AND INERT - 4 Dec 2026. It used to vanish
            * for the viewer, which is one more way his page was not his page.
            * The button is there; following it would open a new deal under
            * YOUR name, so while viewing it is a span and not a link. */}
          {view === 'broker' && (
            <Card>
              <div className={CAP}>Start something</div>
              {/* IT HAS TO LOOK DELIBERATE, NOT BROKEN - 4 Dec 2026.
                  A washed-out blue block that does nothing when pressed reads
                  as a bug: "the new dual card doesn't fucking work". So it is
                  plainly a disabled control, and the line underneath says
                  whose it is rather than leaving it to a hover. */}
              {readOnly ? (
                <>
                  <span className="inline-block cursor-default rounded-[9px] border border-line
                                   bg-page px-3.5 py-2 text-[12.5px] font-bold text-faint">
                    + New deal card
                  </span>
                  <p className="mt-2 text-[11.5px] text-faint">
                    Only {meName.split(' ')[0] || 'they'} can start one of their own.
                  </p>
                </>
              ) : (
              <Link href="/deals?new=1"
                className="inline-block rounded-[9px] bg-brand-ink px-3.5 py-2 text-[12.5px]
                           font-bold text-page">
                + New deal card
              </Link>
              )}
              <p className="mt-2 text-[11.5px] text-faint">
                It lands on your name and in our queue.
              </p>
            </Card>
          )}
          {/* THE CREDIT ROSTER IS NOT A BROKER'S BUSINESS. 15 Nov 2026.
            *
            * teamBox names every credit assessor and whether she has told the
            * brokers her day yet. It reached a broker only because this line
            * said "credit gets one box, everybody else gets the other" - a
            * default nobody chose. A self-employed broker should not be shown
            * who on your team is behind. */}
          {view === 'credit' ? tellBox : view === 'admin' ? teamBox : null}
          {weekBox}
          {waitingBox}
        </div>
      </div>
    </div>
  )
}
