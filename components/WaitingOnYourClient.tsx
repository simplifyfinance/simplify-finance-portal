'use client'
import Link from 'next/link'
import { RED_AFTER_DAYS, type ClientWait } from '@/lib/the-broker-morning'

// WAITING ON YOUR CLIENT.
//
// 3 Dec 2026. The row that started this: "Tavia De Ruvo 2026 — Mellissa Sedin
// has it — since 30 Oct", beside a box on the same screen saying the same deal
// was with the client, 34 days. Fabio: "if something is 'with client' it cant
// show with melissa as it looks like shes not doing her job."
//
// NOBODY FROM THIS OFFICE IS NAMED HERE. That is the point of the box. A file
// the client is sitting on is not somebody in credit being slow, and it is not
// counted against them anywhere else on the page either.
//
// RED AT A FORTNIGHT, which is Fabio's number, asked for and given: "2 weeks".
//
// ASK AGAIN DOES NOT FIRE AN EMAIL. It opens the file's documents with what is
// outstanding already in front of him - the same requestDocuments() the deal
// page has always used. A one-press chase that mails a client without showing
// what is being asked for is how somebody sends a request for a payslip that
// arrived yesterday.

export default function WaitingOnYourClient({ rows }: { rows: ClientWait[] }) {
  if (rows.length === 0) {
    return <p className="py-1 text-[12.5px] text-faint">Your clients have sent us everything we asked for.</p>
  }
  return (
    <>
      {rows.map(r => (
        <div key={r.id}
             className="flex items-center gap-3 border-b border-line-soft py-2.5 last:border-b-0">
          <span className="min-w-0 flex-1">
            <Link href={`/deals/${r.id}`}
              className="block truncate text-[14px] font-semibold text-ink hover:underline">
              {r.name}
            </Link>
            <span className="block truncate text-[11.5px] text-faint">
              {r.outstanding.slice(0, 3).join(', ')}
              {r.outstanding.length > 3 ? ` and ${r.outstanding.length - 3} more` : ''}
            </span>
          </span>
          <span className={`flex-none whitespace-nowrap text-[12px] font-bold ${
            r.late ? 'text-chase' : 'text-muted'}`}>
            {r.days} day{r.days === 1 ? '' : 's'}
          </span>
          <Link href={`/deals/${r.id}?pane=documents`}
            className="flex-none rounded-[8px] border border-field bg-card px-3 py-1.5
                       text-[12.5px] font-bold text-ink hover:border-ink">
            Ask again
          </Link>
        </div>
      ))}
      <p className="mt-2 text-[11px] text-faint">
        Red after {RED_AFTER_DAYS} days. Ask again opens the file with what is outstanding already ticked.
      </p>
    </>
  )
}
