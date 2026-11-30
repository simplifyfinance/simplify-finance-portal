'use client'
import { LANES } from '@/lib/which-lane'
import { whatTheBoxSays, TOLD_WORDS } from '@/lib/what-the-documents-box-says'
import { timeWords } from '@/lib/documents-say-why'

// THE FOUR LANES, AT THE TOP OF THE DOCUMENTS BOX.
//
// Until this, the box answered "how many are in" and nothing else. Nine of
// sixteen tells you nothing about whether the deal can move: nine lodgement
// documents and no payslip is a deal going nowhere, and eight settlement
// documents outstanding on a deal with every credit document in is a deal that
// should already be with credit.
//
// So: what is holding it, and who has been told. Nothing else belongs here.
//
// A LANE WITH NOTHING ON IT SAYS SO. Most deals have no Simplify compliance
// documents at all. A bar reading "0 of 0" looks like a fault and somebody
// will come and ask about it - which is a worse outcome than a quiet line of
// text saying there is nothing to wait for.

export default function TheFourLanes({ deal }: { deal: any }) {
  const { lanes, line } = whatTheBoxSays(deal)
  if (!lanes.anyDocuments) return null

  return (
    <div className="mx-4 mt-3 rounded-[11px] border border-card-line bg-card overflow-hidden">
      {lanes.lanes.map((s, i) => {
        const meta = LANES.find(l => l.key === s.lane)!
        const none = s.total === 0
        const left = s.total - s.inHand
        const pct = s.total === 0 ? 0 : Math.round((s.inHand / s.total) * 100)
        return (
          <div key={s.lane}
            className={`flex items-center gap-2.5 px-3 py-2.5 ${i > 0 ? 'border-t border-line-soft' : ''}`}>
            <span className={`w-[18px] h-[18px] rounded-[5px] grid place-items-center flex-none
              text-[10.5px] font-extrabold ${s.complete && !none
                ? 'bg-done-bg text-done' : 'bg-page text-faint'}`}>{meta.number}</span>

            <div className="min-w-0 flex-1">
              <div className={`text-[13px] leading-[1.35] ${s.complete && !none
                ? 'text-muted font-medium' : 'text-ink font-semibold'}`}>{meta.label}</div>
              {!none && (
                <div className="h-[4px] rounded-full bg-line-soft mt-[5px] max-w-[220px] overflow-hidden">
                  <div className={`h-full rounded-full ${s.complete ? 'bg-done' : 'bg-docs'}`}
                       style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>

            <span className={`text-[11.4px] font-bold rounded-full px-2.5 py-[3px] border flex-none
              tabular-nums ${none
                ? 'bg-page border-line text-faint font-semibold'
                : s.complete
                  ? 'bg-done-bg border-done-edge text-done'
                  : 'bg-card border-line text-ink'}`}>
              {none ? 'none asked for' : s.complete ? 'all in' : `${left} still to come`}
            </span>
          </div>
        )
      })}

      {line.kind === 'told' && (
        <div className="flex gap-2.5 items-start px-3 py-2.5 border-t border-done-edge bg-done-bg">
          <span className="w-[7px] h-[7px] rounded-full bg-done flex-none mt-[6px]" />
          <p className="m-0 text-[12.2px] leading-[1.55] text-body">
            <b className="text-ink">{TOLD_WORDS[line.what]}</b>
            <span className="block text-[11.4px] text-muted mt-[2px]">
              {timeWords(line.at)} — nobody pressed anything
            </span>
          </p>
        </div>
      )}

      {/* HELD IS NOT A FAILURE AND IS NOT DRAWN AS ONE. The deal is fine; it is
          waiting on us rather than on the client. Red here would have people
          ringing about a deal that is working exactly as intended. */}
      {line.kind === 'held' && (
        <div className="flex gap-2.5 items-start px-3 py-2.5 border-t border-info-edge bg-info-bg">
          <span className="w-[7px] h-[7px] rounded-full bg-info flex-none mt-[6px]" />
          <p className="m-0 text-[12.2px] leading-[1.55] text-body">
            <b className="text-ink">Waiting to tell credit.</b> {line.why}
          </p>
        </div>
      )}
    </div>
  )
}
