'use client'
import { useState } from 'react'
import Link from 'next/link'
import { dealMatches } from '@/lib/deal-search'

// SEND US A FILE.
//
// 3 Dec 2026. Fabio, describing the page he actually wanted after I had drawn
// three he did not: "Justin logs in he see a list of his clients and he sends
// the file to us."
//
// THE BUTTON ALREADY EXISTED. components/WhoIsDoingTheBc.tsx has had "Send to
// credit team" since 27 September, on the deal page, one deal at a time -
// which means a broker with four unsent files opens four deals to send four
// files. Here it is the list, and the list is the whole signal: no date typed,
// no promise made, a real file arriving in our queue.
//
// THE SEARCH IS HIS, NOT OURS. He has a book; the box shows the ones we have
// not started on. Same dealMatches() the Deals board uses, so an underscore in
// a name is still a space.

export default function SendUsAFile({ deals, whose = '', readOnly = false, onSent }: {
  deals: Array<{ id: string; deal_name?: string; where?: string }>
  /**
   * WHOSE PAGE THIS IS - 4 Dec 2026.
   *
   * The hover on the disabled button used to have a name typed into it, and
   * the name was Keanen, because Keanen was on the mock I was looking at. So
   * Justin would have been told that only Keanen can send Justin's files.
   * Fabio: "the name in the broker page to be attached to the particular
   * broker, not keying into everyone, because that was pretty dumb."
   *
   * Nothing on a person's page may carry anybody else's name.
   */
  whose?: string
  /** Somebody is looking at his page. SAME SCREEN, refused write - 4 Dec 2026.
    * Fabio: "I see what he sees. Otherwise there's no fucking point of me
    * seeing what he sees if I'm seeing different things." */
  readOnly?: boolean
  onSent: () => void
}) {
  const [look, setLook] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [done, setDone] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')

  const q = look.trim()
  const shown = q ? deals.filter(d => dealMatches(d, q)) : deals

  async function send(id: string, name: string) {
    // NOT YOUR PAGE, NOT YOUR HAND-OVER. One guard at the single door, which
    // is the rule TodayPlan's save() has always used - never a different
    // screen for the person looking.
    if (readOnly) return
    setBusy(id); setErr('')
    try {
      const res = await fetch('/api/allocate-credit-officer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: id }),
      })
      const data = await res.json()
      if (!data?.ok) { setErr(data?.error || `${name} was not sent. Try the deal page.`); setBusy(null); return }
      // WHO GOT IT, ON THE ROW. The route picks whoever is free, and a broker
      // who has just handed over a file wants to know whose desk it landed on
      // without opening anything.
      setDone(x => ({ ...x, [id]: String(data.officerName || data.name || 'the credit team') }))
    } catch (e: any) {
      setErr(e?.message || `${name} was not sent. Try the deal page.`)
    }
    setBusy(null)
    onSent()
  }

  return (
    <>
      {/* THE SEARCH IS THE SAME FIELD AS THE MEETING SCREEN'S. One shape for
          "find a client" everywhere in the portal. */}
      {deals.length > 4 && (
        <div className="relative mb-2.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}
               strokeLinecap="round"
               className="pointer-events-none absolute left-[11px] top-[11px] h-[13px] w-[13px] text-faint">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" />
          </svg>
          <input value={look} onChange={e => setLook(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setLook('') }}
            placeholder="Find a client…"
            className="w-full rounded-[9px] border border-field bg-page py-2 pl-8 pr-3
                       text-[13px] text-ink placeholder:text-faint" />
        </div>
      )}

      {err && (
        <p className="mb-2 rounded-lg border border-chase-edge bg-chase-bg px-3 py-1.5
                      text-[12.5px] text-chase">{err}</p>
      )}

      {shown.length === 0 ? (
        <p className="py-1 text-[12.5px] text-faint">
          {q ? 'No client of yours matches that.' : 'We have started on everything of yours.'}
        </p>
      ) : shown.map(d => (
        <div key={d.id}
             className="flex items-center gap-3 border-b border-line-soft py-2.5 last:border-b-0">
          <span className="min-w-0 flex-1">
            <Link href={`/deals/${d.id}`}
              className="block truncate text-[14px] font-semibold text-ink hover:underline">
              {d.deal_name}
            </Link>
            {d.where && <span className="block text-[11.5px] text-faint">{d.where}</span>}
          </span>
          {done[d.id] ? (
            <span className="flex-none rounded-[9px] border border-done-edge bg-done-bg px-3 py-1.5
                             text-[12.5px] font-bold text-done">
              Sent to {done[d.id]}
            </span>
          ) : (
            <button type="button" disabled={busy === d.id || readOnly}
              title={readOnly
                ? `Only ${whose.trim().split(/\s+/)[0] || 'the broker'} can send their own files`
                : undefined}
              onClick={() => void send(d.id, String(d.deal_name || 'That file'))}
              className="flex-none rounded-[9px] bg-ink px-3.5 py-1.5 text-[12.5px] font-bold
                         text-page disabled:opacity-40">
              {busy === d.id ? 'Sending…' : 'Send to credit team'}
            </button>
          )}
        </div>
      ))}
    </>
  )
}
