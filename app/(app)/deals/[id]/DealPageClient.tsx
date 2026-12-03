'use client'
import Link from 'next/link'
import { PAGE_WIDE } from '@/lib/page-width'
import { rememberUnlock, unlockIsRemembered, forgetUnlock } from '@/lib/the-unlock-survives-a-reload'
import { brokerLabel } from '@/lib/broker-key'
import DealPresence from '@/components/DealPresence'
import DealTabCards, { DEAL_TABS } from '@/components/DealTabCards'
import FileNotesTab from '@/components/FileNotesTab'
import DealRail, { RailCard, RailNotes } from '@/components/DealRail'
import { Bubble, Act, KV, type Tone } from '@/components/TheBubble'
import DealLinks from '@/components/DealLinks'
import DealMore from '@/components/DealMore'
import DealHistory from '@/components/DealHistory'
import { SaveIndicator, SaveIndicatorNote } from '@/components/SaveIndicator'
import type { SaveStatus } from '@/lib/save-indicator'
import TabBoundary from '@/components/TabBoundary'
import { canSeeHistory } from '@/lib/permissions'
import { useState, useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import FactFindForm from './FactFindForm'
import BCForm from './BCForm'
import LOForm from './LOForm'
import ComplianceForm from './ComplianceForm'
import CreditOfficerAssignment from './CreditOfficerAssignment'
import CompliancePackAssignment from './CompliancePackAssignment'
import ClientAgreed from '@/components/ClientAgreed'
import DealProgress, { currentStage } from './DealProgress'
import DealSettlement from './DealSettlement'
import DealSettlementPanel from './DealSettlementPanel'
import ReviewForGood from '@/components/ReviewForGood'
import FinishedWithIt from '@/components/FinishedWithIt'
import TheDealTrail from '@/components/TheDealTrail'
import OfferAccepted from '@/components/OfferAccepted'
import DealCommission from './DealCommission'
import CloseDeal from './CloseDeal'
import { templateLabel } from '@/lib/templates'
import StatementAnalysis from '@/components/StatementAnalysis'
import InternalNotesStrip from '@/components/InternalNotesStrip'
import { HandoverNotes } from '@/components/Handover'
import { SharedWithBox } from '@/components/WhoSharesThisDeal'
import { answered as answeredSplit } from '@/lib/who-shares-this-deal'
import TabLock from '@/components/TabLock'
import { DealAlerts, FileNotes, AlertChips, useDealFile } from '@/components/DealFile'
import { isLocked } from '@/lib/deal-lock'
import { changeCountLine } from '@/lib/changed-since-lodgement'
import { isWithLender, phaseOf, PHASE_LABEL } from '@/lib/deal-phase'
import { loanIdRows } from '@/lib/loan-id'
import { whereTheWorkIs, theBankIsDecided, theRefCanBeTyped } from '@/lib/where-the-work-is'
import TheBank from '@/components/TheBank'
import { showingOwner } from '@/lib/who-did-this-stage'
import DocumentsBox from '@/components/DocumentsBox'
import SomethingWrong from '@/components/SomethingWrong'
import MarkUrgent from '@/components/MarkUrgent'
import CreditCannotAction from '@/components/CreditCannotAction'
import DealPrompts from '@/components/DealPrompts'
import Outstanding from '@/components/Outstanding'
import DealDocuments from '@/components/DealDocuments'
import MilestoneEmails from '@/components/MilestoneEmails'
import AnzAssessmentEmail from '@/components/AnzAssessmentEmail'
import BrokerAssignment from './BrokerAssignment'
import TestDealBand from '@/components/TestDealBand'
import DealName from '@/components/DealName'
import { splitOnCommonStart, splitByLife, labelsFor, lifeOf } from '@/lib/same-clients'
import { useOtherDeals } from '@/components/useOtherDeals'
import { CLONE_SELECT, cloneFields, cloneAsks, provenanceLine, type CloneKind } from '@/lib/clone-deal'
import { positionChanges, applyChanges, type PositionChange } from '@/lib/position-after-settlement'

// THE BANK'S OWN NUMBER FOR THIS LOAN, where there is one. A deal that has
// not settled has none, and a blank is not worth a row of its own - see
// loanIdRows in lib/loan-id.ts, which is the one place that knows.
function loanRef(deal: any): string {
  const rows = loanIdRows(deal)
  const first = rows.find(r => r.loanId)
  return first ? first.loanId : ''
}

// EACH TAB'S OWN COLOUR AND ICON, taken from
// docs/approved-looks/deal-page-stages.html. Compliance is purple there and
// settlement is teal, and the box the form sits in wears it - so the page
// tells you which of the six you are on before you read a word.
const TAB_TONE: Record<string, Tone> = {
  FactFind: 'info', Statements: 'info', BC: 'info',
  LO: 'info', Compliance: 'notes', FileNotes: 'plain',
}

const ic = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
       strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />
)

const TAB_ICON: Record<string, React.ReactNode> = {
  FactFind: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  Statements: ic('<path d="M4 19V5"/><path d="M4 15l4-5 4 4 7-8"/>'),
  BC: ic('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>'),
  LO: ic('<path d="M4 10l8-6 8 6v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>'),
  Compliance: ic('<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M9.5 12l2 2 3.5-4"/>'),
  FileNotes: ic('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
}

export default function DealPageClient({ deal, initialStage, userRole, myOfficerId = null, serverToday = '' }: {
  deal: any; initialStage?: string; userRole?: string
  /** Her credit_officers id, when the person looking is one. */
  myOfficerId?: string | null
  /** Today in Sydney, from the server. */
  serverToday?: string
}) {
  const validStages = ['FactFind', 'Statements', 'BC', 'LO', 'Compliance', 'FileNotes', 'Documents']
  // A LINK THAT NAMES A TAB OPENS ON THAT TAB.
  //
  // 1 Dec 2026. It did not. This read initialStage, ignored it, and opened on
  // whatever stage the deal had reached - so every ?stage= link the portal has
  // ever sent was quietly dropped. The board's "open at compliance", the
  // lending-options email, "Open BC tab": all of them landed somewhere else,
  // and validStages sat here unused, which is what gave it away.
  //
  // Fabio, 1 Dec 2026, on the overseas team's review link: "sometimes I look at
  // the link on the email and say, open this deal card. When you press it, it's
  // actually opening the portal."
  //
  // Checked against the list rather than trusted - it arrives in the URL. An
  // unknown tab is no tab, not a crash and not a blank page.
  //
  // WITH NO TAB NAMED it still opens on the stage the deal has reached, which is
  // the older rule and the right one for somebody just opening a deal.
  const asked = String(initialStage || '').trim()
  const startStage = validStages.includes(asked) ? asked : currentStage(deal)
  const [stage, setStage] = useState(startStage)
  const [dealData, setDealData] = useState(deal)
  const [editingName, setEditingName] = useState(false)
  const [nameInput, setNameInput] = useState(deal.deal_name)
  // One save indicator for the whole deal, so it sits in the same place on every tab.
  // Each form reports up rather than rendering its own label wherever that form ends.
  // THE SAVE LINE, for whichever tab is on screen. One indicator for the page -
  // see lib/save-indicator.ts for what it is allowed to say.
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ stage: 'clean' })
  // True only once the browser has taken this page over from the server.
  const [pageReady, setPageReady] = useState(false)
  useEffect(() => { setPageReady(true) }, [])
  const [cloning, setCloning] = useState(false)

  async function saveDealName() {
    const trimmed = nameInput.trim()
    if (!trimmed) return
    const { error } = await supabase.from('deals').update({ deal_name: trimmed }).eq('id', deal.id)
    if (error) { alert('Error saving name: ' + error.message); return }
    setDealData((prev: any) => ({ ...prev, deal_name: trimmed }))
    setEditingName(false)
  }

  // WHAT A CLONE CARRIES IS DECIDED IN ONE FILE - lib/clone-deal.ts. This copy
  // and the board's had drifted already: this one was born in 'BC' and the
  // board's in 'FactFind', from the same button with the same name.
  // TWO ACTIONS, ONE PIECE OF MACHINERY.
  //
  // 'deal' is the clone that has always been here: same people, same scenario,
  // through to the lending options, for pointing at a different bank.
  //
  // 'clients' is the one Fabio asked for on 13 Oct, with four refinances about
  // to lodge and a purchase to write beside them: their circumstances come, the
  // loan does not. See lib/clone-deal.ts for what each carries and why.
  // WHAT THIS DEAL DOES TO THEIR POSITION, SHOWN BEFORE ANYTHING IS CREATED.
  //
  // 13 Oct 2026. Velimir refinances three properties and takes cash out while a
  // purchase goes to a different lender at the same time. The second lender is
  // not assessing what he owes today - it is assessing what he owes once this
  // deal completes, and that is written on the LENDING OPTIONS here, nowhere
  // else. See lib/position-after-settlement.ts.
  const [proposed, setProposed] = useState<null | { changes: PositionChange[]; chosen: Set<string>; full: any }>(null)

  async function cloneThisDeal(kind: CloneKind = 'borrowing-capacity') {
    if (kind === 'clients') {
      setCloning(true)
      const { data: full } = await supabase.from('deals').select(CLONE_SELECT).eq('id', deal.id).single()
      setCloning(false)
      if (!full) { alert('Could not load this deal'); return }
      const changes = positionChanges(full, (full as any)?.fact_find_data?.savings)
      // Everything is ticked to begin with, because on a normal file every one
      // of them is true. Untick is the exception, which is why it is a tick and
      // not a question.
      // Everything that IS a choice starts ticked, because on a normal file
      // every one of them is true. A loan that is not changing is not a choice
      // and is never in the set - it is listed so the position reads in one
      // place, and applyChanges would do nothing with it anyway.
      setProposed({
        changes,
        chosen: new Set(changes.filter(c => c.kind !== 'keep').map(c => c.id)),
        full,
      })
      return
    }
    if (!confirm(cloneAsks(dealData.deal_name, kind))) return
    setCloning(true)
    const { data: fullDeal } = await supabase.from('deals').select(CLONE_SELECT).eq('id', deal.id).single()
    if (!fullDeal) { alert('Could not load deal to clone'); setCloning(false); return }

    // 'clients' never reaches here - it goes through the proposal screen above
    // and createFromProposal does the insert.
    const namePart = dealData.deal_name.replace(/_\d{4}$/, '')
    const newDealName = `${namePart}_${new Date().getFullYear()}_Copy`

    const { data: inserted, error } = await supabase.from('deals')
      .insert([cloneFields(fullDeal, newDealName, kind)]).select().single()

    if (error || !inserted) { alert('Error cloning deal: ' + (error?.message || 'unknown error')); setCloning(false); return }
    router.push(`/deals/${inserted.id}`)
  }
  async function createFromProposal() {
    if (!proposed) return
    setCloning(true)
    const chosen = proposed.changes.filter(c => proposed.chosen.has(c.id))
    const namePart = dealData.deal_name.replace(/_\d{4}$/, '')
    const fields = cloneFields(proposed.full, `${namePart}_${new Date().getFullYear()}_New`, 'clients')
    // APPLIED TO THE NEW DEAL'S FACT FIND AND NOWHERE ELSE. Not this deal, and
    // never the client record - that question has its own answer at settlement.
    fields.fact_find_data = applyChanges(fields.fact_find_data, chosen, String(dealData.deal_name || ''))
    const { data: inserted, error } = await supabase.from('deals').insert([fields]).select().single()
    setCloning(false)
    if (error || !inserted) { alert('Error creating deal: ' + (error?.message || 'unknown error')); return }
    setProposed(null)
    router.push(`/deals/${inserted.id}`)
  }

  const router = useRouter()
  const supabase = createSupabaseBrowser()

  // The live file: alerts and the note log, plus who is writing them. `me` is
  // also what signs a save, so the next person to collide with it can be told a
  // name rather than "somebody else" - see docs/deal-last-saved-by.sql.
  const { notes, alerts, reload: reloadFile } = useDealFile(deal.id)
  // ANOTHER DEAL FOR THE SAME PEOPLE. See components/useOtherDeals.ts - 23 Sep
  // 2026, two Hameed deals whose names matched for 42 characters.
  const otherDeals = useOtherDeals(dealData)
  // The lost ones are folded away until somebody asks for them.
  const [showLost, setShowLost] = useState(false)
  const [me, setMe] = useState<{ id: string | null; name: string }>({ id: null, name: '' })
  // Kept apart from the name: who may look at previous versions is decided by
  // address, not by job title. See canSeeHistory in lib/permissions.ts.
  const [myEmail, setMyEmail] = useState('')
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const u = data?.user
      if (!u) return
      setMyEmail(u.email || '')
      // THE ADDRESS FIRST, THE FULL NAME A MOMENT LATER.
      //
      // Waiting for the profile row before knowing who this is left a window
      // where a save was recorded against nobody - see lib/save-conflict.ts.
      // An email address is a worse label than a name and a far better one
      // than nothing, so it goes in straight away and is replaced the instant
      // the real name arrives.
      setMe({ id: u.id, name: u.email || '' })
      supabase.from('user_profiles').select('full_name').eq('id', u.id).single()
        .then(({ data: p }) => setMe({ id: u.id, name: (p as any)?.full_name || u.email || '' }))
    })
  }, [])

  // Unlocking is per tab and per visit: leaving the deal, or moving to another
  // tab, locks it again. Nothing is stored, so nothing can be left unlocked.
  // ONE UNLOCK FOR THE WHOLE DEAL, not one per tab. Fabio, 30 Sep 2026:
  // "i need to reqword a deal card I want one button unlock and it allows me to
  // evrythign on all tabs". Reworking a card is never one tab's worth of work.
  // See lib/deal-lock.ts.
  // AND IT SURVIVES A RELOAD, since 26 Nov 2026.
  //
  // It used to be this state and nothing else, so anything that reloaded the
  // page put the lock back - which is what Catherine hit: "it kept locking".
  // See lib/the-unlock-survives-a-reload.ts for what is kept and what is not.
  const [dealUnlocked, setDealUnlocked] = useState(false)
  useEffect(() => {
    if (unlockIsRemembered(deal.id)) setDealUnlocked(true)
    // LEAVING THE DEAL STILL RE-LOCKS IT. This runs when the page unmounts,
    // which is what navigating away does. A reload does not unmount anything,
    // which is exactly the case this exists for.
    return () => forgetUnlock(deal.id)
  }, [deal.id])
  // Bumped when a document is added on the Fact Find tab, so the list above the
  // tabs picks it up. The list moved out of that form - see DealDocuments.
  const [documentsVersion, setDocumentsVersion] = useState(0)

  // The milestone columns the progress bar is built from - and NOTHING else.
  //
  // The bar reads dealData. Moving from LO to Compliance writes lo_client_proceeded
  // on the server and then only changed which tab was showing, so the bar sat on
  // the old stage until the page was reloaded. Re-reading these on every tab
  // change fixes it wherever it happens, including handoffs added later.
  //
  // The JSON blobs - fact_find_data, bc_data, lo_data, compliance_data - are
  // deliberately NOT re-read. They are being edited on screen and autosave is
  // debounced, so pulling the server's copy back mid-edit could wipe out the
  // last thing somebody typed.
  const MILESTONE_COLUMNS = [
    'id', 'stage', 'status', 'last_tab', 'assigned_credit_officer',
    'client_proceeded', 'proceeded_at', 'proceeded_by', 'proceeded_source',
    'bc_completed_at', 'bc_sent_at',
    'lo_completed_at', 'lo_sent_at', 'lo_client_proceeded',
    'lo_proceeded_at', 'lo_proceeded_by', 'lo_proceeded_source',
    'compliance_completed_at', 'compliance_sent_at',
    'lodged_at', 'preapproval_at', 'offer_accepted_at', 'formal_approval_at',
    'contracts_returned_at', 'settlement_booked_at', 'settlement_step', 'settled_at',
    'lodged_total', 'lodged_splits', 'settled_total', 'settled_splits',
    'lender_id', 'loan_amount',
  ].join(', ')

  async function refreshMilestones() {
    const { data } = await supabase.from('deals').select(MILESTONE_COLUMNS).eq('id', deal.id).maybeSingle()
    if (data) setDealData((prev: any) => ({ ...prev, ...(data as any) }))
  }

  // WHO ELSE IS ON THE TAB YOU ARE LOOKING AT.
  //
  // Presence knows. The save banner inside each form does not, and so it could
  // only ever say "somebody else is editing this" - which on BC told nobody
  // anything. Fabio, 7 Sep 2026: "BC says there's someone there and we don't
  // know who??" One name, passed down from the one place that has it.
  const [whoElseHere, setWhoElseHere] = useState('')


  // The incoming-save subscription used to live here, in page state. It does
  // not any more: setting state on this page re-renders the header, the
  // pipeline, the documents strip and the form somebody is typing into, and a
  // keystroke landing during that render is lost. Each tab listens for itself
  // now - see components/useLiveColumn.ts.

  function changeStage(newStage: string) {
    setStage(newStage)
    // THE UNLOCK SURVIVES A TAB CHANGE, because it is the DEAL that is unlocked.
    //
    // This used to clear it, which is the behaviour Fabio ran into: unlock the
    // compliance tab, go to lending options to change the lender, come back and
    // it is locked again. Reworking a deal card crosses tabs by definition.
    // It still re-locks when you leave the deal.
    // The last tab is no longer remembered. A deal opens on the Fact Find every
    // time - see the note in page.tsx - so writing this down had nothing left
    // reading it, and a column that is written but never read is how a record
    // ends up meaning something nobody intended.
    refreshMilestones()
  }

  const tabs = DEAL_TABS

  return (
    // WHEN IS THIS PAGE ACTUALLY ALIVE?
    //
    // Next sends the finished HTML first and attaches the button handlers a
    // moment later. In between, every button on this page is a picture of a
    // button: it can be clicked, and nothing happens. On 10 Sep 2026 the robot
    // pressed "Write from the deal" on a freshly loaded deal and the box stayed
    // empty for three and a half seconds, then filled on the second press - and
    // I spent a while looking for a bug in the button.
    //
    // A person hits this too. They open a deal, press something straight away,
    // and it does not respond; they press again and it does. It looks like the
    // portal being flaky.
    //
    // This flag flips the moment the handlers are live, so the robot can wait
    // for the page to be real rather than racing it - and so the next person to
    // chase a "the button did nothing" report can see the race is a known one.
    <div className={PAGE_WIDE} data-ready={pageReady ? '1' : undefined}>
      {/* DEALS / THE SCENARIO - one-inside-the-deal-v4.html. It was a button
          reading "Back to deals" on a line of its own; this goes to the same
          place and also says which scenario of this deal you are looking at. */}
      <nav aria-label="Back to deals" className="flex items-center gap-1.5 text-sm mb-4">
        <button onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-muted hover:text-ink transition">
          <ArrowLeft size={13} /> Deals
        </button>
        {templateLabel(dealData.bc_data?.template) && (
          <>
            <span className="text-faint">/</span>
            <span className="font-semibold text-ink">{templateLabel(dealData.bc_data?.template)}</span>
          </>
        )}
      </nav>

      {/* Above the header and above every tab, because the thing it is
          preventing is somebody reading the deal and believing it. */}
      <TestDealBand deal={dealData} userRole={userRole} me={me}
        onChanged={(isTest) => setDealData((prev: any) => ({ ...prev, is_test: isTest }))} />

      {/* THE PAGE IS TWO COLUMNS NOW, TOP TO BOTTOM - deal-page-stages.html.
          THE WORK SIDE TAKES THE ROOM. Fabio, 16 Nov 2026, looking at the live
          page: "everything on the left hand side expands by 30%, so the column
          needs action, sales, file update, docs etc reduced width by 30%."
          So 1.62 : 1 became 2.11 : 0.7. The file notes and the BC form are
          what people read; the rail is what they glance at.
          330 IS STILL THE FLOOR AND THAT IS DELIBERATE - see
          lib/the-rail-is-not-a-gutter.test.ts, written the day a credit
          officer's name wrapped one word per line in a rail that was too
          narrow. On a normal window the share above never reaches it; on a
          small one the floor stops the rail becoming a gutter again.
          It used to be one column of full-width bands with a two-column grid
          bolted on at the bottom for the form and the rail, so the rail started
          800px down the page and everything above it was a band. Fabio, 16 Nov
          2026: "look how busy this is." Six boxes, two columns, one colour
          each. */}
      <div className="grid grid-cols-[minmax(0,2.11fr)_minmax(330px,0.7fr)] gap-4 items-start
                      max-[1100px]:grid-cols-1">
        <div className={stage === 'Statements' ? 'min-w-0 col-span-2' : 'min-w-0'}>

      <Bubble tone="info" title="The deal"
        icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                   strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="6" width="18" height="13" rx="2" /><path d="M8 6V4h8v2" /><path d="M3 11h18" />
        </svg>}
        actions={<>
          {/* URGENT, IN THE HEAD, WITH THE FLAG. Fabio, 16 Nov 2026: "can you
              bring that to the top next to Open BC?" It was the last card in
              the rail. See components/MarkUrgent.tsx. */}
          <MarkUrgent header deal={dealData} me={me}
            onSaved={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />

          {/* OPEN BC, where the mock puts it: the thing you reach for most, on
              the row rather than two clicks in. It is the same stage change the
              tab cards make. */}
          {/* IT SAYS WHAT IT OPENS, and that changes as the deal moves -
              Open BC, then Open compliance, then Open settlement. Straight off
              docs/approved-looks/deal-page-stages.html, where the same blue
              outlined button carries all three names. */}
          {(() => {
            const go = whereTheWorkIs(dealData)
            return (
              <Act tone="info" onClick={() => changeStage(go.tab)} icon={TAB_ICON[go.tab]}>
                {go.label}
              </Act>
            )
          })()}

          {/* THE CLIENT EMAILS, IN THE HEADER - one-inside-the-deal-v4.html.
              They were a full width band above the tabs. Telling a client their
              loan is approved happens when the bank says so, not when a
              particular tab is open, and a formally approved deal is usually
              lodged - which is exactly when a tab is locked. So it stays out
              here, outside the lock, just smaller. */}
          <MilestoneEmails deal={dealData} me={me}
            onUpdated={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />

          <Act tone="plain" onClick={() => setEditingName(true)}
            icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /></svg>}>Edit</Act>

          {/* EVERYTHING ELSE BEHIND ONE WORD. Fabio, 5 Oct 2026: "more is the
              right move we need to simplify the view so dont want them
              visible." OneDrive, SalesTrekker and Summary moved to the rail -
              see components/DealLinks.tsx - and these two live here. Same
              clone, same close. */}
          <DealMore>
            {/* TWO JOBS, AND THEY STOPPED LOOKING LIKE TWO FLAVOURS OF ONE BUTTON.
                *
                * 13 Oct 2026. Both items read "clone" and both were a bare
                * label, so Fabio's team could not tell them apart: "clone is
                * clone, they're just used to cloning".
                *
                * One of these IS a clone and the other is not, so the word
                * stays on the one they already know and comes off the other
                * entirely. The line underneath each is doing most of the work,
                * and the rule between them stops the eye reading a list. */}
            {/* TWO CLONES, BECAUSE THEY COST DIFFERENT THINGS. 15 Oct 2026,
                Fabio: "put a little note that if you clone it to lending
                options, you won't be able to change BC." The line underneath
                each is doing most of the work. */}
            <button onClick={() => cloneThisDeal('borrowing-capacity')} disabled={cloning} className="text-xs rounded-lg px-2.5 py-2 hover:bg-page transition flex items-start gap-2.5 text-left disabled:opacity-40">
                <svg className="mt-[2px] text-muted shrink-0" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="5" width="8" height="9" rx="1.4"/><path d="M11 5V3.4A1.4 1.4 0 0 0 9.6 2H4.4A1.4 1.4 0 0 0 3 3.4v7.2A1.4 1.4 0 0 0 4.4 12H5"/></svg>
                <span className="min-w-0">
                  <b className="block text-[12.5px] font-semibold text-ink leading-snug">
                    {cloning ? 'Cloning...' : 'Clone to the borrowing capacity'}</b>
                  <span className="block text-[11px] text-muted leading-[1.5] mt-[2px]">
                    Same clients, same figures. Lending options start blank, so the scenario is still yours to change.</span>
                </span>
              </button>
            <button onClick={() => cloneThisDeal('lending-options')} disabled={cloning} className="text-xs rounded-lg px-2.5 py-2 hover:bg-page transition flex items-start gap-2.5 text-left disabled:opacity-40">
                <svg className="mt-[2px] text-muted shrink-0" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="5" width="8" height="9" rx="1.4"/><path d="M11 5V3.4A1.4 1.4 0 0 0 9.6 2H4.4A1.4 1.4 0 0 0 3 3.4v7.2A1.4 1.4 0 0 0 4.4 12H5"/></svg>
                <span className="min-w-0">
                  <b className="block text-[12.5px] font-semibold text-ink leading-snug">
                    {cloning ? 'Cloning...' : 'Clone with the lending options'}</b>
                  <span className="block text-[11px] text-muted leading-[1.5] mt-[2px]">
                    Lender options and pricing come too, for another bank.{' '}
                    <span className="text-chase">The scenario is locked.</span></span>
                </span>
              </button>
            <div className="h-px bg-line-soft mx-2.5 my-1" />
            <button onClick={() => cloneThisDeal('clients')} disabled={cloning} className="text-xs rounded-lg px-2.5 py-2 hover:bg-page transition flex items-start gap-2.5 text-left disabled:opacity-40">
                <svg className="mt-[2px] text-muted shrink-0" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="5.5" r="2.4"/><path d="M2.2 13.2c0-2.1 1.7-3.4 3.8-3.4s3.8 1.3 3.8 3.4"/><path d="M12 5v4M14 7h-4"/></svg>
                <span className="min-w-0">
                  <b className="block text-[12.5px] font-semibold text-ink leading-snug">
                    {cloning ? 'Creating...' : 'Start another deal for these clients'}</b>
                  {/* Deliberately NOT "for a purchase alongside a refinance".
                      Fabio: "I don't want to pigeonhole that because it could
                      be other situations." */}
                  <span className="block text-[11px] text-muted leading-[1.5] mt-[2px]">
                    Carries their position AFTER this deal settles.</span>
                </span>
              </button>
          </DealMore>
        </>}>
        <div>
          {editingName ? (
            <div className="flex items-center gap-2 mb-1">
              <input value={nameInput} onChange={e => setNameInput(e.target.value)}
                className="text-lg font-semibold border border-brand rounded-lg px-2 py-0.5" autoFocus />
              <button onClick={saveDealName} className="text-xs font-medium text-on-brand bg-brand px-3 py-1.5 rounded-lg">Save</button>
              <button onClick={() => { setEditingName(false); setNameInput(dealData.deal_name) }} className="text-xs text-gray-400 hover:text-gray-600">Cancel</button>
            </div>
          ) : (
            <div className="flex items-center gap-2 mb-1">
              <div className="flex items-center gap-3">
                <DealName className="text-lg font-semibold" name={dealData.deal_name}
                  others={otherDeals.map(d => String(d.deal_name || ''))} />
                <SaveIndicator status={saveStatus} />
                {/* Next to the autosave line, because that is where somebody
                    looks the moment they wonder what happened to their work.
                    Two named people only - see canSeeHistory. */}
                {canSeeHistory(myEmail) && <DealHistory dealId={dealData.id} tab={stage} me={me} />}
                {/* WHO ELSE IS IN HERE, as circles. It used to be up to three
                    banners stacked above the form, each on its own timer, and
                    every time one appeared or vanished the whole form moved
                    under whoever was typing. Fabio, 8 Sep 2026: "the fields
                    were moving." A fixed-height row in the header cannot do
                    that. It locks nothing and warns about nothing. */}
                <DealPresence dealId={dealData.id} tab={tabs.find(t => t.key === stage)?.label || stage} onSameTab={setWhoElseHere} />
                {/* THE DEAL IS NOT WHAT WAS LODGED ANY MORE.
                  *
                  * 17 Aug 2026. One line, here, where the deal names itself -
                  * not a badge on every tab and not a red page. Either it is
                  * there or it is not. What to do about it lives in Needs
                  * action, which already shows on the pipeline without the
                  * deal being opened. See lib/changed-since-lodgement.ts. */}
                {changeCountLine(dealData) && (
                  <span className="text-[11px] font-[600] text-brand-ink bg-info-bg
                                   border border-info-edge rounded-md px-2 py-[3px]">
                    {changeCountLine(dealData)}
                  </span>
                )}
              </div>
            </div>
          )}
          {/* Only there when a save has actually gone wrong, so it cannot push the
              form around on a normal day. */}
          <SaveIndicatorNote status={saveStatus} />
          {/* THE OTHER DEAL THESE CLIENTS HAVE, NAMED AND ONE CLICK AWAY.
              This is the line that would have ended 23 Sep 2026 in ten seconds
              instead of forty minutes. It shows only the part of the other
              name that differs, because the rest is the name above it. */}
          {otherDeals.length > 0 && (() => {
            // LIVE FIRST, LOST FOLDED AWAY. Katie, 21 Oct 2026: seven chips on
            // one header, five of them lost months ago, every one the same
            // blue. A settled deal stays - it is the loan the client actually
            // has, and it is the one most often wanted. See lifeOf in
            // lib/same-clients.ts.
            const { shown, lost } = splitByLife(otherDeals)
            const labels = labelsFor(otherDeals, String(dealData.deal_name || ''))
            const chip = (o: typeof otherDeals[number]) => {
              const life = lifeOf(o)
              const skin = life === 'lost'
                ? 'text-muted bg-card border-card-line font-medium hover:bg-page'
                : life === 'settled'
                  ? 'text-done bg-done-bg border-done-edge font-semibold hover:bg-done-bg'
                  : 'text-info bg-info-bg border-info-edge font-semibold hover:bg-info-bg'
              return (
                <Link key={o.id} href={`/deals/${o.id}`} data-other-deal={o.id}
                  className={`text-[12.5px] border rounded-lg px-2.5 py-1 transition ${skin}`}>
                  {labels.get(o.id) || o.deal_name}
                  {life !== 'live' && (
                    <span className="text-[9px] font-bold uppercase tracking-[.04em] opacity-80 ml-1.5">
                      {life === 'lost' ? 'lost' : 'settled'}
                    </span>
                  )}
                  <span className="text-brand-ink/70 ml-1.5">&rarr;</span>
                </Link>
              )
            }
            return (
              <div className="flex items-center gap-2 flex-wrap mt-1.5 mb-1">
                <span className="text-[9.5px] font-bold tracking-wider uppercase text-brand-ink/70">Also</span>
                {shown.map(chip)}
                {lost.length > 0 && showLost && lost.map(chip)}
                {/* NOTHING IS HIDDEN, IT IS JUST NOT SHOUTING. One press and
                    they are all there, greyed, with the word on them. */}
                {lost.length > 0 && (
                  <button onClick={() => setShowLost(v => !v)}
                    className="text-[12px] text-faint bg-card border border-dashed border-card-line
                               rounded-lg px-2.5 py-1 hover:bg-page transition">
                    {showLost ? 'hide' : `${lost.length} lost · show`}
                  </button>
                )}
              </div>
            )
          })()}
          {/* WHERE THIS FACT FIND CAME FROM, SAID ON THE DEAL.
              *
              * A fact find copied from another deal is a SNAPSHOT. Update the
              * original next week and this one will not hear about it. That is
              * the same drift we spent two days removing, one level up - two
              * deals rather than two tabs - and the cheap honest defence is for
              * the deal to say so rather than for somebody to remember.
              *
              * AND THE LIABILITIES ARE THE CREDIT POINT. Fabio's case was a
              * purchase written beside four refinances that had not settled, so
              * the balances and repayments copied across are the position
              * BEFORE they complete. That is not what a lender will assess the
              * purchase on. Said here, with the open deals named above, rather
              * than found out from the lender. */}
          {/* THE SCREEN FABIO ASKED FOR, 13 Oct 2026: "a whole screen shows up
              and say, this is what I am changing on the fact find."
              *
              * It states and lets you choose. It does not ask yes or no to the
              * whole thing - on a real file some of these are right and some
              * are not, and one button for all of them would be answered by
              * habit within a week. */}
          {proposed && (
            <div className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center p-6 overflow-y-auto"
                 onClick={() => setProposed(null)}>
              <div className="bg-card rounded-2xl w-[720px] max-w-full my-8 shadow-[0_24px_70px_rgba(0,0,0,0.32)] overflow-hidden"
                   onClick={e => e.stopPropagation()}>
                <div className="px-6 pt-5">
                  <h3 className="m-0 mb-1 text-[17px] font-bold text-ink">Start another deal for these clients</h3>
                  <p className="m-0 mb-4 text-[12.5px] text-muted leading-relaxed">
                    This is what {dealData.deal_name} does to their position. Untick anything that
                    should not carry. Nothing is created until you press the button.
                  </p>
                </div>

                <div className="px-6 pb-2">
                  {proposed.changes.length === 0 && (
                    <p className="text-[12.5px] text-muted border border-card-line rounded-xl px-4 py-3">
                      Nothing on this deal changes their position yet &mdash; no loans are marked as being
                      refinanced and there is no equity release. Their fact find carries across as it is.
                    </p>
                  )}
                  {(['close', 'add', 'funds', 'keep'] as const).map(group => {
                    const rows = proposed.changes.filter(c => c.kind === group)
                    if (rows.length === 0) return null
                    const heading = group === 'close' ? 'Paid out by this deal'
                      : group === 'add' ? 'What they will owe instead'
                      : group === 'funds' ? 'Funds'
                      : 'Not changing'
                    return (
                      <div key={group} className="mb-3">
                        <div className="text-[10px] font-bold tracking-[.07em] uppercase text-muted mb-1 mt-2">{heading}</div>
                        {rows.map(c => (
                          <div key={c.id} className="flex items-start gap-3 py-2.5 border-t border-line-soft first:border-t-0">
                            {/* A LOAN THAT IS NOT CHANGING IS NOT A CHOICE. It is
                                listed so the position can be read in one place -
                                Fabio: "maybe list all libiities not just the
                                equity" - and there is nothing to tick. */}
                            {c.kind === 'keep' ? <span className="w-4 shrink-0" /> : (
                              <input type="checkbox" checked={proposed.chosen.has(c.id)}
                                onChange={() => setProposed(p => {
                                  if (!p) return p
                                  const next = new Set(p.chosen)
                                  if (next.has(c.id)) next.delete(c.id); else next.add(c.id)
                                  return { ...p, chosen: next }
                                })}
                                className="mt-[3px] w-4 h-4 accent-brand-ink shrink-0" />
                            )}
                            <span className={`min-w-0 flex-1 ${c.kind === 'keep' ? 'opacity-60' : ''}`}>
                              <b className="block text-[12.5px] font-semibold text-ink mb-[3px]">{c.about}</b>
                              <span className="flex items-center gap-2 flex-wrap text-[12.5px] text-body">
                                {c.was && <span className={c.kind === 'close' ? 'text-faint line-through' : ''}>{c.was}</span>}
                                {c.was && c.now && <span className="text-faint">&rarr;</span>}
                                {c.now && <span className={c.kind === 'close' ? 'text-muted' : 'font-semibold'}>{c.now}</span>}
                                {c.subjectToSettlement && (
                                  <span className="text-[10px] font-bold rounded px-[7px] py-[2px] bg-waiting-bg text-waiting border border-waiting-edge">
                                    subject to settlement</span>
                                )}
                              </span>
                              {c.kind === 'funds' && (
                                <span className="block text-[11px] text-muted mt-1 leading-relaxed">
                                  The released equity is counted as money they can put towards the next deal.
                                  Untick it if it is staying in the loan.
                                </span>
                              )}
                            </span>
                            {/* THE FIGURE, ON ITS OWN AND CHANGEABLE. Fabio: "we
                                can only tick and untick so I want to edit the
                                figures". A lender's offer moves between the
                                lending options and the second application, and
                                retyping it on the new deal afterwards is the
                                step this screen exists to remove. */}
                            {c.editable ? (
                              <span className="flex items-center gap-1 shrink-0">
                                <span className="text-[12.5px] text-faint">$</span>
                                <input value={c.amount}
                                  onChange={e => setProposed(p => p && ({
                                    ...p,
                                    changes: p.changes.map(x => x.id === c.id ? { ...x, amount: e.target.value } : x),
                                  }))}
                                  className="text-[12.5px] font-semibold text-right border border-line rounded-lg px-2 py-[4px] w-[110px] bg-card" />
                              </span>
                            ) : (
                              <span className="text-[12.5px] font-semibold text-ink shrink-0 w-[118px] text-right">
                                {c.amount ? `$${c.amount}` : ''}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2 px-6 py-3.5 bg-page border-t border-line-soft">
                  <span className="text-[11.5px] text-muted mr-auto">
                    Writes only to the new deal. The client record is not touched.
                  </span>
                  <button onClick={() => setProposed(null)}
                    className="text-[12.5px] border border-card-line bg-card rounded-lg px-3.5 py-[7px] text-body">
                    Cancel
                  </button>
                  <button disabled={cloning} onClick={createFromProposal}
                    className="text-[12.5px] bg-ink text-page rounded-lg px-4 py-[7px] font-medium disabled:opacity-40">
                    {cloning ? 'Creating…' : 'Create the deal'}
                  </button>
                </div>
              </div>
            </div>
          )}
          {provenanceLine(dealData.fact_find_data) && (
            <div className="mt-1.5 mb-1 border-l-[3px] border-info bg-info-bg rounded-r-lg px-3.5 py-2.5
                            text-[12.5px] text-body leading-relaxed">
              <b className="text-ink">The fact find was copied {provenanceLine(dealData.fact_find_data)}.</b>{' '}
              It is a copy, not a link &mdash; if that deal&apos;s fact find changes afterwards, this one will not.
              {otherDeals.length > 0 && (
                <> These clients have {otherDeals.length === 1 ? 'another deal' : `${otherDeals.length} other deals`} still
                  open, so the liabilities here are the position before {otherDeals.length === 1 ? 'it settles' : 'they settle'}.</>
              )}
            </div>
          )}
          {/* THE FACTS ABOUT THE DEAL, AS ROWS - deal-page-stages.html.
              Until 16 Nov 2026 these were chips on one wrapping line: a grey
              pill for the broker, a red one when nobody was in credit, a blue
              one for the scenario, and a bright blue "Assign a credit officer"
              button in the middle of them. Fabio, with the mock beside the
              real page: "look how far are we from the mock up!" Same controls,
              same rules about who may press them - see the row mode in each.
              Client and loan type are not here: the deal name has both. */}
          <div className="mt-3">
            <BrokerAssignment row dealId={dealData.id} currentBroker={dealData.assigned_broker} userRole={userRole} />
            <CreditOfficerAssignment row dealId={deal.id} brokerName={deal.assigned_broker} userRole={userRole} />
            {/* Whose desk the compliance pack is on, under the credit officer,
                because it answers the same kind of question. It only appears
                once a pack has actually gone out. */}
            <CompliancePackAssignment row dealId={deal.id} userRole={userRole} />
            {/* THE BANK, AND THE NUMBER THEY GAVE IT.
                docs/approved-looks/deal-page-stages.html draws this row
                between the compliance pack and the scenario. The name comes
                off the join the page already does - see the select in
                page.tsx, which is the same `lenders(name)` the board reads.
                The reference only exists once the bank has issued one, so the
                row says the bank on its own until then. Changing the bank is
                a lending options decision, which is where Change goes. */}
            {theBankIsDecided(dealData) && (dealData.lender_id || loanRef(dealData)) && (
              <KV label="Lender" end={<button onClick={() => changeStage('LO')}>Change</button>}>
                <TheBank dealId={dealData.id} lenderId={dealData.lender_id}
                  loanId={loanRef(dealData)} canTypeRef={theRefCanBeTyped(dealData)} />
              </KV>
            )}
            {templateLabel(dealData.bc_data?.template) && (
              <KV label="Scenario" end={<button onClick={() => changeStage('BC')}>Change</button>}>
                {templateLabel(dealData.bc_data?.template)}
              </KV>
            )}
            {/* THE PERMANENT RECORD, as a row. The green band above says it on
                the day; this says it for as long as the deal is open. Fabio
                picked "B with A on top of it", 16 Nov 2026. */}
            <ClientAgreed deal={dealData} mode="row" />
          </div>

          {/* THE "WITH CLIENT" CHIP IS GONE, ON PURPOSE. 18 Nov 2026.
              The board now has a column for BC-with-credit beside
              BC-with-client, so the chip was the card printing its own
              address. Fabio: "doesn't that defeat the purpose now that we
              have the breakdown of all the portal between us and them".
              Who in credit is holding it is said once, on Where it is.
              Recorded in the GONE list in
              lib/nothing-on-the-deal-page-is-lost.test.ts. */}
          {/* Alerts belong in the header, not in a panel further down. An alert
              is only worth calling urgent if somebody who was not going to
              scroll sees it anyway. */}
          {alerts.length > 0 && (
            <div className="flex gap-2 items-center flex-wrap mt-2.5">
              <AlertChips alerts={alerts} />
            </div>
          )}
        </div>
      </Bubble>

      {/* WHAT NOBODY HAS STARTED - one-inside-the-deal-v4.html, the band under
          the broker and credit officer line. The BC question used to sit lower
          down in a red box of its own; it is in here now, beside the documents
          nobody has asked for. It draws nothing when there is nothing to say.
          See components/DealPrompts.tsx. */}
      <DealPrompts deal={dealData}
        onUpdated={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />

      {/* THE CLIENT AGREED, WHERE A BROKER READS IT.
          12 Nov 2026. Fabio: "brokers are saying it's not clear the client
          agreed and pressed buttons to proceed." The portal has recorded who
          pressed Proceed since 2 Oct and showed it in exactly one place -
          inside the BC tab, which is the stage the broker has finished with.
          A bead turning green looks the same whether the client agreed or the
          office moved it by hand. So it comes out here, above the bar, under
          the client's name. It drops off at lodgement - Fabio, same day:
          "when we lodge drop it." See lib/the-client-agreed.ts. */}
      <ClientAgreed deal={dealData} />

      {/* WHERE IT IS - deal-page-stages.html. The stage bar and the six tab
          cards are one question, so they are one box. They were two bands with
          a handover note wedged between them.
          THE BEADS THEMSELVES ARE UNTOUCHED. Fabio, 16 Nov 2026: "the way the
          arrows are with the tick inside every ball on all the stages... last
          time you changed that, it took me forever to get this design." */}
      {/* WHO IS HOLDING IT, BY NAME.
          16 Nov 2026 - this printed "With 13544bdc-ef74-41d2-bae4-..." on a
          real deal, because deals.assigned_credit_officer is an ID, not a
          name. Fabio caught it on the live page within the hour.
          The portal already has one answer to "whose is this stage" and the
          row inside the form reads it - showingOwner() in
          lib/who-did-this-stage.ts, which returns the NAME. Reading the same
          one here means the head of this box and the row inside the form can
          never disagree, and neither of them can print an ID. */}
      {/* AND IT NAMES THE COLUMN - 22 Nov 2026.
          Ellesse: "This one shows as Contracts Returned when I open the deal,
          but when I go back to the main pipeline, the status still shows as
          Formal." Both were right. The board names the furthest step the deal
          has REACHED; the blue bead is the step it is WAITING ON. Same ladder,
          opposite reading, and nothing on this page said which.
          lib/deal-phase.ts was written out of the same confusion: "the ladder
          was written as waiting-on X and the later columns are named reached
          X. A test caught it." It came back on the deal page.
          So the heading says the column, read from phaseOf() - the one answer
          the board itself uses. The beads are untouched. */}
      <Bubble tone="done" title={`Where it is \u00b7 ${PHASE_LABEL[phaseOf(dealData)]}`}
        icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                   strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="10" r="3" />
          <path d="M12 2a8 8 0 0 0-8 8c0 5.5 8 12 8 12s8-6.5 8-12a8 8 0 0 0-8-8z" />
        </svg>}
        actions={(() => {
          const who = showingOwner(dealData, 'bc')
          const first = (who?.name || '').trim().split(/\s+/)[0]
          // An ID is not a name. If all we have is an ID, say nothing.
          if (!first || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(who?.name || '')) return null
          return (
            <Act tone="info" small
              icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                         strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 11v9H4v-9z" />
                <path d="M7 11l4-7a2 2 0 0 1 3 2l-1 5h5a2 2 0 0 1 2 2.3l-1 5A2 2 0 0 1 17 20H7" />
              </svg>}>
              With {first}
            </Act>
          )
        })()}>
        <DealProgress deal={dealData} />
        <DealTabCards deal={dealData} stage={stage} onPick={changeStage} />
      </Bubble>

      {/* WHAT CREDIT SAID WHEN THEY HANDED IT OVER.
          13 Oct 2026. It sits right under the stage bar because the broker
          reads it before they ring anybody - "sell Bankwest, Macquarie will be
          harder" is the first thing they need and it was living in Slack. */}
      <HandoverNotes dealId={dealData.id} />

      {/* AND WHO SHARES IT, in the same place and for the same reason.
          27 Oct 2026. A credit assessor opening a deal needs to know a
          referrer is on it before they write anything - it changes nothing
          about the numbers and everything about who gets told. Shown only
          once somebody has answered; the red "not recorded" state lives on
          the fact find and on compliance, which are the two screens where
          somebody can do something about it. */}
      {/* ONE LINE, NOT A BLOCK. 17 Nov 2026: three tall coloured slabs sat
          above the work on every deal and this was the one with the least in
          it. Quiet is refused when nobody has answered - see SharedWithBox. */}
      {answeredSplit(dealData) && (
        <div className="mb-3"><SharedWithBox deal={dealData} quiet /></div>
      )}

      {/* A lodged deal is being TRACKED, not written, and the tracking blocks
          stacked one under another put the tabs 1300px down the page. Two
          columns: the deal's own progress and money on the left, what is on fire
          and what has happened on the right. Before lodgement none of this
          exists and the page is unchanged. */}
      {/* ONE SETTLEMENT PANEL, NOT TWO.
          
          24 Sep 2026. This was written twice - once inside the two-column grid
          for a deal that is with a lender, once on its own for a deal that is
          not - and a deal CROSSES that line the instant somebody marks it
          settled. React does not know the two are the same panel. It saw the
          shape of the page change underneath it, threw the old panel away and
          built a new one, and everything the old one was holding went with it.
          
          What it was holding was the prompt asking about the client's position.
          It appeared and died in the same breath, every single time, and the
          client's record stayed empty. Fabio, all day: "the pop up box was so
          quick I didnt see anyhting", "AND FUCKING AGAIN THE SAME RESULT".
          
          So the panel is written once and stays in one place. Only the layout
          around it changes: the grid class goes on when the deal is with a
          lender, and the second column appears beside it. React sees the same
          panel in the same place and leaves it alone - and the prompt stays on
          screen until somebody answers it.
          
          The rule this file now follows: NEVER render the same component in two
          branches of a condition that a deal can cross. */}
      <div>
        <div>
          <DealSettlement deal={dealData} onUpdated={(patch) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
          {/* Written ONCE, inside the column that is always drawn - the rule
              above. Marking a deal offer-accepted is exactly the kind of line a
              deal crosses, and a panel rendered in two branches of one would be
              destroyed the moment it crossed it. It draws itself away when there
              is nothing to record. */}
          <OfferAccepted deal={dealData} me={me}
            onUpdated={(patch) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
          {/* WHAT HAPPENED ON THIS DEAL. Written ONCE, outside every
              condition, the way the rule above demands - and with no gate of
              its own either. Notes start at the first phone call, not at
              lodgement. 26 Nov 2026, see components/TheDealTrail.tsx. */}
          <TheDealTrail deal={dealData} me={me}
            onUpdated={(patch) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
          {/* REVIEW FOR GOOD. Written ONCE, outside every condition, the way
              the rule above demands - and it is one panel rather than two. At
              formal approval it offers to ask; once the deal has settled it
              shows what came back the first time and offers to ask again. A
              deal that has not reached formal draws nothing at all.
              3 Dec 2026, see components/ReviewForGood.tsx. */}
          {/* SHE FINISHED A PIECE OF WORK AND IT IS ON HER DAY. Credit only,
              only on the day it happened, and it draws nothing for anybody
              else. 3 Dec 2026, components/FinishedWithIt.tsx. */}
          <FinishedWithIt deal={dealData} officerId={myOfficerId ?? null}
            today={serverToday || new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })} />
          <ReviewForGood deal={dealData} brokerName={brokerLabel(dealData.assigned_broker)} />
          <DealSettlementPanel deal={dealData} me={me} onUpdated={(patch) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
          <DealCommission deal={dealData} />
        </div>

      </div>

      {/* Pinned context, above the tabs. This is what is always true about the
          deal - "partner is on a visa, loan in her name only" - so it belongs in
          view before you choose a tab, not inside one. Same single field
          (deals.internal_notes) it has always been; Fact Find keeps its own left
          column so it is never shown twice on one screen. */}

      {/* THE DOCUMENT LIST. Same place on every stage, above the tabs, because
          documents are not a stage of the deal - they run alongside all of
          them. Fabio, 3 Sep 2026: "It's always the same button. Make it across
          all stages. It's static across next to the deal card information." */}


      {/* THE LENDER CAME BACK WITH CONDITIONS. Same idea as the strip above: it
          does not exist before lodgement, it does not exist once the
          pre-approval lands, and in between it is the one thing on the deal
          worth chasing. See components/Outstanding.tsx. */}
      <Outstanding deal={dealData} me={me}
        onUpdated={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />

      {/* THE THREE PDFS, ABOVE THE TABS AND OUTSIDE THE LOCK.
          
          They used to live inside the Compliance tab, which a lodged deal
          disables wholesale - so the documents became unreachable exactly when
          they are wanted. Reading a deal changes nothing; see
          components/DealDocuments.tsx. */}

      {/* AND THE ONE EMAIL THAT IS NOT OURS TO SEND. ANZ deals only: it opens
          Outlook addressed to their assessment team with the reference in the
          subject. See components/AnzAssessmentEmail.tsx. */}
      <AnzAssessmentEmail deal={dealData} />


      {/* THE FORM, AND THE RAIL BESIDE IT - one-inside-the-deal-v4.html.
          2 Nov 2026 - THE RAIL IS AS WIDE AS THE SCREEN ALLOWS. It was pinned
          at 330 while the tab took the other 1370, and the widest thing on the
          BC tab is a 720px email preview - so 650px of the tab sat empty while
          the rail broke every sentence at five words. Fabio: "see how it is a
          waste of space cramming the right hand column". It now runs 330 to
          440 with the window. Nothing in the tab is narrower than its content.
          Everything in the rail used to be stacked full width above the form,
          or - for Important and File notes - inside the settlement grid, which
          a Fact Find deal never draws. See components/DealRail.tsx. */}
      {/* THE TAB YOU ARE ON, IN A BOX WITH A NAME ON IT - deal-page-stages.html.
          The form used to start against the page with nothing saying which of
          the six you were looking at except the card above it.
          THE BUTTONS INSIDE EACH FORM ARE UNTOUCHED BY THIS. Done, Send to
          client, Client agreed and Send it back are where they have always
          been. Fabio, 16 Nov 2026: "I do not want to lose functionality." */}
      <Bubble tone={TAB_TONE[stage] || 'info'}
        title={tabs.find(t => t.key === stage)?.label || stage}
        icon={TAB_ICON[stage] || TAB_ICON.BC}>
      {/* THE DOCUMENTS TAB IS NEVER LOCKED. NOT AT ANY STAGE. NOT EVER.
          *
          * 30 Nov 2026, Fabio, after finding it inside the lock: "never lock.
          * Remember, we're going to add documents all the way to settlement.
          * That documents tab is to stay open at all times. Always and always."
          *
          * It is not a preference. TabLock works by putting a real
          * <fieldset disabled> around everything, which switches off every tick
          * box and every button inside it - and the fourth lane of documents,
          * SFG compliance, is chased by the settlements team AFTER lodgement.
          * A locked Documents tab makes that lane impossible to finish, and a
          * client who sends a settlement document would have it arrive with
          * nobody able to mark it in.
          *
          * So it is rendered here, outside the lock, rather than inside it with
          * an exception - because an exception inside TabLock is one refactor
          * away from being lost. See CLAUDE.md. */}
      {stage === 'Documents' ? (
        <DocumentsBox variant="tab" deal={dealData} me={me}
          onUpdated={(patch: any) => { setDealData((prev: any) => ({ ...prev, ...patch }))
            setDocumentsVersion(v => v + 1) }} />
      ) : (
      <TabLock locked={isLocked(dealData) && !dealUnlocked}
        lodged={isLocked(dealData)}
        onRelock={() => { setDealUnlocked(false); forgetUnlock(dealData.id) }}
        tab={stage} dealId={dealData.id}
        deal={dealData} role={userRole} me={me}
        onUnlocked={() => { setDealUnlocked(true); rememberUnlock(dealData.id); reloadFile() }}
        onDealPatched={(patch: any) => { setDealData((prev: any) => ({ ...prev, ...patch })); reloadFile() }}>
        <TabBoundary tab={stage}>
          {stage === 'FactFind' && <FactFindForm whoElseHere={whoElseHere} me={me} deal={dealData} onDocumentsChanged={() => setDocumentsVersion(v => v + 1)} onDataChange={(data) => setDealData((prev: any) => ({ ...prev, fact_find_data: data }))} onDealFieldChange={(field, value) => setDealData((prev: any) => ({ ...prev, [field]: value }))} onSaveStatus={setSaveStatus} />}
          {stage === 'Statements' && <StatementAnalysis deal={dealData} />}
          {stage === 'BC' && <BCForm whoElseHere={whoElseHere} me={me} deal={dealData} onDataChange={(data) => setDealData((prev: any) => ({ ...prev, bc_data: data }))} onStageChange={changeStage} userRole={userRole} onSaveStatus={setSaveStatus} />}
          {stage === 'LO' && <LOForm whoElseHere={whoElseHere} me={me} deal={dealData} onStageChange={changeStage} userRole={userRole} onSaveStatus={setSaveStatus} onDataChange={(data) => setDealData((prev: any) => ({ ...prev, lo_data: data }))} onDealFieldChange={(field, value) => setDealData((prev: any) => ({ ...prev, [field]: value }))} />}
          {stage === 'Compliance' && <ComplianceForm whoElseHere={whoElseHere} me={me} deal={dealData} onSaveStatus={setSaveStatus}
            onDataChange={(data: any) => setDealData((prev: any) => ({ ...prev, compliance_data: data }))}
            onDealPatched={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />}
          {/* THE SAME `notes` THE RAIL IS HANDED, two lines down. One load, one
              array, two screens - so the tab and the box cannot show different
              things, and opening the tab costs nothing. */}
          {stage === 'FileNotes' && <FileNotesTab notes={notes} dealId={dealData.id}
            dealName={dealData.deal_name} />}
        </TabBoundary>
      </TabLock>
      )}
      </Bubble>
        </div>

        {stage !== 'Statements' && <DealRail>
          {/* THE THREE NOTE BOXES FIRST, IN FABIO'S ORDER. 22 Oct 2026.
              File update used to sit at the bottom under the documents and the
              links, which is why it was empty on every deal - nobody scrolled
              that far to write a line. The audit's finding in one change: the
              boxes people are meant to use are the ones they meet first. */}
          <DealAlerts dealId={dealData.id} me={me} alerts={alerts} onChanged={reloadFile} />
          <RailNotes dealId={dealData.id} initial={dealData.internal_notes || ''} meId={me?.id} />
          <FileNotes dealId={dealData.id} me={me} notes={notes} onChanged={reloadFile} />
          <DocumentsBox deal={dealData} me={me}
            onUpdated={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))}
            footer={
              <DealDocuments row deal={dealData} me={me} version={documentsVersion}
                onUpdated={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
            } />
          <DealLinks deal={dealData}
            onUpdated={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
          {/* LAST, ON PURPOSE. Needs action and the documents are today's work;
            * this is there when you want it and out of the way when you do not.
            * One button on the deal rather than one beside every figure - see
            * components/SomethingWrong.tsx. 17 Aug 2026. */}
          {/* LAST, ON PURPOSE - deal-page-stages.html. Needs action and the
              documents are today's work; these three are there when you want
              them and out of the way when you do not. Closing a deal came out
              of the More menu to sit with them, because "this deal is wrong"
              and "this deal is over" are the same shelf. */}
          <SomethingWrong deal={dealData} me={me}
            whereNow={tabs.find(t => t.key === stage)?.label || stage}
            extra={<>
              <CreditCannotAction deal={dealData} me={me}
                onDone={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
              <CloseDeal deal={dealData}
                onUpdated={(patch: any) => setDealData((prev: any) => ({ ...prev, ...patch }))} />
            </>} />
        </DealRail>}
      </div>
    </div>
  )
}
