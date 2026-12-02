'use client'
import { useEffect, useState } from 'react'
import PeekSettlement from '@/components/PeekSettlement'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { buildPeek, peekAge, type PeekSection } from '@/lib/deal-peek'
import { chipStyle } from '@/lib/deal-labels'
import { useDealFile } from '@/components/DealFile'
import { byUrgency, newestFirst, toneOf, whenLabel, dueLabel } from '@/lib/deal-notes'
import { trailFor, addPatch } from '@/lib/the-settlement-trail'
import { checkedWrite } from '@/lib/checked-write'
import { useWhoIAm } from '@/lib/use-who-i-am'
import { getWaitingOnLabel } from '@/lib/deal-status'

// A look at a deal without opening it.
//
// One job: answer "does this need me today". Everything on it is already
// recorded somewhere, and NOTHING on it is editable — it is a look, not a second
// place to change things, for the same reason dragging a card opens the real
// panel rather than writing a half record.
//
// No statement figures. A score without its working is worse than no score, and
// Statements is a screen of its own — the button at the foot goes straight there.

function Section({ s }: { s: PeekSection }) {
  if (!s.fields.length) return null
  return (
    <div className="mb-4 last:mb-0">
      <p className="text-[9.5px] font-bold tracking-[.09em] uppercase text-muted m-0 mb-2">{s.title}</p>
      {s.fields.map((f, i) => (
        <div key={f.key + i} className="flex gap-2.5 mb-1.5 text-[12.5px] leading-[1.45]">
          <span className="text-muted w-[92px] flex-none">{f.key}</span>
          <span className={f.muted ? 'text-faint' : 'text-ink font-[520]'}>{f.value}</span>
        </div>
      ))}
    </div>
  )
}

export default function DealPeek({ deal, lenderName, brokerName, creditName, colours, onClose, onStep, onSaved, me: given }: {
  deal: any
  /** Whose name goes against an outstanding cleared or an update written here. */
  me?: { name?: string | null } | null
  lenderName?: string
  brokerName?: string
  creditName?: string
  // The same label colours the card was drawn with. Opening a quick look must
  // not repaint the chips.
  colours?: { type?: any; use?: any }
  onClose: () => void
  onStep?: (dir: -1 | 1) => void
  // A TICK MADE FROM HERE HAS TO REACH THE BOARD BEHIND IT. Without this the
  // card keeps its old chips until the page is reloaded, and a screen that
  // disagrees with itself is worse than a screen that made you open the deal.
  onSaved?: (patch: Record<string, any>) => void
}) {
  const router = useRouter()
  const { notes, alerts } = useDealFile(deal.id)
  // Passed in where the screen already knows; asked for where it does not -
  // the board has never needed to know who is signed in. See lib/use-who-i-am.ts.
  const found = useWhoIAm()
  const me = given || found
  const p = buildPeek(deal, { lenderName, brokerName, creditName, colours })
  const waiting = getWaitingOnLabel(deal, creditName)

  // Arrow keys walk the column without closing, so nine compliance-sent deals can
  // be looked at in a few seconds instead of opening and backing out of each one.
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') { onClose(); return }
      if (e.key === 'ArrowLeft') { e.preventDefault(); onStep?.(-1) }
      if (e.key === 'ArrowRight') { e.preventDefault(); onStep?.(1) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, onStep])

  return (
    <div onClick={onClose}
      className="fixed inset-0 z-50 bg-ink/40 flex items-start justify-center p-6 overflow-auto">
      <div onClick={e => e.stopPropagation()}
        className="bg-card rounded-[13px] w-full max-w-[660px] mt-[6vh] overflow-hidden shadow-[0_14px_40px_rgba(34,31,27,.22)]">

        <div className="px-[18px] pt-4 pb-3 border-b border-line">
          <h3 className="text-[16.5px] font-[640] tracking-[-.01em] m-0 mb-1.5 text-ink">{p.title}</h3>
          <div className="flex gap-1.5 flex-wrap items-center">
            {p.chips.map(c => (
              <span key={c.id} className="text-[9px] font-bold tracking-[.04em] uppercase rounded px-1.5 py-[2px] border"
                    style={chipStyle(c.colour)}>{c.label}</span>
            ))}
            <span className="text-[9px] font-bold tracking-[.04em] uppercase rounded px-1.5 py-[2px] border"
                  style={chipStyle('var(--color-brand-ink)')}>{p.phaseLabel}</span>
            <span className="text-[11px] text-faint">{peekAge(deal)}</span>
          </div>
        </div>

        {waiting && (
          <div className="px-[18px] py-2.5 text-[12.5px] bg-chase-bg border-b border-chase-edge text-chase">
            {waiting.text}
          </div>
        )}

        <div className="grid grid-cols-2">
          <div className="px-[18px] py-3.5">
            <Section s={p.loan} />
            <Section s={p.security} />
          </div>
          <div className="px-[18px] py-3.5 border-l border-line">
            <Section s={p.who} />
            <Section s={p.dates} />
          </div>
        </div>

        {/* What is wrong comes first. The whole point of a quick look is to
            answer "is anything on fire here" before you commit to opening it. */}
        {byUrgency(alerts).length > 0 && (
          <div className="px-[18px] pb-3">
            <p className="text-[9.5px] font-bold tracking-[.09em] uppercase text-chase m-0 mb-2">
              &#9888; Needs action
              <span className="font-normal normal-case tracking-normal text-faint">
                {' '}&middot; {byUrgency(alerts).length} open
              </span>
            </p>
            {byUrgency(alerts).slice(0, 3).map(a => {
              const red = toneOf(a) === 'red'
              return (
                <div key={a.id}
                  className={`flex gap-2 items-start rounded-lg px-2.5 py-2 mb-1.5 last:mb-0 border ${
                    red ? 'border-chase-edge bg-chase-bg' : 'border-chase-edge bg-chase-bg'}`}>
                  <span className={`w-[6px] h-[6px] rounded-full shrink-0 mt-[6px] ${red ? 'bg-chase' : 'bg-waiting'}`} />
                  <span className="min-w-0">
                    <span className="block text-[12px] text-ink font-[600]">{a.title}</span>
                    <span className="block text-[10.5px] text-muted">
                      {a.owner_name || 'nobody yet'}{a.due_on ? ` · ${dueLabel(a.due_on)}` : ''}
                    </span>
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {/* SALES NOTES ARE NOT IN THE QUICK LOOK. 22 Oct 2026, Fabio: "remove
            sales notes ... otherwise it is too much info".
            //
            It is a paragraph, and this panel answers one question - is anything
            on fire here - before somebody commits to opening the deal. It is
            the first thing on the right once they do. */}

        {/* The last few things that happened, so the quick look answers "where
            is this up to" as well as "what is it". */}
        {newestFirst(notes).length > 0 && (
          <div className="px-[18px] pb-4">
            <p className="text-[9.5px] font-bold tracking-[.09em] uppercase text-muted m-0 mb-2">
              &#128338; Last file update
              {notes.length > 1 && <span className="font-normal normal-case tracking-normal text-faint"> · {notes.length} in total</span>}
            </p>
            <div className="border-l-2 border-line pl-2.5 ml-[2px]">
              {newestFirst(notes).slice(0, 1).map(n => (
                <div key={n.id} className="mb-2 last:mb-0">
                  <p className="text-[10px] text-faint m-0">
                    {whenLabel(n.created_at)} · {n.kind === 'system' ? 'recorded automatically' : (n.author_name || 'unknown')}
                  </p>
                  <p className={`text-[12px] m-0 leading-[1.45] ${n.kind === 'system' ? 'text-muted italic' : 'text-body'}`}>
                    {n.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MARKING THINGS OFF WITHOUT OPENING THE DEAL. The strip only appears
            on a deal that is on a settlement step, and everything on it is
            also on the settlement panel - it is an option, not a rule.
            See components/PeekSettlement.tsx. */}
        <PeekSettlement deal={deal} onSaved={onSaved} me={me} />

        {/* THE LATEST UPDATE, AND A BAR TO ADD THE NEXT ONE - 2 Dec 2026.
            Fabio: "the magnifying glass I want to open the latest update only,
            not all of them, and the bar where you can add an update."
            ONE ENTRY, NOT THE TRAIL. The trail is on the deal; what the board
            needs is the last thing that happened and somewhere to write the
            next. The link opens the deal if the history is wanted. */}
        <PeekLatestUpdate deal={deal} me={me} onSaved={onSaved} />

        <div className="flex gap-2 items-center px-[18px] py-3 border-t border-line bg-gray-50">
          <button onClick={() => router.push(`/deals/${deal.id}`)}
            className="text-[12.5px] rounded-lg px-3 py-1.5 bg-brand-ink text-page font-semibold">Open deal</button>
          <button onClick={onClose}
            className="text-[12.5px] rounded-lg px-3 py-1.5 border border-line bg-card text-ink">Close</button>
          {onStep && <span className="ml-auto text-[11.5px] text-faint">← → to step through the column</span>}
        </div>
      </div>
    </div>
  )
}


/**
 * THE LAST THING THAT HAPPENED, AND SOMEWHERE TO WRITE THE NEXT.
 *
 * 2 Dec 2026. A settlement trail with six entries on it is a thing to read on
 * the deal. On a quick look, which answers "where is this up to" in a glance,
 * the sixth is the only one that matters - and the common thing after reading
 * it is writing the next one.
 *
 * ADDED, NEVER REPLACED. addPatch() appends, exactly as the box on the deal
 * does - this is the same trail seen through a smaller window.
 */
function PeekLatestUpdate({ deal, me, onSaved }: {
  deal: any
  me?: { name?: string | null } | null
  onSaved?: (patch: Record<string, any>) => void
}) {
  const router = useRouter()
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const entries = trailFor(deal)
  const latest = entries[0]

  async function add() {
    const w = words.trim()
    if (!w || busy) return
    setBusy(true); setErr('')
    const patch = addPatch(deal, w, String(me?.name || ''))
    if (!patch) { setBusy(false); return }
    const problem = await checkedWrite(
      createSupabaseBrowser().from('deals').update(patch).eq('id', deal.id),
      'The update')
    setBusy(false)
    if (problem) { setErr(problem); return }
    setWords('')
    onSaved?.(patch)
  }

  return (
    <div className="border-t border-line px-[18px] py-3">
      <p className="text-[9.5px] font-bold tracking-[.09em] uppercase text-muted m-0 mb-2">
        Latest update
      </p>
      {latest ? (
        <div className="mb-2">
          <p className="text-[12.5px] text-ink m-0 leading-[1.45]">{latest.text}</p>
          <p className="text-[10.5px] text-faint m-0 mt-[2px]">
            {[latest.by, latest.at ? whenLabel(latest.at) : ''].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : (
        <p className="text-[12px] text-faint m-0 mb-2">Nothing recorded yet.</p>
      )}
      <div className="flex gap-2">
        <input value={words} onChange={e => setWords(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void add() } }}
          disabled={busy}
          placeholder="What happened — this is added to the trail"
          aria-label="Add an update"
          className="flex-1 min-w-0 border border-line rounded-lg px-2.5 py-1.5 text-[12.3px] bg-card text-ink
                     placeholder:text-faint focus:border-brand-ink focus:outline-none" />
        <button type="button" onClick={() => void add()} disabled={busy || !words.trim()}
          className="text-[12px] font-semibold rounded-lg px-3 py-1.5 bg-brand-ink text-page disabled:opacity-40">
          Add
        </button>
      </div>
      {err && <p className="text-[11.5px] text-chase m-0 mt-1.5">{err}</p>}
      {entries.length > 1 && (
        <button type="button" onClick={() => router.push(`/deals/${deal.id}`)}
          className="text-[11px] font-semibold text-brand-ink mt-2">
          See all {entries.length} updates &rarr;
        </button>
      )}
    </div>
  )
}
