"use client"
import { useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { checkedWrite } from '@/lib/checked-write'
import { orderPatch, orderFrom, moveBy, takeOff, putOn } from '@/lib/the-order-from-above'
import { trackingOf, markPatch, movedCount, type Mark } from '@/lib/the-credit-day'
import { dealMatches } from '@/lib/deal-search'
import { OFFICE } from '@/lib/same-date-everywhere'
import { moveWords } from '@/lib/the-credit-morning'
import FlagItUrgent from '@/components/FlagItUrgent'
import { brokerColour, chipStyle } from '@/lib/deal-labels'

// MANAGEMENT SETS THE ORDER.
//
// 12 Nov 2026. Fabio: "the brokers and admin always dictate for Katie and Mel
// what they want to be done first." And on what happens next: "Credit never
// disagrees with the order... if I give the order, they follow the order."
//
// SO THERE IS NO ACCEPT AND NO DECLINE. The only question the whole loop asks
// is whether she has seen it. Her day is not un-ticked and she is not made to
// agree to anything - 14 Nov, Fabio: "I don't want her to have to agree to it."
//
// IT IS HER OWN LIST, REORDERED. Not a day invented for her. Three of her own
// files moved to the top, which is what the instruction actually is.
//
// THE NOTE IS OPTIONAL. 14 Nov: "I think the option to tell them why, but I
// don't want it to be obligatory." A reason turns an instruction into a
// handover, so it is offered first and never demanded.
// WHOSE FILE IS IT - 3 Dec 2026.
//
// Her rows have always said the client and the stage and never said which
// broker the file belongs to. Fabio: "how we can idnetify on credit list whos
// the broker on file." So when Katie needs an answer she had to open the file
// to find out who to ring.
//
// IT IS THE BOARD'S COLOUR, NOT A NEW ONE. brokerColour() is what the Deals
// board paints a card with, so a broker is the same colour here, there and
// everywhere else. After a week nobody reads the name, they read the colour.
//
// FIRST NAME ONLY. The row is already carrying a tick, a flag, a stage, a move
// menu and a take off - and there is only one Kylie.
function BrokerChip({ k, names, colours }: {
  k?: string
  names: Record<string, string>
  colours: Record<string, string>
}) {
  const key = String(k || '').trim().toLowerCase()
  // NO KEY, NO CHIP. A file with no broker on it is a fact, and an empty grey
  // box that says nothing is worse than the gap it fills.
  if (!key) return null
  const full = names[key] || key
  const first = full.split(/\s+/)[0] || full
  return (
    // SOLID, NOT TINTED. Both lists sit on a wash - the Today column is pale
  // blue and her other open files sit on the page colour - and an 8% tint laid
  // over a wash mixes into a muddy band. See chipStyle() in lib/deal-labels.ts.
  <span title={full} style={chipStyle(brokerColour(key, colours), true)}
          className="flex-none rounded-[6px] border px-[6px] py-px text-[10.5px] font-extrabold">
      {first}
    </span>
  )
}

const ARROW = 'rounded-[3px] border border-line bg-page px-[4px] py-[2px] text-[8px] leading-none text-faint'

export default function SetHerOrder({ officerId, name, planDate, plan, deals, me, onDone,
  others = [], framed = true, history = [], flags = {}, myKey = '', myAsk = null,
  brokerNames = {}, brokerColours = {}, isToday = false, dayWords = 'that day',
  takenElsewhere = [] }: {
  officerId: string
  name: string
  /**
   * THE DAY THIS COLUMN IS. 3 Dec 2026, and the reason this prop exists.
   *
   * It used to take the date off `plan.plan_date`. A credit officer who has not
   * set her day has no row, so there was no date, so the upsert sent none and
   * the database refused: "null value in column plan_date violates not-null
   * constraint". Kylie saw it trying to set Katie's order - and Katie, who had
   * set nothing, was exactly the person she most needed to direct.
   *
   * The date now comes from the server, like every other date on this page.
   */
  planDate: string
  /** Her daily_plans row for this date, or null if she has none yet. */
  plan: any
  /** Her open deals, newest order irrelevant - this is what can be ordered. */
  deals: Array<{ id: string; deal_name?: string; where?: string; broker?: string }>
  me: { id?: any; name?: any }
  onDone: () => void
  /** The other assessors, so a file can be handed over from the row it is on.
    * 18 Nov 2026 - "so we can see credits queue and reallocate." Empty on the
    * deal card, where there is no second column to move it to. */
  others?: Array<{ id: string; name: string }>
  /** False inside the Credit band, which brings its own card and has the width
    * to show every open file without a scroller inside a scroller. */
  framed?: boolean
  /** Her earlier days, so a deal can say how many of them carried it. Nobody
    * types "moved 3 times" - see movedCount() in lib/the-credit-day.ts. */
  history?: any[]
  /** The live urgent asks, by deal id. Drawn here and now SET here too - see
    * components/FlagItUrgent.tsx and lib/a-slot-each.ts. */
  flags?: Record<string, { by: string; why: string }>
  /** The viewer's own broker key, or '' for somebody who carries no files.
    * 3 Dec 2026: this is what lets Fabio, Kylie and Mark mark one from the band
    * instead of from a broker screen the portal never gives them. */
  myKey?: string
  /** The deal the viewer's one slot is on today, wherever it is. */
  myAsk?: { id: string; name: string; why: string } | null
  /** Whether this column is today. The other two are a different question -
    * see the words below. 3 Dec 2026. */
  isToday?: boolean
  /** "Friday", "Monday" - for the sentence an empty column carries. */
  dayWords?: string
  /**
   * ALREADY ON ONE OF HER OTHER DAYS - 4 Dec 2026.
   *
   * Fabio: "If I allocate a cliebnt on today they shouldnt be visieable on the
   * next day."
   *
   * Rochelle Lyle was on Katie's Today and still sitting in Monday's list of
   * files to add. Each column only knew about its own day, so a file given to
   * her for Friday looked unallocated on Monday - and adding it there would
   * have put one deal on two days, which is two people's idea of when it is
   * being done.
   */
  takenElsewhere?: string[]
  /** broker key -> their name, for the chip on the row. 3 Dec 2026. */
  brokerNames?: Record<string, string>
  /** broker key -> their colour, the same one the Deals board uses. */
  brokerColours?: Record<string, string>
}) {
  const supabase = createSupabaseBrowser()
  const [marks, setMarks] = useState<Record<string, Mark>>(trackingOf(plan))
  // THE SEARCH FABIO ASKED FOR, 3 Dec. There has never been one here: Katie has
  // 52 open files and the only way to find one was to scroll past the other 51.
  const [look, setLook] = useState('')
  const existing = orderFrom(plan)
  // WHAT IS SAVED RIGHT NOW, so the button can tell whether you changed
  // anything. One expression, used to seed the state and to compare against it
  // - two copies of this would drift and the button would lie.
  /**
   * AN ORDER REORDERS HER DAY. IT DOES NOT REPLACE IT - 4 Dec 2026.
   *
   * Katie's Friday had eight files on it. An order was sent at 8:52 naming
   * three - and those three were literally the first three of the eight, in
   * the same sequence. It was "do these first".
   *
   * This line read the order as her whole day, so the other FIVE vanished off
   * the screen. Still on the row in the database, drawn nowhere, counted by
   * nothing. Fabio, comparing his screen with Kylie's for two hours: "Katie
   * doesn't have 3 deals to do today. She has fucking 5."
   *
   * He was right and I spent that time guessing at caches and permissions.
   * The proof was one row: deal_ids had eight, order_from.dealIds had the
   * first three of them.
   *
   * SO IT IS THE ORDER, THEN THE REST OF HER DAY. The named ones first, in the
   * order somebody put them in, and then everything else she was already
   * carrying. Nothing on her day can be made invisible by somebody sending an
   * order about part of it.
   */
  const savedIds: string[] = (() => {
    const hers: string[] = (plan?.deal_ids || []).map((x: any) => String(x)).filter(Boolean)
    const told: string[] = (existing?.dealIds || []).map((x: any) => String(x)).filter(Boolean)
    if (told.length === 0) return hers
    const named = new Set(told)
    // An order may name a file that has since come off her day; it is dropped
    // rather than resurrected, because her day is the list of record.
    const onHerDay = hers.length ? told.filter(id => hers.includes(id)) : told
    return [...onHerDay, ...hers.filter(id => !named.has(id))]
  })()
  const [ids, setIds] = useState<string[]>(savedIds)
  const [note, setNote] = useState(existing?.note || '')
  // HER FIRST NAME. The box is hers and it should say so in the way anybody
  // in the office would - "Katie", not "Katie Amos's order".
  const first = String(name || '').trim().split(/\s+/)[0] || String(name || '')
  // WHEN SHE SET IT HERSELF, or empty when she has not been in yet. This is
  // the difference between "Katie has not set her day" and "she set this at
  // 9:55 am", and it is the same informed_at the band above reads.
  const setItAt = plan?.informed_at
    ? new Date(plan.informed_at).toLocaleTimeString('en-AU',
        { timeZone: OFFICE, hour: 'numeric', minute: '2-digit' })
    : ''
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [moving, setMoving] = useState<string | null>(null)
  // WHICH ROW HAS ITS MOVE MENU OPEN. 18 Nov 2026 - see the row below.
  const [movingOpen, setMovingOpen] = useState<string | null>(null)
  // HER OTHER OPEN FILES IS SHUT UNTIL IT IS ASKED FOR - 3 Dec 2026.
  //
  // Fabio: "se how the choice of clients is overpowering it looks stupid." It
  // was a 296px box holding her whole book, drawn three times across, on a band
  // where the actual day is two lines. The picker was most of the screen and
  // the day was a footnote.
  const [picking, setPicking] = useState(false)

  // HANDING A FILE TO THE OTHER ASSESSOR.
  //
  // The route already existed and already does the hard part - it carries the
  // open stages across and leaves a finished BC credited to whoever wrote it.
  // See app/api/reassign-credit-officer/route.ts.
  //
  // QUIETLY. 18 Nov 2026, asked whether she should be emailed about it: "we
  // spoken about this you have a warning sign on their Today."
  async function moveTo(dealId: string, creditOfficerId: string) {
    setMoving(dealId); setProblem('')
    try {
      const res = await fetch('/api/reassign-credit-officer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId, creditOfficerId, quiet: true }),
      })
      const data = await res.json()
      if (!data.ok) { setProblem(data.error || 'Not moved.'); setMoving(null); return }
      setIds(x => takeOff(x, dealId))
      onDone()
    } catch (e: any) {
      setProblem(e?.message || 'Not moved.')
    }
    setMoving(null)
  }

  // TICKING A BOX IS ITS OWN WRITE, and it happens the moment it is pressed.
  // Fabio, 3 Dec: "I like the tick boxes". A tick that waits for Send is a tick
  // somebody pressed and lost.
  async function tick(dealId: string) {
    const was = marks[dealId] === 'done'
    const patch = markPatch({ ...plan, tracking: marks }, dealId, was ? null : 'done')
    setMarks(patch.tracking as Record<string, Mark>)
    const trouble = await checkedWrite(
      supabase.from('daily_plans').upsert(
        { officer_id: officerId, plan_date: planDate, deal_ids: ids, ...patch },
        { onConflict: 'officer_id,plan_date' }),
      'That tick')
    if (trouble) { setProblem(trouble); setMarks(marks) }
  }

  // HAVE YOU ACTUALLY CHANGED ANYTHING. Same list in the same order and the
  // same note means there is nothing to send her, and a live button that writes
  // a row and un-sees her day for no reason is worse than a dead one.
  const changed = note !== (existing?.note || '')
    || ids.length !== savedIds.length
    || ids.some((id, i) => String(id) !== String(savedIds[i]))

  const byId = new Map(deals.map(d => [String(d.id), d]))
  const chosen = ids.map(id => byId.get(id)).filter(Boolean) as typeof deals
  // A FILE ON ANOTHER OF HER DAYS IS NOT A FILE TO ADD. Not greyed out, not
  // marked - gone. It already has a day.
  const onAnotherDay = new Set((takenElsewhere || []).map(String))
  const rest = deals.filter(d =>
    !ids.includes(String(d.id)) && !onAnotherDay.has(String(d.id)))
  const found = look.trim() ? rest.filter(d => dealMatches(d, look.trim())) : rest

  async function send() {
    setBusy(true); setProblem('')
    const patch = orderPatch(me, ids, note)
    // Her row may not exist yet today, so this is an upsert on the same key the
    // rest of the screen uses. A blocked policy returns no rows and no error -
    // see lib/checked-write.ts, which is why this is not a bare await.
    const trouble = await checkedWrite(
      supabase.from('daily_plans').upsert(
        { officer_id: officerId, plan_date: planDate, ...patch },
        { onConflict: 'officer_id,plan_date' }),
      'The order')
    setBusy(false)
    if (trouble) { setProblem(trouble); return }
    onDone()
  }

  return (
    <div className={framed
      ? 'mb-3 rounded-xl border-2 border-ink bg-card px-4 py-3.5'
      : 'mt-2'}>
      {/* IT IS HER DAY, NOT YOURS - 3 Dec 2026.
        *
        * Fabio: "whats the button 'send the order' is for?????? I htought the
        * credit girls show their day and we at amdin change if we wnat??"
        *
        * He is right, and every word on this box said otherwise. "What you
        * want first" and "Nothing chosen yet. Pick from her open files below"
        * both read as an instruction to build her day from scratch. She builds
        * it; you change it. So the heading names whose day it is and which day,
        * and the empty state says the thing that is actually true - she has not
        * been in yet. */}
      <div className="mb-1 flex items-center gap-2">
        {/* THE COLUMN ALREADY SAYS WHICH DAY IT IS - "Today · Thu" sits
            directly above this. Repeating it here is the same word twice in
            two lines, so this line only says whose day it is. */}
        <span className="text-[13px] font-bold text-ink">
          {framed ? <>{first}&rsquo;s order</>
            : isToday ? <>{first}&rsquo;s day</>
            : <>{first}&rsquo;s {dayWords}</>}
        </span>
        {setItAt && (
          <span className="text-[11px] text-faint">she set this at {setItAt}</span>
        )}
        {chosen.length > 0 && (
          <span className="ml-auto text-[10.5px] text-faint">move with the arrows</span>
        )}
      </div>
      {chosen.length === 0 && (
        <p className="mb-2.5 mt-0 text-[12px] leading-relaxed text-muted">
          {isToday
            ? <><b className="text-ink">{first} has not set her day yet.</b> You can start it for
                her, or leave it.</>
            : <><b className="text-ink">Nothing set for {dayWords}.</b> Only worth setting if
                something has to happen on the day.</>}
        </p>
      )}

      {problem && (
        <p className="mb-2 rounded-lg border border-chase-edge bg-chase-bg px-3 py-1.5
                      text-[12.5px] text-chase">{problem}</p>
      )}

      {/* HER ORDER HAS ITS OWN SCROLL, AND SO DO HER OTHER OPEN FILES.
          18 Nov 2026, Fabio: "you're actually scrolling the whole sides for
          Melissa and Katie on both sections... That should be independent from
          each other." Two boxes, two scrollbars, neither moving the other -
          and the chapter is the same height either way. */}
      <div className={framed ? '' : 'max-h-[268px] overflow-y-auto'}>
      {chosen.map((d, i) => (
        <div key={d.id} className="flex items-center gap-2.5 border-b border-line-soft py-1.5
                                   text-[13px] last:border-b-0">
          <span className="flex flex-none flex-col gap-px">
            <button type="button" className={ARROW}
                    onClick={() => setIds(x => moveBy(x, d.id, -1))}>▲</button>
            <button type="button" className={ARROW}
                    onClick={() => setIds(x => moveBy(x, d.id, 1))}>▼</button>
          </span>
          {/* THE TICK. Its own question, separate from the order. 3 Dec 2026. */}
          <button type="button" onClick={() => void tick(String(d.id))}
                  aria-label={marks[String(d.id)] === 'done' ? 'Not finished after all' : 'Finished'}
                  className={`grid h-[15px] w-[15px] flex-none place-items-center rounded-[4px]
                              border ${marks[String(d.id)] === 'done'
                                ? 'border-done bg-done text-white' : 'border-field bg-card'}`}>
            {marks[String(d.id)] === 'done' && (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={4}
                   strokeLinecap="round" strokeLinejoin="round" className="h-2 w-2">
                <path d="m5 13 4 4L19 7" /></svg>
            )}
          </button>
          {/* ONE LINE A ROW, SO FIVE FIT WITHOUT SCROLLING.
              18 Nov 2026. Adding Dinisha gave every row a SECOND move button,
              the pair ate about 240px of a 640px column, and the client name
              wrapped onto four lines - Fabio: "we should be able to see five
              without having to scroll. Five is a normal day."
              So the moves fold into one menu. A fourth assessor costs the row
              nothing, and the name keeps the width. */}
          <BrokerChip k={(d as any).broker} names={brokerNames} colours={brokerColours} />
          <span className="min-w-0 flex-1">
            <span className={`block truncate font-semibold ${
              marks[String(d.id)] === 'done' ? 'text-faint line-through' : ''}`}
                  title={d.deal_name}>{d.deal_name}</span>
            {(flags[String(d.id)] || movedCount(history, d.id, planDate) > 0) && (
              <span className="block text-[10.5px] text-faint">
                {flags[String(d.id)] && (
                  <span title={flags[String(d.id)].why}>
                    asked for by {flags[String(d.id)].by}
                  </span>
                )}
                {movedCount(history, d.id, planDate) > 1 && (
                  <span className="ml-1 rounded-full border border-line px-1.5 font-bold">
                    moved {movedCount(history, d.id, planDate)} times
                  </span>
                )}
              </span>
            )}
          </span>
          {/* THE FLAG IS RED, IT IS A FLAG, AND IT CAN BE PRESSED. 3 Dec 2026.
              It used to be drawn here and set on the deal page, on a card that
              only a broker's Today draws - which is every screen except the one
              management uses. Fabio: "what if i want to click a flag to say this
              is urgent". One slot per broker per day - lib/a-slot-each.ts. */}
          <FlagItUrgent dealId={String(d.id)} dealName={String(d.deal_name || '')}
            flag={flags[String(d.id)] || null} myKey={myKey}
            mine={Boolean(myAsk && String(myAsk.id) === String(d.id))}
            alreadyOn={myAsk} onDone={onDone} />
          <span className="text-[11px] text-faint">{d.where}</span>
          {others.length > 0 && (
            <span className="relative flex-none">
              <button type="button" disabled={moving === d.id}
                      onClick={() => setMovingOpen(x => (x === d.id ? null : d.id))}
                      className="rounded-[7px] border border-line bg-page px-[7px] py-px
                                 text-[11px] text-faint disabled:opacity-40">
                {moving === d.id ? 'moving\u2026' : 'Move \u25BE'}
              </button>
              {movingOpen === d.id && (
                <span className="absolute right-0 top-[22px] z-20 w-[160px] overflow-hidden rounded-[9px]
                                 border border-line bg-card shadow-[0_8px_22px_rgba(0,0,0,.12)]">
                  {others.map(o => (
                    <button key={o.id} type="button"
                            onClick={() => { setMovingOpen(null); moveTo(d.id, o.id) }}
                            className="block w-full px-2.5 py-1.5 text-left text-[12px] text-body
                                       hover:bg-page">
                      {moveWords(o.name)}
                    </button>
                  ))}
                </span>
              )}
            </span>
          )}
          <button type="button"
                  onClick={() => setIds(x => takeOff(x, d.id))}
                  className="rounded-[7px] border border-line bg-page px-[7px] py-px
                             text-[11px] text-faint">
            take off
          </button>
        </div>
      ))}

      </div>

      {/* HER OTHER OPEN FILES, SHUT - 3 Dec 2026.
          Fabio: "se how the choice of clients is overpowering it looks stupid."
          One dashed line that says how many are behind it. Pressing it opens
          the search and the list; nothing else on the band moves.
          TEN ROWS, THEN IT SCROLLS.
            18 Nov 2026. I took the scroller off for the Credit band and her
            other open files ran to twenty-five rows a column - Fabio: "see the
            help other open files, like list one. Like it's ridiculous."
            The rule is his, and it is the same one the run-through uses: a
            screenful is ten names and a scrollbar, never the whole book. */}
      {rest.length > 0 && !picking && (
        <button type="button" onClick={() => setPicking(true)}
          className="mt-2 flex w-full items-center gap-2 rounded-[9px] border border-dashed
                     border-field bg-transparent px-3 py-2 text-left text-[12.5px] font-bold
                     text-muted hover:border-ink hover:text-ink">
          <span className="text-[14px] text-ink">+</span>
          Add one of {first}&rsquo;s {rest.length}
        </button>
      )}

      {rest.length > 0 && picking && (
        <div className={framed
          ? 'mt-2 max-h-[150px] overflow-y-auto rounded-[10px] border border-line bg-page px-2.5 py-1.5'
          : 'mt-2 max-h-[220px] overflow-y-auto rounded-[10px] border border-line bg-page px-2.5 py-1.5'}>
          <div className="flex items-center gap-2 pb-1">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-faint">
              {first}&rsquo;s other open files
            </span>
            <button type="button" onClick={() => { setPicking(false); setLook('') }}
              className="ml-auto text-[11px] font-bold text-faint hover:text-ink">shut</button>
          </div>
          {/* 3 Dec 2026. There has never been a search here. Katie has 52 open
              files and the only way to find one was to scroll past the other
              51. dealMatches() is the same rule the Deals board searches with,
              so an underscore in a deal name is still a space. */}
          <input value={look} onChange={e => setLook(e.target.value)}
                 placeholder="Find one of hers…"
                 className="mb-1 w-full rounded-[7px] border border-field bg-card px-2 py-1
                            text-[11.8px] text-ink" />
          {/* A ROW, NOT A BUTTON. 3 Dec 2026 - the flag went on these rows too,
              and a button cannot live inside a button. The name and "add" are
              the button; the flag sits beside it and has its own job. */}
          {found.slice(0, 20).map(d => (
            <div key={d.id}
                 className="flex w-full items-center gap-2 border-b border-line-soft py-1
                            text-[12.5px] last:border-b-0">
              <FlagItUrgent dealId={String(d.id)} dealName={String(d.deal_name || '')}
                flag={flags[String(d.id)] || null} myKey={myKey}
                mine={Boolean(myAsk && String(myAsk.id) === String(d.id))}
                alreadyOn={myAsk} onDone={onDone} />
              <BrokerChip k={(d as any).broker} names={brokerNames} colours={brokerColours} />
              <button type="button" onClick={() => setIds(x => putOn(x, d.id))}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span className={`flex-1 ${framed ? 'truncate' : ''}`}>{d.deal_name}</span>
                <span className="text-[11px] text-faint">{d.where}</span>
                <span className="text-[11px] font-semibold text-brand-ink">add</span>
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        value={note}
        onChange={e => setNote(e.target.value.slice(0, 400))}
        placeholder="Why, if it helps. Optional."
        rows={2}
        className="mt-2.5 w-full rounded-[9px] border border-line bg-page px-2.5 py-2
                   text-[12.5px] text-body"
      />

      {/* "SEND THE ORDER" SOUNDED LIKE SOMETHING YOU WROTE FROM SCRATCH.
          3 Dec 2026. You changed hers, so that is what it says - and it stays
          dead until you have actually changed something, which is the honest
          answer to "what is this button for". */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
        <button type="button" disabled={busy || ids.length === 0 || !changed} onClick={send}
                className="rounded-[9px] bg-ink px-[15px] py-[7px] text-[13px] font-semibold
                           text-page disabled:opacity-40">
          {busy ? 'Sending…' : `Send ${first} the change`}
        </button>
        {framed && (
          <button type="button" onClick={onDone}
                  className="text-[12px] text-faint">Cancel</button>
        )}
        <span className="text-[11.5px] text-faint">
          {changed
            ? 'she will see it the next time she opens Today'
            : 'nothing changed yet'}
        </span>
      </div>
    </div>
  )
}
