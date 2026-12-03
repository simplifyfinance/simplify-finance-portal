"use client"
import Link from 'next/link'
import { useSayTheWeek } from '@/lib/use-say-the-week'
import { answerOf, type AnswerKey } from '@/lib/lodging-when'
import { progress, progressWords, isMonday } from '@/lib/the-brokers-monday'
import { useWentThrough } from '@/lib/use-went-through'
import { whereItIs } from '@/lib/the-run-through'
import { money } from '@/lib/money'
import { useState } from 'react'
import { dealMatches } from '@/lib/deal-search'
import WhatIsThisBox from '@/components/WhatIsThisBox'

// IT IS MONDAY - WHAT IS COMING THIS WEEK?
//
// 12 Nov 2026, mocked and approved. The one screen in the portal that asks a
// self-employed broker for anything.
//
// WHY IT EARNS ITS PLACE. His answers are not a report. They are exactly what
// fills the Simplify Finance Brokers section of the Monday run-through - same
// three buttons, same three answers, written to the same columns by the same
// function. Nobody types anything twice, and credit and settlements know what
// is coming before it arrives.
//
// NOTHING HERE PUSHES HIM. No target, no league table, nothing red. Keanen and
// Justin are not managed and the screen should not pretend otherwise. It asks
// once on a Monday and then gets out of the way.
//
// THE WRITE IS THE SHARED ONE. lib/use-say-the-week.ts, the same hook Due to
// lodge and the run-through use. A second copy is how the answer stops
// reaching the meeting - see lib/no-duplicate-logic.test.ts.
const BTN = 'rounded-lg border px-2.5 py-[3px] text-[11.5px] font-semibold whitespace-nowrap'
const OFF = 'border-line bg-card text-muted'
const ON: Record<AnswerKey, string> = {
  this: 'border-done bg-done text-page',
  next: 'border-brand-ink bg-brand-ink text-page',
  client: 'border-waiting-edge bg-waiting-bg text-waiting',
}
const WORD: Record<AnswerKey, string> = { this: 'This week', next: 'Next', client: 'Client' }
const KEYS: AnswerKey[] = ['this', 'next', 'client']

export default function BrokerWeek({ deals, now = new Date(), readOnly = false, onAnswered }: {
  deals: any[]
  now?: Date
  /** Somebody is looking at his page. SAME BOX, refused answer - 4 Dec 2026.
    * There used to be a second copy of this card drawn for the viewer, with
    * its own wording, which is how "It is Monday" survived on a Thursday after
    * the real one had been reworded. */
  readOnly?: boolean
  /** Told after each answer, so the page can move its own counters. */
  onAnswered?: () => void
}) {
  const { say, busy, problem, withAnswers } = useSayTheWeek(now)
  // A SEARCH, ONCE THERE IS ENOUGH TO SEARCH. 3 Dec 2026, Fabio: "add a box
  // with search bar where he can answer whne do you expect this deal to be
  // lodged this week next". Same field as the meeting screen and as Send us a
  // file - one shape for "find a client" in the whole portal.
  const [look, setLook] = useState('')
  // The bottom button. Its own write, its own failure, nothing shared with
  // the three answers above - see lib/use-went-through.ts.
  const week = useWentThrough(now)
  const all = withAnswers(deals)
  const q = look.trim()
  const rows = q ? all.filter((d: any) => dealMatches(d, q)) : all
  const p = progress(all, now)

  if (all.length === 0) return null

  return (
    <div className="mb-3 rounded-xl border-2 border-ink bg-card px-4 py-3.5">
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        {/* THE HEADING SAYS WHY HE IS BEING ASKED - 3 Dec 2026.
            It said "It is Monday — what is coming this week?", which on a
            Thursday said Monday, and on any day said nothing about what the
            answer is for. Fabio: "somehting share when deals are going to be
            lodge so we can manage our workload kind of thing". */}
        <span className="text-[15.5px] font-bold tracking-[-.2px] text-ink">
          When will these lodge?
        </span>
        <span className="rounded-full border border-done-edge bg-done-bg px-2 py-px
                         text-[12px] font-extrabold text-done">{all.length}</span>
        <WhatIsThisBox says="Deals you have not given us a date for yet." />
      </div>

      {/* 4 Dec 2026: "Tell us when these are lodging" was clumsy to read and it
          told him what to do rather than asking him anything. Fabio: "terrible
          fucking English. Like, change the sentence on that." It is a question
          now, and the line under it says what the answer is for. */}
      <p className="mb-3 text-[12.6px] leading-relaxed text-muted">
        Your answers are how we plan the credit team&rsquo;s week.
      </p>

      {all.length > 4 && (
        <div className="relative mb-2.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}
               strokeLinecap="round"
               className="pointer-events-none absolute left-[11px] top-[11px] h-[13px] w-[13px] text-faint">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" />
          </svg>
          <input value={look} onChange={e => setLook(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setLook('') }}
            placeholder="Find a deal to answer for…"
            className="w-full rounded-[9px] border border-field bg-page py-2 pl-8 pr-3
                       text-[13px] text-ink placeholder:text-faint" />
        </div>
      )}
      {q && rows.length === 0 && (
        <p className="py-1 text-[12.5px] text-faint">No deal of yours matches that.</p>
      )}

      {problem && (
        <p className="mb-2 rounded-lg border border-chase-edge bg-chase-bg px-3 py-1.5
                      text-[12.5px] text-chase">{problem}</p>
      )}

      {rows.map(d => {
        const said = answerOf(d, now)
        return (
          <div key={d.id}
               className="flex flex-wrap items-center gap-2.5 border-b border-line-soft py-2
                          last:border-b-0">
            {/* CLICKABLE, because the next thing he does after answering is
                open the one he is unsure about. 12 Nov 2026, Fabio's own list. */}
            <Link href={`/deals/${d.id}`}
                  className="min-w-0 flex-1 truncate text-[13.5px] font-semibold hover:underline">
              {d.deal_name}
            </Link>
            <span className="whitespace-nowrap text-[11px] text-faint">
              {[d.lender, whereItIs(d)].filter(Boolean).join(' · ')}
            </span>
            <span className="whitespace-nowrap text-[13px] font-bold tabular-nums">
              {money(d.loan_amount) || <span className="text-[11px] font-normal italic text-faint">no amount yet</span>}
            </span>
            <span className="flex flex-none gap-[5px]">
              {KEYS.map(k => (
                <button key={k} type="button"
                        disabled={busy === String(d.id) || readOnly}
                        title={readOnly ? 'Only the broker can answer his own week' : undefined}
                        onClick={async () => {
                          if (readOnly) return
                          await say(d.id, k); onAnswered?.()
                        }}
                        className={`${BTN} ${said === k ? ON[k] : OFF}`}>
                  {WORD[k]}
                </button>
              ))}
            </span>
          </div>
        )
      })}

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        {/* IT IS A REAL BUTTON, AS OF 14 NOV 2026.
            It was a <span> for two days - text dressed as the solid dark
            button used everywhere else in the portal. A broker pressed it,
            believed he had told the office, and nothing was written anywhere.
            Fabio: "Why would I leave a button fake?"
            The three answers above each save on their own press. This one
            saves the only thing they cannot: that he has been through the
            whole list. It is what the Monday run-through reads to tell a
            broker with nothing coming apart from a broker who never looked. */}
        {week.told ? (
          <span className="rounded-[10px] border border-done-edge bg-done-bg px-[17px] py-2
                           text-[13.5px] font-semibold text-done">
            Told the team
          </span>
        ) : (
          <button type="button" disabled={week.busy || readOnly}
                  title={readOnly ? 'Only the broker can answer his own week' : undefined}
                  onClick={() => { if (!readOnly) week.say() }}
                  className="rounded-[10px] bg-ink px-[17px] py-2 text-[13.5px] font-semibold
                             text-page disabled:opacity-60">
            {week.busy ? 'Saving' : 'That is my week'}
          </button>
        )}
        <span className="text-[12px] text-faint">
          {week.told && week.toldAt ? week.toldAt : progressWords(p)}
        </span>
        {/* WHERE THE ANSWER GOES. He is being asked for something; the least
            the box can do is say who reads it. */}
        <span className="w-full text-[11.5px] text-faint">
          Your answer lands on our Today straight away, under your name.
        </span>
      </div>

      {/* A REFUSED WRITE IS SAID OUT LOUD. The whole point of the button is
          that somebody else reads the mark it leaves. */}
      {week.problem && (
        <p className="mt-2 rounded-lg border border-chase-edge bg-chase-bg px-3 py-1.5
                      text-[12.5px] text-chase">{week.problem}</p>
      )}
    </div>
  )
}
