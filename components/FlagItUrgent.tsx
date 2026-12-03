'use client'
import { useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { checkedWrite } from '@/lib/checked-write'
import { askPatch, clearAskPatch, validateAsk } from '@/lib/a-slot-each'

// THE FLAG, ON THE ROW, IN THE CREDIT BAND.
//
// 3 Dec 2026. The one-a-day queue jump has existed since 27 October, and it has
// only ever been reachable from a card that draws on a BROKER's Today. Fabio,
// Kylie and Mark are brokers AND admins, and the portal gives an admin the
// admin screen, so the three people who reprioritise most have never been able
// to reach it.
//
// Fabio, looking for it: "WHERE THE FUCK IS IT". It was on Keanen's screen.
//
// SO THE FLAG GOES WHERE THE DEALS ARE - on Katie's and Mel's rows, which is
// the screen management actually has open. Same rule underneath: one a day,
// a reason required, cleared overnight, and asking for a second one MOVES the
// slot rather than giving you two. See lib/a-slot-each.ts.
//
// IT IS NOT A TICK. Fabio asked for "an actual flag icon that we can tick and
// mark urgent red", and then: "a reason is required" is the rule that stops it
// being volume. So the flag opens one line and nothing is written until there
// is something for the person doing the work to read.

// IT IS A FLAG, NOT A TICK BOX - 3 Dec 2026.
//
// It was an 11px flag inside a 22px square with a border round it. Fabio, on
// the admin Today: "the flag inside a box is confusing it looks like a tick
// box." He is right - a square outline on the left of a row means one thing to
// everybody, and it is not "this one is urgent".
//
// So the box is gone. The flag itself got bigger, it is drawn in outline while
// nobody has set it, and it fills in red the moment somebody does. Red is the
// only colour on it, and it only appears when the flag is actually on - which
// is the rule the whole portal is built on.
const FLAG = (
  <svg viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"
       className="h-[17px] w-[17px] block" aria-hidden>
    <path d="M5 22V3m0 0h12l-2.5 4L17 11H5" />
  </svg>
)

// THE FLAG, UNBOXED. One set of classes, shared by the pressable flag and by
// the one Catherine sees and cannot press, so the two can never drift apart.
const BARE = 'grid h-[22px] w-[19px] flex-none place-items-center'
const SET = 'fill-chase stroke-chase'
const UNSET = 'fill-none stroke-faint hover:stroke-ink'

export default function FlagItUrgent({
  dealId, dealName, flag, myKey, mine = false, alreadyOn = null, onDone,
}: {
  dealId: string
  dealName: string
  /** The live ask on this deal, whoever made it. */
  flag?: { by: string; why: string } | null
  /** The viewer's broker key. Empty for somebody who is not a broker at all. */
  myKey: string
  /** Whether the live ask on this deal is the viewer's own. */
  mine?: boolean
  /** The deal the viewer's slot is on right now, if it is a different one. */
  alreadyOn?: { id: string; name: string; why: string } | null
  onDone: () => void
}) {
  const supabase = createSupabaseBrowser()
  const [open, setOpen] = useState(false)
  const [why, setWhy] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const problem = open ? validateAsk({ by: myKey, why }) : ''

  // SOMEBODY WHO IS NOT A BROKER STILL SEES THE FLAG, AND CANNOT SET ONE.
  // Catherine runs this screen and does not carry files. A flag she cannot
  // press is still the fact she needs: this one was asked for, by that person,
  // for that reason.
  if (!myKey) {
    if (!flag) return null
    return (
      <span title={`${flag.by} — ${flag.why}`} className={`${BARE} ${SET}`}>
        {FLAG}
      </span>
    )
  }

  async function save() {
    if (problem) return
    setBusy(true); setErr('')
    // THE OLD ONE COMES OFF FIRST. If this write succeeds and the next one
    // fails, the broker has two flags - which is the one state the whole rule
    // exists to prevent. Clearing first can only ever leave them with none.
    if (alreadyOn && alreadyOn.id !== dealId) {
      const off = await checkedWrite(
        supabase.from('deals').update(clearAskPatch()).eq('id', alreadyOn.id).select('id'),
        `Taking the flag off ${alreadyOn.name}`)
      if (off) { setErr(off); setBusy(false); return }
    }
    const trouble = await checkedWrite(
      supabase.from('deals').update(askPatch({ by: myKey, why })).eq('id', dealId).select('id'),
      `Marking ${dealName} urgent`)
    setBusy(false)
    if (trouble) { setErr(trouble); return }
    setOpen(false); setWhy('')
    onDone()
  }

  async function takeOff() {
    setBusy(true); setErr('')
    const trouble = await checkedWrite(
      supabase.from('deals').update(clearAskPatch()).eq('id', dealId).select('id'),
      `Taking the flag off ${dealName}`)
    setBusy(false)
    if (trouble) { setErr(trouble); return }
    setOpen(false)
    onDone()
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        title={flag ? `${flag.by} — ${flag.why}` : 'Mark this one urgent'}
        className={`${BARE} ${flag ? SET : UNSET}`}>
        {FLAG}
      </button>
    )
  }

  return (
    <div className="mt-1.5 w-full rounded-xl border-[1.5px] border-ink bg-card px-3.5 py-3">
      {flag && mine ? (
        <>
          <p className="m-0 text-[12.5px] text-body">
            <b className="text-ink">You asked for this one</b> &mdash; &ldquo;{flag.why}&rdquo;
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="min-w-[130px] flex-1 text-[11px] leading-relaxed text-faint">
              Taking it off gives you your one back for today.
            </span>
            <button type="button" onClick={() => setOpen(false)} disabled={busy}
              className="rounded-lg border border-card-line bg-card px-3 py-1.5 text-[12px] text-body">
              Leave it
            </button>
            <button type="button" onClick={takeOff} disabled={busy}
              className="rounded-lg bg-ink px-3.5 py-1.5 text-[12px] font-bold text-page disabled:opacity-40">
              {busy ? 'Saving…' : 'Take the flag off'}
            </button>
          </div>
          {err && <p className="mb-0 mt-2 text-[11.5px] text-chase">{err}</p>}
        </>
      ) : (
        <>
          <label className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[.06em] text-muted">
            Why this one first? She reads this
          </label>
          <input autoFocus value={why} onChange={e => setWhy(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !problem) void save()
              if (e.key === 'Escape') setOpen(false)
            }}
            placeholder="Finance clause is Friday and the agent has asked twice."
            className="w-full rounded-[9px] border border-field-line bg-card px-3 py-2
                       text-[13px] text-ink focus:border-brand focus:outline-none" />

          {flag && !mine && (
            <p className="mb-0 mt-2 rounded-[9px] border border-info-edge bg-info-bg px-3 py-2
                          text-[11.5px] leading-relaxed text-body">
              <b>{flag.by} already asked for this one</b> &mdash; &ldquo;{flag.why}&rdquo;.
              Yours replaces theirs.
            </p>
          )}
          {alreadyOn && alreadyOn.id !== dealId && (
            <p className="mb-0 mt-2 rounded-[9px] border border-info-edge bg-info-bg px-3 py-2
                          text-[11.5px] leading-relaxed text-body">
              <b>You already asked for {alreadyOn.name} today</b>
              {alreadyOn.why ? ` — “${alreadyOn.why}”` : ''}. Marking this one puts that back in the
              ordinary queue.
            </p>
          )}
          {err && <p className="mb-0 mt-2 text-[11.5px] text-chase">{err}</p>}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="min-w-[130px] flex-1 text-[11px] leading-relaxed text-faint">
              {problem || 'One of these a day. It resets overnight.'}
            </span>
            <button type="button" onClick={() => { setOpen(false); setWhy('') }} disabled={busy}
              className="rounded-lg border border-card-line bg-card px-3 py-1.5 text-[12px] text-body">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={busy || !!problem}
              className="rounded-lg bg-chase px-3.5 py-1.5 text-[12px] font-bold text-page disabled:opacity-40">
              {busy ? 'Saving…' : 'Mark it urgent'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
