'use client'

import { useMemo, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { checkedWrite } from '@/lib/checked-write'
import {
  trackingOf, stillOpen, markPatch, MARKS, MARK_LABEL, timeToCheckIn, type Mark,
} from '@/lib/the-credit-day'

// HALF PAST THREE: HOW ARE YOU TRACKING?
//
// 3 Dec 2026. Fabio: "at 3:30 everyday the portal asks how are you tracking,
// tick the boxes you are showing still on it or no time."
//
// WHY 3:30 AND NOT FIVE. Late enough to know, early enough that somebody can
// still do something about it. At 5pm the answer is always "ran out of time"
// and nobody can act on it; at 3:30 a broker can still ring a client.
//
// THREE BUTTONS. Fabio, when a fourth was offered: "blocked makes no sense,
// either done, on it or no time." No second question and no typing - the moment
// this needs a sentence it stops happening, and then you are back to ringing
// her, which is where this started.
//
// IT IS NOT AN EMAIL. It sits on her own Today, the screen she is already
// looking at, and it does not go away until she answers. An email at 3:30 is a
// thing to deal with later.

export default function TheCheckIn({ officerId, planDate, plan, deals, now, onDone }: {
  officerId: string
  planDate: string
  plan: any
  /** Her deals, so a row can say a name rather than an id. */
  deals: Array<{ id: string; deal_name?: string }>
  /** The server's clock, so a laptop set wrong cannot bring this on early. */
  now: string
  onDone?: () => void
}) {
  const supabase = createSupabaseBrowser()
  const [marks, setMarks] = useState<Record<string, Mark>>(trackingOf(plan))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [hidden, setHidden] = useState(false)

  const names = useMemo(() => {
    const m = new Map<string, string>()
    for (const d of deals || []) m.set(String(d.id), String(d.deal_name || 'This deal'))
    return m
  }, [deals])

  const open = stillOpen({ ...plan, tracking: marks })
  const ready = open.length === 0

  if (hidden) return null
  if (!timeToCheckIn(new Date(now))) return null
  if (plan?.tracked_at) return null
  if ((plan?.deal_ids || []).length === 0) return null
  if (open.length === 0 && !busy) {
    // Everything already ticked off during the day. She is not asked three
    // questions she has answered - she is asked to close the day, once.
  }

  async function say(dealId: string, mark: Mark) {
    const patch = markPatch({ ...plan, tracking: marks }, dealId, mark)
    setMarks(patch.tracking as Record<string, Mark>)
    const trouble = await checkedWrite(
      supabase.from('daily_plans').upsert(
        { officer_id: officerId, plan_date: planDate, ...patch },
        { onConflict: 'officer_id,plan_date' }),
      'That answer')
    if (trouble) setProblem(trouble)
  }

  async function close() {
    setBusy(true); setProblem('')
    const trouble = await checkedWrite(
      supabase.from('daily_plans').upsert(
        { officer_id: officerId, plan_date: planDate, tracking: marks,
          tracked_at: new Date().toISOString() },
        { onConflict: 'officer_id,plan_date' }),
      'Your day')
    setBusy(false)
    if (trouble) { setProblem(trouble); return }
    setHidden(true)
    onDone?.()
  }

  return (
    <div className="mb-3 rounded-xl border-2 border-ink bg-card px-4 py-3.5">
      <div className="flex items-baseline gap-2">
        <h3 className="text-[14.5px] font-bold tracking-tight text-ink">How are you tracking?</h3>
        <span className="ml-auto text-[11px] text-faint">3:30pm</span>
      </div>
      <p className="mb-3 mt-0.5 text-[12.4px] text-muted">
        {open.length === 0
          ? 'All answered. One press and your day is closed.'
          : `${open.length} still open. One tap each and your day is closed.`}
      </p>

      {problem && (
        <p className="mb-2 rounded-lg border border-chase-edge bg-chase-bg px-3 py-1.5
                      text-[12.5px] text-chase">{problem}</p>
      )}

      {(plan?.deal_ids || []).map((id: any) => {
        const key = String(id)
        return (
          <div key={key} className="flex flex-wrap items-center gap-2 border-b border-line-soft
                                    py-2 last:border-b-0">
            <span className="text-[13px] font-semibold text-ink">{names.get(key) || 'This deal'}</span>
            <span className="ml-auto flex flex-wrap gap-1.5">
              {MARKS.map(m => (
                <button key={m} type="button" onClick={() => void say(key, m)}
                        className={`rounded-[7px] border px-[11px] py-[5px] text-[11.5px] font-semibold
                                    ${marks[key] === m
                                      ? 'border-ink bg-ink text-page'
                                      : 'border-field bg-card text-ink'}`}>
                  {MARK_LABEL[m]}
                </button>
              ))}
            </span>
          </div>
        )
      })}

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <button type="button" disabled={!ready || busy} onClick={() => void close()}
                className="rounded-[9px] bg-ink px-[15px] py-[7px] text-[13px] font-semibold
                           text-page disabled:opacity-40">
          {busy ? 'Saving…' : 'That is my day'}
        </button>
        <span className="text-[11.5px] text-faint">Catherine and Alan see this.</span>
      </div>
    </div>
  )
}
