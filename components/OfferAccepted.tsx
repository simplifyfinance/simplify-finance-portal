'use client'
import { useEffect, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { checkedWrite } from '@/lib/checked-write'
import { lenderSteps, preapprovalLine, pricingLine, anzTemplateFor,
         stillBlank, loanOnTheDeal, type PanelLine } from '@/lib/offer-accepted-panel'
import { anzReductionEmail } from '@/lib/offer-accepted-rules'
import { reworkFromDeposit, depositAsAssessed, depositToKeepLvr, dutyNow,
         priceHasMoved, dutyLooksWrong, type Reworked } from '@/lib/contract-funding'
import { purchaseRows, dutyLabelFor } from '@/lib/purchase-rows'
import { contributionWords, USUAL_SOURCES } from '@/lib/where-the-money-comes-from'
import { otherSideGaps } from '@/lib/other-side'
import { lenderOnTheDeal } from '@/lib/client-agreement'
// ALIASED, BECAUSE THIS FILE ALREADY HAS A loanNow. Line 140's one is the
// loan AMOUNT, which the repricing check compares; this one is the loan's
// own details. Two different things, and one name between them would be a
// reader's trap as well as a compiler error.
import { seedFrom, loanNow as loanDetailsOn, monthlyRepayment,
         REPAYMENT_TYPES, INTEREST_ONLY } from '@/lib/the-loan-now'
import { dayMonthYear } from '@/lib/same-date-everywhere'
import PurchaseHandover from './PurchaseHandover'

// THE OFFER WAS ACCEPTED.
//
// Fabio, 25 Sep 2026: "next project is offer accepted". Marking it recorded a
// date and nothing else, while the code's own comment said "on a purchase this
// is a process in its own right - there is now a property, a price and a
// settlement date". None of the three were ever asked for.
//
// A PANEL, NOT A POP-UP, and that is deliberate. The position prompt that opened
// when a deal settled cost a day on 24 September: it was drawn in two branches
// of a condition the deal CROSSED as it settled, so React threw it away in the
// same render it appeared in. Marking a deal offer-accepted crosses the same
// kind of line. A panel that is simply there once the stage is reached cannot
// die that way, and it can still be filled in tomorrow - which is the real
// working pattern anyway, because the settlement date often comes later than
// the phone call.
//
// IT WRITES ONLY COLUMNS ON `deals`. Nothing here touches bc_data, lo_data or
// compliance_data: those blobs each have one owner that saves them whole, and a
// second writer is how work gets silently overwritten. See lib/deal-structure.ts.

const money = (v: any) => {
  const n = Number(String(v ?? '').replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) && n > 0 ? '$' + n.toLocaleString('en-AU') : ''
}
const num = (v: any) => {
  const n = Number(String(v ?? '').replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) && n > 0 ? n : 0
}

const INP = 'text-[12.5px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-card text-ink w-full'

const LAB = 'text-[8.5px] font-bold tracking-[.07em] uppercase text-[#A0A7AE] block mb-1'

// THE LENDER'S LINES, AND NONE OF THEM IS AN ALARM.
//
// 15 Nov 2026. Fabio, looking at an offer accepted panel: "look how many red
// colors, green colors, like it's really, really poor design."
//
// He was right, and it was countable. Four kinds of line, four full-width
// coloured blocks, stacked at the same weight:
//
//   do       green   an instruction - which reads as though it is already done
//   watch    red     the trap - the same red the portal uses for a failure
//   clock    blue    a deadline
//   unknown  grey    us admitting we have not been told
//
// NOTHING ON THAT PANEL IS WRONG. No error, no failure, nothing overdue. Red
// means something is broken or about to hurt somebody; using it for a lender's
// fee is how red stops working everywhere else.
//
// So the four become four rows of ONE card, each with a small label instead of
// a colour. Same words, same order, same four kinds - the text is untouched.
// Only 'unknown' keeps any colour, because the portal admitting what it does
// not know is the most useful line on the screen and the easiest to skim past.
//
// WHY A WORD AND NOT A SYMBOL. The mock used arrows and a dollar sign, which
// worked for the three lines that happened to be on screen that day. 'watch' is
// the trap in general, not a charge, and a dollar sign would have lied about
// three quarters of them.
const MARK: Record<PanelLine['kind'], { word: string; tone: string }> = {
  do:      { word: 'Do',    tone: 'border-line bg-page text-muted' },
  watch:   { word: 'Watch', tone: 'border-ink bg-page text-ink' },
  clock:   { word: 'When',  tone: 'border-info-edge bg-info-bg text-info' },
  unknown: { word: '?',     tone: 'border-info-edge bg-info-bg text-info' },
}

function Line({ line }: { line: PanelLine }) {
  const m = MARK[line.kind] || MARK.do
  return (
    <div className="flex items-start gap-3 border-b border-line-soft py-2.5 last:border-b-0">
      <span className={`mt-px flex-none rounded-md border px-1.5 py-px text-[10px]
                        font-extrabold uppercase tracking-[0.05em] ${m.tone}`}>
        {m.word}
      </span>
      <span className="text-[12.5px] leading-relaxed text-body">{line.text}</span>
    </div>
  )
}

export default function OfferAccepted({ deal, me, onUpdated }: {
  deal: any
  me?: { id?: string | null; name?: string | null } | null
  onUpdated?: (patch: any) => void
}) {
  const supabase = createSupabaseBrowser()
  const [d, setD] = useState<any>(deal)
  const [threshold, setThreshold] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState('')
  const [copied, setCopied] = useState(false)
  // A loan amount typed by hand, offered as a third choice beside the two
  // obvious ones. Not saved until a choice is recorded.
  // The deposit being considered. Not saved until it is recorded.
  const [typedDeposit, setTypedDeposit] = useState('')
  const [dutyErr, setDutyErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { setD(deal) }, [deal])

  // The lender's own repricing rule, typed into the lender library. Null is N/A
  // and stays N/A - see docs/lender-reprice-schema.sql.
  //
  // AND HOW LONG ITS APPROVAL STANDS, read from the same row. 17 Aug 2026.
  // That used to be a list of ten banks in lib/offer-accepted-rules.ts, so a
  // deal with Pepper got no clock at all. See lib/lender-approval.ts.
  const [lenderRow, setLenderRow] = useState<any>(null)
  useEffect(() => {
    if (!deal?.lender_id) { setThreshold(null); setLenderRow(null); return }
    let alive = true
    supabase.from('lenders')
      .select('name, reprice_over_percent, preapproval_days, preapproval_extends, preapproval_extend_days, preapproval_extend_fee')
      .eq('id', deal.lender_id).maybeSingle()
      .then(({ data }: any) => {
        if (!alive) return
        setThreshold(data?.reprice_over_percent ?? null)
        setLenderRow(data || null)
      })
    return () => { alive = false }
  }, [deal?.lender_id])

  if (!d?.offer_accepted_at || d?.settled_at) return null

  async function put(field: string, value: any) {
    const problem = await checkedWrite(
      supabase.from('deals').update({ [field]: value }).eq('id', d.id), 'That')
    if (problem) { setErr(problem); return }
    setErr(''); setSaved('Saved.')
    setD((prev: any) => ({ ...prev, [field]: value }))
    onUpdated?.({ [field]: value })
    setTimeout(() => setSaved(''), 2000)
  }

  // THE ANSWER, AND WHO GAVE IT. Three columns at once rather than three saves:
  // a choice half-written is worse than none, and this is a regulated file.
  async function recordRework(r: Reworked) {
    setBusy(true)
    // ONE WRITE. The deposit answered, the loan that falls out of it, and who
    // said so - a rework half-written is worse than none, on a regulated file.
    const patch = {
      contract_deposit: r.deposit,
      contract_loan_amount: r.loan,
      contract_stamp_duty: r.duty,
      contract_funding_at: new Date().toISOString(),
      contract_funding_by: me?.name || null,
    }
    const problem = await checkedWrite(
      supabase.from('deals').update(patch).eq('id', d.id), 'Those figures')
    setBusy(false)
    if (problem) { setErr(problem); return }
    setErr(''); setSaved('Recorded.')
    setD((prev: any) => ({ ...prev, ...patch }))
    onUpdated?.(patch)
    setTimeout(() => setSaved(''), 2000)
  }

  const onBlurField = (field: string, cast: 'text' | 'money' = 'text') =>
    (e: any) => {
      const raw = e.target.value
      const value = cast === 'money' ? (num(raw) || null) : (String(raw).trim() || null)
      if (String(value ?? '') !== String(d[field] ?? '')) put(field, value)
    }

  // DUTY IS REFUSED RATHER THAN SAVED WHEN IT CANNOT BE DUTY. The box keeps
  // what was typed so it can be corrected, and nothing reaches the deal.
  function onDutyBlur(e: any) {
    const value = num(e.target.value) || null
    if (value === null) {
      setDutyErr('')
      if (d.contract_stamp_duty != null) put('contract_stamp_duty', null)
      return
    }
    const wrong = dutyLooksWrong(value, d.contract_price)
    if (wrong) {
      const bc = num(d.bc_data?.stampDuty)
      setDutyErr(`${wrong}${bc > 0 ? ` The BC has ${money(bc)}.` : ''} Nothing has been saved.`)
      return
    }
    setDutyErr('')
    if (String(value) !== String(d.contract_stamp_duty ?? '')) put('contract_stamp_duty', value)
  }

  const lenderName = d?.lenders?.name || lenderOnTheDeal(d?.lo_data || {})
  const blanks = stillBlank(d)
  const preapproval = preapprovalLine(d, lenderRow)
  const steps = lenderSteps(lenderName)

  // IF THE LOAN ABSORBS THE DIFFERENCE. Said as the conditional it is: nothing
  // has moved the loan yet, and nothing here will. It is the common case and the
  // one that decides whether the pricing survives, so it is worth saying before
  // somebody submits.
  const estimate = num(d?.bc_data?.purchasePrice) || num(d?.bc_data?.newPurchasePrice)
  const paid = num(d?.contract_price)
  const loanNow = loanOnTheDeal(d)
  // THE LOAN THE DEAL IS HEADING FOR.
  //
  // Once somebody has answered where the difference comes from, that answer IS
  // the loan and there is nothing to assume. Before they have, the useful thing
  // to show is what it would be if the loan absorbed the move - which is one of
  // the two choices, and the one that changes the lending.
  //
  // This matters most on a reduction, which Fabio says is nine deals in ten: a
  // client who takes the saving off the loan has moved it far enough to need new
  // pricing, while a client who keeps the difference has not moved it at all.
  // Assuming the first would have told the second they needed repricing they did
  // not need, and would have offered ANZ an acknowledgement for a reduction that
  // never happened.
  const chosenLoan = num(d.contract_loan_amount)
  const wouldBe = chosenLoan
    || (estimate && paid && loanNow ? loanNow + (paid - estimate) : 0)
  const pricing = wouldBe > 0 ? pricingLine(lenderName, loanNow, wouldBe, threshold) : null
  const moved = priceHasMoved(d)
  // THE DEPOSIT IS CHECKED ON EVERY CONTRACT, NOT ONLY WHEN THE PRICE MOVED.
  // Fabio, 30 Nov 2026: "people change their minds... still follow the same
  // process". A contract landing on the assessed price used to ask nobody
  // anything, so those deals carried the BC's deposit and loan with no name
  // and no date against them.
  const onContract = num(d.contract_price) > 0
  const assessed = depositAsAssessed(d)
  const keepLvr = depositToKeepLvr(d)
  // See lib/the-loan-now.ts. seed only fills the boxes the first time; `now` is
  // the answer the rest of the portal reads.
  const seed = seedFrom(d)
  const theLoan = loanDetailsOn(d)
  // loanNow() settles this to one of the two the dropdown offers, so the
  // comparison is exact rather than a second pattern for the same question.
  const isInterestOnly = theLoan.repaymentType === INTEREST_ONLY
  const monthly = monthlyRepayment(d)

  // What is on screen, or what was recorded earlier, so reopening a deal shows
  // the figures rather than an empty question.
  const rework = reworkFromDeposit(d, num(typedDeposit) || num(d.contract_deposit))
  const anz = wouldBe > 0 ? anzTemplateFor(d, loanNow, wouldBe, me?.name) : { needed: false, reference: '', change: '' }

  return (
    <div className="bg-card border border-[#EDE7DD] rounded-xl px-5 py-4 mb-4">
      <div className="flex items-baseline gap-2.5 flex-wrap mb-3">
        <span className="text-[9.5px] font-bold tracking-[.07em] uppercase text-faint">Offer accepted</span>
        <span className="text-[12.5px] text-faint">{dayMonthYear(d.offer_accepted_at)}</span>
        {blanks.length > 0 && (
          <span className="text-[11.5px] text-chase">Still to record: {blanks.join(', ')}</span>
        )}
        {saved && <span className="ml-auto text-[11.5px] text-done">{saved}</span>}
      </div>
      {/* THE HOUSE GETS ITS NAME. 30 Oct 2026, Fabio: "offer accepted process
        * is not allowing us to change the security details - remember it starts
        * as TBA, then we find a property."
        *
        * First box on the panel, because it is the first thing an accepted
        * offer tells you. It renames the security row every screen already
        * reads - see securitiesWithPurchase in lib/securities.ts. */}
      <div className="mt-3">
        <span className={LAB}>The property being bought</span>
        <input defaultValue={d.purchase_address ?? ''} key={`pa${d.purchase_address ?? ''}`}
          onBlur={onBlurField('purchase_address')}
          placeholder="the address off the contract" className={INP} />
        <p className="m-0 mt-1 text-[10.5px] text-[#A0A7AE]">
          Until this is filled in, every screen calls it &ldquo;the property being purchased (TBA)&rdquo;.
        </p>
      </div>


      <div className="grid grid-cols-2 gap-3 max-[720px]:grid-cols-1">
        <div>
          <span className={LAB}>Settlement date</span>
          <input type="date" defaultValue={d.expected_settlement_date || ''}
            key={`s${d.expected_settlement_date || ''}`}
            onBlur={onBlurField('expected_settlement_date')} className={INP} />
          <p className="m-0 mt-1 text-[10.5px] text-[#A0A7AE]">
            The same date the settlements panel holds &mdash; not a second copy of it.
          </p>
        </div>
        <div>
          <span className={LAB}>Finance clause by</span>
          <input type="date" defaultValue={d.finance_clause_date || ''}
            key={`f${d.finance_clause_date || ''}`}
            onBlur={onBlurField('finance_clause_date')} className={INP} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-3 max-[720px]:grid-cols-1">
        <div>
          <span className={LAB}>Price paid</span>
          <input defaultValue={d.contract_price ?? ''} key={`p${d.contract_price ?? ''}`}
            onBlur={onBlurField('contract_price', 'money')} placeholder="off the contract" className={INP} />
          {estimate > 0 && (
            <p className="m-0 mt-1 text-[10.5px] text-[#A0A7AE]">the BC allowed for {money(estimate)}</p>
          )}
        </div>
        <div>
          <span className={LAB}>Deposit paid</span>
          <input defaultValue={d.deposit_paid ?? ''} key={`dp${d.deposit_paid ?? ''}`}
            onBlur={onBlurField('deposit_paid', 'money')} placeholder="what has gone in" className={INP} />
        </div>
        <div>
          <span className={LAB}>Deposit paid on</span>
          <input type="date" defaultValue={d.deposit_paid_at || ''} key={`da${d.deposit_paid_at || ''}`}
            onBlur={onBlurField('deposit_paid_at')} className={INP} />
        </div>
      </div>

      {/* THE LOAN, AS IT ACTUALLY IS.
          *
          * 21 Oct 2026. Belle, working a real deal: "Can we please add a bit to
          * include the new rate - most cases that will change if the LVR
          * position is different or rates go up or down."
          *
          * She was right and there was nothing to add it to. This step held the
          * price, the deposit, the duty and the loan AMOUNT - the amount
          * because the lender's repricing rule needs it - and nothing about the
          * loan itself. So the offer accepted email, which quotes a rate to a
          * client in writing, had to read the product the PRE-APPROVAL was
          * built on.
          *
          * SEEDED FROM THE LENDING OPTION, AND NOT COMPARED WITH IT. Fabio, the
          * same day: "NEVER care of LO says remeber the figures will almost
          * always be diffeerent! we dont care we care how we move forward to
          * updating details not the LO." So the boxes open filled in and
          * nothing reports a difference afterwards.
          *
          * The repricing check further down is a different thing and is
          * untouched: it compares the loan AMOUNT, because that is the lender's
          * own rule. See lib/offer-accepted-panel.ts. */}
      <div className="mt-4">
        <span className={LAB}>The loan now</span>
        <p className="m-0 mb-2 text-[10.5px] text-[#A0A7AE] leading-relaxed">
          Filled in from the lending option so you are not starting from nothing. Change whatever the
          offer has moved. From here on the client email and the handover read these.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <span className={LAB}>Product</span>
            <input defaultValue={d.offer_product ?? seed.product} key={`op${d.offer_product ?? ''}`}
              onBlur={onBlurField('offer_product')} placeholder="the product it is going on"
              className={INP} />
          </div>
          <div>
            <span className={LAB}>Interest rate</span>
            <input defaultValue={d.offer_rate ?? (seed.rate || '')} key={`or${d.offer_rate ?? ''}`}
              onBlur={onBlurField('offer_rate', 'money')} placeholder="6.74" className={INP} />
          </div>
          <div>
            <span className={LAB}>Loan term</span>
            <input defaultValue={d.offer_term_years ?? (seed.termYears || '')}
              key={`ot${d.offer_term_years ?? ''}`}
              onBlur={onBlurField('offer_term_years', 'money')} placeholder="years" className={INP} />
          </div>
          <div>
            <span className={LAB}>Repayment type</span>
            <select value={theLoan.repaymentType || ''}
              onChange={e => put('offer_repayment_type', e.target.value || null)}
              className={INP}>
              <option value="">Not set</option>
              {REPAYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          {/* NOTHING TO ANSWER ON PRINCIPAL AND INTEREST. A box asking how many
              interest only years a P&I loan has is a box somebody fills in. */}
          {isInterestOnly && (
            <div>
              <span className={LAB}>Interest only years</span>
              <input defaultValue={d.offer_io_years ?? (seed.ioYears || '')}
                key={`oi${d.offer_io_years ?? ''}`}
                onBlur={onBlurField('offer_io_years', 'money')} placeholder="3" className={INP} />
            </div>
          )}
          <div>
            <span className={LAB}>Monthly repayment</span>
            <div className="text-[12.5px] border border-gray-200 rounded-lg px-2.5 py-1.5
                            bg-page text-[#6F6A62] w-full">
              {monthly === null ? '—' : money(monthly)}
            </div>
            <p className="m-0 mt-1 text-[10.5px] text-[#A0A7AE] leading-relaxed">
              {monthly === null
                ? 'Needs the loan, the rate and the term. Never an assumed 30 years.'
                : 'Worked out from the loan, the rate and the term above.'}
            </p>
          </div>
        </div>
      </div>

      {/* THE LENDER'S REFERENCE, for a deal that was lodged before the box at
          lodgement existed. Filled in there normally - see DealSettlement - but
          a deal already in flight has nowhere else to catch up, and ANZ will not
          take the acknowledgement email without it. */}
      <div className="mt-3 max-w-[360px]">
        <span className={LAB}>{lenderName || 'Lender'}&rsquo;s reference</span>
        <input defaultValue={d.lender_reference || ''} key={`lr${d.lender_reference || ''}`}
          onBlur={onBlurField('lender_reference')}
          placeholder="recorded when the deal was lodged" className={INP} />
      </div>

      {/* WHO ELSE IS ON THIS PURCHASE.
          
          Fabio, 29 Sep 2026: "we should have a spot do solictors details so they
          also recieve apporval??? when it is a purchase" - then "add buers agent
          as well".
          
          A draft of the formal approval email said we had let the solicitor
          know. Nothing in the portal could have: there was nowhere to record one
          at all. His answer is better than the sentence - copy them in, and it
          is true because they are reading it. See lib/other-side.ts.
          
          NEITHER IS COMPULSORY. A blank buyers agent is a fact, not a gap. What
          IS shown is a name with no address, because that is somebody we think
          we can reach and cannot. */}
      <div className="mt-4">
        <span className={LAB}>Who else is on this purchase</span>
        <p className="m-0 mb-2 text-[10.5px] text-[#A0A7AE]">
          Copied in on the formal approval. Leave either blank if there is not one.
        </p>
        <div className="grid grid-cols-3 gap-3 max-[720px]:grid-cols-1">
          <div>
            <span className={LAB}>Solicitor / conveyancer</span>
            <input defaultValue={d.solicitor_name || ''} key={`sn${d.solicitor_name || ''}`}
              onBlur={onBlurField('solicitor_name')} placeholder="name and firm" className={INP} />
          </div>
          <div>
            <span className={LAB}>Their email</span>
            <input defaultValue={d.solicitor_email || ''} key={`se${d.solicitor_email || ''}`}
              onBlur={onBlurField('solicitor_email')} placeholder="so they get the approval" className={INP} />
          </div>
          <div>
            <span className={LAB}>Their phone</span>
            <input defaultValue={d.solicitor_phone || ''} key={`sp${d.solicitor_phone || ''}`}
              onBlur={onBlurField('solicitor_phone')} placeholder="optional" className={INP} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 mt-3 max-[720px]:grid-cols-1">
          <div>
            <span className={LAB}>Buyers agent</span>
            <input defaultValue={d.buyers_agent_name || ''} key={`bn${d.buyers_agent_name || ''}`}
              onBlur={onBlurField('buyers_agent_name')} placeholder="name and agency" className={INP} />
          </div>
          <div>
            <span className={LAB}>Their email</span>
            <input defaultValue={d.buyers_agent_email || ''} key={`be${d.buyers_agent_email || ''}`}
              onBlur={onBlurField('buyers_agent_email')} placeholder="so they get the approval" className={INP} />
          </div>
          <div>
            <span className={LAB}>Their phone</span>
            <input defaultValue={d.buyers_agent_phone || ''} key={`bp${d.buyers_agent_phone || ''}`}
              onBlur={onBlurField('buyers_agent_phone')} placeholder="optional" className={INP} />
          </div>
        </div>
        {/* A name we cannot reach. Said here, months before anybody presses send
            on an email that would have quietly left them off. */}
        {otherSideGaps(d).map((g, i) => (
          <p key={i} className="m-0 mt-2 text-[11.5px] text-chase">{g}.</p>
        ))}
      </div>

      {/* WHAT THIS LENDER WANTS. Written down on 10 September and never shown to
          anybody until now. See lib/offer-accepted-rules.ts. */}
      <div className="mt-4">
        <span className={LAB}>Telling {lenderName || 'the lender'}</span>
        {/* ONE CARD, NOT FOUR COLOURED BLOCKS. 15 Nov 2026 - see Line above. */}
        <div className="mt-1.5 rounded-lg border border-card-line bg-card px-3.5 py-1">
          {steps.map((l, i) => <Line key={i} line={l} />)}
          {pricing && <Line line={pricing} />}
          {preapproval && <Line line={preapproval} />}
        </div>
        {/* The documents go up with the resubmission, and this is one of them.
            See components/PurchaseHandover.tsx for why it sits here rather than
            at the bottom of the panel or on the email screen. */}
        <PurchaseHandover deal={d} />
      </div>

      {/* THE PRICE MOVED. HOW MUCH ARE THE CLIENTS PUTTING IN?
        *
        * Fabio, 28 Sep 2026: "depsoit is the only real question what the
        * customer would like to do and YES depsoit needs to be enough to cover
        * duty so purcahse pirce + duty = total cost - deposit = loan amount".
        *
        * The first version of this asked which LOAN they wanted and derived the
        * contribution. Backwards, and contrary to the portal's own rule in
        * lib/purchase-rows.ts. The deposit is the question. */}
      {/* THE ONE DECISION ON THE PANEL, AND IT IS NOT AN ERROR. 15 Nov 2026.
        *
        * This was a red block - the same red the portal uses for a failed
        * save. Nothing here has failed: somebody is being asked a question
        * about real money. Fabio: "look how many red colors... it's really,
        * really poor design."
        *
        * A black border instead. The portal already uses it for the thing you
        * are meant to deal with, and it is now the only bordered card on the
        * panel, so the eye lands here without anything shouting. */}
      {onContract && (
        <div className="mt-4 bg-card border-2 border-ink rounded-xl px-4 py-3.5">
          <div className="text-[13.5px] font-bold text-ink">
            How much would the clients like to put in?
          </div>
          {moved ? (
            <div className="text-[12.5px] text-body mt-0.5 leading-relaxed">
              They were going to bring {money(assessed)}. Total cost is now {money(dutyNow(d) + num(d.contract_price))},
              against {money(num(d.bc_data?.purchasePrice) + num(d.bc_data?.stampDuty))} as assessed.
            </div>
          ) : (
            <div className="text-[12.5px] text-body mt-0.5 leading-relaxed">
              The contract came in at exactly what was assessed &mdash; {money(num(d.contract_price))}.
              Nothing has moved. They were going to bring {money(assessed)}. Is that still what they want to do?
            </div>
          )}

          {/* THE DUTY BOX NEVER GOES AWAY NOW.
              30 Nov 2026, Tara Childs. The purchase price was typed in here by
              hand, and the box then vanished - it only ever drew while the field
              was empty. No other screen in the portal can write that column, so
              a one-key mistake was permanent and funds to complete charged the
              client duty of $1,002,000. Every other box on this panel can be
              retyped any day; this one now can too. */}
          <div className={`mt-2.5 rounded-lg px-3 py-2.5 border ${
            dutyErr ? 'border-chase-edge bg-chase-bg' : 'bg-card border-[#E7DECC]'}`}>
            {dutyErr
              ? <div className="text-[12.5px] font-bold text-chase">{dutyErr}</div>
              : <div className="text-[12.5px] font-medium text-ink">
                  Stamp duty &mdash; {num(d.contract_stamp_duty) > 0
                    ? money(num(d.contract_stamp_duty)) : 'not recorded'}
                </div>}
            <div className="text-[11.5px] text-muted mt-0.5 leading-relaxed">
              {num(d.bc_data?.stampDuty) > 0 && <>The BC has {money(d.bc_data?.stampDuty)}. </>}
              Duty moves with the price and the portal does not work it out &mdash; type it and
              everything below follows.
            </div>
            <input defaultValue={d.contract_stamp_duty ?? ''} key={`sd${d.contract_stamp_duty ?? ''}`}
              onBlur={onDutyBlur}
              placeholder="duty on the price they paid"
              className="mt-2 text-[12px] border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 bg-card w-[210px]" />
          </div>

          {/* WHERE THE MONEY COMES FROM, IN WORDS THE TEAM CAN CHANGE.
              30 Nov 2026, Stuart Hooper & Lauren Hooper: a buy and sell told
              its clients $439,000 was coming from their savings. It was coming
              from the sale of their house. The rule gets it right now - see
              lib/where-the-money-comes-from.ts - but a rule is right most of
              the time and never all of it, so the person about to send the
              email can change the words where they can see them. */}
          <div className="mt-2.5 bg-card border border-[#E7DECC] rounded-lg px-3 py-2.5">
            <div className="text-[12.5px] font-medium text-ink">
              Where is the contribution coming from?
            </div>
            <div className="text-[11.5px] text-muted mt-0.5 leading-relaxed">
              {contributionWords(d)
                ? <>The client reads &ldquo;Your contribution required (coming from your{' '}
                    {contributionWords(d).toLowerCase()})&rdquo;.</>
                : <>The client reads &ldquo;Your contribution required&rdquo;, with no reason after it.</>}
              {' '}Preapproval, formal approval and offer accepted. The lending options email works
              it out on its own and is not touched.
            </div>
            <input defaultValue={d.contribution_source ?? contributionWords(d)}
              key={`cs${d.contribution_source ?? ''}`}
              onBlur={(e: any) => {
                const v = String(e.target.value ?? '').trim()
                if (v !== String(d.contribution_source ?? contributionWords(d))) put('contribution_source', v)
              }}
              placeholder="sale proceeds"
              className="mt-2 text-[12px] border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 bg-card w-[260px]" />
            <div className="flex gap-1.5 flex-wrap mt-2">
              {USUAL_SOURCES.map(w => (
                <button key={w} onClick={() => put('contribution_source', w)}
                  className={`text-[11.5px] rounded-full px-2.5 py-[2px] border transition ${
                    contributionWords(d) === w
                      ? 'border-info-edge bg-info-bg text-ink font-semibold'
                      : 'border-line bg-card text-body hover:border-[#D9C9A8]'}`}>
                  {w}
                </button>
              ))}
              {/* SAYING NOTHING IS A REAL ANSWER, and better than a wrong one. */}
              <button onClick={() => put('contribution_source', '')}
                className={`text-[11.5px] rounded-full px-2.5 py-[2px] border transition ${
                  d.contribution_source === ''
                    ? 'border-info-edge bg-info-bg text-ink font-semibold'
                    : 'border-line bg-card text-body hover:border-[#D9C9A8]'}`}>
                leave it unsaid
              </button>
            </div>
          </div>

          <button onClick={() => setTypedDeposit(String(assessed))}
            className={`w-full text-left mt-2 rounded-lg px-3 py-2.5 border bg-card transition ${
              num(typedDeposit) === assessed ? 'border-brand ring-1 ring-brand' : 'border-[#E7DECC] hover:border-[#D9C9A8]'}`}>
            <div className="text-[13px] font-medium text-ink">The same &mdash; {money(assessed)}</div>
            <div className="text-[12px] text-muted mt-0.5">The amount they were already bringing.</div>
          </button>

          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span className="text-[11.5px] text-muted">Or a different amount:</span>
            <input value={typedDeposit} onChange={e => setTypedDeposit(e.target.value)}
              placeholder="what they will put in"
              className="text-[12px] border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 bg-card w-[170px]" />
          </div>

          {keepLvr > 0 && (
            <div className="mt-2 text-[11.5px] text-info bg-info-bg border border-info-edge rounded-lg px-3 py-2 leading-relaxed">
              <b>{money(keepLvr)} keeps the LVR where it was.</b> Offered, not chosen.
              <button onClick={() => setTypedDeposit(String(keepLvr))}
                className="ml-2 underline hover:no-underline">Use it</button>
            </div>
          )}

          {/* THE BREAKDOWN, in the five lines every purchase uses. Fabio, 16 Sep
              2026 - and total cost is still not a box. See lib/purchase-rows.ts. */}
          {rework && (
            <div className="mt-3 bg-card border border-[#E7DECC] rounded-lg px-3.5 py-3">
              <table className="w-full text-[13px]">
                <tbody>
                  {purchaseRows({
                    price: rework.price, duty: rework.duty,
                    dutyLabel: dutyLabelFor(d.bc_data), loan: rework.loan,
                    // 30 Nov 2026. This said 'savings' whatever the deal was.
                    contribution: rework.deposit, contributionFrom: contributionWords(d),
                    lmiFrom: d.bc_data,
                  }).map((r, i) => (
                    <tr key={i}>
                      {r.note
                        ? <td colSpan={2} className="py-1 text-[11.5px] text-[#8A9098] leading-relaxed">{r.value}</td>
                        : <>
                            <td className="py-1 text-[#666]">{r.label}</td>
                            <td className="py-1 text-right tabular-nums font-medium">{r.value}</td>
                          </>}
                    </tr>
                  ))}
                  <tr><td className="pt-2 text-[#666]">LVR</td>
                    <td className={`pt-2 text-right tabular-nums font-medium ${rework.bringsLmiIn ? 'text-[#B91C1C]' : ''}`}>
                      {rework.lvr === null ? 'not known' : `${rework.lvr}%`}
                      {rework.bringsLmiIn && ' — over 80%, LMI applies'}
                    </td></tr>
                </tbody>
              </table>
              <button onClick={() => recordRework(rework)} disabled={busy}
                className="mt-3 px-3 py-1.5 text-xs rounded-lg bg-ink text-page font-semibold hover:opacity-90 disabled:opacity-50">
                {busy ? 'Recording...' : 'Record these figures'}
              </button>
            </div>
          )}

          <p className="m-0 mt-2.5 text-[11.5px] text-muted leading-relaxed">
            Nothing changes until you record it. The borrowing capacity is left exactly as it is
            &mdash; these become the deal&rsquo;s figures from here: formal approval, settlement and
            commission all read them.
          </p>

          {d.contract_funding_at && (
            <p className="m-0 mt-2 text-[11.5px] text-done">
              Recorded{d.contract_funding_by ? ` by ${d.contract_funding_by}` : ''}
              {` on ${dayMonthYear(d.contract_funding_at)}`}. Change the deposit to rework it.
            </p>
          )}
        </div>
      )}

      {anz.needed && (
        <div className="mt-4">
          <span className={LAB}>ANZ also need this from you, because the loan comes down</span>
          <pre className="m-0 mt-1 whitespace-pre-wrap text-[11.5px] leading-relaxed bg-page
                          border border-[#E3E6E8] rounded-lg px-3 py-2.5 text-[#3C4450]">
{anzReductionEmail({ applicationReference: anz.reference, change: anz.change,
                     conversationDate: dayMonthYear(new Date()), brokerName: me?.name || '' })}
          </pre>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(anzReductionEmail({
                applicationReference: anz.reference, change: anz.change,
                conversationDate: dayMonthYear(new Date()), brokerName: me?.name || '',
              })).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
            }}
            className="mt-2 px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">
            {copied ? 'Copied' : 'Copy it'}
          </button>
          <p className="m-0 mt-1.5 text-[11px] text-[#A0A7AE]">
            You are acknowledging a conversation you had, so the portal will never send this for you.
            Check the date and the description before it goes.
          </p>
        </div>
      )}

      {/* AND THEN YOU TELL THE CLIENT.
          *
          * 21 Oct 2026. Fabio: "a part of the step is to confirm with the
          * client what are the next steps in terms of the process."
          *
          * THE SAME TEMPLATE, NOT A SECOND COPY OF IT. This opens the one in
          * the client emails menu with this deal already loaded. An email
          * written twice drifts within a month, and this codebase keeps
          * writing notes about one fact living in two places.
          *
          * The figures it needs are the four this panel chases - settlement
          * date, finance clause, price paid, deposit paid - so the gaps are
          * named here rather than discovered on the send screen. */}
      <div className="mt-5 pt-4 border-t border-[#EEF0F2]">
        <span className={LAB}>Tell the client</span>
        <div className="mt-1.5 flex gap-2 items-center flex-wrap">
          {/* ONE BLACK BUTTON PER PANEL. While figures are missing this one is
              outlined, which says the same as the red note beside it used to -
              and it goes solid the moment the deal is ready. */}
          <a href={`/deals/${d.id}?email=offer_accepted`}
             className={`px-3 py-1.5 text-xs rounded-lg font-semibold ${blanks.length > 0
               ? 'border border-field-line bg-card text-ink'
               : 'bg-ink text-page'}`}>
            Write the offer accepted email
          </a>
          {blanks.length > 0 && (
            <span className="text-[11.5px] text-muted">
              The numbers will be left out until {blanks.join(', ')} {blanks.length === 1 ? 'is' : 'are'} recorded.
            </span>
          )}
        </div>
        <p className="m-0 mt-1.5 text-[11px] text-[#A0A7AE]">
          The same email as the one in the client emails menu, with this deal already loaded.
        </p>
      </div>

      {err && <p className="m-0 mt-3 text-[12px] text-chase">{err}</p>}
    </div>
  )
}
