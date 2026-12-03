'use client'
import Link from 'next/link'
import { useState } from 'react'
import {
  morningList, morningWords, byKind, KIND_HEADING, KIND_RULE,
  type MorningItem, type MorningKind,
} from '@/lib/the-morning-list'
import { useSettlementSettings } from '@/lib/use-settlement-settings'

// THE MORNING LIST.
//
// Everything that needs somebody, across every deal, at the top of the screen
// they already open. The spec: "You should not have to open a file to find out
// it has gone quiet."
//
// FIVE BOXES, NOT ONE LIST - 3 Dec 2026.
//
// It was one column of 22 rows under four headings that all looked the same.
// Fabio: "it's just very bland, it's just blending in... it's very long. They're
// all morphing into one thing, which is this morning. It's just not intuitive."
//
// Those 22 rows are five different jobs. Sending settlement numbers, ringing a
// broker, booking a date, chasing a file and making a courtesy call are not the
// same work and do not belong under one heading in one column. So each is a box
// with its own count, its own money and its own one-line rule - and each box
// scrolls INSIDE itself, so the page is one screen whether there are 22 things
// on it or 60.
//
// EVERY BOX SAYS WHAT IS IN IT. Fabio: "we built this, but we never really
// explained to people what the things actually do." One line under every title,
// always visible, no hovering. The question mark adds the sentence that does
// not fit - and for the follow-up box, where the setting behind it lives.
//
// A MONTH ON IS A STRIP. It was ten of the twenty-two and the least urgent
// thing on the page, taking half the screen.
//
// ONE COLOUR, AND IT MEANS ONE THING. Red is late and nothing else: a
// settlement about to happen with work outstanding, a contract date that will
// not be met, a follow-up past its day. A lender being slow is not an error.

const RED = new Set<MorningKind>(['dated', 'chase'])

// What the question mark says, where one line was not enough.
const MORE: Partial<Record<MorningKind, { text: string; link?: string }>> = {
  could: {
    text: 'Refinances and equity releases lodged this month, and purchases whose settlement date '
      + 'falls in this month. None of them are counted in Booked or Expected yet — a call to the '
      + 'broker is what decides whether they land. A deal leaves this box the moment a date is booked.',
  },
  chase: {
    text: 'Every step on the board has a number of days it is allowed to sit. A deal turns up here '
      + 'when nothing has been written on it for longer than that.',
    link: 'Change the days in Settings → Settlements',
  },
  dated: {
    text: 'Every deal with a settlement date inside the next seven days, whether or not anything '
      + 'is outstanding on it. The row says what is still owed.',
  },
  nodate: {
    text: 'Formally approved, not settled, and carrying no settlement date of any kind — not '
      + 'confirmed, not expected. A deal with no date belongs to no month, so it is invisible to '
      + 'the total until somebody puts one on.',
  },
  checkin: {
    text: 'Settled thirty days ago with the one-month call and email still owed. Nothing here is '
      + 'at risk.',
    link: 'Change the thirty days in Settings → Settlements',
  },
}

function Row({ item, red }: { item: MorningItem; red: boolean }) {
  return (
    <Link href={`/deals/${item.dealId}`}
      className="flex items-center gap-3 border-b border-line-soft px-3.5 py-2 text-[13px]
                 last:border-b-0 hover:bg-page">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink">{item.dealName}</span>
        <span className="block truncate text-[11.8px] text-faint">{item.words}</span>
      </span>
      <span className={`whitespace-nowrap text-[11.5px] ${red ? 'font-bold text-chase' : 'text-faint'}`}>
        {item.since}
      </span>
    </Link>
  )
}

function Box({ kind, rows, wide = false }: { kind: MorningKind; rows: MorningItem[]; wide?: boolean }) {
  const [open, setOpen] = useState(false)
  const more = MORE[kind]
  if (rows.length === 0) return null
  return (
    <section className={`relative rounded-xl border bg-card ${
      kind === 'dated' ? 'border-chase-edge' : 'border-line'} ${wide ? '' : ''}`}>
      <div className="flex items-center gap-2 px-3.5 pb-0.5 pt-3">
        <span className="text-[13.5px] font-bold tracking-tight text-ink">{KIND_HEADING[kind]}</span>
        <span className={`rounded-full border px-2 text-[11px] font-extrabold ${
          kind === 'dated' ? 'border-chase-edge bg-chase-bg text-chase'
            : kind === 'checkin' ? 'border-done-edge bg-done-bg text-done'
            : kind === 'chase' ? 'border-line bg-page text-muted'
            : 'border-info-edge bg-info-bg text-info'}`}>
          {rows.length}
        </span>
        {more && (
          <button type="button" onClick={() => setOpen(o => !o)}
            aria-label={`What is in ${KIND_HEADING[kind]}`}
            className={`grid h-[17px] w-[17px] flex-none place-items-center rounded-full border
                        text-[10.5px] font-extrabold ${open
                          ? 'border-info bg-info-bg text-info'
                          : 'border-field bg-card text-faint hover:border-ink hover:text-ink'}`}>?</button>
        )}
      </div>
      <p className="px-3.5 pb-2.5 pt-1 text-[11.8px] leading-relaxed text-muted">{KIND_RULE[kind]}</p>

      {/* THE SENTENCE THAT DID NOT FIT, AND WHERE TO CHANGE IT.
          It hangs over the rows rather than pushing them down, so opening it
          does not move the thing somebody was about to click. */}
      {open && more && (
        <div className="absolute left-3.5 right-3.5 top-9 z-20 rounded-[10px] border-[1.5px]
                        border-info-edge bg-card px-3.5 py-3 shadow-[0_10px_24px_rgba(0,0,0,.10)]">
          <p className="m-0 text-[12.2px] leading-relaxed text-body">{more.text}</p>
          {more.link && (
            <Link href="/settings?pane=settlements"
              className="mt-2 inline-block text-[11.8px] font-bold text-info">{more.link} →</Link>
          )}
        </div>
      )}

      <div className="max-h-[196px] overflow-y-auto border-t border-line-soft">
        {rows.map((item, i) => (
          <Row key={`${item.dealId}-${item.kind}-${i}`} item={item} red={RED.has(kind)} />
        ))}
      </div>
    </section>
  )
}

export default function MorningList({ deals }: { deals: any[] }) {
  const settings = useSettlementSettings()
  const [shut, setShut] = useState(false)

  const items = morningList(deals || [], settings)
  const groups = byKind(items)

  // A QUIET BOOK SAYS SO. "The screen is never blank" - an empty list that
  // draws nothing reads as something that failed to load.
  if (items.length === 0) {
    return (
      <div className="mb-4 rounded-xl border border-line bg-card px-4 py-3">
        <span className="text-[13px] font-semibold text-ink">{morningWords(items)}</span>
        <span className="ml-2 text-[12.5px] text-faint">
          Nothing settles this week, nothing is overdue a follow-up, every approved deal has a
          settlement date, and no check-in is owed.
        </span>
      </div>
    )
  }

  return (
    <div className="mb-4">
      <button onClick={() => setShut(s => !s)}
        className="mb-2.5 flex w-full items-center gap-2.5 rounded-xl border border-line bg-card
                   px-4 py-2.5 text-left">
        <span className="text-[10.5px] font-extrabold uppercase tracking-[.08em] text-muted">
          This morning
        </span>
        <span className="text-[13px] font-bold text-ink">{morningWords(items)}</span>
        <span className="ml-auto text-[11.5px] text-faint">{shut ? 'show' : 'hide'}</span>
      </button>

      {!shut && (
        <>
          {/* FOUR CHAPTERS, TWO ACROSS. The order is the order the work matters:
              what is settling, what could, what is approved and waiting, what
              nobody has touched. */}
          <div className="grid gap-3 lg:grid-cols-2">
            <Box kind="dated" rows={groups.dated} />
            <Box kind="could" rows={groups.could} />
            <Box kind="nodate" rows={groups.nodate} />
            <Box kind="chase" rows={groups.chase} />
          </div>
          {/* AND THE ONE THAT CAN WAIT, ACROSS THE BOTTOM. */}
          {groups.checkin.length > 0 && (
            <div className="mt-3"><Box kind="checkin" rows={groups.checkin} wide /></div>
          )}
        </>
      )}
    </div>
  )
}
