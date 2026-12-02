'use client'
import { useState } from 'react'
import {
  outstandingsOf, addOutstanding, toggleOutstanding, countLabel, isDone,
  type Outstanding, type OutstandingsPatch,
} from '@/lib/outstandings'

// WHAT THIS SETTLEMENT IS WAITING ON.
//
// 2 Dec 2026. One component, drawn in three places - the settlement panel on
// the deal, the quick look on the board, and the settlements screen - because
// the whole point of the change is that the board can show and clear these
// without anybody opening the deal. Three copies of a checklist is three
// chances for them to disagree about what "cleared" means.
//
// ROUND, NOT SQUARE. A square box on this portal is a step that has been done.
// A circle is a thing still out, which is a different question - and the shape
// says so before the colour does, which is what somebody who cannot tell red
// from green has to read.
//
// RED IS ON THE RING ONLY. Fabio, 2 Dec: "no red box please" - and then, of the
// plain version: "can we do the red circle boxes". Both at once: the circle
// carries the colour, nothing around it does.
export default function Outstandings({ deal, me, onWrite, busy, compact }: {
  deal: any
  /** Whose name goes against an item they add or clear. */
  me?: { name?: string | null } | null
  onWrite: (patch: OutstandingsPatch) => void | Promise<void>
  busy?: boolean
  /** Tighter, for the quick look. */
  compact?: boolean
}) {
  const [typing, setTyping] = useState('')
  const items = outstandingsOf(deal)
  const who = String(me?.name || '').trim()

  function add() {
    const patch = addOutstanding(deal, typing, who)
    if (!patch) return
    setTyping('')
    void onWrite(patch)
  }

  return (
    <div>
      <div className={`border border-[#E3E6E8] rounded-[9px] bg-card ${compact ? 'p-[3px]' : 'p-1'}`}>
        {items.map(o => (
          <Row key={o.id} o={o} busy={busy} compact={compact}
            onToggle={() => void onWrite(toggleOutstanding(deal, o.id, who))} />
        ))}
        {/* TYPE AND PRESS ENTER. Three things is three lines of typing rather
            than three clicks and three boxes - the box clears itself and waits. */}
        <div className="flex px-[3px] pt-[3px] pb-[1px]">
          <input value={typing} onChange={e => setTyping(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
            onBlur={add}
            disabled={busy}
            placeholder="+ Add an outstanding"
            aria-label="Add an outstanding"
            className="flex-1 min-w-0 border border-transparent rounded-[7px] px-2 py-1.5 text-[12.3px]
                       bg-transparent text-ink placeholder:text-faint
                       focus:border-[#E3E6E8] focus:bg-card focus:outline-none" />
        </div>
      </div>
    </div>
  )
}

function Row({ o, onToggle, busy, compact }: {
  o: Outstanding; onToggle: () => void; busy?: boolean; compact?: boolean
}) {
  const done = isDone(o)
  // A CLEARED ROW GOES SOFT GREEN, not just its circle - so the done ones read
  // as a block at a glance rather than as a column of ticks to count.
  return (
    <button type="button" onClick={onToggle} disabled={busy}
      className={`w-full flex gap-2.5 items-start text-left rounded-[7px] px-2 ${
        compact ? 'py-1' : 'py-1.5'} ${done ? 'bg-done-bg' : 'hover:bg-page'} disabled:opacity-60`}>
      <span className={`w-4 h-4 rounded-full flex-none mt-[1px] grid place-items-center border-2 ${
        done ? 'bg-done border-done' : 'bg-card border-chase'}`}>
        {done && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={4}
               strokeLinecap="round" strokeLinejoin="round" className="w-[9px] h-[9px] text-page">
            <path d="m5 13 4 4L19 7" />
          </svg>
        )}
      </span>
      <span className="min-w-0">
        <span className={`block text-[12.5px] leading-[1.4] ${
          done ? 'text-done line-through' : 'text-ink'}`}>{o.what}</span>
        {/* WHO AND WHEN, the same trail every other box on this screen keeps.
            Cleared items are not deleted: they are the record of what this
            settlement was waiting on, which is the thing somebody asks about
            afterwards. */}
        {(o.addedBy || o.doneBy) && (
          <span className={`block text-[10.5px] mt-[1px] ${done ? 'text-done opacity-75' : 'text-faint'}`}>
            {done
              ? `cleared by ${o.doneBy || 'somebody'}${o.doneAt ? ` · ${when(o.doneAt)}` : ''}`
              : `${o.addedBy}${o.addedAt ? ` · ${when(o.addedAt)}` : ''}`}
          </span>
        )}
      </span>
    </button>
  )
}

/** "28 Nov" - Sydney's day, never the machine's. */
function when(iso: any): string {
  const d = new Date(String(iso))
  if (isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-AU', {
    timeZone: 'Australia/Sydney', day: 'numeric', month: 'short',
  })
}

/** "2 left" / "All clear" / nothing. Drawn beside the label by the caller. */
export function OutstandingsCount({ deal }: { deal: any }) {
  const label = countLabel(outstandingsOf(deal))
  if (!label) return null
  const clear = label === 'All clear'
  return (
    <span className={`ml-auto text-[10px] font-extrabold normal-case tracking-normal ${
      clear ? 'text-done' : 'text-chase'}`}>{label}</span>
  )
}
