'use client'
import { Bubble, Act } from '@/components/TheBubble'
import { useEffect, useMemo, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { whyNotRequestable, whyOnTheList, timeWords, agoWords } from '@/lib/documents-say-why'
import { patchDealColumn } from '@/lib/patch-deal-column'
import { dayMonth, OFFICE } from '@/lib/same-date-everywhere'
import { documentsFor, documentsDue, groupedDocuments, type DocRound } from '@/lib/document-rules'
import { rowsFor, tickedCount, toRequest, withTick, withAdded, withoutAdded, withDeferred,
  withReceived, withUnreceived,
         progressOf, requestRounds, COMMON_EXTRAS, extrasNotAlreadyListed,
         type DocProgress, type DocRow, lastChase } from '@/lib/document-progress'
import { formallyApproved } from '@/lib/document-rules'
import { nowRowsOf, laterRowsOf , stillOut, cameIn, daysWaiting, isLate, SHOUT_AFTER_DAYS } from '@/lib/documents-outstanding'
import { requestDocuments } from '@/lib/request-documents'
import TheFourLanes from './TheFourLanes'
import WhatWeStillNeed from './WhatWeStillNeed'
import { whereTheyLand } from '@/lib/where-the-documents-land'
import { laneOfItem, LANES } from '@/lib/which-lane'
import { banksSeen, accountsPerBank, coveredRows, shortOfPeriod, salaryAccounts,
         expensesAccount, undeclaredBanks, type BanksSeen, type NamedAccount } from '@/lib/statement-cover'

// THE DOCUMENT BOX.
//
// One box, one list, in the same place on every stage - it sits with the deal
// information above the tabs rather than inside one, because documents are not
// a stage of the deal, they run alongside all of them. Fabio, 3 Sep 2026: "let's
// make sure it all sits on the same button with the same box where we're
// crossing documents along the way and adding. It's always the same button."
//
// Pressing request emails whoever does the requesting - set in Settings, the
// same person the "documents received" email goes to - with the list in it, and
// records on the deal what was asked for. That record is what stops the second
// press asking a client again for what they already sent.

const TICK = (
  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor"
       strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 8.4 6.2 11.4 13 4.6" />
  </svg>
)

export default function DocumentsBox({ deal, me, onUpdated, footer, variant = 'panel' }: {
  deal: any
  // The same shape the deal page hands DealAlerts and FileNotes.
  me?: { id: string | null; name: string } | null
  onUpdated?: (patch: any) => void
  /** Drawn at the foot of the box - Build a PDF. */
  footer?: React.ReactNode
  /**
   * TWO LAYOUTS, ONE COMPONENT, AND THAT IS THE WHOLE POINT.
   *
   * 'panel' is the box on the right of the deal page, exactly as it has always
   * been. 'tab' is the Documents tab: never collapsed, and the list grouped
   * into the four lanes instead of by person.
   *
   * Both run while the new way of collecting documents is tried against the old
   * one - Fabio, 30 Nov: leave the right-hand box there while the tab is tested
   * on real deals, and disconnect the current process only once it has worked.
   *
   * A SECOND COPY OF THIS COMPONENT WOULD HAVE BEEN EASIER AND WRONG. Request,
   * chase, tick, untick, add, defer and the whole received record live here. Two
   * copies drift the first time one of them is fixed, and the deal would then
   * say two different things about the same document depending which screen you
   * were on.
   */
  variant?: 'panel' | 'tab'
}) {
  const supabase = createSupabaseBrowser()
  const [open, setOpen] = useState(variant === 'tab')
  // THE QUESTIONS THE BROKER HAS UNTICKED FOR THIS REQUEST.
  //
  // Held here rather than on the deal, exactly as the BC and LO forms held it:
  // unticking drops a question from ONE ask, it does not say the answer is
  // known. A dropped one comes back next time, which is where it should be
  // asked again. See components/WhatWeStillNeed.tsx.
  const [questionsDropped, setQuestionsDropped] = useState<string[]>([])
  // PRESSED BEFORE A CLIENT IS EVER SENT A LINK. It goes and looks: can the
  // portal log in to Microsoft, can it open this client's folder, and is the
  // archive actually inside it. The answer is a sentence, never a stack trace.
  const [checking, setChecking] = useState(false)
  const [checked, setChecked] = useState<{ ok: boolean; why: string } | null>(null)
  const [progress, setProgress] = useState<DocProgress>(() => progressOf(deal))
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [adding, setAdding] = useState(false)
  const [newLabel, setNewLabel] = useState('')
  const [showLater, setShowLater] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentMsg, setSentMsg] = useState('')
  // Loaded only when the box is opened. A deal can carry eight hundred
  // transactions and the deal page has no business fetching them to draw a
  // collapsed strip.
  const [cover, setCover] = useState<{
    seen: BanksSeen; perBank: Record<string, number>
    salary: NamedAccount[]; expenses: NamedAccount | null; undeclared: string[]
  } | null>(null)

  const who = me?.name || 'Somebody'

  // Worked out fresh on every render of a changed deal. Never stored.
  const { items, gaps } = useMemo(() => documentsFor(deal), [deal])
  const dueNow = useMemo(() => documentsDue(deal, 'proceed').items.map(i => i.key), [deal])

  // WHAT THE STATEMENTS ALREADY COVER.
  //
  // Bank level, no account numbers - see lib/statement-cover.ts for why. Fetched
  // once, the first time somebody opens the box.
  useEffect(() => {
    if (!open || cover) return
    let alive = true
    ;(async () => {
      const [{ data: uploads }, { data: txns }, { data: lenders }] = await Promise.all([
        supabase.from('deal_statement_uploads').select('institutions, period_from, period_to, days').eq('deal_id', deal.id),
        supabase.from('deal_statement_transactions')
          .select('institution, account_number, account_name, category, summary_category, amount').eq('deal_id', deal.id),
        supabase.from('lenders').select('name, statement_codes'),
      ])
      if (!alive) return
      const ls = lenders || []
      const seen = banksSeen(uploads || [], ls)
      setCover({
        seen,
        perBank: accountsPerBank(txns || [], ls),
        salary: salaryAccounts(txns || [], ls),
        expenses: expensesAccount(txns || [], ls),
        undeclared: undeclaredBanks(seen, deal, ls),
      })
    })().catch(() => { /* the list still works without them */ })
    return () => { alive = false }
  }, [open, cover, deal.id])

  // THE SAME FUNCTION THE PROMPT BAND READS - lib/documents-outstanding.ts.
  // It was four lines here, and the band at the top of the page needed the
  // same answer. Two copies is how one screen ends up disagreeing with itself.
  const nowRows = useMemo(() => nowRowsOf(deal, progress), [deal, progress])
  const laterRows = useMemo(() => laterRowsOf(deal, progress), [deal, progress])

  // Nothing already on the list is offered again - see extrasNotAlreadyListed()
  // in lib/document-progress.ts for the rule and why statements are special.
  const extras = useMemo(
    () => extrasNotAlreadyListed([...nowRows, ...laterRows].map(r => r.label)),
    [nowRows, laterRows])
  // GROUPED BY PERSON IN THE PANEL, BY LANE ON THE TAB.
  //
  // The lanes are the thing somebody opening the tab wants: is credit critical
  // done, and if not what is left. Grouped this way the headings say it without
  // a progress bar, a percentage or a pill anywhere on the screen.
  //
  // An empty lane is left out rather than headed "0 of 0", which reads like a
  // fault and is not one. A row with no lane - one somebody typed in by hand
  // that carries no hint of what it is for - lands in "Anything else" rather
  // than disappearing.
  const groups = useMemo(() => {
    if (variant !== 'tab') {
      return groupedDocuments(nowRows as any) as { key: string; label: string; items: DocRow[] }[]
    }
    const out: { key: string; label: string; items: DocRow[] }[] = []
    for (const [i, l] of LANES.entries()) {
      const items = (nowRows as DocRow[]).filter(r => laneOfItem(r) === l.key)
      if (!items.length) continue
      const inHand = items.filter(r => !!r.receivedAt).length
      out.push({
        key: l.key,
        label: `${i + 1} · ${l.label} — ${inHand === items.length ? 'all in' : `${inHand} of ${items.length} in`}`,
        items,
      })
    }
    const rest = (nowRows as DocRow[]).filter(r => !laneOfItem(r))
    if (rest.length) out.push({ key: 'rest', label: 'Anything else', items: rest })
    return out
  }, [nowRows, variant])

  // A covered row goes quiet, but is NEVER hidden and never untickable. A wrong
  // guess about a bank should cost a glance, not a document.
  const covered = useMemo(() => {
    if (!cover) return new Map<string, { bank: string; days: number }>()
    return new Map(coveredRows(nowRows, cover.seen).map(c => [c.key, c]))
  }, [cover, nowRows])

  const ticked = tickedCount(nowRows)
  const pending = toRequest(nowRows).filter(r => !covered.has(r.key))
  const asked = nowRows.filter(r => r.requestedAt).length
  // IN, AND STILL OUT. Two numbers, because one of them was the whole problem:
  // "8 asked for" read identically whether eight came back or none did.
  const inNow = cameIn(nowRows)
  const out = stillOut(nowRows)
  const late = out.filter(r => isLate(r))
  const rounds = requestRounds(progress)
  const [showRounds, setShowRounds] = useState(false)
  const [chasing, setChasing] = useState(false)
  const [chaseMsg, setChaseMsg] = useState('')

  // A CHASE IS NOT A SECOND REQUEST. Pressing request again would send the same
  // list to the same person as though nobody had replied. This says what is
  // still missing and how long it has been. See app/api/chase-documents.
  // THE NEW WAY, AND IT IS A DIFFERENT THING FROM THE BUTTON BELOW.
  //
  // The old Request emails one of our own team, who goes to SalesTrekker,
  // invites the client there and chases them there. This sends the CLIENT their
  // own address, with a code, to a page that lists exactly what is ticked.
  //
  // WHAT IS TICKED IS WHAT IS ASKED FOR. Fabio, 1 Dec: "we can request
  // documents at any time by ticking the boxes of the documents that we want
  // and then pressing request." Not what has never been asked before - what is
  // ticked now. Untick what you do not want and it is not on their page.
  const [linking, setLinking] = useState(false)
  const [linkMsg, setLinkMsg] = useState<{ ok: boolean; why: string } | null>(null)

  async function sendTheirLink() {
    const keys = nowRows.filter(r => r.ticked && !r.receivedAt).map(r => r.key)
    setLinking(true); setLinkMsg(null)
    try {
      const r = await fetch('/api/send-client-link', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: deal.id, keys }),
      })
      const d = await r.json()
      setLinkMsg({ ok: !!d.ok, why: String(d.why || '') })
      if (d.ok) {
        const { data } = await supabase.from('deals')
          .select('document_progress').eq('id', deal.id).maybeSingle()
        if (data?.document_progress) {
          setProgress(data.document_progress)
          onUpdated?.({ document_progress: data.document_progress })
        }
      }
    } catch {
      setLinkMsg({ ok: false, why: 'That did not go. Nothing has been recorded - try again.' })
    }
    setLinking(false)
  }

  async function chaseThem() {
    setChasing(true); setChaseMsg(''); setErr('')
    try {
      const res = await fetch('/api/chase-documents', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: deal.id, by: who }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) {
        setErr(data?.error || 'The chase could not be sent.')
      } else {
        setChaseMsg(`${data.sent} still out — ${data.to || 'the requesting team'} has been asked to chase.`)
        await reload()
      }
    } catch (e: any) {
      setErr(e?.message || 'The chase could not be sent.')
    }
    setChasing(false)
  }

  // Rebuilt server-side before anything is sent, so this is a request, not an
  // instruction - a stale browser cannot email a client for a liability that
  // was deleted this morning.
  async function requestThem() {
    if (pending.length === 0) return
    setSending(true); setSentMsg(''); setErr('')
    try {
      const sent = await requestDocuments(deal.id, pending.map(r => r.key))
      if (!sent.ok) {
        setErr(sent.error)
        // Recorded but unsent: the screen must show them as asked for, or the
        // next press sends the lot again.
        if (sent.data?.recorded) await reload()
        setSending(false)
        return
      }
      const data: any = sent.data
      if (data.skipped) { setSentMsg('Those were already asked for.'); await reload(); setSending(false); return }
      setSentMsg(`${data.count} ${data.count === 1 ? 'document' : 'documents'} sent to ${data.to || 'the requesting team'}.`)
      await reload()
    } catch (e: any) {
      setErr(e?.message || 'The request could not be sent.')
    }
    setSending(false)
  }

  // The request is recorded server-side, so the screen has to go and read it
  // back rather than guess at what was written.
  async function reload() {
    const { data } = await supabase.from('deals').select('document_progress').eq('id', deal.id).single()
    if (data) {
      setProgress(progressOf(data))
      onUpdated?.({ document_progress: data.document_progress })
    }
  }

  // Optimistic, then verified. A write that silently affects zero rows is the
  // failure this codebase has been bitten by, so the screen goes back to what it
  // was and says so rather than showing a tick that never saved.
  //
  // AND THE TICK IS APPLIED TO THE LIVE RECORD, NOT TO THIS SCREEN'S COPY.
  //
  // document_progress is one column holding every tick, so saving one tick means
  // writing all of them back. Built from what is on screen, that quietly undid
  // anybody else's ticks made since this page was opened - two people working
  // through the same document list is exactly how this box gets used. The change
  // is now applied to what the database holds at that moment; the optimistic
  // update below is only what the person sees while it goes.
  // See lib/patch-deal-column.ts.
  async function save(apply: (current: any) => DocProgress, what: string) {
    const before = progress
    setProgress(apply(progress))
    setBusy(what)
    const { next, problem } = await patchDealColumn(
      supabase, deal.id, 'document_progress', cur => apply(progressOf({ document_progress: cur })), progress)
    setBusy('')
    if (problem) { setProgress(before); setErr(problem); return }
    setErr('')
    // What actually landed, which now includes anybody else's ticks.
    setProgress(next)
    onUpdated?.({ document_progress: next })

    // A LANE MAY HAVE JUST FILLED.
    //
    // Nobody has to notice the last document landed any more. The route works
    // out where the four lanes stand and, if one has just filled, tells the
    // credit assessor and moves the card. Almost every call does nothing, which
    // is why it is asked after every change rather than only after the ones
    // that look interesting.
    //
    // Deliberately not awaited and deliberately silent. A tick is a tick: an
    // email that could not go out must never make the tick look like it failed,
    // and the next change tries again anyway.
    fetch('/api/lane-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dealId: deal.id }),
    }).catch(() => {})
  }

  const toggle = (r: DocRow) => save(cur => withTick(cur, r.key, !r.ticked, who), r.key)

  function addTyped() {
    const label = newLabel.trim()
    if (!label) return
    const known = COMMON_EXTRAS.find(e => e.label.toLowerCase() === label.toLowerCase())
    setNewLabel('')
    setAdding(false)
    save(cur => withAdded(cur, known?.label || label, known?.forWhat || 'compliance', who, known?.detail), 'add')
  }

  // NOBODY ASKED FOR THESE.
  //
  // Fabio, 27 Sep 2026: "now I am depednign on humans loading docs into the
  // portal". He is not, quite - the list builds itself off the fact find and the
  // button has always been here. What was missing is the deal SAYING the button
  // needs pressing.
  //
  // The automatic request fires at one moment only, BC to Lending options (see
  // lib/proceed-flow.ts). A deal that went straight to Lending options skipped
  // it, so the list sat there ticked and nobody was ever asked - Kathleen Stone
  // and Sharon Zhou, found by Ellie on 26 Sep.
  //
  // It counts what has NEVER been asked, not what is on the list, so a second
  // round of two does not read as eleven and a client is never asked twice.
  // Nothing fires on its own; a person presses it.
  const dealFinished = deal?.status === 'completed' || !!deal?.settled_at
  const nudge = !dealFinished && pending.length > 0
  const lastRound = rounds.length ? rounds[rounds.length - 1] : null

  return (
    <>
    <Bubble tone="docs" title="What we need from the client"
      icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></svg>}
      actions={<>
        {/* The tab IS the documents, so there is nothing to hide it behind. */}
        {variant === 'panel' && (
          <button onClick={() => setOpen(o => !o)}
            aria-label={open ? 'Hide documents' : 'Show documents'}
            className="text-[11px] font-[650] text-muted hover:text-ink">{open ? 'Hide' : 'Show'}</button>
        )}
        {/* THE ONE THING YOU CAME TO THIS BOX TO DO, in the box's own colour
            and in its head - deal-page-stages.html. Fabio, 17 Nov 2026: "the
            blue button that says request from the client... it should be a
            green button that says Request." It was a pale blue bar across the
            middle of the box, the only blue thing in a green box. */}
        {variant === 'tab' ? (
          <Act tone="docs" small main onClick={sendTheirLink}
            disabled={linking || nowRows.filter(r => r.ticked && !r.receivedAt).length === 0}
            icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                       strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 3L3 10l7 3 3 7z" /></svg>}>
            {linking ? 'Sending…' : 'Send the client their link'}
          </Act>
        ) : (
        <Act tone="docs" small main onClick={requestThem} disabled={sending || pending.length === 0}
          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                     strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 3L3 10l7 3 3 7z" /></svg>}>
          {sending ? 'Sending…' : 'Request'}
        </Act>
        )}
      </>}>
      {/* THE COUNTS BELONG TO THE PANEL AND NOT TO THE TAB.
        *
        * 1 Dec 2026. Fabio, looking at the tab: "look how much in one single
        * area... I keep telling you to stop making the portal too busy."
        *
        * He is right, and on the tab they are not even information. The list
        * underneath is grouped into the four lanes with a count on every
        * heading, so "Still out 17" is the same number said twice, three
        * inches apart, in a smaller font.
        *
        * In the 300px panel they are the whole point, because the list is shut.
        * So they stay there and go here. */}
      <div>
        <dl className={`mt-2.5 mb-0 ${variant === 'tab' ? 'hidden' : ''}`}>
          <div className="flex items-baseline gap-2 py-[3px]">
            <dt className="text-[12.5px] text-body">To request</dt>
            <dd className="ml-auto text-[13px] font-semibold text-ink m-0">
              {pending.length > 0 ? pending.length : asked > 0 ? 0 : ticked}
            </dd>
          </div>
          {/* NOW IT COUNTS WHAT CAME BACK. See the note at the top of this
              file: until 28 Oct 2026 this printed tickedCount, which is how
              many we decided to ASK for. */}
          <div className="flex items-baseline gap-2 py-[3px]">
            <dt className="text-[12.5px] text-body">Received</dt>
            <dd className="ml-auto text-[13px] font-semibold text-ink m-0">{inNow.length}</dd>
          </div>
          {/* AND THE ONE NOBODY COULD SEE BEFORE. Asked for, still not here.
              Red once anything on it has been waiting the full fortnight. */}
          <div className="flex items-baseline gap-2 py-[3px]">
            <dt className="text-[12.5px] text-body">Still out</dt>
            <dd className={`ml-auto text-[13px] font-semibold m-0 ${
              late.length > 0 ? 'text-chase' : out.length > 0 ? 'text-ink' : 'text-faint'}`}>
              {out.length}{late.length > 0 ? ` · ${late.length} over ${SHOUT_AFTER_DAYS} days` : ''}
            </dd>
          </div>
          <div className="flex items-baseline gap-2 py-[3px]">
            <dt className="text-[12.5px] text-body">To check</dt>
            <dd className={`ml-auto text-[13px] font-semibold m-0 ${gaps.length > 0 ? 'text-info' : 'text-ink'}`}>
              {gaps.length}
            </dd>
          </div>
        </dl>
        {/* THE PRESS MOVED INTO THE HEAD - 17 Nov 2026. Same press, same
            rules, same sentence underneath saying why it is off. */}
        {/* AND IT SAYS WHY IT IS OFF.
          * 11 Nov 2026. Fabio, on Ian Davies: "why I can't click docs to
          * request???" The button was right - everything had been asked for on
          * the 9th and two rows had been unticked by hand - and it said nothing
          * at all. See lib/documents-say-why.ts. */}
        {pending.length === 0 && (
          <p className="text-[11.5px] text-muted leading-[1.5] mt-2 mb-0">
            {whyNotRequestable(nowRows, new Set(covered.keys()))}
          </p>
        )}
        {variant === 'panel' && (
          <p className="text-[11px] text-faint mt-2 mb-0">
            {nowRows.length} on the list{covered.size > 0 ? ` · ${covered.size} covered by statements` : ''}
          </p>
        )}
      </div>

      {open && (
        <div className="border-t border-[var(--color-line-soft)]">
          {/* THE LINE SAYING WHETHER CREDIT HAS BEEN TOLD. Only on the tab.
              The right-hand panel stays exactly as it was until the new way of
              collecting documents has run on real deals - Fabio, 30 Nov:
              "leave that there while we test". */}
          {variant === 'tab' && <TheFourLanes deal={deal} />}

          {/* WHERE THEY WILL LAND, ON THE SCREEN THAT SENDS FOR THEM.
            *
            * The Links panel says it too, but somebody about to ask a client
            * for twelve documents is standing here, not over there. A deal with
            * no folder linked has nowhere to put anything a client sends, and
            * that has to be visible before the asking rather than after.
            *
            * No button yet. The client's link is the next piece of work, and a
            * button that does nothing is worse than no button. */}
          {variant === 'tab' && (() => {
            const land = whereTheyLand(deal?.onedrive_link)
            return land.ok ? (
              <div className="px-4 py-2 border-b border-line-soft flex items-center gap-3 flex-wrap">
                <p className="m-0 text-[12.2px] text-muted">
                  {land.sharing
                    ? <>A OneDrive folder is linked. Press Check to see which one.</>
                    : <>Anything the client sends lands in <b className="text-ink">{land.path}</b></>}
                </p>
                <button
                  onClick={async () => {
                    setChecking(true); setChecked(null)
                    try {
                      const r = await fetch('/api/microsoft-check', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ dealId: deal.id }),
                      })
                      const d = await r.json()
                      setChecked({ ok: !!d.ok, why: String(d.why || '') })
                    } catch {
                      setChecked({ ok: false, why: 'The check could not run. Try again.' })
                    }
                    setChecking(false)
                  }}
                  disabled={checking}
                  className="ml-auto text-[11.5px] font-[650] text-muted hover:text-ink
                    border border-line rounded-lg px-2.5 py-[3px] disabled:opacity-40">
                  {checking ? 'Looking…' : 'Check the folder'}
                </button>
              </div>
            ) : (
              <p className="m-0 px-4 py-2 text-[12.2px] leading-[1.55] text-chase
                border-b border-line-soft">
                {land.why}
              </p>
            )
          })()}

          {checked && (
            <p className={`m-0 px-4 py-2.5 text-[12.3px] leading-[1.55] border-b ${checked.ok
              ? 'bg-done-bg border-done-edge text-done'
              : 'bg-chase-bg border-chase-edge text-chase'}`}>
              {checked.why}
            </p>
          )}

          {/* THE QUESTIONS, IN THE SAME PLACE AS THE DOCUMENTS.
            *
            * 30 Nov 2026. They used to sit on the BC tab and the Lending
            * options tab and ride out as prose in those two emails, below the
            * bit about documents. A busy person skims past them, nothing
            * records that they did not answer, nothing chases them, and two
            * weeks later credit asks the same thing. Fabio: the questions go
            * in the portal with the documents.
            *
            * They are the same questions, worked out fresh from the fact find
            * the way they always were - nothing is stored, so the moment an
            * answer reaches the record the question disappears by itself.
            *
            * STILL ON THE TWO EMAILS FOR NOW. The client page that will ask
            * them does not exist yet, and the email is currently the only way
            * anybody is ever asked. They come off BC and LO in the same ship
            * that gives the client somewhere to answer. */}
          {variant === 'tab' && (
            <div className="px-0 pb-1">
              <WhatWeStillNeed deal={deal} me={me || undefined} dropped={questionsDropped}
                onDropped={setQuestionsDropped} />
            </div>
          )}

          {err && (
            <p className="m-4 mb-0 border border-chase-edge bg-chase-bg rounded-[10px] px-4 py-2.5 text-[12.5px] text-chase">
              {err}
            </p>
          )}

          {sentMsg && (
            <p className="m-4 mb-0 border border-[var(--color-done-edge)] bg-done-bg rounded-[10px] px-4 py-2.5 text-[12.5px] text-done">
              {sentMsg}
            </p>
          )}

          {/* THE STATEMENT NOTICES MOVED TO THE STATEMENTS TAB. 1 Dec 2026.
            *
            * Three boxes about bank statements, sitting in the middle of a list
            * of documents, on a screen Fabio had already said was too busy:
            * "why are the statements there... statement warnings sit inside the
            * Statements tab."
            *
            * They are about statements, they are read by whoever is looking at
            * statements, and they are now where that person is. The one thing
            * that stayed here is the quiet line on a row that a statement has
            * already covered, because that is about the row.
            *
            * See components/WhatTheStatementsSay.tsx. */}
          {/* WHAT WENT, WHEN, AND WHO SENT IT.
            * 11 Nov 2026. This was one line - a date and a name - which does
            * not answer the only question it is ever asked: "nobody asked me
            * for that." Each round keeps the list it sent, so that is four
            * seconds rather than a phone call.
            * FOLDED, because it is read to settle an argument and not on a
            * normal morning. */}
          {linkMsg && (
            <p className={`m-0 px-4 py-2.5 text-[12.3px] leading-[1.55] border-b ${linkMsg.ok
              ? 'bg-done-bg border-done-edge text-done'
              : 'bg-chase-bg border-chase-edge text-chase'}`}>
              {linkMsg.why}
            </p>
          )}

          {/* THE OLD ROUND, AND THE OLD CHASE, BELONG TO THE OLD WAY.
            * Both ask one of our own team to go to SalesTrekker. On the tab
            * they would sit under a button that does the opposite, and Fabio
            * read exactly that: "that button is just asking Ellie to chase it,
            * and that is not what we are doing here." */}
          {variant === 'panel' && rounds.length > 0 && (
            <div className="m-4 mb-0">
              <div className="flex items-baseline gap-2">
                <span className="text-[12px] font-bold text-ink">Asked for</span>
                <button onClick={() => setShowRounds(v => !v)}
                  className="ml-auto text-[11.5px] font-semibold text-brand-ink">
                  {showRounds ? 'Hide' : rounds.length === 1 ? 'The round' : `All ${rounds.length} rounds`} ›
                </button>
              </div>
              <p className="text-[11.5px] text-muted leading-[1.5] m-0 mt-1">
                Last on <b className="text-ink">{timeWords(rounds[rounds.length - 1].at)}</b>
                {rounds[rounds.length - 1].by ? <> by <b className="text-ink">{rounds[rounds.length - 1].by}</b></> : null}
                {' — '}{asked} asked for, {inNow.length} back.{' '}
                {lastChase(progress)
                  ? `Last chased ${agoWords(lastChase(progress)!.at)}.`
                  : 'Never chased.'}
              </p>

              {/* ITS OWN BUTTON, AND NOT BESIDE REQUEST. Two different actions
                * side by side is an invitation to press the wrong one. */}
              {out.length > 0 && (
                <button onClick={chaseThem} disabled={chasing}
                  className="w-full mt-2 rounded-lg px-3 py-2 text-[12.5px] font-semibold
                    bg-info-bg text-info border border-info-edge hover:opacity-90
                    disabled:opacity-40">
                  {chasing ? 'Sending…' : `Chase the ${out.length} still out`}
                </button>
              )}
              {chaseMsg && (
                <p className="text-[11.5px] text-done leading-[1.5] m-0 mt-1.5">{chaseMsg}</p>
              )}

              {showRounds && rounds.slice().reverse().map((r, i) => (
                <div key={r.at + i}
                  className="border border-card-line bg-page rounded-[10px] px-3 py-2.5 mt-2">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-[12px] font-bold text-ink">{timeWords(r.at)}</span>
                    <span className="ml-auto text-[11px] text-faint">{agoWords(r.at)}</span>
                  </div>
                  <p className="text-[11.5px] text-muted leading-[1.5] m-0 mt-0.5">
                    By <b className="text-ink">{r.by || 'somebody'}</b>
                    {(r as any).to ? <>, to <b className="text-ink">{(r as any).to}</b></> : null}
                  </p>
                  <div className="flex gap-1 flex-wrap mt-1.5">
                    {(r.keys || []).map(k => {
                      const row = nowRows.find(x => x.key === k)
                      const back = !!row?.receivedAt
                      return (
                        <span key={k}
                          className={`text-[10px] rounded-full px-2 py-0.5 border ${back
                            ? 'bg-done-bg border-done-edge text-done font-semibold'
                            : 'bg-info-bg border-info-edge text-brand-ink'}`}>
                          {row?.label || k}
                        </span>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {gaps.map(g => (
            <p key={g.key} className="m-4 mb-0 border border-chase-edge bg-chase-bg rounded-[10px] px-4 py-2.5 text-[12.5px] text-chase">
              {g.message}
            </p>
          ))}

          {groups.map(group => (
            <div key={group.key}>
              <div className="px-4 pt-4 pb-1.5 text-[9.5px] font-bold tracking-[.07em] uppercase text-faint">
                {group.label}
              </div>
              {group.items.map(r => (
                <div key={r.key} className="flex flex-wrap gap-3 items-start px-4 py-[7px] border-t border-[var(--color-page)] hover:bg-[var(--color-page)]">
                  {r.requestedAt ? (
                    // Asked for. Not a tick any more - a thing being waited on,
                    // and unticking it would only lie about what went out.
                    // GREEN ONLY ONCE IT IS ACTUALLY HERE. Before 28 Oct 2026
                    // this went green the moment the email left, which is how a
                    // box of eight green ticks could mean nothing had arrived.
                    <span title={r.receivedAt ? `Came in ${whenAsked(r.receivedAt)}` : `Asked for ${whenAsked(r.requestedAt)}`}
                      className={`w-4 h-4 rounded-[4px] border-[1.5px] mt-[3px] flex-none grid place-items-center ${
                        r.receivedAt ? 'bg-done-bg border-done-edge text-done'
                        : isLate(r) ? 'bg-chase-bg border-chase-edge text-transparent'
                        : 'bg-card border-[var(--color-field-line)] text-transparent'}`}>
                      {TICK}
                    </span>
                  ) : (
                    <button onClick={() => toggle(r)} disabled={busy === r.key || !!r.askFirst}
                      aria-label={r.ticked ? `Do not ask for ${r.label}` : `Ask for ${r.label}`}
                      className={`w-4 h-4 rounded-[4px] border-[1.5px] mt-[3px] flex-none grid place-items-center transition
                        disabled:opacity-40 ${r.ticked
                          ? 'bg-ink border-ink text-page'
                          : 'bg-card border-[var(--color-faint)] text-transparent hover:border-[var(--color-faint)]'}`}>
                      {TICK}
                    </button>
                  )}
                  <div className="flex-1 min-w-[170px]">
                    <div className={`text-[13px] ${covered.has(r.key) && !r.requestedAt ? 'text-[var(--color-muted)]'
                      : r.ticked ? 'text-ink font-medium' : 'text-[var(--color-muted)]'}`}>
                      {r.label}
                      {r.detail && <span className="font-normal text-faint"> — {r.detail}</span>}
                    </div>
                    {(whyOnTheList(r) || r.decidedBy || r.requestedAt || covered.has(r.key)) && (
                      <div className="text-[11.5px] text-faint mt-[1px]">
                        {r.requestedAt ? (
                          r.receivedAt
                            ? <span className="text-done">Came in {whenAsked(r.receivedAt)}{r.receivedBy ? ` · ticked by ${r.receivedBy}` : ''}</span>
                            : <span className={isLate(r) ? 'text-chase font-semibold' : 'text-faint'}>
                                Still waiting — {daysWaiting(r) ?? 0} day{daysWaiting(r) === 1 ? '' : 's'}
                              </span>
                        )
                          : covered.has(r.key) ? (
                            <span className="text-done">
                              ✓ On file — {covered.get(r.key)!.bank} statements came through
                              {shortOfPeriod(r.detail, covered.get(r.key)!.days)
                                ? <span className="text-chase">, but only {covered.get(r.key)!.days} days of them</span>
                                : `, ${covered.get(r.key)!.days} days`}
                            </span>
                          ) : whyOnTheList(r)}
                        {!r.requestedAt && r.decidedBy && <span>{r.why ? ' · ' : ''}{r.ticked ? 'Added back' : 'Unticked'} by {r.decidedBy}</span>}
                      </div>
                    )}

                    {/* THE DISCHARGE. Not a tick but a question, because "not
                        yet" is a real answer that has to come back on its own.
                        Fabio, 3 Sep 2026: "make it a rule that do you wanna ask
                        for discharge now, yes or no?" */}
                    {r.askFirst && !r.requestedAt && (
                      <div className="flex gap-2 mt-1.5 flex-wrap">
                        <button onClick={() => save(cur => withTick(cur, r.key, true, who), r.key)}
                          className="rounded-lg px-2.5 py-1 text-[12px] font-semibold bg-ink text-page">
                          Ask for it now
                        </button>
                        <button onClick={() => save(cur => withDeferred(cur, r.key, who), r.key)}
                          className="rounded-lg px-2.5 py-1 text-[12px] border border-line bg-card text-body">
                          Not yet — bring it back at formal approval
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2 items-start flex-none ml-7">
                  <span className={`text-[9px] font-bold tracking-[.05em] uppercase rounded px-1.5 py-[2px] border mt-[2px] flex-none ${
                    r.forWhat === 'lodge'
                      ? 'text-info bg-info-bg border-info-edge'
                      : 'text-info bg-info-bg border-info-edge'}`}>
                    {r.forWhat === 'lodge' ? 'Lodge' : 'Compliance'}
                  </span>
                  {/* ARRIVED. Only on a row that has actually been asked for -
                      before that there is nothing to have arrived. Anybody may
                      press it, and anybody may press it again to take it back,
                      because a tick nobody dares undo is a tick nobody uses. */}
                  {r.requestedAt && (
                    <button
                      onClick={() => save(cur => r.receivedAt ? withUnreceived(cur, r.key)
                                                              : withReceived(cur, r.key, who), r.key)}
                      disabled={busy === r.key}
                      aria-label={r.receivedAt ? `Mark ${r.label} as not received` : `Mark ${r.label} as arrived`}
                      className={`text-[11px] font-semibold rounded-lg px-2.5 py-[3px] border flex-none mt-[1px]
                        transition disabled:opacity-40 ${r.receivedAt
                          ? 'bg-done-bg border-done-edge text-done'
                          : 'bg-page border-line text-faint hover:border-[var(--color-faint)] hover:text-body'}`}>
                      Arrived
                    </button>
                  )}
                  {r.addedByHand && (
                    <button onClick={() => save(cur => withoutAdded(cur, r.key), r.key)}
                      className="text-[11px] text-faint hover:text-chase flex-none mt-[3px]">Remove</button>
                  )}
                  </div>
                </div>
              ))}
            </div>
          ))}

          <div className="px-4 py-3 border-t border-[var(--color-line-soft)] flex items-center gap-3 flex-wrap">
            <button onClick={requestThem} disabled={sending || pending.length === 0}
              className="rounded-lg px-4 py-2 text-[13px] font-semibold bg-ink text-page disabled:opacity-30">
              {sending ? 'Sending…'
                : pending.length === 0 ? 'Nothing new to request'
                : `Request ${pending.length} ${pending.length === 1 ? 'document' : 'documents'}`}
            </button>
            <span className="text-[12px] text-faint">
              {pending.length > 0
                ? 'Emails the list to whoever does the requesting — set in Settings.'
                : covered.size > 0 ? 'Everything ticked is either asked for or already covered by the statements.'
                : asked > 0 ? 'Everything ticked has been asked for.' : 'Tick what you need first.'}
            </span>
          </div>

          {/* Anything the rules would never produce. A short list to pick from,
              because free text alone gives you nine spellings of "accountant's
              letter" - and free text as well, because one-offs are real. */}
          <div className="px-4 py-3 border-t border-[var(--color-line-soft)] bg-[var(--color-page)]">
            {adding ? (
              <div className="flex gap-2 items-center flex-wrap">
                <input autoFocus list="doc-extras" value={newLabel}
                  onChange={e => setNewLabel(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') addTyped(); if (e.key === 'Escape') { setAdding(false); setNewLabel('') } }}
                  placeholder="Accountant's letter, older statements, …"
                  className="flex-1 min-w-[220px] border border-line rounded-lg px-3 py-1.5 text-[13px] focus:outline-none focus:border-brand" />
                <datalist id="doc-extras">
                  {extras.map(e => <option key={e.label} value={e.label} />)}
                </datalist>
                <button onClick={addTyped} disabled={!newLabel.trim()}
                  className="rounded-lg px-3 py-1.5 text-[12.5px] font-semibold bg-ink text-page disabled:opacity-40">Add</button>
                <button onClick={() => { setAdding(false); setNewLabel('') }}
                  className="text-[12.5px] text-faint">Cancel</button>
              </div>
            ) : (
              <button onClick={() => setAdding(true)}
                className="text-[12.5px] text-[var(--color-info)] hover:underline">+ Add a document</button>
            )}
          </div>

          {/* The rows that are real but not due. Shown because somebody should be
              able to see what is coming, folded because chasing them now is
              exactly the mistake. */}
          {laterRows.length > 0 && (
            <div className="px-4 py-3 border-t border-[var(--color-line-soft)]">
              <button onClick={() => setShowLater(s => !s)} className="text-[12px] text-faint hover:text-muted">
                {showLater ? 'Hide' : `${laterRows.length} more that ${laterRows.length === 1 ? 'turns' : 'turn'} up later, on their own`}
              </button>
              {showLater && (
                <div className="mt-2">
                  {laterRows.map(r => (
                    <div key={r.key} className="flex gap-3 items-baseline py-[5px] text-[12.5px] text-faint">
                      <span className="flex-1">{r.label}{r.detail && <span> — {r.detail}</span>}</span>
                      <span className="text-[11px]">{roundLabel(r.round)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {/* BUILD A PDF, at the foot of this box - deal-page-stages.html. It was
          a box of its own underneath. Handed in by the page so this file does
          not have to know what a PDF is. */}
      {footer}
    </Bubble>

    {/* RED OFF, WORDS KEPT - 16 Nov 2026.
          This was a red slab, and it says the same thing as the warning at the
          top of the deal. Fabio: "can we just stop with the red... it's just
          too loud." It is an ordinary card now, with the red spent on the
          triangle and nothing else. Whether it should be here at all, when
          components/DealPrompts.tsx already says it, is Fabio's call and not
          a thing to decide by deleting it. */}
    {nudge && (
      <div className="quiet-warn" style={{ marginTop: -4 }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" />
        </svg>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-[13px] font-semibold text-ink">
            {asked === 0
              ? `Nobody has asked the client for ${pending.length === 1 ? 'this document' : `these ${pending.length} documents`}.`
              : `${pending.length} ${pending.length === 1 ? 'document has' : 'documents have'} never been asked for.`}
          </span>
          <button onClick={requestThem} disabled={sending}
            className="px-3 py-1.5 text-xs rounded-lg bg-ink text-page font-semibold hover:opacity-90 disabled:opacity-50">
            {sending ? 'Sending...' : 'Request them'}
          </button>
        </div>
        {/* A date spelled here rather than asked of the operating system. This
            line draws on first paint, and Node and Chrome disagree about the
            short form of September - which tears the whole page up. See
            lib/same-date-everywhere.ts. */}
        <p className="m-0 mt-1 text-[11.5px] text-muted basis-full">
          {asked === 0
            ? 'The list came off the fact find. This sends the same email as the button inside the list.'
            : `The other ${asked} went out${lastRound ? ` on ${dayMonth(lastRound.at, false)}` : ''}. The client is not asked twice.`}
        </p>
        {err && <p className="m-0 mt-1.5 text-[12px] text-chase">{err}</p>}
        {sentMsg && <p className="m-0 mt-1.5 text-[12px] text-done">{sentMsg}</p>}
      </div>
    )}
    </>
  )
}

function shortDate(d: string): string {
  return new Date(d + 'T00:00:00Z').toLocaleDateString('en-AU',
    { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// A date, not "3 days ago" - a page left open overnight would otherwise keep
// saying today.
function whenAsked(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const sameDay = d.toDateString() === today.toDateString()
  return sameDay
    ? `today at ${d.toLocaleTimeString('en-AU', { timeZone: OFFICE, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()}`
    : `on ${d.toLocaleDateString('en-AU', { timeZone: OFFICE, day: 'numeric', month: 'short' })}`
}

function roundLabel(r: DocRound): string {
  return r === 'offer_accepted' ? 'once the offer is accepted'
    : r === 'formal_approval' ? 'once formally approved'
    : ''
}
