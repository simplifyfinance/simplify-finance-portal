'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { checkedWrite } from '@/lib/checked-write'
import {
  positionFor, countIn, wouldEmptyTheClient, emptyRefusal, applicantName,
  type Applicant,
} from '@/lib/client-position'
import SaveTheAssessment from '@/components/SaveTheAssessment'
import {
  pendingFor, clientPatchFor, marked, recordedBy, type Change,
} from '@/lib/changed-since-lodgement'

// RECORDING WHAT A CLIENT OWNS, AT THE MOMENT A DEAL SETTLES.
//
// This is the only capture that can include the loan you just wrote. Everything
// before it - the compliance push, a deal being closed - records the position as
// the client DECLARED it, which by definition does not contain your own lending.
// A book made only of those can never answer "who is with ubank", because your
// own settlements are not in it.
//
// Asked, not automatic. Fabio, 22 Sep 2026: whether this deal's figures are the
// fuller picture is a judgement that changes from client to client, so it is a
// real question with two real answers - unlike the tab notice, where one answer
// was always right.

export default function PositionAtSettlement({ deal, onDone }: {
  deal: any
  onDone: () => void
}) {
  const factFind = deal?.fact_find_data || {}
  const all: Applicant[] = (factFind.applicants || []).filter((a: any) => a && a.id)
  // Only somebody with a client record can hold a position. Since 22 Sep every
  // applicant is given one when the deal is created, and the deals already in
  // the book were linked by docs/client-link-backfill.sql.
  const linked = all.filter(a => a.clientId)

  // ONE QUESTION FOR THE DEAL, NOT ONE PER PERSON - 1 Dec 2026.
  //
  // This was a Replace / Leave it pair against each applicant. Fabio: "there's
  // no scenario where I'm going to update applicant 1, but I don't update
  // applicant 2." He is right - one loan, one fact find, one settlement.
  //
  // IT ALSO EXPLAINS A BUG REPORT. "Sometimes we cannot click the replace
  // button": every applicant started on Replace, so pressing Replace did
  // nothing visible, and a chosen answer looked exactly like an unpressed
  // button. Four buttons for one decision.
  //
  // AND THE DEAL CARD IS NOT WHAT THIS ASKS ABOUT. The deal is settled and
  // saved before this box opens. This is only about the client cards - the
  // people's own record of what they own today.
  const [replace, setReplace] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  // The position saved but its history row did not. Said out loud, and NOT
  // treated as a failed save - see the note where it is set.
  const [historyWarning, setHistoryWarning] = useState('')

  // NOBODY TO RECORD AGAINST - AND IT SAYS SO.
  //
  // 23 Sep 2026. This used to draw nothing at all when no applicant was linked
  // to a client record, which is the same fault this portal has now had in
  // three different costumes: deciding not to do something and saying nothing.
  // Fabio settled a deal on staging, saw no prompt, and had no way of knowing
  // whether the feature was broken or the deal was.
  //
  // It happens on deals made before 22 Sep, when a new client's applicant was
  // never given the id of the client record created alongside it. The backfill
  // in docs/client-link-backfill.sql fixes a book; this explains the one deal
  // in front of you.
  if (linked.length === 0) {
    return (
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
        <div className="bg-card rounded-2xl p-6 w-[480px] shadow-xl">
          <div className="text-[15.5px] font-semibold mb-1">Nothing to record against</div>
          <p className="text-[12.5px] text-gray-500 leading-relaxed mb-4">
            The deal has settled and that is saved. But no applicant on it is linked to a
            client record, so there is nowhere to write what they own.
            {all.length > 0 && ' This happens on deals created before 22 September.'}
            {' '}Nothing is lost &mdash; once the applicant is linked, settle-time figures can be
            recorded again from this screen.
          </p>
          <div className="flex justify-end">
            <button onClick={onDone}
              className="px-4 py-2 text-[12.5px] bg-ink text-page rounded-lg font-semibold hover:opacity-90">
              Understood
            </button>
          </div>
        </div>
      </div>
    )
  }

  // WHAT CHANGED WHILE THE DEAL WAS WITH THE BANK.
  //
  // 17 Aug 2026. A client who moved house mid-application has the new address
  // recorded beside the lodged fact find - see lib/changed-since-lodgement.ts.
  // This is where it lands on their record, because this is the question the
  // portal already asks at settlement and the one somebody is already reading.
  //
  // Fabio: "maybe my staff is going to forget". They are not asked to
  // remember. They are shown it, ticked, with the name of whoever recorded it.
  const [takeChange, setTakeChange] = useState<Record<string, boolean>>({})
  const pending: Record<string, Change[]> = Object.fromEntries(
    linked.map(a => [a.id, pendingFor(deal, a.id)]))
  const everyChange = Object.values(pending).flat()
  // Ticked to start with, like the position itself. Somebody took the trouble
  // to record it; the default is that it counts.
  const wanted = (c: Change) => takeChange[c.id] !== false

  async function save() {
    setBusy(true); setErr('')
    for (const applicant of linked) {
      // THE CHANGES GO EVEN WHERE THE POSITION IS LEFT ALONE.
      //
      // They are two different answers. "Do not replace what they own" is
      // about this deal's assets and liabilities; a client's new address is
      // true either way, and tying one to the other would lose it silently.
      const theirs = (pending[applicant.id] || []).filter(wanted)
      if (theirs.length > 0) {
        const patch = clientPatchFor(theirs)
        const problem = await checkedWrite(
          supabase.from('clients').update(patch).eq('id', applicant.clientId),
          `${applicantName(applicant)}'s details`)
        if (problem) { setBusy(false); setErr(problem); return }
        const now = new Date().toISOString()
        let list = deal?.changes_since_lodgement
        for (const c of theirs) list = marked({ changes_since_lodgement: list }, c.id, { appliedAt: now })
        const stamped = await checkedWrite(
          supabase.from('deals').update({ changes_since_lodgement: list }).eq('id', deal.id),
          'The record of which changes were carried over')
        // The client HAS been updated. Saying nothing here would mean the same
        // change is offered again next time somebody opens this.
        if (stamped) { setBusy(false); setErr(stamped); return }
      }

      if (!replace) continue
      const next = positionFor(factFind, applicant)

      // WHAT THEY HOLD NOW, read before writing over it.
      const { data: existing } = await supabase.from('clients')
        .select('position_properties, position_liabilities, position_assets')
        .eq('id', applicant.clientId).maybeSingle()

      if (wouldEmptyTheClient(existing as any, next)) {
        setBusy(false)
        setErr(emptyRefusal(applicantName(applicant), existing))
        return
      }

      const { data: who } = await supabase.auth.getUser()
      const now = new Date().toISOString()

      // THE HISTORY FIRST. A row here costs nothing and makes "what did they
      // look like before this loan" a question with an answer.
      //
      // CHECKED, BUT NOT FATAL. This table has existed since the portal was
      // built - indexed, with its policies - and has never once been written
      // to, so its policy has never been exercised. A refusal returns zero rows
      // and no error, which is exactly how this would fail invisibly on the
      // very first settlement and stay broken for months.
      //
      // So it is checked and said out loud. It does not stop the save: refusing
      // to record a client's position because the history table would not take
      // a copy loses the thing that matters to keep the thing that is nice to
      // have. The warning names it instead.
      const historyProblem = await checkedWrite(supabase.from('client_positions').insert({
        client_id: applicant.clientId,
        deal_id: deal.id,
        captured_from: 'settlement',
        captured_at: now,
        properties: next.properties,
        liabilities: next.liabilities,
        assets: next.assets,
      }), `The history of ${applicantName(applicant)}'s position`)

      // Checked: row level security returns zero rows and no error when it
      // refuses a write, so "no error" is not the same as "it happened".
      const problem = await checkedWrite(supabase.from('clients').update({
        position_properties: next.properties,
        position_liabilities: next.liabilities,
        position_assets: next.assets,
        position_updated_at: now,
        position_updated_from_deal_id: deal.id,
        position_source: 'settlement',
        position_updated_by: who?.user?.id || null,
      }).eq('id', applicant.clientId), `${applicantName(applicant)}'s position`)

      if (problem) { setBusy(false); setErr(problem); return }
      if (historyProblem) setHistoryWarning(historyProblem + ' The position itself WAS saved. Please tell Fabio.')
    }
    setBusy(false)
    // A history row that would not write is worth reading before the box
    // closes, so the person has to shut it themselves.
    if (!historyWarning) onDone()
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl p-6 w-[540px] max-h-[88vh] overflow-y-auto shadow-xl">
        <div className="text-[15.5px] font-semibold mb-1">
          Update the client record{linked.length === 1 ? '' : 's'}?
        </div>
        <p className="text-[12.5px] text-gray-500 leading-relaxed mb-4">
          The deal is settled and saved &mdash; this does not change it. This is about
          {linked.length === 1 ? ' the client record' : ' the client records'}.
        </p>

        {everyChange.length > 0 && (
          <div className="border border-info-edge bg-info-bg rounded-xl px-3.5 py-3 mb-3">
            <p className="text-[10px] font-bold tracking-[.07em] uppercase text-brand-ink m-0 mb-2">
              Changed during the application
            </p>
            {linked.map(a => (pending[a.id] || []).map(c => (
              <label key={c.id} className="flex items-start gap-2.5 py-1.5 cursor-pointer">
                <input type="checkbox" checked={wanted(c)} className="mt-[3px]"
                  onChange={e => setTakeChange(p => ({ ...p, [c.id]: e.target.checked }))} />
                <span className="text-[12.5px] text-body leading-[1.45]">
                  {c.applicantName ? c.applicantName + ' · ' : ''}{c.label} &rarr;{' '}
                  <b className="text-ink">{c.now}</b>
                  <span className="block text-[11.5px] text-faint mt-[2px]">{recordedBy(c)}</span>
                </span>
              </label>
            )))}
            <p className="text-[11.5px] text-muted m-0 mt-1.5 leading-[1.5]">
              These go onto the client&rsquo;s record whatever you answer below. The lodged fact
              find is not touched.
            </p>
          </div>
        )}

        {/* THE ONE QUESTION. A switch with two sides, not two buttons - a side
            that is already chosen must not look like a button waiting to be
            pressed, which is exactly how this was being read. */}
        <div className="border border-info-edge bg-info-bg rounded-xl px-3.5 py-3 mb-3">
          <p className="text-[13px] font-bold text-ink m-0 mb-2.5">
            Should {linked.length === 1 ? 'their client record' : 'their client records'} show
            what this deal says they own?
          </p>
          <div className="inline-flex bg-page border border-gray-200 rounded-[10px] p-[3px] gap-[3px]">
            <button onClick={() => setReplace(true)}
              className={`text-[12.5px] rounded-lg px-3.5 py-1.5 flex items-center gap-1.5 ${
                replace ? 'bg-card text-ink font-bold shadow-sm' : 'text-muted'}`}>
              {replace && (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2}
                     strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              )}
              Yes, update {linked.length === 1 ? 'it' : 'them'}
            </button>
            <button onClick={() => setReplace(false)}
              className={`text-[12.5px] rounded-lg px-3.5 py-1.5 flex items-center gap-1.5 ${
                !replace ? 'bg-card text-ink font-bold shadow-sm' : 'text-muted'}`}>
              {!replace && (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2}
                     strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              )}
              No, leave {linked.length === 1 ? 'it' : 'them'}
            </button>
          </div>
          {/* SAID IN WORDS, AND IT CHANGES. Pressing the side you are already on
              must still do something you can see, or the switch reads as dead. */}
          <p className="text-[12px] text-muted m-0 mt-2.5 leading-[1.5]">
            {replace
              ? `${linked.length === 1 ? 'Their record' : 'Both records'} will be rewritten with the figures below, dated today.`
              : `${linked.length === 1 ? 'Their record stays' : 'Both records stay'} exactly as ${linked.length === 1 ? 'it is' : 'they are'}. Nothing below is written.`}
          </p>
        </div>

        <p className="text-[10px] font-bold tracking-[.07em] uppercase text-faint m-0 mb-1.5">
          What would be written
        </p>

        {linked.map(a => {
          const next = positionFor(factFind, a)
          return (
            <div key={a.id}
              className={`border border-gray-100 rounded-xl px-3.5 py-3 mb-2.5 bg-card transition-opacity ${
                replace ? '' : 'opacity-45'}`}>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[13.5px] font-semibold">{applicantName(a)}</span>
              </div>
              {/* WHAT WOULD CHANGE, BEFORE THEY ANSWER. A yes/no with nothing
                  behind it is a guess. These counts are read off this deal, so
                  the prompt cannot claim something the save will not do. */}
              <div className="text-[12px] text-gray-500 mt-2 pt-2 border-t border-dashed border-gray-100 leading-relaxed">
                <b className="text-gray-700">
                  {next.properties.length} propert{next.properties.length === 1 ? 'y' : 'ies'} &middot;{' '}
                  {next.liabilities.length} liabilit{next.liabilities.length === 1 ? 'y' : 'ies'} &middot;{' '}
                  {next.assets.length} asset{next.assets.length === 1 ? '' : 's'}
                </b>
                {countIn(next) === 0 && (
                  <span className="block mt-1 text-chase">
                    Nothing on this Fact Find is recorded as theirs. Saving this would leave their record empty.
                  </span>
                )}
                {next.unconfirmed > 0 && (
                  <span className="block mt-1 text-chase">
                    {next.unconfirmed} {next.unconfirmed === 1 ? 'item has' : 'items have'} nobody
                    recorded as the owner. {next.unconfirmed === 1 ? 'It is' : 'They are'} going on
                    both records, marked as needing confirming, rather than being dropped.
                  </span>
                )}
              </div>
            </div>
          )
        })}

        {/* The paper, at the same moment as the position. Fabio, 23 Sep 2026:
            "that comes at the same time lost and settled". */}
        <SaveTheAssessment deal={deal} when="settled" />

        {historyWarning && (
          <div className="bg-chase-bg border border-chase-edge text-chase rounded-lg px-3 py-2.5 text-[12.5px] leading-relaxed mb-3">
            {historyWarning}
          </div>
        )}
        {err && (
          <div className="bg-chase-bg border border-chase-edge text-chase rounded-lg px-3 py-2.5 text-[12.5px] leading-relaxed mb-3">
            {err}
          </div>
        )}

        <div className="flex justify-end gap-2 mt-3">
          {/* A real answer. The settlement is recorded either way, and the client
              page shows the position is behind a settled deal - so it comes back
              rather than disappearing. */}
          <button onClick={onDone} disabled={busy}
            className="px-4 py-2 text-[12.5px] border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40">
            Not now
          </button>
          <button onClick={save} disabled={busy}
            className="px-4 py-2 text-[12.5px] bg-ink text-page rounded-lg font-semibold hover:opacity-90 disabled:opacity-40">
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
