'use client'

import { useMemo, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { checkedWrite } from '@/lib/checked-write'
import {
  owed, owedForMonth, officeMonth, tally, money, brokerRates, headline,
  namesForTransfer, replyLink, charitiesFrom, logoFor, markFor, runningTotal,
  counterIsPublic, counterLine,
  type Charity, type ReviewRow,
} from '@/lib/review-for-good'

// WHAT CAME BACK, WHO IS GETTING THEM, AND WHAT WE OWE.
//
// 3 Dec 2026. The first version of this screen drew nothing at all until the
// first review arrived, which is honest and useless - Fabio opened it on day
// one and found a blank page. A screen with no data should still show its own
// shape, so somebody can see what it is for before it has anything in it.

const stars = (n: any) => {
  const k = Math.round(Number(n) || 0)
  return '★'.repeat(k) + '☆'.repeat(Math.max(0, 5 - k))
}

const dayMonth = (v: any) => {
  const d = new Date(String(v || ''))
  if (isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short',
                                            timeZone: 'Australia/Sydney' }).format(d)
}

const monthName = (ym: string) => {
  const [y, m] = String(ym || '').split('-').map(Number)
  if (!y || !m) return ym
  return new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, 1)))
}

const KEY = 'text-[9.5px] font-extrabold tracking-[0.1em] uppercase text-[#8d8a85]'
const DIM = 'text-[11px] text-[#8d8a85]'

export default function ReviewsClient({ rows, unreadable, why, brokerNames, charities, settings }: {
  rows: ReviewRow[]
  unreadable: boolean
  why?: string
  brokerNames: Record<string, string>
  charities: Charity[]
  settings: any
}) {
  const [all, setAll] = useState<ReviewRow[]>(rows)
  const [busy, setBusy] = useState('')
  const [said, setSaid] = useState('')

  const charityName = (k: any) =>
    charities.find(c => c.key === String(k || ''))?.name || String(k || '—')
  const colourOf = (k: any) =>
    charities.find(c => c.key === String(k || ''))?.colour || '#107EA8'
  const learnOf = (k: any) => charities.find(c => c.key === String(k || ''))?.learnUrl || ''

  const head = useMemo(() => headline(all), [all])
  const thisMonth = officeMonth(null)
  const outstanding = useMemo(() => owed(all), [all])
  const months = useMemo(() => {
    const set = new Set<string>()
    for (const r of all) if (r.reviewed_at && !r.donated_at) set.add(officeMonth(r.reviewed_at))
    return [...set].sort().reverse()
  }, [all])

  const paidMonths = useMemo(() => {
    const by = new Map<string, { people: number; cents: number; when: string; ref: string }>()
    for (const r of all) {
      if (!r.donated_at) continue
      const ym = officeMonth(r.reviewed_at)
      const at = by.get(ym)
        || { people: 0, cents: 0, when: r.donated_at, ref: String(r.donation_ref || '') }
      at.people += 1
      at.cents += Number(r.donation_cents ?? 2500) || 0
      by.set(ym, at)
    }
    return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [all])

  // THE RUNNING TOTAL AND WHETHER ANYBODY OUTSIDE CAN SEE IT.
  //
  // The switch lives in Settings as well, and both write the same column. This
  // one is here because this is the screen where somebody is looking at the
  // number and deciding whether it is big enough to show - which is the moment
  // Fabio described: "I want the donations to be meaningful enough to then
  // start obviously promoting how much we have donated."
  const [shown, setShown] = useState<boolean>(counterIsPublic(settings))
  const total = useMemo(() => runningTotal(all), [all])
  const line = useMemo(() => counterLine(all), [all])

  const rates = useMemo(() => brokerRates(all), [all])
  const reviewed = useMemo(() => all.filter(r => r.reviewed_at), [all])

  async function markDonated(ym: string) {
    const t = owedForMonth(all, ym)
    if (t.people === 0) return
    const ref = window.prompt(
      `Marking ${monthName(ym)} as donated — ${t.people} clients, ${money(t.cents)}.\n\n`
      + 'Type the reference from the transfer so it can be found later:')
    if (ref === null) return
    const when = new Date().toISOString()
    setBusy(ym); setSaid('')
    const supabase = createSupabaseBrowser()
    const ids = t.rows.map(r => String(r.id)).filter(Boolean)
    const problem = await checkedWrite(
      supabase.from('reviews').update({ donated_at: when, donation_ref: ref.trim() || null })
        .in('id', ids).is('donated_at', null),
      monthName(ym))
    setBusy('')
    if (problem) { setSaid(problem); return }
    setAll(prev => prev.map(r => ids.includes(String(r.id))
      ? { ...r, donated_at: when, donation_ref: ref.trim() || null } : r))
    setSaid(`${monthName(ym)} is marked as donated.`)
  }

  // ONE COLUMN, WRITTEN THE CHECKED WAY. Row level security refuses by handing
  // back no rows and no error, so an unchecked update here would flip the button
  // on screen and change nothing in the database - and the next person to open
  // the page would find it off again with no explanation.
  async function toggleCounter() {
    const next = !shown
    setBusy('counter'); setSaid('')
    const supabase = createSupabaseBrowser()
    const problem = await checkedWrite(
      supabase.from('settings').update({ review_counter_public: next })
        .eq('id', 'singleton').select('id'),
      'the running total')
    setBusy('')
    if (problem) { setSaid(problem); return }
    setShown(next)
    setSaid(next
      ? 'The running total is on the review page now.'
      : 'The running total is hidden from clients again.')
  }

  async function copyNames() {
    const text = namesForTransfer(all, settings)
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setSaid('The names are on your clipboard, grouped by charity.')
    } catch {
      setSaid('Your browser would not let us copy. The names are in the list below.')
    }
  }

  if (unreadable) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-bold text-ink">Reviews</h1>
        <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-body">
          The reviews could not be read just now, so nothing is shown. This is not an empty list
          &mdash; it is a list we could not look at. Refresh, and if it keeps happening tell
          somebody rather than assuming there is nothing here.
        </p>
        {why && (
          <p className="mt-3 max-w-xl rounded-lg border border-line bg-field-soft px-3 py-2
                        font-mono text-[12px] leading-relaxed text-muted">{why}</p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3.5 p-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">Reviews</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          Review for Good. What came back, who is getting them, and what we owe.
        </p>
      </div>

      {/* ------------------------------------------------------------------ */}
      <div className="rounded-xl bg-[#211F1D] px-[18px] py-3.5">
        <div className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase
                        tracking-[0.13em] text-page">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#6FD3FF]" />
          Review for Good
          <span className={`ml-auto ${DIM}`}>
            {head.reviewed} of {head.asked} clients asked have answered
            {head.asked > 0 && ` · ${head.rate}%`}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-y-3 gap-x-8">
          <div>
            <div className={KEY}>Reviews</div>
            <div className="mt-0.5 text-[26px] font-extrabold leading-none text-[#6FD3FF]">
              {head.reviewed}</div>
            <div className={`${DIM} mt-0.5`}>
              {head.stars ? `${head.stars} stars on average` : 'none yet'}</div>
          </div>
          <div>
            <div className={KEY}>Posted publicly</div>
            <div className="mt-0.5 text-[26px] font-extrabold leading-none text-[#64E8BB]">
              {head.posted}</div>
            <div className={`${DIM} mt-0.5`}>
              {head.google} Google &middot; {head.productreview} ProductReview</div>
          </div>
          <div>
            <div className={KEY}>Donated</div>
            <div className="mt-0.5 text-[26px] font-extrabold leading-none text-page">
              {money(head.donatedCents)}</div>
            <div className={`${DIM} mt-0.5`}>paid</div>
          </div>
          <div>
            <div className={KEY}>Owed now</div>
            <div className="mt-0.5 text-[26px] font-extrabold leading-none text-page">
              {money(head.owedCents)}</div>
            <div className={`${DIM} mt-0.5`}>
              {head.owedPeople} {head.owedPeople === 1 ? 'client' : 'clients'}</div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      <section className="rounded-xl border border-line bg-card p-[18px]">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[15.5px] font-bold tracking-tight text-ink">Donations</h2>
          <span className={`ml-auto text-[12.5px] font-bold ${
            outstanding.people === 0 ? 'text-done' : 'text-info'}`}>
            {outstanding.people === 0 ? 'Nothing owed' : `${money(outstanding.cents)} owed`}
          </span>
        </div>
        <p className="mt-0.5 text-[12.5px] text-muted">
          {outstanding.people === 0
            ? 'Every review that has come back has been paid for.'
            : `${outstanding.people} ${outstanding.people === 1 ? 'client has' : 'clients have'} left a review that has not been paid for yet.`}
        </p>

        {/* THE TWO CAUSES, ALWAYS - with or without money against them, so the
            links to them are on this screen whether or not anybody has chosen
            one yet. */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {charities.map(c => {
            const bit = outstanding.byCharity.find(x => x.charity === c.key)
            return (
              <div key={c.key}
                   className="flex items-center gap-3 rounded-xl border border-line p-3">
                {/* THEIR BEAR. 3 Dec 2026 - the same picture the client sees on
                    the review page, from the same lookup, so the two screens
                    cannot drift apart. No file, no picture, just the colour. */}
                <span className="grid h-9 w-9 flex-none place-items-center overflow-hidden
                                 rounded-lg text-[10.5px] font-extrabold text-white"
                      style={{ background: c.colour }}>
                  {logoFor(c.key)
                    ? <img src={logoFor(c.key)} alt="" className="h-full w-full object-cover" />
                    : markFor(c.key, c.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-bold text-ink">{c.name}</span>
                  <span className="block text-[11.8px] text-muted">
                    {bit ? `${bit.people} ${bit.people === 1 ? 'client chose' : 'clients chose'} it`
                         : 'nobody yet this month'}
                  </span>
                  {c.learnUrl && (
                    <a href={c.learnUrl} target="_blank" rel="noopener noreferrer"
                       className="text-[11.3px] text-info underline decoration-info-edge">
                      {c.learnUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')} &rarr;
                    </a>
                  )}
                </span>
                <span className="ml-auto text-[17px] font-bold tracking-tight text-ink">
                  {money(bit?.cents || 0)}
                </span>
              </div>
            )
          })}
        </div>

        {months.map(ym => {
          const t = owedForMonth(all, ym)
          return (
            <div key={ym} className="mt-4 flex flex-wrap items-center gap-3 border-t
                                     border-line-soft pt-4">
              <span className="text-[13px] text-body">
                <b className="text-ink">{monthName(ym)}</b> &mdash; {t.people}{' '}
                {t.people === 1 ? 'client' : 'clients'}, {money(t.cents)}
                {ym === thisMonth ? ' so far' : ''}
              </span>
              <span className="ml-auto flex flex-wrap gap-2">
                <button onClick={() => void markDonated(ym)} disabled={Boolean(busy)}
                        className="rounded-lg bg-info px-4 py-2 text-[13px] font-bold text-white
                                   disabled:opacity-60">
                  {busy === ym ? 'Saving…' : `Mark ${monthName(ym).split(' ')[0]} as donated`}
                </button>
                <button onClick={() => void copyNames()}
                        className="rounded-lg border border-field px-4 py-2 text-[13px]
                                   font-bold text-ink">Copy the names</button>
              </span>
            </div>
          )
        })}

        {said && <p className="mt-3 text-[12.5px] text-muted">{said}</p>}

        {outstanding.people > 0 && (
          <p className="mt-2 text-[11.8px] leading-relaxed text-faint">
            One transfer covers both &mdash; same foundation, same ABN. &ldquo;Copy the
            names&rdquo; puts the list on your clipboard for the reference or the covering email.
          </p>
        )}

        {paidMonths.length > 0 && (
          <div className="mt-5 border-t border-line-soft pt-4">
            <p className="mb-2 text-[9.5px] font-extrabold uppercase tracking-[.09em] text-muted">
              Already donated
            </p>
            {paidMonths.map(([ym, v]) => (
              <div key={ym} className="flex items-center gap-2 border-b border-line-soft py-2
                                       text-[12.8px] last:border-b-0">
                <span className="grid h-[17px] w-[17px] flex-none place-items-center rounded-[5px]
                                 border border-done-edge bg-done-bg text-[10px] font-bold text-done">✓</span>
                <span><b className="text-ink">{monthName(ym)}</b> &mdash; {v.people}{' '}
                  {v.people === 1 ? 'client' : 'clients'}, {money(v.cents)}</span>
                <span className="ml-auto text-[11.5px] text-faint">
                  paid {dayMonth(v.when)}{v.ref ? ` · ref ${v.ref}` : ''}
                </span>
              </div>
            ))}
            <p className="mt-2 text-[11.5px] leading-relaxed text-faint">
              This is the record. If anybody ever asks whether the donations really happened
              &mdash; a client, the foundation, anyone &mdash; the answer is this list.
            </p>
          </div>
        )}
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* THE RUNNING TOTAL, AND THE SWITCH THAT PUTS IT IN FRONT OF CLIENTS.
          Fabio, 3 Dec: "Add the view to the portal how we track when we publish
          the donations on the bottom of the come."

          OFF UNTIL HE SAYS OTHERWISE - "I want the donations to be meaningful
          enough to then start obviously promoting how much we have donated".
          So the box below shows him the exact sentence a client would read,
          whether or not anybody can read it yet, and one button decides. */}
      <section className="rounded-xl border border-line bg-card p-[18px]">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[15.5px] font-bold tracking-tight text-ink">The running total</h2>
          <span className={`ml-auto rounded-full border px-2.5 py-1 text-[11px] font-bold
                            ${shown ? 'border-done-edge bg-done-bg text-done'
                                    : 'border-line bg-page text-muted'}`}>
            {shown ? 'Showing on the review page' : 'Hidden from clients'}
          </span>
        </div>
        <p className="mt-0.5 text-[12.5px] text-muted">
          What sits at the bottom of the review page.{' '}
          {shown ? 'Clients can see it now.' : 'Off until you say otherwise.'}
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line p-3">
            <div className={KEY}>Counted</div>
            <div className="mt-0.5 text-[22px] font-bold tracking-tight text-ink">{total.people}</div>
            <div className="text-[11.5px] text-faint">
              {total.people === 1 ? 'client who reviewed' : 'clients who reviewed'}
            </div>
          </div>
          <div className="rounded-xl border border-line p-3">
            <div className={KEY}>Raised</div>
            <div className="mt-0.5 text-[22px] font-bold tracking-tight text-ink">
              {money(total.raisedCents)}</div>
            <div className="text-[11.5px] text-faint">across both brands</div>
          </div>
          <div className="rounded-xl border border-line p-3">
            <div className={KEY}>Paid so far</div>
            <div className="mt-0.5 text-[22px] font-bold tracking-tight text-ink">
              {money(total.paidCents)}</div>
            <div className="text-[11.5px] text-faint">
              {total.owedCents > 0 ? `${money(total.owedCents)} still owed` : 'nothing owed'}
            </div>
          </div>
        </div>

        {/* THE SENTENCE ITSELF, NOT A DESCRIPTION OF IT. Fabio should never have
            to press the button to find out what the button does. */}
        <div className="mt-4 rounded-xl bg-page p-4">
          <div className={KEY}>What a client would see today</div>
          <p className="mt-3 text-center text-[13.5px] leading-relaxed text-body">
            {line
              ? <><b className="text-ink">{line.split(' — ')[0]}</b>
                  {line.includes(' — ') ? ` — ${line.split(' — ').slice(1).join(' — ')}` : ''}</>
              : <span className="text-faint">
                  Nothing yet. The line appears the moment the first review comes back.
                </span>}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
          <button onClick={toggleCounter} disabled={busy === 'counter'}
                  className={`rounded-lg px-4 py-2.5 text-[13px] font-bold text-white
                              ${shown ? 'bg-ink' : 'bg-info'} disabled:opacity-60`}>
            {busy === 'counter' ? 'Saving…'
              : shown ? 'Hide it from clients' : 'Show it on the review page'}
          </button>
          <span className="text-[12.5px] text-muted">
            {shown ? 'It is on the review page right now.'
                   : 'Clients see it the moment you press this.'}
          </span>
        </div>

        <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
          It counts <b className="text-ink">reviews, not payments</b> &mdash; somebody who leaves
          one today is in the number today, not after the month closes. One figure for the group,
          across Simplify and Navigate, the way you asked.
        </p>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section className="rounded-xl border border-line bg-card p-[18px]">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[15.5px] font-bold tracking-tight text-ink">Who is getting them</h2>
          {head.asked > 0 && (
            <span className="ml-auto text-[12.5px] font-bold text-done">
              {head.rate}% across the business</span>
          )}
        </div>
        <p className="mt-0.5 text-[12.5px] text-muted">
          Counted by person, not by ask. Somebody asked at formal and again at settlement is one
          person asked &mdash; a second ask never drags a rate down.
        </p>

        {rates.length === 0 ? (
          <p className="mt-4 text-[13px] text-muted">
            Nobody has been asked yet. This fills in from the first press of the button on a deal.
          </p>
        ) : (
          <table className="mt-4 w-full">
            <thead>
              <tr className="border-b border-line text-[9.5px] font-extrabold uppercase
                             tracking-[.09em] text-muted">
                <th className="pb-2 pr-3 text-left">Broker</th>
                <th className="pb-2 pr-3 text-left">Brand</th>
                <th className="pb-2 pr-3 text-right">Asked</th>
                <th className="pb-2 pr-3 text-right">Reviewed</th>
                <th className="pb-2 pl-3 text-left">Rate</th>
                <th className="pb-2 pr-3 text-right">Stars</th>
                <th className="pb-2 text-right">Raised</th>
              </tr>
            </thead>
            <tbody>
              {rates.map(r => (
                <tr key={r.brokerKey}
                    className="border-b border-line-soft text-[13px] last:border-b-0">
                  <td className="py-2 pr-3 font-semibold text-ink">
                    {brokerNames[r.brokerKey] || r.brokerKey}</td>
                  <td className="py-2 pr-3">
                    <span className="rounded-full border border-line px-2 py-px text-[10px]
                                     font-bold capitalize text-muted">{r.brand || '—'}</span></td>
                  <td className="py-2 pr-3 text-right text-body">{r.asked}</td>
                  <td className="py-2 pr-3 text-right text-body">{r.reviewed}</td>
                  <td className="py-2 pl-3">
                    <span className="mr-2 inline-block h-1.5 w-[90px] rounded-full bg-field-soft
                                     align-[1px]">
                      <span className="block h-1.5 rounded-full bg-info"
                            style={{ width: `${Math.max(2, r.rate * 0.9)}px` }} />
                    </span>
                    <span className="font-semibold text-ink">{r.rate}%</span>
                  </td>
                  <td className="py-2 pr-3 text-right tracking-wide text-gold">
                    {r.stars ? stars(r.stars) : '—'}</td>
                  <td className="py-2 text-right font-semibold text-ink">{money(r.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* ------------------------------------------------------------------ */}
      <section className="rounded-xl border border-line bg-card p-[18px]">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[15.5px] font-bold tracking-tight text-ink">What they said</h2>
          <span className="ml-auto text-[12.5px] text-muted">
            {reviewed.length} {reviewed.length === 1 ? 'review' : 'reviews'}
            {reviewed.length ? ` · ${money(tally(reviewed).cents)} pledged` : ''}
          </span>
        </div>

        {reviewed.length === 0 ? (
          <p className="mt-3 text-[13px] leading-relaxed text-muted">
            Nothing yet. The first one arrives when somebody rings a client, presses
            <b> Send Google review</b> on their deal, and the client answers. Everything above
            fills itself in from there.
          </p>
        ) : reviewed.map(r => {
          const reply = replyLink(settings, r)
          return (
            <div key={r.id} className="border-b border-line-soft py-3 last:border-b-0">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[13.2px] font-bold text-ink">{r.applicant_name}</span>
                <span className="tracking-wide text-gold text-[12px]">{stars(r.stars)}</span>
                {r.repeat_of && (
                  <span className="rounded-full border border-line px-2 py-px text-[10px]
                                   font-bold text-muted">asked before</span>
                )}
                {r.posted_to && (
                  <span className="rounded-full border border-done-edge bg-done-bg px-2 py-px
                                   text-[10px] font-bold text-done">
                    posted on {r.posted_to === 'google' ? 'Google' : 'ProductReview'}
                  </span>
                )}
                <span className="ml-auto text-[11.5px] text-faint">
                  {brokerNames[String(r.broker_key)] || r.broker_key} · {dayMonth(r.reviewed_at)}
                  {r.donated_at ? ' · donated' : ' · $25 owed'}
                </span>
              </div>
              {r.words && (
                <p className="mt-1.5 max-w-3xl text-[13.2px] leading-relaxed text-body">{r.words}</p>
              )}
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-faint">
                <span>
                  {charityName(r.charity)}
                  {learnOf(r.charity) && (
                    <> &middot; <a href={learnOf(r.charity)} target="_blank" rel="noopener noreferrer"
                                   className="text-info underline decoration-info-edge">about them</a></>
                  )}
                  {' '}&middot;{' '}
                  {r.stage === 'formal' ? 'asked at formal approval' : 'asked at settlement'}
                </span>
                {/* ONE CLICK TO THE PLACE YOU ANSWER IT. Not a reply box: posting
                    a public reply needs Google's own login, so this opens the
                    dashboard rather than pretending we can post for you. */}
                {reply ? (
                  <a href={reply.url} target="_blank" rel="noopener noreferrer"
                     className="ml-auto rounded-lg border border-field px-2.5 py-1 text-[11.5px]
                                font-bold text-ink">
                    Reply on {reply.where} &rarr;
                  </a>
                ) : (
                  <span className="ml-auto text-[11.5px] text-faint">
                    Not posted anywhere &mdash; a call is the reply
                  </span>
                )}
              </p>
            </div>
          )
        })}
      </section>
    </div>
  )
}
