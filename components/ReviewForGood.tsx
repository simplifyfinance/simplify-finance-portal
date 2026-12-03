'use client'

import { useCallback, useEffect, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import {
  panelFor, panelSummary, stageOf, sharesAnAddress,
  type PersonState, type ReviewRow, type ReviewStage,
} from '@/lib/review-for-good'

// REVIEW FOR GOOD, ON THE DEAL.
//
// 3 Dec 2026. One panel, not two. It sits under the stage ladder and shows the
// ask that is due: at formal approval it offers to send; once the deal has
// settled it shows what came back the first time and offers to ask again.
//
// NOTHING HERE SENDS ITSELF. Fabio: "the trigger in formal and settlements is a
// reminder to the team to send as sometimes we dont want to send". A deal
// nobody asks about simply stays "Not asked yet". There is no tick to clear,
// nothing turns red, and it falls off the morning list after a fortnight.

const initials = (name: string) =>
  String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()

const stars = (n: any) => {
  const k = Number(n) || 0
  return '★'.repeat(k) + '☆'.repeat(Math.max(0, 5 - k))
}

const dayMonth = (v: any) => {
  const d = new Date(String(v || ''))
  if (isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short',
                                            timeZone: 'Australia/Sydney' }).format(d)
}

export default function ReviewForGood({ deal, brokerName }: { deal: any; brokerName?: string }) {
  const stage: ReviewStage | null = stageOf(deal)
  const [rows, setRows] = useState<ReviewRow[]>([])
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState('')
  const [said, setSaid] = useState('')

  const load = useCallback(async () => {
    if (!deal?.id) return
    const supabase = createSupabaseBrowser()
    const { data, error } = await supabase.from('reviews')
      .select('id, applicant_name, applicant_email, stage, asked_at, reviewed_at, stars, words, '
        + 'charity, posted_to, donated_at, repeat_of')
      .eq('deal_id', deal.id).order('asked_at', { ascending: true })
    // A read that failed is not an empty deal. Saying nothing beats drawing
    // "Not asked yet" over a panel that simply could not look.
    if (!error) setRows((data || []) as ReviewRow[])
    setLoaded(true)
  }, [deal?.id])

  useEffect(() => { void load() }, [load])

  if (!stage || !loaded) return null

  const states = panelFor(deal, rows, stage)
  if (states.length === 0) {
    return (
      <div className="rounded-xl border border-line bg-card px-4 py-3">
        <Title summary="No address on file" />
        <p className="mt-1 text-[12.5px] text-muted">
          Nobody on this deal has an email address, so there is nobody to ask.
        </p>
      </div>
    )
  }

  const notAsked = states.filter(s => !s.asked)
  const send = async (only?: string) => {
    setBusy(only || 'both'); setSaid('')
    try {
      const r = await fetch('/api/send-review-request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: deal.id, stage, only }),
      })
      const j = await r.json()
      if (j?.sent?.length) {
        setSaid(`Sent to ${j.sent.join(' and ')}${j.testDeal ? ' — test deal, so it came to you' : ''}.`)
      } else if (j?.failed?.length) {
        setSaid(`Could not send to ${j.failed.join(' and ')}. Nothing was recorded for them.`)
      } else {
        setSaid(j?.error || 'Nothing was sent.')
      }
      await load()
    } catch {
      setSaid('That did not go through. Nothing was recorded.')
    } finally {
      setBusy('')
    }
  }

  const askAgain = stage === 'settlement' && states.some(s => s.alreadyReviewed)
  const label = notAsked.length === states.length ? 'Send Google review' : 'Send Google review again'

  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <Title summary={panelSummary(states)} />

      <div className="mt-2">
        {states.map(s => (
          <div key={s.recipient.email}
               className="flex items-center gap-3 border-b border-line-soft py-2 last:border-b-0">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-field-soft
                             text-[10.5px] font-extrabold text-muted">
              {initials(s.recipient.name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold text-ink">
                {s.recipient.name}
              </span>
              <span className="block truncate text-[11.3px] text-faint">
                {s.reviewed
                  ? `${s.reviewed.charity ? s.reviewed.charity.replace(/_/g, ' ') + ' · ' : ''}`
                    + (s.reviewed.donated_at ? '$25 donated' : '$25 owed')
                  : s.asked
                    ? `asked ${dayMonth(s.asked.asked_at)}, nothing back`
                    : s.recipient.email}
              </span>
            </span>
            <span className="ml-auto flex-none text-right text-[11.3px] text-muted">
              {s.reviewed ? (
                <>
                  <span className="block text-[11.5px] tracking-wide text-gold">
                    {stars(s.reviewed.stars)}
                  </span>
                  <span className="mt-0.5 inline-block rounded-full border border-done-edge
                                   bg-done-bg px-2 py-[1px] text-[10px] font-bold text-done">
                    reviewed {dayMonth(s.reviewed.reviewed_at)}
                  </span>
                </>
              ) : s.asked ? (
                <span className="inline-block rounded-full border border-info-edge bg-info-bg
                                 px-2 py-[1px] text-[10px] font-bold text-info">sent, no review</span>
              ) : <span className="text-faint">—</span>}
            </span>
          </div>
        ))}
      </div>

      {notAsked.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={() => void send()} disabled={Boolean(busy)}
                  className="rounded-lg bg-info px-4 py-2 text-[13px] font-bold text-white
                             disabled:opacity-60">
            {busy === 'both' ? 'Sending…' : label}
          </button>
          {notAsked.length === 1 && states.length > 1 && (
            <button onClick={() => void send(notAsked[0].recipient.email)} disabled={Boolean(busy)}
                    className="rounded-lg border border-field px-4 py-2 text-[13px] font-bold
                               text-ink disabled:opacity-60">
              {busy ? '…' : `Only ${notAsked[0].recipient.firstName}`}
            </button>
          )}
        </div>
      )}

      <p className="mt-2 text-[11.6px] leading-relaxed text-faint">
        {said || (
          <>
            Ring them first.{brokerName ? ` Goes out signed by ${brokerName}, whoever presses it.` : ''}
            {askAgain && ' Asking again still earns $25 and will not count twice against their rate.'}
            {sharesAnAddress(deal) && ' Both applicants share one address, so this is one ask.'}
          </>
        )}
      </p>
    </div>
  )
}

function Title({ summary }: { summary: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-[9.5px] font-extrabold uppercase tracking-[.09em] text-muted">
        Review for Good
      </span>
      <span className={'ml-auto text-[11px] font-bold '
        + (/reviewed/.test(summary) ? 'text-done' : 'text-muted')}>{summary}</span>
    </div>
  )
}
