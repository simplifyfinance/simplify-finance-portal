'use client'
import { whatTheBoxSays, TOLD_WORDS } from '@/lib/what-the-documents-box-says'
import { timeWords } from '@/lib/documents-say-why'

// ONE LINE AT THE TOP OF THE DOCUMENTS TAB.
//
// Whether credit has been told, or whether it is waiting because nobody is
// allocated. Nothing else.
//
// THIS USED TO BE A STRIP OF BARS AND COUNTS and Fabio took it apart, rightly:
// "why all these fucking signages". The list below is already grouped into the
// four lanes, and a group headed "Credit critical - all in" says everything a
// progress bar was trying to say, without drawing anything. What the list
// cannot say is whether an email went, so that is all this does.

export default function TheFourLanes({ deal }: { deal: any }) {
  const { lanes, line } = whatTheBoxSays(deal)
  if (!lanes.anyDocuments || line.kind === 'nothing') return null

  if (line.kind === 'told') {
    return (
      <div className="flex gap-2.5 items-start px-4 py-2.5 bg-done-bg
        border-y border-done-edge">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
          strokeLinecap="round" strokeLinejoin="round"
          className="w-[15px] h-[15px] text-done flex-none mt-[3px]">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><path d="m9 11 3 3L22 4" />
        </svg>
        <p className="m-0 text-[12.4px] leading-[1.55] text-body">
          <b className="text-ink">{TOLD_WORDS[line.what]}</b>
          <span className="text-muted"> &mdash; {timeWords(line.at)}, nobody pressed anything</span>
        </p>
      </div>
    )
  }

  // HELD IS NOT A FAILURE AND IS NOT DRAWN AS ONE. The deal is fine; it is
  // waiting on us rather than on the client. Red here would have people ringing
  // about something working exactly as intended.
  return (
    <div className="flex gap-2.5 items-start px-4 py-2.5 bg-info-bg border-y border-info-edge">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round"
        className="w-[15px] h-[15px] text-info flex-none mt-[3px]">
        <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
      </svg>
      <p className="m-0 text-[12.4px] leading-[1.55] text-body">
        <b className="text-ink">Waiting to tell credit.</b> {line.why}
      </p>
    </div>
  )
}
