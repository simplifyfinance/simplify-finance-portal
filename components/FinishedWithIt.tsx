'use client'

import { useCallback, useEffect, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { checkedWrite } from '@/lib/checked-write'
import { markPatch, markOf, todayPieces } from '@/lib/the-credit-day'

// SHE FINISHES A BC, AND THE PORTAL ASKS.
//
// 3 Dec 2026. Fabio: "when credit (only credit) finishes a BC, LO or
// Compliance why do we pop up a box on their box to say mark this off your list
// on today."
//
// AT THE MOMENT SHE FINISHES, SHE IS ALREADY HERE. Asking then costs one tap.
// Asking at 3:30 costs her remembering what she did at 11:20.
//
// THREE CONDITIONS, AND ALL THREE MATTER:
//   - she is a credit assessor. A broker finishing something was never on a
//     credit day, so nothing is asked of him.
//   - the deal is on HER list for today. She does plenty nobody put on a list,
//     and a box popping up for all of it is the first thing she would learn to
//     dismiss without reading.
//   - a piece of her work was finished TODAY. Not "is unticked" - that would
//     sit there all day on a deal she has not started.

export default function FinishedWithIt({ deal, officerId, today }: {
  deal: any
  /** Her credit_officers id. Null for everybody else, and then this draws
    * nothing at all. */
  officerId: string | null
  today: string
}) {
  const [plan, setPlan] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [gone, setGone] = useState(false)
  const [problem, setProblem] = useState('')

  const load = useCallback(async () => {
    if (!officerId || !deal?.id) return
    const supabase = createSupabaseBrowser()
    const { data, error } = await supabase.from('daily_plans')
      .select('officer_id, plan_date, deal_ids, tracking')
      .eq('officer_id', officerId).eq('plan_date', today).maybeSingle()
    // A read that failed is not "no plan". It simply does not ask.
    if (!error) setPlan(data || null)
  }, [officerId, deal?.id, today])

  useEffect(() => { void load() }, [load])

  if (!officerId || gone || !plan) return null
  const id = String(deal?.id || '')
  if (!(plan.deal_ids || []).map(String).includes(id)) return null
  if (markOf(plan, id)) return null

  const pieces = todayPieces(deal, today)
  if (pieces.length === 0) return null

  const name = String(deal?.deal_name || 'this deal')

  async function tickIt() {
    setBusy(true); setProblem('')
    const patch = markPatch(plan, id, 'done')
    const supabase = createSupabaseBrowser()
    const trouble = await checkedWrite(
      supabase.from('daily_plans').upsert(
        { officer_id: officerId, plan_date: today, ...patch },
        { onConflict: 'officer_id,plan_date' }),
      'That tick')
    setBusy(false)
    if (trouble) { setProblem(trouble); return }
    setGone(true)
  }

  return (
    <div className="mb-3 rounded-xl border-2 border-ink bg-card px-4 py-3.5">
      <h3 className="mb-1 text-[14.5px] font-bold tracking-tight text-ink">
        Finished with {name}?
      </h3>
      <p className="mb-3 text-[13px] leading-relaxed text-body">
        You have just {pieces.join(' and ')}, and this deal is on your list for today.
      </p>
      {problem && (
        <p className="mb-2 rounded-lg border border-chase-edge bg-chase-bg px-3 py-1.5
                      text-[12.5px] text-chase">{problem}</p>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" disabled={busy} onClick={() => void tickIt()}
                className="rounded-[9px] bg-ink px-[15px] py-[7px] text-[13px] font-semibold
                           text-page disabled:opacity-40">
          {busy ? 'Saving…' : 'Tick it off my list'}
        </button>
        <button type="button" onClick={() => setGone(true)}
                className="rounded-[9px] border border-field px-[15px] py-[7px] text-[13px]
                           font-semibold text-ink">
          Not finished yet
        </button>
      </div>
    </div>
  )
}
