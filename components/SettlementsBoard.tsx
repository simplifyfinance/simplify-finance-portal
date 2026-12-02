'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { amountOf } from '@/lib/deal-phase'
import { chipsFor, chipStyle, dealTitle } from '@/lib/deal-labels'
import { creditColour, cardSkin, AGREED } from '@/lib/who-in-credit-owns-it'
import { readyToPush } from '@/lib/the-board-columns'
import { isOverdue, daysOnStep } from '@/lib/the-seven-steps'
import { useSettlementSettings } from '@/lib/use-settlement-settings'
import { columnsOf, finishedAndHidden, stillOwes } from '@/lib/the-settlements-board'
import { loanIdStatus } from '@/lib/loan-id'
import { OFFICE } from '@/lib/same-date-everywhere'
import DealPeek from '@/components/DealPeek'

// THE SETTLEMENTS BOARD.
//
// 2 Dec 2026. Julian and Belle were using the deals board instead of this
// screen, and said why: "the list of deals that have gone quiet is formatted in
// a vertical list that is hard to keep track of."
//
// THE CARD IS THE DEALS BOARD CARD. Fabio: "the deal cards look and feel are
// the same as our deal cards, don't deviate on the layout." So it is drawn from
// the same helpers - cardSkin, chipsFor, dealTitle, amountOf - rather than
// described again here. A change to a chip colour reaches both boards.
//
// COLUMNS KEEP THEIR WIDTH AND SCROLL SIDEWAYS. Fabio: "fit what we can and
// scroll bar side to side." Seven columns squeezed to fit a laptop is seven
// columns nobody can read, and wrapping them underneath hides the last two.
const W = 248   // the same width an open column is on the deals board

const money = (n: number | null) =>
  n === null ? '—' : '$' + Math.round(n).toLocaleString('en-AU')
const compact = (n: number) => {
  if (!n) return '—'
  if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'm'
  if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'k'
  return '$' + Math.round(n)
}

export default function SettlementsBoard({ deals, colours, onSaved }: {
  deals: any[]
  colours?: { type?: any; use?: any }
  onSaved?: (patch: Record<string, any>) => void
}) {
  const router = useRouter()
  const settings = useSettlementSettings()
  const [peeking, setPeeking] = useState<{ id: string; col: string } | null>(null)
  const cols = useMemo(() => columnsOf(deals), [deals])
  const hidden = useMemo(() => finishedAndHidden(deals), [deals])

  return (
    <div>
      <div className="overflow-x-auto pb-3 -mx-1 px-1">
        <div className="flex gap-2.5 items-start min-w-max">
          {cols.map(c => {
            const hot = c.cards.filter(d => isOverdue(d, settings.chase)).length
            const total = c.cards.reduce((t, d) => t + (amountOf(d) || 0), 0)
            return (
              <div key={c.key} style={{ width: W, flex: `0 0 ${W}px` }}
                className="rounded-xl border border-line-soft bg-gray-50 p-2.5">
                <div className="flex items-baseline gap-1.5 mb-2 px-0.5">
                  <span className="h-[7px] w-[7px] rounded-[2px] flex-none self-center"
                        style={{ background: c.key === 'settled' ? 'var(--color-done)' : 'var(--color-waiting)' }} />
                  <span className="text-[10.5px] font-bold tracking-[.06em] uppercase text-muted leading-[1.3]">
                    {c.key === 'settled' ? 'Settled · still owing' : c.label}
                  </span>
                  {hot > 0 && (
                    <span title={`${hot} past your chase setting for ${c.label}`}
                      className="text-[9.5px] font-bold tracking-[.04em] uppercase rounded-full px-[7px] py-[1px]
                                 text-chase bg-chase-bg border border-chase-edge whitespace-nowrap">
                      {hot} to chase
                    </span>
                  )}
                  <span className="ml-auto text-[11px] font-bold bg-card border border-card-line rounded-full px-1.5 text-body">
                    {c.cards.length}
                  </span>
                </div>
                <div className="text-[11px] text-muted mb-2 px-0.5 tabular-nums">
                  {total > 0 ? compact(total) : '—'}
                </div>

                {c.cards.length === 0 && (
                  <p className="text-[11px] text-faint italic px-0.5 py-2 m-0">Nothing here.</p>
                )}

                {c.cards.map(d => (
                  <Card key={d.id} d={d} colours={colours} chase={settings.chase}
                    onOpen={() => router.push(`/deals/${d.id}`)}
                    onPeek={() => setPeeking({ id: d.id, col: c.key })} />
                ))}

                {/* SAID OUT LOUD, so an almost empty column reads as finished
                    rather than broken. */}
                {c.key === 'settled' && hidden > 0 && (
                  <p className="text-[11px] text-brand-ink font-semibold px-0.5 pt-2 m-0">
                    {hidden} settled and finished — not drawn
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {peeking && (() => {
        const list = cols.find(c => c.key === peeking.col)?.cards || []
        const i = list.findIndex(x => x.id === peeking.id)
        const d = list[i]
        if (!d) return null
        return (
          <DealPeek deal={d}
            lenderName={d.lenders?.name || ''}
            colours={colours}
            onClose={() => setPeeking(null)}
            onSaved={onSaved}
            onStep={dir => {
              const next = list[(i + dir + list.length) % list.length]
              if (next) setPeeking({ id: next.id, col: peeking.col })
            }} />
        )
      })()}
    </div>
  )
}

function Card({ d, colours, chase, onOpen, onPeek }: {
  d: any
  colours?: { type?: any; use?: any }
  chase: any
  onOpen: () => void
  onPeek: () => void
}) {
  const amt = amountOf(d)
  const lender = d.lenders?.name || ''
  const agreed = readyToPush(d)
  const skin = cardSkin(agreed ? AGREED : creditColour(d.credit_officers?.name))
  const settleOn = d.settled_at || d.confirmed_settlement_date || d.expected_settlement_date
  const when = settleOn
    ? new Date(settleOn).toLocaleDateString('en-AU', { timeZone: OFFICE, day: 'numeric', month: 'short' })
    : ''
  // THE FOOT CHIP READS THE STEP IT IS ON. On most columns that is how long it
  // has been there; on the last two it is the thing being waited for, which is
  // what somebody standing at that step actually wants to know.
  const foot = footFor(d)
  const late = foot.late || isOverdue(d, chase)

  return (
    <div onClick={onOpen} style={skin as React.CSSProperties}
      className="group relative overflow-hidden border rounded-[10px] px-2.5 pt-2 pb-2 mb-2 last:mb-0
                 cursor-pointer flex flex-col h-[118px] shadow-[var(--sh)] hover:shadow-[var(--shh)]
                 transition-[translate,box-shadow] duration-150 hover:-translate-y-[2px]">
      <button title="Quick look"
        onClick={e => { e.stopPropagation(); onPeek() }}
        className="absolute top-[7px] right-2 w-[22px] h-[22px] rounded-md border border-card-line bg-card
                   text-muted flex items-center justify-center hover:border-brand-ink hover:text-brand-ink hover:bg-info-bg">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
        </svg>
      </button>

      <p className="text-[12.5px] font-[640] text-ink m-0 mr-[30px] truncate" title={d.deal_name}>
        {dealTitle(d.deal_name)}
      </p>
      <p className="text-[9.5px] font-bold tracking-[.07em] uppercase text-faint m-0 mb-[5px] truncate"
         title={`Home loan${lender ? ` · ${lender}` : ''}`}>
        Home loan{lender ? ` · ${lender}` : ''}
      </p>

      <div className="flex items-center gap-1.5 mb-1">
        {amt !== null
          ? <span className="text-[14px] font-[680] text-ink tabular-nums tracking-[-.01em]">{money(amt)}</span>
          : <span className="text-[11.5px] text-faint">No amount recorded</span>}
        {when && <span className="ml-auto text-[11px] text-muted tabular-nums">{when}</span>}
      </div>

      <div className="flex gap-1 items-center min-w-0 min-h-[19px] overflow-hidden">
        {chipsFor(d, colours).map(c => (
          <span key={c.id} title={c.label}
                className="max-w-full truncate text-[9px] font-bold tracking-[.04em] uppercase rounded px-1.5 py-[2px] border"
                style={chipStyle(c.colour)}>{c.label}</span>
        ))}
      </div>

      {/* RED ONLY WHERE IT MEANS SOMETHING - past the chase time for this step,
          or a thing that is genuinely owed. Nothing else on this card is red. */}
      <div className="mt-auto pt-1.5 flex gap-1 items-center min-w-0 min-h-[19px]">
        {foot.label && (
          <span title={foot.label}
            className={`max-w-full truncate text-[9px] font-bold tracking-[.04em] uppercase rounded px-1.5 py-[2px] border ${
              late ? 'text-chase bg-chase-bg border-chase-edge'
                   : 'text-muted bg-card border-card-line'}`}>
            {foot.label}
          </span>
        )}
      </div>
    </div>
  )
}

/** What the chip at the foot says on this deal, and whether it is red. */
function footFor(d: any): { label: string; late: boolean } {
  if (d?.settled_at) {
    const owed = stillOwes(d)
    const ids = loanIdStatus(d)
    return { label: owed, late: ids.tone === 'chase' || owed === 'Month-in call owed' }
  }
  const days = daysOnStep(d)
  if (days === null || days === undefined) return { label: '', late: false }
  return { label: days === 1 ? '1 day' : `${days} days`, late: false }
}
