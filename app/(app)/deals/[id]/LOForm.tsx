'use client'
import HandoverBox from '@/components/Handover'
import WhatNow from '@/components/WhatNow'
import { addSystemNote } from '@/components/DealFile'
import { sentEmailAsText } from '@/lib/email-as-text'
import { askedPatch, goingOut } from '@/lib/what-we-still-need'
import { brandsOffered, brandToSettleOn, brandUncertainty } from '@/lib/the-brand-follows-the-broker'
import SendItBack, { ReworkBanner } from '@/components/SendItBack'
import { canSendBack, reworkOn, canSendAgain, undoesTheAgreement } from '@/lib/send-it-back'
import UndoTheAgreement from '@/components/UndoTheAgreement'
import { handStageOver } from '@/lib/hand-this-stage-over'
import { isDebtRecycling } from '@/lib/debt-recycling'
import { bcFieldsWin } from '@/lib/the-lo-copies-nothing-it-does-not-own'
import { normalisePurpose } from '@/lib/split-purpose'
import { canHaveManySecurities } from '@/lib/complex-refinance'
import { copyBeforeAsking } from '@/lib/send-again'
import { loTemplateFor, settleLoTemplate } from '@/lib/lo-template'
// Aliased: this file already has a local `pct` for the single-property LVR a
// few hundred lines down, and two things called pct in one file is how the
// wrong one gets used in six months.
import { securitiesOf, securitiesWithPurchase, purchaseLoanOf, totalsOf, lvrOf,
         pct as lvrPct } from '@/lib/securities'
import { groupLoSplits, propertyColour } from '@/lib/lo-by-property'
import { dutyStateOf, dutyLabel } from '@/lib/duty-state'
import { buildsSomething, isSellAndBuild } from '@/lib/sale-build'
import { totalCost, isLandPurchase, landLoanPayout, landEquity,
         constructionLvr } from '@/lib/construction'
import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { dayMonthYear, dayMonth, longDate } from '@/lib/same-date-everywhere'
import { formatAsTyped } from '@/lib/money'
import { emptyGuard, adopt, saveGuarded } from '@/lib/save-conflict'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { docsStateOf, atTime, assessorMissing, NO_ASSESSOR_MESSAGE } from '@/lib/docs-received'
import { legalFeeLabel, rowLegalFeeLabel } from '@/lib/lender-fees'
import { can } from '@/lib/permissions'
import { templateLabel } from '@/lib/templates'
import { proceedCredit } from '@/lib/deal-status'
import { emailParagraphs, htmlToPlainText, copyHtmlAndPlain} from '@/lib/rich-text'
import { loMayWriteAmount, splitsTotal } from '@/lib/deal-phase'
import { resolveLenderSplits, seedFromGlobal, combineIntoOneLoan,
         lenderTotal, lenderLvr, typeContradictsProduct, typesOffered } from '@/lib/lo-splits'
import { emailFreshness, needsAttention, notesAfterScenarioChange } from '@/lib/email-freshness'
import { useLiveColumn } from '@/components/useLiveColumn'
import { newOwnership, focusField, blurField, markDirty, keepOwned, settleSaved } from '@/lib/field-ownership'
import { useSaveIndicator } from '@/components/useSaveIndicator'
import { useDraft } from '@/components/useDraft'
import DraftBanner from '@/components/DraftBanner'
import { recommendedOption, isRecommended, recommendedLabel, recommendationIsAmbiguous } from '@/lib/recommended-option'
import { optionsOf } from '@/lib/lender-comparison'
import { WHY_ONE_LENDER, blockedForNoReason, ASK_FOR_IT } from '@/lib/only-one-lender'
import { isTopUp, recommendExistingLender, existingLenderOn, whyTheExistingLender } from '@/lib/top-up'
import type { SaveStatus } from '@/lib/save-indicator'
import { useKeepalive } from '@/components/useKeepalive'
import { loFigures } from '@/lib/deal-figures'
import { dealPurpose } from '@/lib/deal-facts'
import DealStructure from '@/components/DealStructure'
import { recordsRateData } from '@/lib/test-deal'
import { tabIsBehind, keepWhatTheyTyped, type TabBehind } from '@/lib/tab-behind'
import TabBehindNotice from '@/components/TabBehindNotice'
import EmailPreview from '@/components/EmailPreview'
import { estimatedRepayment } from '@/lib/email-figures'

// A finished "client agreed" is not something to hide. It used to disappear the
// instant it was pressed, which made "already done" look exactly like "broken".
function agreedDay(v: any): string {
  if (!v) return ''
  const d = new Date(v)
  return isNaN(d.getTime()) ? '' : ' ' + dayMonth(d)
}

function makeUid() {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)
}

type RefinanceSplit = {
  id: string
  label: string
  amount: string
  // Owner occupied or investment, and - on a deal that both refinances and buys
  // - what this part of the money actually does. Recorded per split because a
  // refinance releasing equity for an investment is both, and deciding it from
  // the scenario's name filed those deals owner occupied.
  purpose?: string
  funds?: string
  // WHICH SECURITY THIS SPLIT IS AGAINST, by the fact find property's id.
  //
  // 12 Oct 2026. This list dropped the property entirely, so a three-security
  // complex refinance arrived here as a flat set of splits and neither the
  // comparison nor the LO email could say which loan sat against which house.
  // It follows the BC, like the label and the amount, because it is part of the
  // structure this list is a copy OF. See lib/securities.ts.
  securityId?: string
  // THE LOAN THAT IS ALREADY THERE, ON A TOP UP. Carried so the lender it is
  // already with starts on the rate it is already on, rather than on a blank
  // somebody has to remember to fill in. See heldRate in lib/lo-splits.ts.
  staying?: boolean
  existingRate?: string
  existingLender?: string
}

type LenderSplit = {
  id: string
  label: string
  amount: string
  lvr: string
  rate: string
  repayment: string
  repaymentType: string
  // Per split, not per lender - see lib/lo-splits.ts. A home loan on P&I beside
  // an investment split on interest only is one deal with two answers, and the
  // rate module had one box for it.
  ioYears?: string
}

type LenderProduct = {
  id: string
  lender_id: string
  lender_name: string
  product_name: string
  rate_type: string
  loan_purpose: string
  application_fee: string | null
  annual_fee: string | null
  monthly_fee: string | null
  valuation_fee: string | null
  legal_fee: string | null
  rate_lock_fee: string | null
  early_repayment_fee: string | null
  discharge_fee: string | null
  offset_account: boolean
  multiple_offsets: boolean
  notes: string | null
  is_draft: boolean
  active: boolean
  // Whether the BANK is archived, carried down onto each of its products when
  // they are loaded. An archived bank takes its products off this screen with
  // it; archiving one by one would be a chore and would miss any added later.
  lender_active: boolean
}

type RateModule = { enabled: boolean; rate: string; repayment: string; loanTerm: string; ioYears?: string; fixedYears?: string }

type LenderOption = {
  // WHICH OPTION THIS IS. Not the bank, not its place in the list - the option.
  // Two Bankwest products used to be indistinguishable to everything downstream,
  // so the client email starred both and the compliance wording quoted whichever
  // came first. See lib/recommended-option.ts.
  id: string
  lenderId: string
  lenderProductId: string
  lenderName: string
  productName: string
  approvalDays: string
  applicationFee: string
  // Ticked when this lender adds the application fee to the loan rather than
  // charging it at settlement. See lib/lo-purchase-block.ts.
  feeInLoan?: boolean
  annualFee: string
  // ALREADY HERE, AND THAT IS THE POINT. 18 Oct 2026: this field has existed
  // since bridging was built - establishment fee, monthly fee, doc processing
  // fee - and a monthly fee on an ordinary loan had nowhere to come FROM,
  // because the product library had no box for it. The field was never the
  // gap; the library was. See monthly_fee on LenderProduct below.
  valuationFee: string
  legalFee: string
  // What this bank calls it, copied at the moment the lender was chosen so a
  // document written last month keeps the wording it was written with.
  legalFeeLabel?: string
  rateLockFee: string
  earlyRepaymentFee: string
  dischargeFee: string
  offsetAccount: string
  libraryNotes: string
  maxEquity: string
  specialNote: string
  variablePI: RateModule
  variableIO: RateModule
  fixedPI: RateModule
  fixedIO: RateModule
  bridgingRate: string
  bridgingTerm: string
  bridgingLoanAmount: string
  estimatedInterest: string
  establishmentFee: string
  monthlyFee: string
  docProcessingFee: string
  lenderSplits: LenderSplit[]
}

type LOData = {
  template: string
  bcTemplate: string
  firstName: string
  lastName: string
  joint: string
  jointFirstName: string
  jointLastName: string
  loanAmount: string
  // DID A PERSON PUT THAT NUMBER THERE.
  //
  // False, or absent on anything saved before 8 Oct 2026, means the loan
  // amount in this record is a copy the form took from the BC - and a copy is
  // not a second opinion. lib/funds-to-complete.ts prefers the BC's own splits
  // over it, so a BC that changes carries across by itself.
  //
  // True means somebody typed a figure here, on purpose, and that it should
  // survive the BC moving underneath it. Set by the four handlers that a
  // person's typing runs through, and never by the effect that copies the BC
  // in - the same line this file already draws between setD and setDRaw.
  loanAmountByHand: boolean
  // SOMEBODY PICKED THE EMAIL TEMPLATE THEMSELVES, so it survives the borrowing
  // capacity moving underneath it. Absent or false means it follows the BC - see
  // lib/lo-template.ts, and the same line this file draws for the loan amount.
  templateByHand?: boolean
  purchasePrice: string
  deposit: string
  stampDuty: string
  // Carried through from the BC so the email can name the state the duty
  // belongs to, rather than printing NSW for everybody.
  dutyState: string
  // WHERE THE CONTRIBUTION COMES FROM, in the BC's own words - "savings", "sale
  // proceeds and savings", whatever that deal says. Carried 7 Oct 2026 so the LO
  // can print the same sentence the client already read on the BC instead of
  // calling every contribution a deposit.
  depositSource: string
  // And whether anything was added on top of the sale proceeds, which is the
  // only thing that decides between "sale proceeds" and "sale proceeds and
  // savings" on a buy and sell.
  additionalSavings: string
  // And the trading name, so the LO cannot go out under a different brand from
  // the borrowing capacity email that preceded it on the same deal.
  brandId: string
  existingLoan: string
  // What the LVR is measured against. On a refinance it is the BC's property
  // value; on a purchase, the purchase price. Carried across for the same reason
  // the duty state and the brand are - so the LO does not have to be told again
  // something the BC already knows.
  propertyValue: string
  brokerPersonalisation: string
  documentsRequired: string[]
  criteriaUsed: string[]
  additionalNotes: string
  importantNotes: string
  lenders: LenderOption[]
  // The chosen option's id. `recommendedLender` is kept in step with it because
  // plenty of wording reads the bank's name on its own - but the id is the
  // answer to "which one", and the name alone never was.
  recommendedOptionId: string
  recommendedLender: string
  recommendationNote: string
  // WHY THERE IS ONLY ONE PRODUCT ON THIS LENDING OPTION.
  //
  // 17 Nov 2026. Fabio: "if we are issuing a lending option that only has one
  // lender, we need to force my credit team to give me an answer, because that
  // answer then goes into the compliance notes." It is asked here, once, and
  // both compliance boxes that used to shout about it read it from here.
  // See lib/only-one-lender.ts.
  oneLenderReason?: string
  // WHAT MADE THIS DEAL HARD, as taps rather than prose.
  //
  // 12 Oct 2026. Everything else about the choice is already on this tab - the
  // options, the recommendation, the note, the client's decision - and the deal
  // itself records what happened. The one thing nothing holds is the OBSTACLE,
  // which is the word somebody searches on two years later. See lib/deal-tags.ts.
  //
  // ABSENT on every deal saved before today, and absent means "nobody said",
  // never "nothing was hard".
  dealTags?: string[]
  internalNotes: string
  emailHtml: string
  // Which scenario emailHtml was written for. Same shape as the BC - the saved
  // email cannot otherwise tell you whether it still matches the deal.
  emailHtmlTemplate: string
  // AND THE FIGURES IT WAS WRITTEN FROM. The Chapman email quoted a rate the
  // deal no longer held and nothing said so - see loFigures().
  emailFigures?: Record<string, string> | null
  /** Which questions the saved email was built without. See BCForm. */
  emailQuestions?: string[] | null
  refinanceSplits: RefinanceSplit[]
  // DID A PERSON BUILD THIS LIST.
  //
  // RETIRED 12 Oct 2026, AND NOTHING READS IT.
  //
  // It meant "somebody typed in this list, so the borrowing capacity must never
  // update it again" - and a single keystroke set it. That froze the Veljovic
  // deal at two splits while the borrowing capacity went on to six.
  //
  // The borrowing capacity owns the structure, always. See mergeWithBc below and
  // docs/the-chain.md. The field is still declared because deals saved before
  // today carry it; it is not written any more and must not be read again.
  refinanceSplitsByHand?: boolean
  brokerSig: string
  // WHAT THE CLIENT DECIDED. The answer to "did they take the recommendation?",
  // and it lives here and nowhere else - the compliance tab holds a copy that is
  // rebuilt from this one every time. See lib/client-agreement.ts for the
  // Charles Mullins pack that went out naming a lender nobody had chosen.
  clientAgreedLender: string
  clientChosenLender: string
  clientChosenLenderOther: string
  clientChosenLenderReason: string
  // Who recorded it and when. A client changing their mind is a fact about a
  // regulated file, so the file says who wrote it down.
  clientDecisionAt?: string
  clientDecisionBy?: string
}

// THE BANK'S NAME, for the one question that is about the bank rather than the
// product. "Did the client agree with Bankwest?" is how somebody would say it;
// "did the client agree with Bankwest — Simple Home Loan?" is not.
// SHOWN, NOT ASKED - THE REST OF THE AUDIT.
//
// 13 Oct 2026. Eight boxes on this tab were editable AND overwritten from the
// borrowing capacity on every load: both names, both joint names, the purchase
// price, the deposit, the stamp duty and the loan amount. Type in one and it
// looked saved; the next time anybody opened the deal it came back as the BC's
// figure. That is worse than read only, because it looks like it worked.
//
// Fabio's rule, 13 Oct 2026: "BC sets the tone structure the LO is JUST where
// we select products". None of these are products.
function FromBc({ value, dealId }: { value: any; dealId: string }) {
  const v = String(value ?? '').trim()
  if (v) return <span className="text-[13px] text-ink">{v}</span>
  return (
    <a href={`/deals/${dealId}?stage=BC`}
      className="text-[11.5px] text-chase bg-chase-bg border border-chase-edge rounded px-2 py-[3px] hover:underline">
      set on the BC &#8599;
    </a>
  )
}

function decisionLenderName(lo: any): string {
  return String(lo?.recommendedLender || '').trim() || recommendedLabel(lo)
}

const defaultRateModule: RateModule = { enabled: false, rate: '', repayment: '', loanTerm: '30', ioYears: '5', fixedYears: '2' }

const defaultLenderOption = (): LenderOption => ({
  id: makeUid(),
  lenderId: '', lenderProductId: '', lenderName: '', productName: '', approvalDays: '',
  applicationFee: '', annualFee: '', valuationFee: '', legalFee: '', legalFeeLabel: '', rateLockFee: '',
  earlyRepaymentFee: '', dischargeFee: '', offsetAccount: '', libraryNotes: '',
  maxEquity: '', specialNote: '',
  variablePI: { ...defaultRateModule },
  variableIO: { ...defaultRateModule },
  fixedPI: { ...defaultRateModule },
  fixedIO: { ...defaultRateModule },
  bridgingRate: '', bridgingTerm: '12', bridgingLoanAmount: '', estimatedInterest: '',
  establishmentFee: '', monthlyFee: '', docProcessingFee: '',
  lenderSplits: []
})

const CRITERIA_OPTIONS = [
  'Competitive interest rate', 'Good turnaround times', 'Ability to have an offset account',
  'Fully assessed pre-approval applications', 'Flexible with last 12 months bonus income',
  'Flexible with bridging finance', 'Flexible loan term policy'
]

const TEMPLATES = [
  { id: 'lo_purchase', label: 'LO Purchase' },
  { id: 'lo_refinance', label: 'LO Refinance' },
  { id: 'lo_bridging', label: 'LO Bridging' },
]

const LO_TEMPLATE_NOTES: Record<string, string[]> = {
  lo_purchase: ['Any rates or fees quoted are subject to change', 'This email does not constitute as a formal approval'],
  lo_refinance: ['Any rates or fees quoted are subject to change', 'This email does not constitute as a formal approval'],
  lo_bridging: ['Any rates or fees quoted are subject to change', 'This email does not constitute as a formal approval'],
}

// Wrapping, not sitting alongside - so the box actually carries its label. See
// the same note on Field in BCForm.tsx.
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-gray-500 block mb-1">{label}</span>
      {children}
    </label>
  )
}

// One copy, in lib/money.ts. This was written out identically here and in the
// other form.
const formatNumber = formatAsTyped

function NumberInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative">
      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">$</span>
      <input className="w-full border border-gray-200 rounded-lg pl-5 pr-3 py-2 text-sm focus:outline-none focus:border-brand" placeholder={placeholder} value={value}
        onChange={e => onChange(formatNumber(e.target.value))} />
    </div>
  )
}

function LibraryField({ label, value, onChange, under }: { label: string; value: string; onChange: (v: string) => void; under?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-1">
        <label className="text-xs font-medium text-gray-500">{label}</label>
        <span className="text-[10px] bg-info-bg text-brand-ink px-1.5 py-0.5 rounded font-medium">library</span>
      </div>
      <div className="relative">
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">$</span>
        <input className="w-full border border-gray-200 rounded-lg pl-5 pr-3 py-2 text-sm focus:outline-none focus:border-brand bg-info-bg" value={value} onChange={e => onChange(formatNumber(e.target.value))} placeholder="—" />
      </div>
      {under}
    </div>
  )
}

// THE FOUR RATE MODULES, NAMED ONCE.
// The chips and the panels below them walk the same list, so a module cannot
// appear in one and not the other.
const MODULES = [
  { key: 'variablePI', label: 'Variable P&I', showIO: false, showFixed: false },
  { key: 'variableIO', label: 'Variable IO', showIO: true,  showFixed: false },
  { key: 'fixedPI',    label: 'Fixed P&I',   showIO: false, showFixed: true  },
  { key: 'fixedIO',    label: 'Fixed IO',    showIO: true,  showFixed: true  },
] as const

export default function LOForm({ deal, onStageChange, userRole, onSaveStatus, onDataChange, onDealFieldChange, whoElseHere, me }: { whoElseHere?: string; me?: { id?: string | null; name?: string | null }; deal: any; onStageChange?: (stage: string) => void; userRole?: string; onSaveStatus?: (s: SaveStatus) => void; onDataChange?: (d: any) => void; onDealFieldChange?: (field: string, value: any) => void }) {
  const supabase = createSupabaseBrowser()
  const saveKey = `lo_${deal.id}`
  const bc = deal.bc_data || {}
  const ff = deal.fact_find_data || {}
  const ffApp2 = (ff.applicants || [])[1] || {}

  const [allProducts, setAllProducts] = useState<LenderProduct[]>([])
  const [generating, setGenerating] = useState(false)
  const [generatingRec, setGeneratingRec] = useState(false)
  const [emailHtml, setEmailHtml] = useState('')
  const [activeTab, setActiveTab] = useState<'form' | 'preview'>('form')
  // UNTICKED FOR THIS EMAIL ONLY, AND NEVER SAVED. Dropping a question says
  // "not in this one", not "the answer is known" - see BCForm.tsx, where the
  // same state lives for the same reason.
  // KEPT, THE SAME AS THE BC'S. See the note in BCForm.tsx - a broker who has
  // just unticked something must not be asked again by a page refresh. Held
  // inside lo_data so it travels the one guarded save path like everything
  // else on this tab.
  const [questionsDropped, setQuestionsDropped] = useState<string[]>(
    Array.isArray((deal.lo_data || {}).questionsDropped) ? (deal.lo_data || {}).questionsDropped : [])
  const keepDropped = (next: string[]) => {
    setQuestionsDropped(next)
    setD((cur: any) => ({ ...cur, questionsDropped: next }))
  }
  // THE SAVE LINE beside the deal name. What it says, and when it is allowed to
  // say it, lives in components/useSaveIndicator.ts - shared, so BC cannot end up
  // telling Kylie a different story from the Fact Find.
  const save = useSaveIndicator(onSaveStatus)
  const [newDoc, setNewDoc] = useState('')
  const [newCriteria, setNewCriteria] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [sendError, setSendError] = useState('')
  const [loCompletedAt, setLoCompletedAt] = useState<string | null>(deal.lo_completed_at || null)
  const [markingLoComplete, setMarkingLoComplete] = useState(false)
  // THE HANDOVER BOX. On the lending options it asks WHY each lender is on the
  // deal, which is the question the borrowing capacity cannot answer. It never
  // blocks the button - see components/Handover.tsx.
  const [handingOver, setHandingOver] = useState(false)
  // SENDING IT BACK TO CREDIT - see components/SendItBack.tsx.
  const [sendingBack, setSendingBack] = useState(false)
  // THE AGREEMENT STANDING IN THE WAY OF THE BUTTON THAT WAS JUST PRESSED.
  //
  // 25 Nov 2026. Both buttons used to disappear once the client agreed. They
  // stay now, and this holds which one is waiting on the question - plus, for
  // Send again, whether the wording made it to the clipboard, because that copy
  // has to happen on the click itself. See lib/send-again.ts.
  const [undoThen, setUndoThen] = useState<null | { what: 'again' | 'back'; copied?: boolean }>(null)
  // Which button opened the box, so onSent knows where to go next.
  const [thenSend, setThenSend] = useState(false)

  // The same handler as the BC, so the two screens cannot drift.
  const [handErr, setHandErr] = useState('')
  async function handOwner(choice: 'me' | 'queue') {
    setHandErr('')
    const out = await handStageOver(supabase, deal.id, 'lo', choice, d.brokerSig || deal.assigned_broker || 'Broker')
    if (!out.ok) { setHandErr(out.error); return }
    window.location.reload()
  }
  const [sendingToCreditTeam, setSendingToCreditTeam] = useState(false)
  const [creditTeamMsg, setCreditTeamMsg] = useState('')
  const [creditTeamErr, setCreditTeamErr] = useState('')
  const [assignmentRefreshKey, setAssignmentRefreshKey] = useState(0)
  const [clientProceeded, setClientProceeded] = useState<boolean>(!!deal.lo_client_proceeded)

  // --- documents received ---------------------------------------------------
  //
  // The deal row carries the two timestamps; Settings carries the wait and who
  // files. Both are read here so the line under the buttons can say a real time
  // rather than "in 30 minutes", which a page left open would keep promising.
  const [docsDeal, setDocsDeal] = useState<any>({
    docs_received_at: deal.docs_received_at || null,
    docs_received_by: deal.docs_received_by || null,
    docs_assessor_due_at: deal.docs_assessor_due_at || null,
    assigned_credit_officer: deal.assigned_credit_officer || null,
  })
  const [docsFiler, setDocsFiler] = useState('')

  // THE PANEL HAS TO KEEP LOOKING.
  //
  // This was seeded once at mount and never looked again, so a page that was
  // already open while somebody else pressed the button kept showing whatever it
  // read on the way in - and in Kylie's case that was a red panel saying nobody
  // would be emailed, about an email that was already with Resend. It follows
  // the deal now, and a clock nudges it past the two minute mark so "being
  // scheduled" resolves itself without anybody reloading.
  useEffect(() => {
    setDocsDeal({
      docs_received_at: deal.docs_received_at || null,
      docs_received_by: deal.docs_received_by || null,
      docs_assessor_due_at: deal.docs_assessor_due_at || null,
      assigned_credit_officer: deal.assigned_credit_officer || null,
    })
  }, [deal.docs_received_at, deal.docs_received_by, deal.docs_assessor_due_at, deal.assigned_credit_officer])

  const [docsTick, setDocsTick] = useState(0)
  useEffect(() => {
    if (!docsDeal.docs_received_at || docsDeal.docs_assessor_due_at) return
    const t = setInterval(() => setDocsTick(n => n + 1), 15_000)
    return () => clearInterval(t)
  }, [docsDeal.docs_received_at, docsDeal.docs_assessor_due_at])
  const [docsBusy, setDocsBusy] = useState(false)
  const [docsErr, setDocsErr] = useState('')
  // docsTick only exists to make this recompute - see the interval above.
  const docs = useMemo(() => docsStateOf(docsDeal), [docsDeal, docsTick])

  useEffect(() => {
    let live = true
    ;(async () => {
      const { data: st } = await supabase.from('settings')
        .select('docs_file_notification_user_id').eq('id', 'singleton').single()
      if (!live || !st) return
      if (st.docs_file_notification_user_id) {
        const { data: p } = await supabase.from('user_profiles').select('full_name')
          .eq('id', st.docs_file_notification_user_id).single()
        if (live && p?.full_name) setDocsFiler(p.full_name)
      }
    })()
    return () => { live = false }
  }, [])

  const docsDay = (iso?: string | null) => {
    if (!iso) return ''
    return ' \u00b7 ' + dayMonth(iso, false)
  }

  async function markDocsReceived() {
    setDocsBusy(true); setDocsErr('')
    try {
      const res = await fetch('/api/docs-received', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: deal.id }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) { setDocsErr(data.error || 'Nothing was marked and no email was sent.'); return }
      setDocsDeal((prev: any) => ({
        ...prev,
        docs_received_at: data.receivedAt || new Date().toISOString(),
        docs_received_by: data.by || null,
        docs_assessor_due_at: data.dueAt || null,
      }))
      // Both emails away but something did not stick: said out loud rather than
      // left to look finished.
      if (data.warning) setDocsErr(data.warning)
    } catch (e: any) {
      setDocsErr(e?.message || 'Nothing was marked and no email was sent.')
    } finally { setDocsBusy(false) }
  }

  async function cancelDocsReceived() {
    setDocsBusy(true); setDocsErr('')
    try {
      const res = await fetch('/api/docs-received', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: deal.id, cancel: true }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) { setDocsErr(data.error || 'Nothing was changed.'); return }
      setDocsDeal((prev: any) => ({ ...prev, docs_received_at: null, docs_received_by: null, docs_assessor_due_at: null }))
    } catch (e: any) {
      setDocsErr(e?.message || 'Nothing was changed.')
    } finally { setDocsBusy(false) }
  }
  const [proceedInfo, setProceedInfo] = useState(() => proceedCredit(deal, 'LO'))
  const [showMoveToCompliancePopup, setShowMoveToCompliancePopup] = useState(false)
  const [sendingMoveToCompliance, setSendingMoveToCompliance] = useState(false)
  const [moveToComplianceMsg, setMoveToComplianceMsg] = useState('')

  // What the BC says the whole loan is. A deal with a land loan and a
  // construction loan, or a refinance with an equity release, has more than one
  // split and the total is the loan - not whichever one happens to be first.
  const bcLoanAmount = (): string => {
    const total = splitsTotal(bc.splits)
    return total ? formatNumber(String(total)) : ''
  }

  // WHAT THAT LOAN COSTS TODAY, FROM THE FACT FIND. It is already there - every
  // property carries its loans, and every loan its lender and rate. Nothing is
  // asked twice and nothing is invented: a loan with no rate recorded leaves
  // the box blank, exactly as it is today.
  const existingLoanOn = (securityId: any): { rate: string; lender: string } => {
    const id = String(securityId ?? '').trim()
    if (!id) return { rate: '', lender: '' }
    const props: any[] = Array.isArray(ff?.properties) ? ff.properties : []
    const loans: any[] = (props.find(p => String(p?.id ?? '').trim() === id)?.loans) || []
    // ONE LOAN OR NONE. Two loans on one security have two rates and no single
    // answer, and a guess here is a figure nobody typed on a client's email.
    const withRate = loans.filter(l => String(l?.interestRate ?? '').trim())
    if (withRate.length !== 1) return { rate: '', lender: '' }
    return {
      rate: String(withRate[0].interestRate).trim(),
      lender: String(withRate[0].lenderName ?? '').trim(),
    }
  }

  const stayingBits = (b: any) => {
    if (!b?.staying) return {}
    const found = existingLoanOn(b?.securityId)
    return { staying: true, existingRate: found.rate, existingLender: found.lender }
  }

  const initRefinanceSplits = (): RefinanceSplit[] => {
    if (bc.splits?.length > 0) {
      return bc.splits.map((s: any, i: number) => ({
        id: makeUid(),
        label: s.label || (i === 0 ? 'Loan to be refinanced' : `Split ${i + 1}`),
        amount: s.amount || '',
        // THE PURPOSE COMES WITH IT. It did not, and this list is preferred
        // over the BC everywhere downstream - so a broker who answered owner
        // occupied or investment on the BC was shown an empty dropdown here and
        // told to "set it on the LO". See lib/split-purpose.ts.
        purpose: normalisePurpose(s.purpose),
        // AND SO DOES THE HOUSE IT IS AGAINST. mergeWithBc carried this and
        // this did not, so the very first lending options built on a complex
        // refinance started with six splits and no property on any of them -
        // the exact flat list the grouping below exists to stop.
        securityId: s.securityId || '',
        ...stayingBits(s),
      }))
    }
    return [{ id: makeUid(), label: 'Loan to be refinanced', amount: bc.existingLoanBal || '' }]
  }

  // THE BC's STRUCTURE, THE LENDING OPTIONS' OWN ANSWERS, AND THE SAME IDS.
  //
  // 9 Oct 2026. The id is what compliance_data.splitDetail files the term, the
  // product type and the IO years under, so a new one throws all three away.
  // Kept by id where the split still carries one, by position otherwise -
  // which is exactly how splitsOf() matches these same two lists.
  //
  // purpose and funds are the lending options' own answers and are never
  // overwritten by the BC, which does not hold them. Label and amount follow
  // the BC, because that is the structure this list is a copy OF.
  function mergeWithBc(existing: RefinanceSplit[]): RefinanceSplit[] {
    const bcSplits: any[] = bc.splits || []
    if (bcSplits.length === 0) return existing
    // ANYTHING THIS TAB ADDED THAT THE BC HAS NO COUNTERPART FOR IS KEPT.
    //
    // The map below walks the BC's list, so a split added here - an equity
    // release typed straight onto the lending options, say - would simply fall
    // off the end of it. It is appended instead, and it keeps everything it had.
    // docs/the-chain.md, rule 1: the structure follows the borrowing capacity,
    // but following is not the same as deleting.
    const extra: RefinanceSplit[] = existing.slice(bcSplits.length)
    const merged: RefinanceSplit[] = bcSplits.map((b: any, i: number) => {
      const was = existing[i] || ({} as RefinanceSplit)
      return {
        id: was.id || makeUid(),
        label: b.label || was.label || (i === 0 ? 'Loan to be refinanced' : `Split ${i + 1}`),
        amount: b.amount || '',
        purpose: was.purpose || normalisePurpose(b.purpose),
        funds: was.funds,
        // Follows the BC. Which house a loan is secured by is not a lending
        // options decision - it is the structure, and the BC owns it.
        securityId: b.securityId || was.securityId,
        // AND SO DOES THIS. The BC decides whether a loan is staying; the rate
        // it is on today is a fact on the fact find. Re-read every merge so a
        // rate corrected on the fact find reaches the lending options.
        ...stayingBits(b),
      }
    })
    return [...merged, ...extra]
  }

  // A STORED RECORD NEVER USED TO GAIN A BOX.
  //
  // Opening a deal that already had lo_data handed the stored record back word
  // for word, so any box added to this tab AFTER that deal was created was not
  // blank on it - it was absent, permanently. On 9 Sep 2026 ten of the thirteen
  // deals with lending options had no propertyValue: it was added after they
  // were made, and nothing has ever put it there.
  //
  // propertyValue is what the LVR is measured against. With nothing to divide
  // by the calculation returns zero and the builder drops the line rather than
  // printing "LVR 0%" - so on ten deals out of thirteen the client was sent a
  // lender comparison with no LVR on it and nothing said a word.
  //
  // Only ABSENT keys are filled. A box somebody has deliberately cleared holds
  // an empty string, and that is an answer - it is not the same as never having
  // been asked the question.
  function fillMissing(stored: any, fresh: LOData): LOData {
    const out: any = { ...stored }
    for (const [key, value] of Object.entries(fresh)) {
      if (!(key in out)) out[key] = value
    }
    return out as LOData
  }

  const initData = (): LOData => {
    // Database first, same as FactFindForm. Reading localStorage first meant two people
    // opening the same deal saw different data, and an empty cache built blank defaults
    // over the top of a real record.
    if (deal?.lo_data && Object.keys(deal.lo_data).length > 0) {
      const fromDb: any = deal.lo_data
      if (!fromDb.refinanceSplits) {
        fromDb.refinanceSplits = initRefinanceSplits()
        // Built here and not by a person, so the BC may keep it current.
        fromDb.refinanceSplitsByHand = false
      }
      const first = fillMissing(fromDb, blankData())
      // The same settling loShape does, because the first record on screen
      // comes through here and not through loShape.
      first.template = settleLoTemplate(first, bc.template)
      return first
    }
    return blankData()
  }

  function blankData(): LOData {
    // One rule, in lib/lo-template.ts. It was written out by hand here and in
    // two other places in this file, and a complex refinance was missing from
    // one of the copies.
    const initialTemplate = loTemplateFor(bc.template)
    return {
      template: initialTemplate,
      bcTemplate: bc.template || '',
      firstName: bc.firstName || '',
      lastName: bc.lastName || '',
      joint: bc.joint || 'No',
      jointFirstName: ffApp2.firstName || '',
      jointLastName: ffApp2.lastName || '',
      // EVERY split, not the first. See the note on splitsTotal.
      // The form copying the BC in is NOT somebody typing, so it does not set
      // loanAmountByHand - see the note on that field.
      loanAmount: bcLoanAmount(),
      loanAmountByHand: false,
      purchasePrice: bc.purchasePrice || '',
      deposit: bc.deposit || '',
      stampDuty: bc.stampDuty || '',
      dutyState: dutyStateOf(bc),
      depositSource: bc.depositSource || '',
      additionalSavings: bc.additionalSavings || '',
      brandId: bc.brand || '',
      existingLoan: bc.existingLoanBal || '',
      propertyValue: bc.propertyValue || bc.purchasePrice || '',
      brokerPersonalisation: '',
      documentsRequired: [],
      criteriaUsed: loTemplateFor(bc.template) === 'lo_refinance' ? ['Competitive interest rate', 'Good turnaround times', 'Ability to have an offset account'] :
        bc.template === 'bridging' ? ['Competitive interest rate', 'Good turnaround times', 'Flexible with bridging finance'] :
        ['Competitive interest rate', 'Good turnaround times', 'Ability to have an offset account', 'Fully assessed pre-approval applications'],
      additionalNotes: '',
      importantNotes: (LO_TEMPLATE_NOTES[initialTemplate] || []).join('\n'),
      lenders: [defaultLenderOption()],
      recommendedOptionId: '',
      recommendedLender: '',
      recommendationNote: '',
      oneLenderReason: '',
      dealTags: [],
      internalNotes: '',
      emailHtml: '',
      emailHtmlTemplate: '',
      emailFigures: null,
      emailQuestions: null,
      refinanceSplits: initRefinanceSplits(),
      refinanceSplitsByHand: false,
      brokerSig: deal.assigned_broker || 'Fabio',
      clientAgreedLender: '',
      clientChosenLender: '',
      clientChosenLenderOther: '',
      clientChosenLenderReason: '',
      clientDecisionAt: '',
      clientDecisionBy: ''
    }
  }

  // WHO CHANGED THIS - THE PERSON, OR THE FORM LOADING ITSELF?
  //
  // The answer decides whether a save happens at all, and it used to be worked
  // out from input events on the outer container. It never fired: on 14 Sep 2026
  // the robot showed every single save turned away with "nobody has touched
  // this", while the record had plainly changed. So the LO tab quietly saved
  // NOTHING a person typed unless something else happened to mark it - which is
  // Aaron Hooper, the lending recommendations that vanished on a tab change.
  //
  // Now it is decided where it is actually known: every change made through setD
  // is a person. The three places the FORM changes itself - the record loading
  // in, somebody else's fields being folded in, the BC's figures being copied
  // across - go through setDRaw and are not counted, because arrival must never
  // write (a visit used to overwrite the real lodged amount with this form's
  // estimate).
  const [d, setDRaw] = useState<LOData>(initData)
  const setD: typeof setDRaw = (value) => { touchedRef.current = true; setDRaw(value) }
  // WHAT THIS SCREEN HELD WHEN IT OPENED, and what it holds now. The late read
  // below uses the two to tell "nobody has touched this" from "somebody is
  // already working in it".
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const atOpen = useRef<string | null>(null)
  if (atOpen.current === null) atOpen.current = JSON.stringify(d)
  const liveD = useRef<LOData>(d)
  liveD.current = d
  // WHEN THIS SCREEN IS BEHIND THE RECORD, IT SAYS SO. Set only by the late
  // read below, and only when it keeps what is on screen while the record holds
  // materially more. See lib/tab-behind.ts.
  const [behind, setBehind] = useState<
    { what: TabBehind; savedBy: string | null } | null>(null)
  // What the database last agreed with. Anything equal to this is not an edit,
  // so opening the form, or a re-render, never writes.
  const savedRef = useRef<string | null>(null)
  // HAS A PERSON TOUCHED THIS FORM YET?
  //
  // THE BUG THIS REPLACES, 10 Sep 2026. The autosave waits 700ms after the last
  // keystroke, and there was a rule saying "the first time this fires is the form
  // arriving on screen, never a person" - there to stop a freshly opened form
  // writing itself back over a real record.
  //
  // But it meant the first time the TIMER fired, and every keystroke restarts the
  // timer. So anyone who started typing within 700ms of the page settling never
  // had that first timer fire on the empty form. It fired later carrying THEIR
  // TYPING, and threw it away as "the form arriving". No error, no warning, and
  // the words still sitting on screen looking saved.
  //
  // The robot caught it: "NONE. The page never tried to save."
  //
  // The intent was right and the test for it was wrong. This is the same rule
  // asked properly: not "is this the first timer" but "has a human touched this
  // form". Set from a real input event, so the settings fetch correcting the
  // brand, or a colleague's fields being folded in, still count as arrival and
  // still do not write - while the first thing a person types always saves.
  const touchedRef = useRef(false)
  const markTouched = () => { touchedRef.current = true }

  const canSendToClient = can(userRole, 'sendClientEmails')

  useEffect(() => {
    async function syncRateObservations() {
      // A TEST DEAL TEACHES THE PORTAL NOTHING ABOUT LENDER PRICING.
      //
      // This table is where the portal learns what lenders are actually
      // charging, and it is read on the cheat sheet as if every row were a real
      // quote. One of the five test deals in the book on 18 September had
      // already put a rate in here. See lib/test-deal.ts.
      if (!recordsRateData(deal)) return

      // Same fix as the compliance form: read the deal, not the scenario's name.
      const purpose = dealPurpose(deal).binary === 'Investment' ? 'Investment' : 'Owner Occupied'
      const loanAmountNum = Number((d.loanAmount || '').toString().replace(/,/g, '')) || 0
      // AGAINST EVERY HOUSE, BECAUSE THIS ONE IS REMEMBERED.
      //
      // 16 Oct 2026, found by scripts/audit.sh on its first run. This divided
      // the whole loan by the purchase price and wrote the answer into
      // lender_rate_observations - the table the rate cheat sheet reads as if
      // every row were a real quote. On a deal refinancing two houses and
      // buying a third that is 1,855,000 / 700,000 = 265%, filed as the LVR at
      // which that lender quoted that rate.
      //
      // Worse than a wrong figure on a screen: a wrong figure on a screen is
      // seen and corrected, and this one is kept and consulted. Same source as
      // every other LVR now - see lib/securities.ts.
      const secured = totalsOf(securitiesWithPurchase(bc, ff, deal?.purchase_address)).value
      const against = secured > 0
        ? secured
        : Number((d.purchasePrice || '').toString().replace(/,/g, '')) || 0
      const lvr = against > 0 && loanAmountNum > 0
        ? Math.round((loanAmountNum / against) * 1000) / 10 : null

      for (const lender of d.lenders) {
        if (!lender.lenderName) continue

        const piRate = lender.variablePI?.enabled ? lender.variablePI.rate : (lender.fixedPI?.enabled ? lender.fixedPI.rate : null)
        const ioRate = lender.variableIO?.enabled ? lender.variableIO.rate : (lender.fixedIO?.enabled ? lender.fixedIO.rate : null)

        if (piRate) {
          // fire-and-forget: an observation log, written as a by-product of saving
          // the LO so the rate library fills itself up over time. The Lending
          // Options document itself is saved separately and IS checked. Losing a
          // row here costs one data point in a reference table; it changes nothing
          // the client sees and nothing the deal depends on. Reporting it would
          // make a perfectly saved LO look broken.
          await supabase.from('lender_rate_observations').upsert({
            deal_id: deal.id,
            lender_name: lender.lenderName,
            repayment_type: 'PI',
            purpose,
            rate: Number(piRate) || null,
            lvr,
            loan_amount: loanAmountNum || null,
            broker_name: d.brokerSig || deal.assigned_broker,
            updated_at: new Date().toISOString()
          }, { onConflict: 'deal_id,lender_name,repayment_type' })
        }
        if (ioRate) {
          // fire-and-forget: as above - the rate library, not the deal.
          await supabase.from('lender_rate_observations').upsert({
            deal_id: deal.id,
            lender_name: lender.lenderName,
            repayment_type: 'IO',
            purpose,
            rate: Number(ioRate) || null,
            lvr,
            loan_amount: loanAmountNum || null,
            broker_name: d.brokerSig || deal.assigned_broker,
            updated_at: new Date().toISOString()
          }, { onConflict: 'deal_id,lender_name,repayment_type' })
        }
      }
    }
    syncRateObservations()
  }, [d.lenders, d.loanAmount, d.purchasePrice, d.bcTemplate])
  const [lenderIdByName, setLenderIdByName] = useState<Record<string, string>>({})
  // THE BROKER LIST, AND THE BRANDS THAT GO WITH IT.
  //
  // 22 Oct 2026. Fabio, on a Navigate deal: "the LO brandign does not come
  // across unless you generatee BC email".
  //
  // Two faults in one box. The dropdown printed the words "- Simplify Finance"
  // after every name, typed into the page, so Justin Cornock read as Simplify
  // whatever brand he was actually on. And there was no brand box at all: the
  // LO took brandId off the BC, so a deal whose BC nobody had worked arrived
  // here with an empty brand - and an empty brand resolves to the DEFAULT in
  // lib/brand.ts. Simplify's logo, Simplify's trading name and SIMPLIFY'S
  // CREDIT LICENCE on a Navigate client's email.
  //
  // THE SAME SOURCE AS THE BC, which is settings.brokers - it is the only
  // record that carries brandIds. The brokers table has names and nothing
  // else, so it stays as the fallback rather than the answer: a list that
  // works but cannot say which brands a broker holds.
  const [brokersList, setBrokersList] = useState<any[]>([])
  const [brandsList, setBrandsList] = useState<{ id: string; name: string }[]>([{ id: 'simplify', name: 'Simplify Finance' }])

  // BRANDS LIVE IN public.brokers, NOT IN THE FROZEN SETTINGS LIST.
  //
  // 27 Oct 2026. settings.brokers was frozen weeks ago and scripts/
  // check-broker-keys.sh fails a ship for reading it - but it looks for
  // select('brokers') and this said select('brokers, brands'), so it walked
  // past. The register is asked first now; settings is only a fallback so a
  // brand can never go missing during the changeover.
  useEffect(() => {
    supabase.from('brokers').select('broker_key, name, brand_ids, active')
      .then(({ data: rows }: any) => {
        if (rows?.length) setBrokersList(rows)
      })
    // Only the brands come out of settings now. The broker list, and which
    // brands each of them holds, is public.brokers and nowhere else - the old
    // settings list is out of date, and was already wrong about Kylie.
    supabase.from('settings').select('brands').eq('id', 'singleton').single()
      .then(({ data, error }: any) => {
        if (error) console.error('brands fetch error:', error)
        if (data?.brands?.length) setBrandsList(data.brands)
      })
  }, [])

  // Justin holds more than one brand, which is the whole reason this is a
  // dropdown and not a label. Identical rule to the BC, and now literally the
  // same code - see lib/the-brand-follows-the-broker.ts.
  const availableBrands = brandsOffered(brokersList, d.brokerSig, brandsList as any)
  const brandWarning = brandUncertainty(brokersList, d.brokerSig)

  // NEVER BLANK, because a blank falls through to the default brand. But never
  // overwriting a chosen brand either, which is what Catherine was seeing.
  useEffect(() => {
    const settle = brandToSettleOn(brokersList, d.brokerSig, brandsList as any, d.brandId)
    if (settle !== null) setD(x => ({ ...x, brandId: settle }))
  }, [d.brokerSig, brandsList, brokersList])

  useEffect(() => {
    const newTemplate = loTemplateFor(bc.template)
    // setDRaw: the BC's figures being copied across is the form arranging itself,
    // not somebody typing.
    setDRaw(prev => ({
      ...prev,
      // Somebody's own pick is not overwritten by the BC moving.
      template: prev.templateByHand === true ? prev.template : newTemplate,
      bcTemplate: bc.template || '',
      firstName: bc.firstName || '',
      lastName: bc.lastName || '',
      joint: bc.joint || 'No',
      jointFirstName: ffApp2.firstName || '',
      jointLastName: ffApp2.lastName || '',
      // EVERY split, not the first. See the note on splitsTotal.
      // The form copying the BC in is NOT somebody typing, so it does not set
      // loanAmountByHand - see the note on that field.
      loanAmount: bcLoanAmount(),
      loanAmountByHand: false,
      purchasePrice: bc.purchasePrice || '',
      deposit: bc.deposit || '',
      stampDuty: bc.stampDuty || '',
      dutyState: dutyStateOf(bc),
      depositSource: bc.depositSource || '',
      additionalSavings: bc.additionalSavings || '',
      brandId: bc.brand || '',
      existingLoan: bc.existingLoanBal || '',
      propertyValue: bc.propertyValue || bc.purchasePrice || '',
      // THE BORROWING CAPACITY OWNS THE STRUCTURE. ALWAYS.
      //
      // 12 Oct 2026. This used to end `: prev.refinanceSplits` - meaning a list
      // somebody had touched was frozen and the borrowing capacity could never
      // update it again. Not once. Not ever.
      //
      // And what counted as "touched" was a single keystroke in any field of any
      // split. On the Veljovic deal that froze the list at two splits while the
      // borrowing capacity went on to have six, so three properties sat on the
      // lending options reading "no loan against this property yet" and the
      // client email and the compliance pack both described a deal that was not
      // the one being written.
      //
      // Fabio: "WHY would all the work done in BC in terms of structure and
      // splits carry accross to LO?? theres no logical explantion for it" - and
      // he was right, there is none. The borrowing capacity decides how many
      // splits there are, what they are called, what they are worth and which
      // house each one secures. This tab decides the pricing. See
      // docs/the-chain.md.
      //
      // THE LOCK WAS A SECOND FIX FOR A PROBLEM ALREADY SOLVED. It went in on
      // 9 Oct because this line used to run initRefinanceSplits() on every
      // change, minting new ids and dropping `funds`. mergeWithBc fixed that
      // properly by keeping the id and the lending options' own answers. The
      // lock should have come out the same day and did not.
      //
      // refinanceSplitsByHand is left on the record - it is written on deals
      // already saved - but nothing reads it any more. docs/the-chain.md, rule 4:
      // nothing that decides what a client sees hangs off a flag that can flip
      // without anyone seeing it.
      refinanceSplits: (prev.refinanceSplits || []).length === 0
        ? initRefinanceSplits()
        : mergeWithBc(prev.refinanceSplits),
    }))
  }, [deal.bc_data])

  function selectTemplate(id: string) {
    // This used to overwrite the notes flat, which deleted whatever the broker
    // had typed. The BC never overwrote them at all, which left the old
    // scenario's wording in place. Neither was right and they disagreed with
    // each other; both now swap only untouched default wording.
    setD({
      ...d,
      template: id,
      // Chosen, so it is kept - see lib/lo-template.ts.
      templateByHand: true,
      importantNotes: notesAfterScenarioChange(d.importantNotes, LO_TEMPLATE_NOTES[d.template] || [], LO_TEMPLATE_NOTES[id] || []),
    })
  }

  // AND THE LIST ITSELF COMES BACK WHEN THE TAB DOES.
  //
  // Read once on mount, so a product ADDED while this page was open could not
  // be chosen at all - it was not in the dropdown. Coming back to this tab is
  // exactly the moment somebody has finished editing the library in the other
  // one. 30 Oct 2026.
  const [libraryRead, setLibraryRead] = useState(0)
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') setLibraryRead(n => n + 1) }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('focus', again)
    }
  }, [])

  useEffect(() => {
    Promise.all([
      supabase.from('lender_products').select('*'),
      supabase.from('lenders').select('id, name, active')
    ]).then(([{ data: products }, { data: lenders }]) => {
      if (products && lenders) {
        const lenderMap: Record<string, string> = {}
        const lenderLive: Record<string, boolean> = {}
        lenders.forEach((l: any) => { lenderMap[l.id] = l.name; lenderLive[l.id] = l.active !== false })
        // EVERY product is still loaded, archived ones included, because a deal
        // that already chose one has to be able to show its name. What changes
        // is which of them a dropdown offers - see getProductsForLender.
        setAllProducts(products.map((p: any) => ({
          ...p,
          lender_name: lenderMap[p.lender_id] || '',
          lender_active: lenderLive[p.lender_id] !== false,
        })))
        // Name to id, so the recommended lender can be recorded on the deal.
        const byName: Record<string, string> = {}
        lenders.forEach((l: any) => { byName[String(l.name || '').trim().toLowerCase()] = l.id })
        setLenderIdByName(byName)
      }
    })
    // WHAT THE RECORD ACTUALLY HOLDS - BUT NEVER OVER SOMEBODY'S WORK.
    //
    // ONLY A PERSON'S TYPING STOPS IT, NOT THE FORM MOVING BY ITSELF.
    //
    // The first version of this compared the record on screen against the record
    // at open, which is wrong here: this form rearranges ITSELF as it opens - the
    // BC's figures are copied across, defaults are applied - so by the time the
    // read came back it always looked like somebody had typed, and the fresh
    // record was refused every single time. The screen then kept the stale copy
    // the page was rendered with, and the notes box fell back to the template
    // defaults.
    //
    // 14 Sep 2026, and that is the second half of Aaron Hooper: by then the work
    // WAS being saved, and coming back to the tab still showed an older version.
    // touchedRef is the honest signal - see the note on setD above.
    //
    // 14 Sep 2026. The same fault the robot found on Compliance and that the
    // internal notes box had: this is a network round trip, the tab is usable the
    // moment it appears, and putOnScreen replaced everything regardless of what
    // had been typed while it was in flight. On THIS tab that is rates,
    // repayments and loan amounts - the exact boxes Fabio reported coming back
    // blank on 4 Sep.
    //
    // The guard is still told what the record holds either way; only the screen
    // is left alone.
    supabase.from('deals').select('lo_data, last_saved_name').eq('id', deal.id).single().then(({ data }) => {
      if (data?.lo_data && Object.keys(data.lo_data).length > 0) {
        if (touchedRef.current) {
          const stored = loShape(data.lo_data)
          adopt(guardRef.current, stored)
          // THE SCREEN IS BEHIND. PUT IT BACK, KEEPING WHAT THEY TYPED.
          //
          // Leaving the screen alone is right when it is a box or two behind -
          // and tabIsBehind says nothing in that case. When the record holds a
          // great deal this screen never had, leaving it off is the fault, not
          // the safety. keepWhatTheyTyped fills only the boxes nobody here has
          // touched, and putOnScreen additionally keeps whatever is focused or
          // unsaved, so there are two separate reasons nothing typed can move.
          const what = tabIsBehind(liveD.current, stored)
          if (what) {
            try {
              putOnScreen(keepWhatTheyTyped(JSON.parse(atOpen.current as string), stored, liveD.current))
              setBehind({ what, savedBy: (data as any)?.last_saved_name || null })
            } catch { /* a base that will not parse is no base. Leave the screen. */ }
          }
          return
        }
        putOnScreen(data.lo_data)
      }
    })
  }, [libraryRead])

  // WHOSE COPY IS ON SCREEN.
  //
  // This form autosaves the WHOLE lo_data blob. With two people on one deal that
  // is last-write-wins on a shared document: Katie fills in the rates, her
  // browser writes the blob; the next keystroke in anybody else's browser writes
  // THEIR blob, loaded before those rates existed, and the rates are gone with no
  // error and nothing on screen. Fabio, 4 Sep 2026: "Katie put all the rates and
  // repayments in but when it came to me some of the boxes were blank."
  //
  // So before every write it checks the record is still the one it loaded. If
  // somebody else has saved in the meantime it does NOT write - it says so and
  // offers to reload. Refusing to save is the safe failure here; overwriting
  // somebody's afternoon silently is not.
  const guardRef = useRef(emptyGuard())
  // WHICH BOX IS IN USE RIGHT NOW. See lib/field-ownership.ts.
  const ownRef = useRef(newOwnership())
  // SOMEBODY ELSE JUST SAVED. Their fields land on this screen without
  // disturbing a single thing this person has typed - see
  // components/useLiveColumn.ts for the rule, and lib/live-deal.ts for why.
  useLiveColumn({ dealId: deal.id, column: 'lo_data', meId: me?.id, guard: guardRef.current,
                  current: () => d, apply: v => putOnScreen(v), shape: loShape })

  // ONE LAST WRITE AS THE PAGE GOES. See components/useKeepalive.ts.
  useKeepalive({ dealId: deal.id, column: 'lo_data', own: ownRef.current, current: () => liveD.current })

  // NO NOTES ABOUT OTHER PEOPLE.
  //
  // There were three: "their fields came in", "you were behind", "you saved
  // over theirs". Every one existed because the two screens did not agree and
  // somebody had to be told after the fact. With live editing they agree as it
  // happens, so there is nothing left to report - you watch the number change
  // instead of being told that it did.
  // Fabio, 8 Sep 2026: "I don't want any warnings. I just want it to work."
  //
  // Real errors are untouched: a refused wipe, or a save that did not land,
  // still show beside the deal name - those are things that went wrong, not
  // things somebody else did.

  // Put a stored lo_data on screen: the two defaults this form applies on load,
  // then the state, then the two refs that remember what it came from.
  //
  // savedRef and the guard hold DIFFERENT things on purpose. savedRef holds the
  // value AFTER the defaults, so applying them does not look like typing. The
  // guard holds EXACTLY what the database had, before them - otherwise it would
  // never match the stored record and every save would look like somebody
  // else's.
  //
  // Used both on first load and when somebody else has saved while nothing has
  // been typed here, which is the case that used to put the banner up in front
  // of people who were only looking.
  // THE LO'S OWN DOOR, in one place so the guard and the live column can use the
  // same one. Everything putOnScreen does to a record before it reaches the
  // screen - and therefore everything that must happen to a stored record before
  // it is compared with the screen. See the note on snapshot() in
  // lib/save-conflict.ts.
  function loShape(stored: any): any {
    // THE BC's FIGURES ARE NOT THE LENDING OPTIONS' TO KEEP.
    //
    // 13 Oct 2026, India Roberts. fillMissing fills only keys that are ABSENT,
    // and a stale copy is not absent - so a purchase price saved here weeks ago
    // beat the borrowing capacity for ever, and the client email was built from
    // it. The strip above it read the BC and showed a different number on the
    // same screen. See lib/the-lo-copies-nothing-it-does-not-own.ts.
    const fresh = blankData()
    const loaded = bcFieldsWin(fillMissing(stored, fresh), fresh)
    // THE STALE TEMPLATE CANNOT WIN. Every stored record passes through here on
    // its way to the screen, so this is where it is settled. Before the notes
    // below, which are read off the template. See lib/lo-template.ts.
    loaded.template = settleLoTemplate(loaded, bc.template)
    if (!loaded.importantNotes) loaded.importantNotes = (LO_TEMPLATE_NOTES[loaded.template] || []).join('\n')
    // AND THE SPLIT LIST FOLLOWS THE BC HERE TOO, NOT ONLY IN THE EFFECT.
    //
    // 12 Oct 2026, the second half of the Veljovic fault. The effect on
    // [deal.bc_data] does merge - and it did, once, on mount. Then the record
    // arrived from the database and came through this function, which only
    // built a list when the field was MISSING and otherwise put the stored one
    // straight back. So the merge was undone seconds after it happened, by
    // every load, every realtime update and every save that adopts.
    //
    // The effect is still there and still right. This is the path it cannot
    // cover: a record arriving, which is the common case and the one the user
    // actually sees.
    loaded.refinanceSplits = (loaded.refinanceSplits || []).length === 0
      ? initRefinanceSplits()
      : mergeWithBc(loaded.refinanceSplits)
    loaded.refinanceSplitsByHand = false
    // OPTIONS SAVED BEFORE 16 SEP 2026 HAVE NO ID. Backfilled from the position
    // they are already in, NOT from makeUid(): two people opening the same old
    // deal have to arrive at the same ids, or a merge would see two different
    // lists and keep both copies of every option. A new option minted from here
    // on gets a real uid, which can never collide with "legacy-2".
    if (Array.isArray(loaded.lenders)) {
      loaded.lenders = loaded.lenders.map((l: any, i: number) =>
        l && !l.id ? { ...l, id: `legacy-${i}` } : l)
    }
    // And carry an old choice onto the option it can only have meant. Where two
    // options share the bank it stays empty on purpose - nobody recorded which,
    // and the banner above the list asks. See lib/recommended-option.ts.
    if (!loaded.recommendedOptionId) {
      const rec = recommendedOption(loaded)
      if (rec?.id) loaded.recommendedOptionId = rec.id
    }

    // ON A TOP UP, THE RECOMMENDATION STARTS ON THE LENDER THE LOAN IS WITH.
    //
    // 20 Oct 2026. Fabio: "we still need to compare lenders but recommended
    // product is always existing lender." The panel is still priced - the
    // comparison is the conversation - but the default is the bank the money
    // is already with, because moving it is not what a top up is.
    //
    // ONLY WHERE NOBODY HAS CHOSEN. recommendExistingLender returns '' the
    // moment a recommendation exists, so a broker who has starred somebody is
    // never overruled by a reload.
    //
    // AND ONLY ONTO AN OPTION THAT IS ACTUALLY ON THE LIST. Setting the name
    // with no option behind it is the ambiguity lib/recommended-option.ts was
    // written to end - a recommendation pointing at nothing.
    const already = recommendExistingLender(loaded, bc, ff)
    if (already) {
      const hit = (loaded.lenders || []).filter(
        (l: any) => String(l?.lenderName || '').trim().toLowerCase() === already.toLowerCase())
      if (hit.length === 1) {
        loaded.recommendedOptionId = hit[0].id
        loaded.recommendedLender = hit[0].lenderName
      }
    }
    return loaded
  }

  // A COPY OF UNSAVED WORK THAT SURVIVES THE TAB DYING. Kept only while the
  // database does not have it, offered rather than applied, and never written to
  // the database by anything here. See lib/draft-store.ts.
  //
  // DECLARED HERE, NOT UP WITH THE OTHER HOOKS. It calls loShape(), and loShape
  // reaches things that are not initialised until further down this component -
  // so calling it at the top threw "Cannot access before initialization" and took
  // the whole LO tab out. 16 Sep 2026: it reached production, because the browser
  // gate reports and does not block.
  const draft = useDraft({ meId: me?.id, dealId: deal.id, column: 'lo_data',
                           stored: loShape(deal.lo_data) })

  function putOnScreen(stored: any) {
    // Same fill as on first load - a record arriving from the database later
    // must not be missing boxes that a record arriving at open would have. See
    // fillMissing().
    const loaded = loShape(stored)
    savedRef.current = JSON.stringify(loaded)
    // The shaped record, not the raw one - the guard has to hold what the screen
    // holds or it cannot tell "nobody typed" from "everything changed".
    //
    // AND IT HOLDS THE RECORD AS IT REALLY IS, not the version below with
    // somebody's half typed sentence put back. If the guard believed the
    // database already held her sentence, her next save would decide there was
    // nothing to write and the sentence would never reach it.
    adopt(guardRef.current, loaded)
    // A box that is focused or has unsaved changes keeps what is in it. The
    // rest of the record arrives as normal. See lib/field-ownership.ts.
    const onScreen = loShape(keepOwned(loaded, liveD.current, ownRef.current))
    // The other way this tab's record changes: one arriving from the database.
    // The deal page has to know about that too, or Compliance composes from
    // something nobody is looking at.
    onDataChange?.(onScreen)
    // setDRaw: this is the record arriving, not somebody typing.
    setDRaw(onScreen)
    if (onScreen.emailHtml) setEmailHtml(onScreen.emailHtml)
  }

  // WRITE IT NOW, NOT IN 700 MILLISECONDS - AND NEVER THROW IT AWAY.
  //
  // 14 Sep 2026, Aaron Hooper. Somebody finished the lending recommendations,
  // clicked the BC tab to copy the important notes, came back, and the whole lot
  // was gone.
  //
  // This effect used to end with `return () => clearTimeout(t)`. Changing tab
  // takes this form off the screen, which runs that cleanup, which CANCELS the
  // save that had not fired yet. The work was not overwritten and not lost in a
  // collision - it was deliberately thrown away, by us, every time somebody
  // changed tab within 700ms of typing. Coming back then loaded the last version
  // that did save, which is why it reads as "everything has gone".
  //
  // The same line was on the BC and Compliance tabs. The Fact Find never had it,
  // which is why its version of this was subtler and took a robot to find.
  //
  // Now: leaving the tab, hiding the window, or leaving a box writes immediately.
  const writeNow = useCallback(async () => {
    const now = JSON.stringify(liveD.current)
    // The very first run is the form arriving on screen, never a person.
    // Nobody has touched this form, so whatever changed did not come from a
    // person - the record loading in, a default being applied, somebody else's
    // fields folded in. That is arrival, not an edit, and arrival never writes.
    if (!touchedRef.current) { savedRef.current = now; save.settled(); return }
    if (now === savedRef.current) { save.settled(); return }

    // The loan amount goes onto the DEAL, not just into lo_data.
    //
    // `deals.loan_amount` is read by the pipeline, the settlements board, the
    // cheat sheet, the commission panel and the deal board — and until now
    // nothing ever wrote it. The figure was typed here, saved into lo_data, and
    // every screen that wanted it looked at the empty column instead. Same for
    // the lender: the LO knows which one is recommended and the deal did not.
    const loanNum = Number(String(liveD.current.loanAmount || '').replace(/[^0-9.]/g, '')) || null
    // The chosen option already carries the bank's id. The name lookup stays as
    // the fallback for options typed in rather than picked from the library.
    const recOption = recommendedOption(liveD.current)
    const recId = String(recOption?.lenderId || '').trim()
      || lenderIdByName[String(liveD.current.recommendedLender || '').trim().toLowerCase()]
      || null
    const extraColumns: any = {}
    // Only while the deal is still being written. Once it is lodged, what was
    // lodged and what settled are the record; this figure is an estimate that
    // has been overtaken. See loMayWriteAmount.
    if (loanNum && loMayWriteAmount(deal)) extraColumns.loan_amount = loanNum
    if (recId) extraColumns.lender_id = recId

    ;(async () => {
      // The payload as it is at THIS moment. settleSaved below compares it
      // against the screen as it will be when the save returns - if she has
      // carried on typing, that box stays hers and stays protected.
      const payload = liveD.current

      // AND THE DEAL PAGE IS TOLD, WHICH THIS TAB NEVER DID.
      //
      // 16 Sep 2026. The deal page holds the whole deal in one object and hands
      // it to whichever tab is open. Compliance does not read the database when
      // somebody presses "Write from the deal" - it composes the regulated
      // wording from that object. The only thing that refreshes it during a
      // session is each tab calling this as it saves.
      //
      // The Fact Find and the BC always have. This tab never did, so editing
      // the lending options and going straight to Compliance composed from the
      // record as it was when the deal was OPENED. That is the Mark Guiness
      // fault - "no deal has been selected in LO" with the products sitting
      // right there on screen - and reloading the page fixed it, which is
      // exactly what made it dangerous: the wording looked completely normal.
      //
      // Before the save rather than after, the same as the other two: the
      // screen already holds this, so the rest of the portal should not be a
      // network round trip behind it. See lib/tabs-report-up.test.ts.
      onDataChange?.(payload)
      const token = save.starting()
      const out = await saveGuarded({
        supabase, dealId: deal.id, column: 'lo_data', guard: guardRef.current, savedBy: me, tabLabel: 'Lending options', value: payload, shape: loShape,
        patch: extraColumns,
        onAdopt: stored => { if (stored) putOnScreen(stored) },
        // THE KATIE CASE. She fills in the rates, somebody else is typing in
        // another part of the same tab. Both are saved and her rates appear
        // here - as a state update, so nobody loses what they are mid-way
        // through typing. savedRef is moved with it, or the merged record
        // would read as something this person typed and save itself again.
        onMerge: merged => putOnScreen(merged),
      })
      if (out.kind === 'superseded') return
      if (out.kind === 'error') { console.error('LO autosave:', out.message); save.failed(out.message, out.technical); return }
      if (out.kind === 'saved') savedRef.current = now
      // 'settled' and 'behind' mean the database had nothing to do: in sync, but no
      // moment worth putting a time on.
      save.landed(token, out.kind === 'saved' || out.kind === 'merged' || out.kind === 'overwrote')
      // It is in the database now, so the copy has done its job.
      draft.clear()
      settleSaved(ownRef.current, payload, liveD.current)
    })()
  }, [deal, me, lenderIdByName, save])

  const flush = useCallback(() => {
    if (saveTimer.current) { clearTimeout(saveTimer.current); saveTimer.current = null }
    void writeNow()
  }, [writeNow])

  useEffect(() => {
    // The database is the only store. No localStorage copy - a per-browser cache
    // keyed only by deal id showed one user another user's state, and let a blank
    // form overwrite a real record. Debounced because this previously wrote on
    // every keystroke, which hammers the database and lets an older payload land
    // after a newer one.
    if (saveTimer.current) clearTimeout(saveTimer.current)
    // The save line stops saying "saved" NOW, not in 700ms. See
    // components/useSaveIndicator.ts - the first run of this effect is the form
    // arriving on screen and does not count.
    save.changed()
    draft.keep(liveD.current)
    saveTimer.current = setTimeout(() => { void writeNow() }, 700)
  }, [d, writeNow, save])

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      // TAKEN OFF SCREEN. Whatever is pending goes NOW. This used to cancel it.
      flush()
    }
  }, [flush])

  // WHAT IS ON OFFER, AND WHAT IS ONLY STILL ON SCREEN.
  //
  // An archived bank or product is not offered on this deal - unless this deal
  // already chose it, in which case it stays in its own dropdown so the box
  // keeps showing what was actually recommended. Archiving must never silently
  // empty a box on a deal that is already out with a client.
  const chosenLenderIds = new Set(d.lenders.map(x => x.lenderId).filter(Boolean))
  const chosenProductIds = new Set(d.lenders.map(x => x.lenderProductId).filter(Boolean))

  const uniqueLenders = Array.from(new Map(
    allProducts
      .filter(p => p.lender_active || chosenLenderIds.has(p.lender_id))
      .map(p => [p.lender_id, { id: p.lender_id, name: p.lender_name }])
  ).values()).sort((a, b) => a.name.localeCompare(b.name))

  function getProductsForLender(lenderId: string) {
    return allProducts.filter(p =>
      p.lender_id === lenderId && (
        (p.active && p.lender_active) || chosenProductIds.has(p.id)
      ))
  }

  function selectLenderName(i: number, lenderId: string) {
    const lender = uniqueLenders.find(l => l.id === lenderId)
    const updated = [...d.lenders]
    updated[i] = { ...updated[i], lenderId, lenderName: lender?.name || '', legalFeeLabel: legalFeeLabel(lender), lenderProductId: '', productName: '', applicationFee: '', feeInLoan: false, annualFee: '', monthlyFee: '', valuationFee: '', legalFee: '', rateLockFee: '', earlyRepaymentFee: '', dischargeFee: '', offsetAccount: '', libraryNotes: '' }
    setD({ ...d, lenders: updated })
  }

  async function selectProduct(i: number, productId: string) {
    const cached = allProducts.find(p => p.id === productId)
    if (!cached) return
    // THE LIBRARY AS IT IS NOW, NOT AS IT WAS WHEN THIS SCREEN OPENED.
    //
    // 30 Oct 2026. Fabio: "I am updating the lender library and it is not
    // coming across when we select the product in the LO email."
    //
    // The list below is read once, on mount. Edit a product after that - add
    // Bankwest's $350 legal fee - and picking it copied the row as it was
    // before the edit. The fee was in the library, saved and correct, and the
    // deal got the old blank. Nothing said so, because nothing knew: the screen
    // was not holding a wrong answer, it was holding one that was right when it
    // asked.
    //
    // The cached row is the fall-back, never the first answer: a product picked
    // with yesterday's fees beats one picked with none.
    let product: any = cached
    try {
      const { data: fresh } = await supabase.from('lender_products')
        .select('*').eq('id', productId).maybeSingle()
      if (fresh) {
        product = { ...fresh, lender_name: cached.lender_name, lender_active: cached.lender_active }
        setAllProducts(prev => prev.map(x => x.id === productId ? { ...x, ...fresh } : x))
      }
    } catch {
      // The cached row carries on. Nothing is lost that was not already there.
    }
    const updated = [...d.lenders]
    updated[i] = { ...updated[i], lenderProductId: productId, productName: product.product_name, applicationFee: product.application_fee || '', feeInLoan: false, annualFee: product.annual_fee || '', monthlyFee: product.monthly_fee || '', valuationFee: product.valuation_fee || '', legalFee: product.legal_fee || '', rateLockFee: product.rate_lock_fee || '', earlyRepaymentFee: product.early_repayment_fee || '', dischargeFee: product.discharge_fee || '', offsetAccount: product.offset_account ? (product.multiple_offsets ? 'Yes — multiple offsets' : 'Yes') : 'No', libraryNotes: product.notes || '' }
    setD({ ...d, lenders: updated })
  }

  function updateLender(i: number, field: keyof LenderOption, value: any) {
    const updated = [...d.lenders]
    updated[i] = { ...updated[i], [field]: value }
    setD({ ...d, lenders: updated })
  }

  function updateRateModule(lenderIdx: number, module: 'variablePI' | 'variableIO' | 'fixedPI' | 'fixedIO', field: keyof RateModule, value: any) {
    const updated = [...d.lenders]
    updated[lenderIdx] = { ...updated[lenderIdx], [module]: { ...updated[lenderIdx][module], [field]: value } }
    setD({ ...d, lenders: updated })
  }

  function addLender() {
    if (d.lenders.length >= 3) return
    // The option is built first so its splits can be seeded from ITS OWN rate
    // ticks. A brand new option has none, so they start blank - see
    // seedFromGlobal in lib/lo-splits.ts.
    const fresh = defaultLenderOption()
    setD({ ...d, lenders: [...d.lenders, { ...fresh, lenderSplits: seedFromGlobal(d.refinanceSplits, fresh) }] })
  }

  function removeLender(i: number) {
    setD({ ...d, lenders: d.lenders.filter((_, idx) => idx !== i) })
  }

  function toggleCriteria(c: string) {
    setD({ ...d, criteriaUsed: d.criteriaUsed.includes(c) ? d.criteriaUsed.filter(x => x !== c) : [...d.criteriaUsed, c] })
  }

  // THE FOUR WAYS A PERSON CHANGES THIS LIST, and the only four that claim it.
  // Answering purpose or funds on the deal strip does NOT - those are the
  // lending options' own answers about the BC's structure, not a change to it.
  // `securityId` so a split added from inside a property's own group arrives
  // already sitting against that house. A split created with nowhere to sit is
  // money no property is carrying - see lib/lo-by-property.ts.
  function addRefinanceSplit(securityId = '') {
    const newSplit: RefinanceSplit = { id: makeUid(), label: `Split ${d.refinanceSplits.length + 1}`, amount: '', securityId }
    setD({ ...d, refinanceSplits: [...d.refinanceSplits, newSplit] })
  }

  function addEquityRelease() {
    const newSplit: RefinanceSplit = { id: makeUid(), label: 'Equity release', amount: '' }
    setD({ ...d, refinanceSplits: [...d.refinanceSplits, newSplit] })
  }

  // Written from the deal structure block at the top of this tab. It goes
  // through the LO's own state rather than straight to the database, because
  // this form autosaves the whole lo_data blob and a second writer would be
  // overwritten the next time somebody typed in here.
  function setSplitField(id: string, patch: { purpose?: string; funds?: string }) {
    setD(x => {
      const list = x.refinanceSplits || []
      const m = /^s(\d+)$/.exec(id)
      const found = list.findIndex(s => s.id === id)
      const at = found >= 0 ? found : m ? Number(m[1]) : -1
      if (at < 0 || at >= list.length) return x
      const next = [...list]
      next[at] = { ...next[at], ...patch }
      return { ...x, refinanceSplits: next }
    })
  }

  // THE RATE, CHANGED FROM THE DEAL STRIP.
  //
  // 13 Oct 2026. The strip shows the recommended option's rate against each
  // split, so that is the option the Edit button changes - not every lender in
  // the comparison. A rate is the product and the product is per lender; moving
  // one bank's pricing is not a statement about the others.
  function setSplitRate(splitId: string, rate: string) {
    // NOTHING HERE REACHES INTO A STORED LIST BY POSITION.
    //
    // scripts/check-browser's record loader check stopped the first version of
    // this, and it was right to: d.lenders[lenderIdx] on a record saved before
    // this existed is undefined, and resolveLenderSplits would have been handed
    // it. The option is found by its own id and taken with ?.[ ], so a deal
    // whose options have moved on simply does nothing instead of breaking.
    const rec = recommendedOption(d)
    const lenders = Array.isArray(d.lenders) ? d.lenders : []
    const lenderIdx = lenders.findIndex(l => l?.id && l.id === rec?.id)
    const option = lenders?.[lenderIdx]
    if (!option) return
    const splits = resolveLenderSplits(option, d.refinanceSplits)
    const splitIdx = splits.findIndex(sp => sp?.id === splitId)
    if (splitIdx < 0) return
    const next = splits.map((sp, i) => i === splitIdx ? { ...sp, rate } : sp)
    setD({ ...d, lenders: lenders.map((l, i) => i === lenderIdx ? { ...l, lenderSplits: next } : l) })
  }

  function removeRefinanceSplit(idx: number) {
    if (d.refinanceSplits.length <= 1) return
    setD({ ...d, refinanceSplits: d.refinanceSplits.filter((_, i) => i !== idx) })
  }

  function updateRefinanceSplit(idx: number, field: keyof RefinanceSplit, value: string) {
    const splits = [...d.refinanceSplits]
    splits[idx] = { ...splits[idx], [field]: value }
    setD({ ...d, refinanceSplits: splits })
  }

  function syncLenderSplits(lenderIdx: number) {
    const updated = [...d.lenders]
    updated[lenderIdx] = { ...updated[lenderIdx],
      lenderSplits: seedFromGlobal(d.refinanceSplits, updated[lenderIdx]) }
    setD({ ...d, lenders: updated })
  }

  // Drop one split on ONE lender. There was no way to do this, so a lender that
  // wanted the money as a single loan could only have a split zeroed - which put
  // a "$0" line in the client's email. Sync from top puts them all back.
  function removeLenderSplit(lenderIdx: number, splitIdx: number) {
    const updated = [...d.lenders]
    const splits = resolveLenderSplits(updated[lenderIdx], d.refinanceSplits).filter((_, i) => i !== splitIdx)
    updated[lenderIdx] = { ...updated[lenderIdx], lenderSplits: splits }
    setD({ ...d, lenders: updated })
  }

  // Some lenders will not carve the deal up the way it is structured. One button,
  // one lender, nothing else on the deal touched.
  function combineLenderSplits(lenderIdx: number) {
    const updated = [...d.lenders]
    updated[lenderIdx] = {
      ...updated[lenderIdx],
      lenderSplits: combineIntoOneLoan(resolveLenderSplits(updated[lenderIdx], d.refinanceSplits)),
    }
    setD({ ...d, lenders: updated })
  }

  function updateLenderSplit(lenderIdx: number, splitIdx: number, field: keyof LenderSplit, value: string) {
    const updated = [...d.lenders]
    // Resolved, not raw. A lender showing the deal's splits by fallback has an
    // empty list of its own, so editing a row would otherwise write into nothing
    // and the typing would vanish. The first edit is what makes the copy real.
    const splits = [...resolveLenderSplits(updated[lenderIdx], d.refinanceSplits)]
    const next: any = { ...splits[splitIdx], [field]: value }

    // THE REPAYMENT FOLLOWS THE THREE THINGS IT IS MADE OF.
    //
    // 15 Oct 2026. Fabio: "all loan splits in bank options, if I select IO
    // calculate IO repayments there as well." The BC fills them in; these did
    // not, so a lender option carried an amount, a rate, IO - and a blank
    // repayment, or worse, the P&I figure from before the type was changed.
    //
    // Recalculated when the AMOUNT, the RATE or the TYPE moves, because when
    // any of those change the repayment beside them is stale by definition.
    // Typing in the repayment box itself is left alone until one of the three
    // changes again.
    if (field === 'amount' || field === 'rate' || field === 'repaymentType') {
      const worked = estimatedRepayment(next.amount, next.rate, bc?.loanTerm || '30', next.repaymentType)
      if (worked) next.repayment = worked.replace(/^\$/, '')
    }

    splits[splitIdx] = next
    updated[lenderIdx] = { ...updated[lenderIdx], lenderSplits: splits }
    setD({ ...d, lenders: updated })
  }

  // THE CLIENT CHANGED THEIR MIND. Open only while somebody is changing the
  // answer; the block below shows what was decided the rest of the time.
  // `decisionWas` is what to put back if they press Cancel.
  // Which lenders have had their rate modules asked for by hand. Not saved -
  // it is a glance, not a decision.
  const [showModules, setShowModules] = useState<Record<string, boolean>>({})
  const [decisionOpen, setDecisionOpen] = useState(false)
  const decisionWas = useRef<Partial<LOData> | null>(null)

  const [flagOpen, setFlagOpen] = useState(false)
  const [flagNote, setFlagNote] = useState('')
  const [flagSubmitting, setFlagSubmitting] = useState(false)
  const [flagMsg, setFlagMsg] = useState('')
  const [loStyleNotes, setLoStyleNotes] = useState<string[]>([])

  useEffect(() => {
    supabase.from('settings').select('lo_style_notes').eq('id', 'singleton').single()
      .then(({ data }) => { if (data?.lo_style_notes?.length) setLoStyleNotes(data.lo_style_notes) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submitFlag() {
    if (!flagNote.trim()) return
    setFlagSubmitting(true); setFlagMsg('')
    const { data: userData } = await supabase.auth.getUser()
    // A blocked policy returns no rows and no error, so the row is what proves it.
    const { data, error } = await supabase.from('compliance_flags').insert({
      deal_id: deal.id,
      stage: 'lo',
      field_key: 'lo_recommendation',
      field_label: 'LO recommendation paragraph',
      note: flagNote.trim(),
      flagged_by: userData?.user?.email || 'unknown',
    }).select('id')
    setFlagSubmitting(false)
    if (error || !data || data.length === 0) {
      setFlagMsg('NOT SENT — ' + (error?.message || 'the database refused it. Nothing was saved.'))
      return
    }
    setFlagOpen(false); setFlagNote('')
    setFlagMsg('Flag sent. It will appear in Settings → Compliance AI.')
    setTimeout(() => setFlagMsg(''), 6000)
  }

  async function generateRecommendation() {
    setGeneratingRec(true)
    const rec = recommendedOption(d)
    const lenderSummaries = d.lenders.map(l => {
      const rate = l.variablePI.enabled ? `${l.variablePI.rate}% p.a. variable P&I` : (l.variableIO.enabled ? `${l.variableIO.rate}% p.a. variable IO` : (l.fixedPI.enabled ? `${l.fixedPI.rate}% p.a. fixed P&I` : 'rate not specified'))
      return `- ${l.lenderName} (${l.productName || 'product not specified'}): ${rate}, annual fee ${l.annualFee || 'nil'}, application fee ${l.applicationFee || 'nil'}, approval turnaround ${l.approvalDays || 'not specified'} days${isRecommended(d, l) ? ' [RECOMMENDED]' : ''}`
    }).join('\n')
    const criteriaList = (d.criteriaUsed || []).join(', ') || 'not specified'
    const loanPurposeContext = ff.loanPurpose ? `\n\nThe client's stated purpose for this loan: "${ff.loanPurpose}". Where genuinely relevant, briefly connect the recommendation to this stated purpose — do not force it if there's no natural connection.` : ''
    const prompt = `You are a mortgage broker writing a recommendation for a client. Here are all the lending options reviewed:\n${lenderSummaries}\n\nThe research criteria that mattered for this client: ${criteriaList}.${loanPurposeContext}\n\nWrite 2-3 professional sentences recommending ${recommendedLabel(d)} for a loan amount of ${d.loanAmount}. Explicitly compare it against the other option(s) listed above — reference rate, fees, and approval turnaround days where the recommended lender is genuinely better, and mention which of the client's research criteria it satisfies. Be specific and factual, don't just describe the recommended lender in isolation. Do not use placeholder text.`
    try {
      const res = await fetch('/api/generate-lo-recommendation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, styleNotes: loStyleNotes }) })
      const data = await res.json()
      if (data.error) { alert('Error generating recommendation: ' + data.error); setGeneratingRec(false); return }
      const text = data.text || ''
      if (text) setD({ ...d, recommendationNote: text })
    } catch (e: any) { alert('Error generating recommendation: ' + e.message) }
    setGeneratingRec(false)
  }

  // The deposit is everything the client puts in, stamp duty included — the same
  // rule the BC form uses. Stamp duty is paid out of that money, so only what is
  // left over reduces the loan. Leaving stamp duty out here is what made a
  // $351,000 deposit arrive in LO as $320,000.
  const num = (v: unknown) => parseFloat(String(v ?? '0').replace(/,/g, '')) || 0
  const loanFrom = (price: number, deposit: number, stampDuty: number) =>
    formatNumber(Math.max(0, Math.round(price - Math.max(0, deposit - stampDuty))).toString())
  const depositFrom = (price: number, loan: number, stampDuty: number) =>
    formatNumber(Math.max(0, Math.round(price - loan + stampDuty)).toString())

  // Deals saved before the deposit rule changed still carry the old figure: the
  // handlers only recalculate when somebody retypes a field, so an untouched
  // deal keeps a deposit that is short by the stamp duty. The three numbers are
  // checked against each other on every render, and where they disagree it is
  // said out loud rather than quietly corrected — a broker may have set a figure
  // deliberately, and rewriting saved numbers under them is worse than a warning.
  const depositGap = (() => {
    const price = num(d.purchasePrice), dep = num(d.deposit)
    const loan = num(d.loanAmount), sd = num(d.stampDuty)
    if (!price || !dep || !loan) return null
    const expectedLoan = Math.max(0, Math.round(price - Math.max(0, dep - sd)))
    const gap = Math.round(loan - expectedLoan)
    if (Math.abs(gap) <= 1) return null
    return {
      gap,
      // Out by the stamp duty is the fingerprint of the old rule.
      looksLikeOldRule: sd > 0 && Math.abs(Math.abs(gap) - sd) <= 2,
      suggestedDeposit: formatNumber(Math.max(0, Math.round(price - loan + sd)).toString()),
    }
  })()

  function handleLoPurchasePriceChange(val: string) {
    const price = num(val), dep = num(d.deposit), sd = num(d.stampDuty)
    if (dep > 0) {
      // The loan is being recalculated from something a person typed, so the
      // figure that lands in the box is theirs - see loanAmountByHand.
      setD(prev => ({ ...prev, purchasePrice: val, loanAmount: loanFrom(price, dep, sd), loanAmountByHand: true }))
    } else {
      const loanAmt = num(d.loanAmount)
      if (loanAmt > 0) {
        setD(prev => ({ ...prev, purchasePrice: val, deposit: depositFrom(price, loanAmt, sd) }))
      } else {
        setD(prev => ({ ...prev, purchasePrice: val }))
      }
    }
  }

  function handleLoDepositChange(val: string) {
    const price = num(d.purchasePrice), dep = num(val), sd = num(d.stampDuty)
    if (price > 0) {
      setD(prev => ({ ...prev, deposit: val, loanAmount: loanFrom(price, dep, sd), loanAmountByHand: true }))
    } else {
      setD(prev => ({ ...prev, deposit: val }))
    }
  }

  // The loan box itself. The plainest case: whatever is in it now is theirs.
  function handleLoLoanAmountChange(val: string) {
    const price = num(d.purchasePrice), loanAmt = num(val), sd = num(d.stampDuty)
    if (price > 0) {
      setD(prev => ({ ...prev, loanAmount: val, deposit: depositFrom(price, loanAmt, sd), loanAmountByHand: true }))
    } else {
      setD(prev => ({ ...prev, loanAmount: val, loanAmountByHand: true }))
    }
  }

  // Typing the deposit before the stamp duty used to leave the loan on the old
  // figure. Changing either recalculates the loan, so the order does not matter.
  function handleLoStampDutyChange(val: string) {
    const price = num(d.purchasePrice), dep = num(d.deposit), sd = num(val)
    if (price > 0 && dep > 0) {
      setD(prev => ({ ...prev, stampDuty: val, loanAmount: loanFrom(price, dep, sd), loanAmountByHand: true }))
    } else {
      setD(prev => ({ ...prev, stampDuty: val }))
    }
  }

  // Does the saved email still match the scenario the deal is on?
  // Worked out every render: the form is the live copy, the stamp is the old
  // one, and the difference between them is the warning.
  const freshness = emailFreshness({ emailHtml, emailHtmlTemplate: d.emailHtmlTemplate,
                                    emailFigures: d.emailFigures, emailQuestions: d.emailQuestions },
                                   d.template, loFigures(d))
  // Shown, never acted on - nothing here switches a button off. See
  // needsAttention() in lib/email-freshness.ts.
  const emailNeedsAttention = needsAttention(freshness)
  const loTemplateLabel = (id: string) => TEMPLATES.find(t => t.id === id)?.label || id

  function getCleanEmailHtml() {
    // This used to refuse to produce the HTML at all when the saved email was
    // for a different scenario. The banner above the preview says so instead,
    // and the send is the broker's call.
    // NEVER A PLACEHOLDER IN WHAT IS SENT.
    //
    // This greeted a client with a literal "Hi [Client First Name]," whenever
    // the name was blank. The brackets look deliberate on a screen and mortifying
    // in an inbox. No name means no name - "Hello," is a greeting; an unfilled
    // form field is not.
    const fn = String(d.firstName ?? '').trim()
    const jfn = String(d.jointFirstName ?? '').trim()
    const greetingName = (d.joint === 'Yes' && jfn && fn) ? `${fn} and ${jfn}` : (fn || jfn)
    const greeting = greetingName ? `Hi ${greetingName},` : 'Hello,'
    let clean = `<p style="font-size:14px;color:#333;margin-bottom:14px;line-height:1.6">${greeting}</p>`
    // Same as the BC: one <p> per paragraph, not one <p> for the lot.
    clean += emailParagraphs(d.brokerPersonalisation, { colour: '#333', trailing: true })
    // The broker-only block is marked in the generated HTML, so removing it does
    // not depend on how it is styled. If the marker is ever missing, fail loudly
    // rather than mail a client a box headed "Broker personalisation".
    if (!/<!--BROKER-BOX-->[\s\S]*?<!--\/BROKER-BOX-->/.test(emailHtml)) {
      throw new Error('The broker personalisation block could not be found in the generated email.')
    }
    return emailHtml.replace(/<!--BROKER-BOX-->[\s\S]*?<!--\/BROKER-BOX-->/, clean)
  }

  // One way to put the email on the clipboard, used by both buttons. Writing
  // only text/plain hands Outlook raw markup instead of a formatted email.
  // One copy, in lib/rich-text.ts.
  async function copyEmailToClipboard() {
    await copyHtmlAndPlain(getCleanEmailHtml())
  }

  /**
   * `preCopied` - the wording is already on the clipboard, put there by the
   * click that opened the "send it again?" dialog. See lib/send-again.ts.
   */
  async function sendEmail(preCopied = false) {
    if (!emailHtml) return
    setSending(true); setSendError(''); setSent(false)
    try {
      if (!preCopied) await copyEmailToClipboard()
      const subject = 'Lending Options & Recommendation'
      const applicantEmails = (deal.fact_find_data?.applicants || [])
        .map((a: any) => a.emailPersonal)
        .filter((e: string) => !!e)
      const to = applicantEmails.length > 0 ? Array.from(new Set(applicantEmails)).join(',') : (deal.clients?.email || '')
      const bccParam = deal.salestrekker_bcc ? `&bcc=${encodeURIComponent(deal.salestrekker_bcc)}` : ''
      const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}${bccParam}`

      // Persist BEFORE navigating to mailto. Handing the browser a mailto: can
      // abort requests already in flight, and this write was fired unawaited
      // with .then(() => {}) - so "sent" was shown while lo_sent_at never
      // landed, and the deal sat on "Waiting on: Broker to review and send"
      // forever. BC was fixed for exactly this; LO never was.
      const wasNotYetCompleted = !loCompletedAt
      const nowIso = new Date().toISOString()
      // WHEN EACH QUESTION FIRST WENT OUT. Only the ones that have never been
      // asked get a date; a question carried over from the BC keeps the date it
      // went out THERE, which is what "asked on 14 October" has to mean.
      const updates: any = {
        lo_sent_at: nowIso,
      }
      if (!deal.assigned_credit_officer && !loCompletedAt) updates.lo_completed_at = nowIso

      // A blocked policy returns no rows and no error, so the row is what proves it.
      const { data: saved, error: updErr } = await supabase
        .from('deals').update(updates).eq('id', deal.id).select('id')
      if (updErr || !saved || saved.length === 0) {
        setSendError(updErr?.message
          || 'The email was copied, but the deal was not marked as sent — nothing was saved. Do not close this tab.')
        setSending(false)
        return
      }

      // THE FILE WRITES ITSELF WHEN THE EMAIL GOES.
      //
      // 29 Oct 2026. Catherine, item 6. The portal built this email and stamped
      // the time, then threw the record away - so a file note had two entries
      // on it and neither was an email. See lib/email-as-text.ts for why the
      // wording is stored and not the web page.
      //
      // AFTER the write that matters, and anything it throws is swallowed. A
      // log that can stop a client being emailed is a worse problem than a
      // missing line.
      try {
        const lender = recommendedOption(d)?.lenderName || ''
        await addSystemNote(deal.id,
          `Lending options emailed to ${to || 'the client'} by ${d.brokerSig || deal.assigned_broker || 'a broker'}.`
            + (lender ? ` ${lender} recommended.` : ''),
          { id: me?.id || null, name: me?.name || d.brokerSig || '' },
          sentEmailAsText({
            what: 'Lending options sent', subject, to, bcc: deal.salestrekker_bcc,
            // d.brandId, not deal.brand_id - that column does not exist, so
            // this note has recorded no brand since it was written.
            by: d.brokerSig || deal.assigned_broker, brand: d.brandId || undefined,
            at: new Date(nowIso), html: emailHtml,
          }))
      } catch (e) { console.error('[sendToClient] file note failed', e) }

      if (updates.lo_completed_at) setLoCompletedAt(nowIso)
      // Tell the page, so the badge at the top moves to "Waiting on: Client to
      // respond" now rather than at the next refresh.
      onDealFieldChange?.('lo_sent_at', nowIso)
      if (updates.lo_completed_at) onDealFieldChange?.('lo_completed_at', nowIso)

      if (wasNotYetCompleted) {
        // keepalive, because the mailto below can cut a normal fetch short
        fetch('/api/notify-salestrekker', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dealId: deal.id, trigger: 'lo_sent' }), keepalive: true,
        }).catch(() => {})
      }

      window.location.href = mailto
      setSent(true)
      setTimeout(() => setSent(false), 6000)
    } catch (e: any) { setSendError(e?.message || 'Could not copy the email — nothing was sent.') }
    setSending(false)
  }

  async function generateEmail() {
    setGenerating(true)
    const res = await fetch('/api/generate-lo-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // THE BORROWING CAPACITY GOES WITH IT, read here and not copied onto
      // this record. A build is described by the BC's land value, build cost
      // and valuation, and this form has never carried any of them.
      body: JSON.stringify({ broker: d.brokerSig || deal.assigned_broker, dealId: deal.id, bcData: deal.bc_data || {}, ffData: deal.fact_find_data || {}, loData: { ...d, questionsDropped, importantNotesList: (d.importantNotes || '').split('\n').map((n: string) => n.trim()).filter(Boolean) } })
    })
    if (!res.ok) {
      const err = await res.json().catch(() => null)
      alert(err?.error || 'Could not generate the email.')
      setGenerating(false)
      return
    }
    const data = await res.json()
    if (data.html) { setEmailHtml(data.html); setD({ ...d, emailHtml: data.html, emailHtmlTemplate: d.template, emailFigures: loFigures(d), emailQuestions: questionsDropped }); setActiveTab('preview') }
    else alert('No email was returned. Try again.')
    setGenerating(false)
  }

  // sendEmail decides only whether the CLIENT hears about it. Both ways record
  // the agreement and both move the deal. Same change as the BC tab's move to
  // LO, one stage later - see lib/moving-on-without-emailing.test.ts.
  async function handleMoveToCompliance(sendEmail = true) {
    setSendingMoveToCompliance(true); setMoveToComplianceMsg('')
    // Stamped here as well as in the block below, so an answer given on the way
    // to compliance carries the same who-and-when as one corrected later.
    if (d.clientAgreedLender) {
      setD(prev => ({ ...prev, clientDecisionAt: prev.clientDecisionAt || new Date().toISOString(),
                               clientDecisionBy: prev.clientDecisionBy || me?.name || '' }))
    }
    try {
      const res = await fetch('/api/send-next-steps-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId: deal.id, stage: 'LO', sendEmail }) })
      const data = await res.json()
      if (!data.ok) { setMoveToComplianceMsg(data.error || 'Failed'); setSendingMoveToCompliance(false); return }
      setClientProceeded(true)
      setProceedInfo({ when: new Date().toISOString(), who: data.by ? `recorded by ${data.by}` : 'recorded by our office' })
      setShowMoveToCompliancePopup(false)
      // Which of the two happened, in words. "no email on file" used to cover
      // both a missing address and a deliberate choice not to write.
      setMoveToComplianceMsg(data.alreadyProceeded ? 'Already moved to Compliance'
        : data.emailSent ? 'Moved to Compliance — client emailed'
        : data.notSentOnPurpose ? 'Moved to Compliance — client not emailed'
        : 'Moved to Compliance — no email on file')
      onStageChange?.('Compliance')
    } catch (e: any) { setMoveToComplianceMsg(e.message) }
    setSendingMoveToCompliance(false)
  }

  async function markLOComplete() {
    setMarkingLoComplete(true)
    const nowIso = new Date().toISOString()
    const { error } = await supabase.from('deals').update({ lo_completed_at: nowIso }).eq('id', deal.id)
    if (error) { setMarkingLoComplete(false); alert('Error: ' + error.message); return }
    setLoCompletedAt(nowIso)
    try { await fetch('/api/notify-broker-stage-complete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId: deal.id, stage: 'LO' }) }) } catch (e) {}
    setMarkingLoComplete(false)
  }

  async function sendToCreditTeam() {
    setSendingToCreditTeam(true); setCreditTeamMsg(''); setCreditTeamErr('')
    try {
      const res = await fetch('/api/allocate-credit-officer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dealId: deal.id }) })
      const data = await res.json()
      if (!data.ok) { setCreditTeamErr(data.error || 'Failed'); setSendingToCreditTeam(false); return }
      setCreditTeamMsg(data.alreadyAssigned ? 'Already assigned.' : `Assigned to ${data.assignedTo}${data.emailSent ? ' — notified by email' : ''}`)
      setAssignmentRefreshKey(k => k + 1)
    } catch (e: any) { setCreditTeamErr(e.message) }
    setSendingToCreditTeam(false)
  }

  // ONE PRODUCT ON THIS LENDING OPTION, AND WHETHER THE REASON IS RECORDED.
  //
  // Counted the way the compliance boxes count it - optionsOf() ignores a row
  // nobody has named a lender on - so the screen and the notes can never
  // disagree about whether this deal has a comparison on it.
  const productCount = optionsOf(d).length
  const oneProduct = productCount === 1
  const needsReason = blockedForNoReason(d, productCount)

  const inp = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand"
  const sel = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand"
  const isBridging = d.template === 'lo_bridging'
  const isRefinance = d.template === 'lo_refinance'

  return (
    // LEAVING A BOX WRITES IT, rather than waiting 700ms and hoping nobody
    // changes tab. See writeNow above for the Aaron Hooper case.
    <div className="space-y-4" onInputCapture={markTouched} onChangeCapture={markTouched}
         onBlurCapture={() => flush()}>
      <TabBehindNotice behind={behind?.what || null} savedBy={behind?.savedBy}
        onDismiss={() => setBehind(null)} />
      {draft.offer && (
        <DraftBanner at={draft.offer.at}
          onRestore={() => { setD(loShape(draft.offer!.value)); draft.taken() }}
          onDiscard={draft.dismiss} />
      )}
      {/* THE SAME ROW AS THE BC, AT THE TOP, WHERE THE TABS USED TO BE.
          23 Oct 2026. Fabio put the two screens side by side. One said "BC
          form" and the other "LO Form"; one said "Preview & share" and the
          other "Email Preview"; round pills here, square buttons there. And
          worst of it, on this screen the tab you were standing on and the
          button that moved the deal to Compliance were both solid black.
          One component draws both screens now - components/WhatNow.tsx. */}
      {/* WHAT THE BROKER SAID, ABOVE EVERYTHING ELSE. Same reason as the BC. */}
      <ReworkBanner rework={reworkOn(deal, 'lo')} what="lending options" />

      <WhatNow
        stage="lo"
        deal={deal}
        view={activeTab === 'preview' ? 'email' : 'form'}
        onView={v => setActiveTab(v === 'email' ? 'preview' : 'form')}
        canAllocate={!loCompletedAt}
        emailStale={emailNeedsAttention}
        onOwnerChange={handOwner}
        actions={[
          ...(deal.assigned_credit_officer && !loCompletedAt ? [{
            label: markingLoComplete ? 'Marking...' : 'Done',
            tone: 'done' as const,
            onClick: () => { if (needsReason) return; setHandingOver(true) },
            primary: true,
            // THE ONE THING ON THIS TAB THAT REFUSES. See the "Only one
            // product — why?" box above, 17 Nov 2026.
            waiting: needsReason,
            title: needsReason ? ASK_FOR_IT
              : 'Tells the broker the lending options are ready for their review',
          }] : []),
          {
            label: sending ? 'Copying...' : 'Send to client',
            tone: 'info' as const,
            doneLabel: 'Sent to client',
            onClick: () => {
              if (!canSendToClient || needsReason) return
              if (loCompletedAt) { sendEmail(); return }
              setThenSend(true); setHandingOver(true)
            },
            primary: !(deal.assigned_credit_officer && !loCompletedAt),
            done: !!deal.lo_sent_at,
            waiting: !canSendToClient || !emailHtml || needsReason,
            since: deal.lo_sent_at ? dayMonth(deal.lo_sent_at) : undefined,
            // SENDING IT AGAIN. The green tick is a fact, not a lock.
            again: canSendAgain(deal, 'lo') && canSendToClient && emailHtml ? {
              label: 'Send again',
              title: 'Sends this email to the same people again',
              // THE COPY HAPPENS ON THE CLICK, THE QUESTION AFTER IT.
              // 30 Oct 2026 - see lib/send-again.ts.
              onClick: async () => {
                // THE CLIENT AGREED, SO THE QUESTION IS A BIGGER ONE. The
                // clipboard copy still happens here, on the live click - the
                // box that follows spends the activation exactly as confirm()
                // does, which is the whole lesson of lib/send-again.ts.
                if (undoesTheAgreement(deal, 'lo')) {
                  let copied = true
                  try { await copyEmailToClipboard() } catch { copied = false }
                  setUndoThen({ what: 'again', copied })
                  return
                }
                const next = await copyBeforeAsking(copyEmailToClipboard, () =>
                  confirm('Send this email to the client again?\n\nThey get it at the same addresses as last time.'))
                if (next === 'cancelled') return
                if (next === 'could-not-copy') { setSendError('Could not copy the email — nothing was sent.'); return }
                await sendEmail(true)
              },
            } : undefined,
            title: needsReason ? ASK_FOR_IT
                 : !canSendToClient ? 'Only a broker can send this to the client'
                 : emailNeedsAttention ? 'Heads up: this email was written for a different scenario.' : '',
          },
          // DOCS RECEIVED. The lending options has one action the BC does not,
          // because the stage does - one press, two emails, a gap between them.
          // See lib/docs-received.ts. Same shape as everything else on the row.
          {
            tone: 'info' as const,
            label: docs.kind === 'none'
              ? (assessorMissing(docsDeal) ? 'Allocate a credit assessor first'
                 : docsBusy ? 'Marking\u2026' : 'Docs received')
              : `Docs received${docsDay(docs.receivedAt)}`,
            onClick: () => { if (docs.kind === 'none' && !assessorMissing(docsDeal)) markDocsReceived() },
            done: docs.kind === 'done',
            waiting: docs.kind === 'none' && assessorMissing(docsDeal),
            title: assessorMissing(docsDeal) ? NO_ASSESSOR_MESSAGE : undefined,
          },
          {
            label: deal.lo_client_proceeded ? 'Client agreed' : 'Client agreed',
            tone: 'done' as const,
            onClick: () => setShowMoveToCompliancePopup(true),
            done: !!deal.lo_client_proceeded,
            waiting: !deal.lo_sent_at && !deal.lo_client_proceeded,
            since: deal.lo_proceeded_at ? dayMonth(deal.lo_proceeded_at) : undefined,
            title: 'They pressed Proceed in the email, or we record it here',
          },
          // SEND IT BACK. Same three rules as the BC - see lib/send-it-back.ts.
          ...(canSendToClient && canSendBack(deal, 'lo').ok ? [{
            label: '\u21BA Send it back',
            tone: 'urgent' as const,
            onClick: () => {
              if (undoesTheAgreement(deal, 'lo')) { setUndoThen({ what: 'back' }); return }
              setSendingBack(true)
            },
            title: 'Tells credit these lending options need doing again, and why',
          }] : []),
        ]}
      />

      {/* WHAT WE STILL NEED FROM THE CLIENT.
          27 Oct 2026. Only what is still open reaches this email. A question
          answered after the BC is shown closed here rather than hidden - it is
          the only way anybody will trust the list. */}
      {/* THE QUESTIONS MOVED TO THE DOCUMENTS TAB. 1 Dec 2026.
        *
        * They sat here and rode out on this email as prose below the figures,
        * where a busy person skims past them, nothing records that they did
        * not answer, and two weeks later credit asks the same thing.
        *
        * They are asked on the client's own page now, behind their code, one
        * at a time, each saying why. One home: the Documents tab.
        * See docs/collecting-documents.md. */}

      {undoThen && (
        <UndoTheAgreement deal={deal} stage="lo"
          byName={d.brokerSig || deal.assigned_broker || 'Broker'}
          what={undoThen.what === 'again' ? 'send it again' : 'send it back'}
          onCancel={() => setUndoThen(null)}
          onDone={async () => {
            const was = undoThen
            setUndoThen(null)
            if (was.what === 'back') { setSendingBack(true); return }
            if (was.copied === false) {
              setSendError('Could not copy the email — nothing was sent. The agreement has come off.')
              return
            }
            await sendEmail(true)
          }} />
      )}

      {sendingBack && (
        <SendItBack deal={deal} stage="lo" byName={d.brokerSig || deal.assigned_broker || 'Broker'}
          onCancel={() => setSendingBack(false)}
          onDone={() => window.location.reload()} />
      )}

      {handErr && (
        <div className="mb-3 text-[12.5px] text-chase bg-chase-bg border border-chase-edge rounded-lg px-3 py-1.5 inline-block">{handErr}</div>
      )}

      {/* WHAT THE BUTTONS SAY BACK, OUT HERE WITH THE BUTTONS.
          23 Oct 2026. Done and Send to client can be pressed from either view
          now, so the message and the box that follow them cannot live inside
          one of them. That is exactly the fault Emma and Joshua hit in
          September - see lib/proceed-buttons.test.ts - a button that works
          and a reply drawn in another room. */}
      {(creditTeamMsg || creditTeamErr || moveToComplianceMsg || sendError || sent) && (
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          {creditTeamMsg && <span className="text-xs text-done bg-done-bg border border-done-edge rounded-lg px-3 py-1.5">{creditTeamMsg}</span>}
          {creditTeamErr && <span className="text-xs text-chase bg-chase-bg border border-chase-edge rounded-lg px-3 py-1.5">{creditTeamErr}</span>}
          {moveToComplianceMsg && <span className="text-xs text-done bg-done-bg border border-done-edge rounded-lg px-3 py-1.5">{moveToComplianceMsg}</span>}
          {sendError && <span className="text-xs text-chase bg-chase-bg border border-chase-edge rounded-lg px-3 py-1.5">{sendError}</span>}
          {sent && <span className="text-xs text-info bg-info-bg border border-info-edge rounded-lg px-3 py-1.5">Email copied — paste (Cmd+V) into the body in Outlook</span>}
        </div>
      )}

      {/* See the note on the same box in BCForm. The deal moving is what asks
          the questions, not who happens to be moving it. */}
      {handingOver && (
        <HandoverBox dealId={deal.id} stage="lo"
          lenders={d.lenders.map(x => String(x.lenderName || '').trim()).filter(Boolean)}
          toWhom={String(deal.assigned_broker || 'the broker').split(' ')[0]}
          onCancel={() => { setHandingOver(false); setThenSend(false) }}
          onSent={() => {
            setHandingOver(false)
            if (thenSend) { setThenSend(false); sendEmail() } else { markLOComplete() }
          }} />
      )}

      {/* What has happened and what is about to, in words. */}
      {docs.kind === 'waiting' && (
        <div className="border border-info-edge bg-info-bg rounded-xl px-4 py-3 text-[13px] text-info leading-relaxed">
          <b className="text-ink">{docsFiler || 'The filing team'} has been emailed now</b> to rename
          the documents and file them.{' '}
          <b className="text-ink">The credit assessor will be emailed at {atTime(docs.dueAt)}</b> to say
          the documents are ready and the lending options can be completed.
          <button onClick={cancelDocsReceived} disabled={docsBusy}
            className="ml-2 align-baseline text-[12.5px] text-body border border-line bg-card rounded-md px-2.5 py-1 disabled:opacity-50">
            Cancel the {atTime(docs.dueAt)} email
          </button>
        </div>
      )}
      {docs.kind === 'done' && (
        <div className="border border-done-edge bg-done-bg rounded-xl px-4 py-3 text-[13px] text-done leading-relaxed">
          <b className="text-done">{docsFiler || 'The filing team'} was emailed at {atTime(new Date(docs.receivedAt))}</b> to
          rename and file the documents.{' '}
          <b className="text-done">The credit assessor was emailed at {atTime(docs.dueAt)}</b> to
          say they are ready.
        </div>
      )}
      {docs.kind === 'sending' && (
        <div className="border border-info-edge bg-info-bg rounded-xl px-4 py-3 text-[13px] text-info leading-relaxed">
          <b className="text-ink">{docsFiler || 'The filing team'} has been emailed</b> and the
          credit assessor's email is being scheduled now. This line will name the time in a moment.
        </div>
      )}
      {docs.kind === 'unscheduled' && (
        <div className="border border-chase-edge bg-chase-bg rounded-xl px-4 py-3 text-[13px] text-chase leading-relaxed">
          <b>{docsFiler || 'The filing team'} was emailed, but the credit assessor was not.</b> The
          delayed email could not be queued, so nobody is going to be told the documents are ready —
          tell the assessor yourself.
        </div>
      )}
      {docsErr && (
        <div className="border border-red-200 bg-red-50 rounded-xl px-4 py-3 text-[13px] text-red-600">{docsErr}</div>
      )}


      {/* THE DIALOG LIVES AT THE TOP LEVEL, NOT INSIDE A TAB.
        *
        * 17 Sep 2026, Emma Byrnes and Joshua Byrnes: "we are clicking on client
        * agreed move to compliance, nothing happens."
        *
        * The button sits above the tabs and is always on screen. This dialog was
        * written inside the Preview & share block, so pressing the button from
        * the form tab set the flag and drew nothing at all - no dialog, no
        * error, nothing in the console. It worked from Preview and nowhere else.
        *
        * The same half-fix was made on 16 Sep, when the button and its green
        * message were moved up beside the tabs and the dialog was left behind.
        * Out here it opens from whichever tab somebody is looking at. */}
      {showMoveToCompliancePopup && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          {/* WIDER, AND A SIZE UP ON THE TEXT. Fabio, 12 Oct 2026: "I like the box
              just need the pop up box to be slightly larger hard to read on
              current size". This dialog asks somebody to decide whether an email
              goes to a real client, so it is the wrong place to be squinting. */}
          <div className="bg-card rounded-2xl p-7 w-[560px] shadow-xl">
            {/* TWO WAYS OUT, NOT ONE. The same change the BC tab's move to LO
              * got on 12 Oct 2026, one stage later. The only way to avoid
              * emailing was Cancel, which left the deal on LO with the client
              * never recorded as having agreed to the lender. */}
            <div className="text-[17px] font-semibold mb-1.5 text-ink">Client agreed — move to Compliance</div>
            <p className="text-[13.5px] text-gray-500 mb-4 leading-relaxed">This records their decision and moves the deal to Compliance. Choose whether they get the next-steps email &mdash; the one about documents to sign and submission.</p>

            <div className="bg-gray-50 rounded-lg p-3 mb-4">
              <label className="text-xs font-medium text-gray-500 block mb-2">Did the client agree with the recommended lender ({recommendedLabel(d) || 'not yet recommended'})?</label>
              <div className="flex gap-2">
                <button onClick={() => setD(prev => ({ ...prev, clientAgreedLender: 'Yes', clientChosenLender: '', clientChosenLenderOther: '', clientChosenLenderReason: '' }))}
                  className={`px-3 py-1.5 text-xs rounded-lg border ${d.clientAgreedLender === 'Yes' ? 'border-brand text-brand-ink bg-brand/5' : 'border-gray-200 text-gray-500'}`}>Yes</button>
                <button onClick={() => setD(prev => ({ ...prev, clientAgreedLender: 'No' }))}
                  className={`px-3 py-1.5 text-xs rounded-lg border ${d.clientAgreedLender === 'No' ? 'border-brand text-brand-ink bg-brand/5' : 'border-gray-200 text-gray-500'}`}>No</button>
              </div>
              {d.clientAgreedLender === 'No' && (
                <div className="mt-3 flex flex-col gap-2">
                  <select className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg" value={d.clientChosenLender} onChange={e => setD(prev => ({ ...prev, clientChosenLender: e.target.value }))}>
                    <option value="">Select lender the client chose</option>
                    {d.lenders.map((l, i) => <option key={i} value={l.lenderName}>{l.lenderName}</option>)}
                    <option value="__other__">Other (not previously considered)</option>
                  </select>
                  {d.clientChosenLender === '__other__' && (
                    <input className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg" placeholder="Lender name" value={d.clientChosenLenderOther} onChange={e => setD(prev => ({ ...prev, clientChosenLenderOther: e.target.value }))} />
                  )}
                  <input className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg" placeholder="Why did they choose differently?" value={d.clientChosenLenderReason} onChange={e => setD(prev => ({ ...prev, clientChosenLenderReason: e.target.value }))} />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setShowMoveToCompliancePopup(false)} className="px-4 py-2.5 text-[13.5px] border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleMoveToCompliance(false)} disabled={sendingMoveToCompliance}
                className="px-4 py-2.5 text-[13.5px] border border-gray-300 text-ink rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50">
                {sendingMoveToCompliance ? 'Moving...' : 'Just move to Compliance'}
              </button>
              <button onClick={() => handleMoveToCompliance(true)} disabled={sendingMoveToCompliance}
                className="px-4 py-2.5 text-[13.5px] bg-ink text-page rounded-lg font-medium hover:opacity-90 disabled:opacity-50">
                {sendingMoveToCompliance ? 'Sending...' : 'Email the client and move'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'form' && (
        <div className="space-y-4">

          {/* THE DEAL, AS ONE BLOCK. Replaces the read-only "From BC" strip
              that used to sit here, and it is the same component the Compliance
              tab shows - one record, so a change made on either is the change.
              Fabio, 3 Sep 2026: "that will replace these 2 section in LO and
              Compliance (static across)". */}
          {/* The LIVE lo_data, not the copy the page loaded with. Handing over
              deal.lo_data meant a split amount typed below did not reach this
              block until the next save and refresh, so it sat there showing a
              dash next to a Scenario box that already had the number. */}
          <DealStructure deal={{ ...deal, lo_data: d }}
            onUpdated={(patch: any) => onDealFieldChange?.('compliance_data', patch.compliance_data)}
            onSplitChange={setSplitField}
            onAddSplit={addRefinanceSplit}
            onRemoveSplit={removeRefinanceSplit}
            onRateChange={setSplitRate}
            structureIsBc />

          {/* Scenario */}
          <div className="bg-card border border-gray-100 rounded-xl p-5">
            <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-4">Scenario</div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <Field label="First name"><FromBc value={d.firstName} dealId={deal.id} /></Field>
              <Field label="Last name"><FromBc value={d.lastName} dealId={deal.id} /></Field>
            </div>
            {d.joint === 'Yes' && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <Field label="Joint applicant first name"><FromBc value={d.jointFirstName} dealId={deal.id} /></Field>
                <Field label="Joint applicant last name"><FromBc value={d.jointLastName} dealId={deal.id} /></Field>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <Field label="Email template">
                <select className={sel} value={d.template} onChange={e => selectTemplate(e.target.value)}>
                  {TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </Field>
              {/* The loan is the sum of the BC's splits - see loanAmount() in
                  lib/funds-to-complete.ts. A second box to type it in here is
                  how $1,000,000 came to sit against a BC of $2,720,000. */}
              {!isRefinance && (
                <Field label="Loan amount">
                  <FromBc value={d.loanAmount ? formatNumber(String(d.loanAmount)) : ''} dealId={deal.id} />
                </Field>
              )}
            </div>

            {/* THE BUILD, READ FROM THE BORROWING CAPACITY AND NOT COPIED.
                9 Oct 2026. See the note at the top of this patch and
                lib/lo-purchase-block.ts: the client email already reads these
                from the BC when it is built, so a second editable copy here
                could only ever disagree with what went out. */}
            {!isRefinance && !isBridging && buildsSomething(bc) && (() => {
              const buyingLand = isLandPurchase(bc)
              const payout = landLoanPayout(bc)
              const cost = totalCost(bc)
              const loan = num(d.loanAmount)
              const contribute = Math.max(0, Math.round(cost - loan))
              const equity = landEquity(bc)
              const pct = constructionLvr(bc.asIfCompleteValue, [{ amount: d.loanAmount }])
              const from = isSellAndBuild(bc)
                ? (num(bc.additionalSavings) > 0 ? 'sale proceeds and savings' : 'sale proceeds')
                : String(bc.depositSource || '').toLowerCase()
              const Row = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
                <div className="flex flex-col gap-[2px]">
                  <span className="text-[11px] text-gray-500">{label}</span>
                  <span className="text-[13px] text-ink font-medium">{value}</span>
                  {sub ? <span className="text-[10.5px] text-gray-400">{sub}</span> : null}
                </div>
              )
              const fmt = (n: number) => n > 0 ? `$${formatNumber(String(n))}` : '\u2014'
              return (
                <>
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <Field label="LVR (calculated)">
                      <div className={inp + " bg-gray-50 text-gray-700"}>{pct > 0 ? `${pct}%` : '\u2014'}</div>
                    </Field>
                  </div>
                  <div className="rounded-xl border border-dashed border-field-line bg-page px-4 py-3 mb-4">
                    <div className="flex items-baseline gap-2 mb-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        From the borrowing capacity
                      </span>
                      <a href={`/deals/${deal.id}?stage=BC`}
                         className="ml-auto text-[11.5px] text-brand-ink hover:underline">Open BC tab &rarr;</a>
                    </div>
                    <div className="grid grid-cols-3 gap-x-3 gap-y-3">
                      {buyingLand && <Row label="Land value" value={fmt(num(bc.landValue))} />}
                      {buyingLand && <Row label={dutyLabel(bc)} value={fmt(num(bc.stampDuty))} />}
                      <Row label="Construction cost" value={fmt(num(bc.constructionCost))} />
                      {payout > 0 && <Row label="Existing land loan paid out" value={fmt(payout)} />}
                      <Row label={buyingLand ? 'Total cost' : 'Total to fund'} value={fmt(cost)} />
                      {!buyingLand && <Row label="Land they already own" value={fmt(num(bc.landValue))} />}
                      <Row label={'"As if complete" valuation'} value={fmt(num(bc.asIfCompleteValue))} />
                      <Row label="Contribution" value={fmt(contribute)} sub={from || undefined} />
                      {equity > 0 && (
                        <Row label="Equity in the land" value={fmt(equity)} sub="takes the place of a deposit" />
                      )}
                    </div>
                    <p className="text-[10.5px] text-gray-400 leading-snug mt-3">
                      Read only. These live on the borrowing capacity and the client email is built from
                      them there, so there is no second copy to go out of date.
                    </p>
                  </div>
                </>
              )
            })()}

            {/* Purchase-specific fields */}
            {!isRefinance && !isBridging && !buildsSomething(bc) && (() => {
            // THE BC's OWN FIGURES, BEFORE TELLING ANYBODY TO GO AND SET THEM.
            //
            // 15 Oct 2026. Fabio, on an equity release and purchase: three red
            // "set on the BC" chips under Purchase price, Deposit and Stamp
            // duty - on a deal where all three were already filled in on the
            // BC's New purchase block. Nobody types them twice, so the LO's own
            // copies were empty and the screen shouted about it.
            //
            // The chip is still right when the figure exists NOWHERE. It was
            // only ever wrong about where it had looked.
            const bcPrice = d.purchasePrice || bc?.newPurchasePrice || bc?.purchasePrice
            const bcDeposit = d.deposit || bc?.newPurchaseDeposit || bc?.deposit
            const bcDuty = d.stampDuty || bc?.newPurchaseStampDuty || bc?.stampDuty
            return (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Purchase price"><FromBc value={bcPrice ? formatNumber(String(bcPrice)) : ''} dealId={deal.id} /></Field>
                <Field label="Deposit">
                  <FromBc value={bcDeposit ? formatNumber(String(bcDeposit)) : ''} dealId={deal.id} />
                  {(() => {
                    const dep = num(bcDeposit), sd = num(bcDuty)
                    if (!dep || !sd) return null
                    if (sd >= dep) return <div className="text-[11px] text-red-500 mt-1">Stamp duty exceeds the deposit</div>
                    return <div className="text-[11px] text-gray-500 mt-1">
                      ${formatNumber(Math.round(dep - sd).toString())} into the property after stamp duty
                    </div>
                  })()}
                </Field>
                <Field label="Stamp duty"><FromBc value={bcDuty ? formatNumber(String(bcDuty)) : ''} dealId={deal.id} /></Field>
                {depositGap && (
                  <div className="col-span-2 rounded-lg border px-3 py-2.5 text-[12px] leading-[1.6] bg-chase-bg border-chase-edge text-chase">
                    <b>These three numbers do not agree.</b>{' '}
                    {depositGap.looksLikeOldRule
                      ? <>The deposit looks like it was worked out before stamp duty was included, so it is short
                          by about ${formatNumber(String(Math.round(num(d.stampDuty))))}. </>
                      : <>Purchase price less the deposit after stamp duty does not come to the loan amount, out
                          by ${formatNumber(String(Math.abs(depositGap.gap)))}. </>}
                    Setting the deposit to <b>${depositGap.suggestedDeposit}</b> makes them line up.
                    {/* IT SAYS WHAT WOULD FIX IT; IT NO LONGER DOES IT HERE.
                        The button used to write the deposit onto the lending
                        options, where the BC overwrites it on the next load -
                        so the numbers lined up until somebody reopened the
                        deal. The deposit is the BC's. */}
                    <a href={`/deals/${deal.id}?stage=BC`}
                       className="ml-2 inline-block rounded-md border px-2 py-[2px] bg-card border-chase-edge text-chase hover:underline">
                      Set it on the BC &#8599;
                    </a>
                  </div>
                )}
                {/* Comes across from the BC. Editable here so an LO built without
                    one, or corrected after the fact, still names the right state. */}
                <Field label="State">
                  <select className={inp} value={d.dutyState || ''}
                          onChange={e => setD(x => ({ ...x, dutyState: e.target.value }))}>
                    <option value="">Select</option>
                    {['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT'].map(x => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                </Field>
                <Field label="LVR (calculated)">
                  <div className={inp + " bg-gray-50 text-gray-700"}>
                    {(() => {
                      // THE LOAN THAT BUYS THIS HOUSE, NOT EVERY LOAN ON THE DEAL.
                      //
                      // 16 Oct 2026. Fabio: "why LVR is 125%? investigate where
                      // this figure comes from as the global splits are correct."
                      // They were. This box read d.loanAmount - $1,855,000 across
                      // four splits, three of them refinancing houses he already
                      // owns - over a $700,000 purchase price, and printed 265%.
                      //
                      // A number nobody could use and nothing checked. The loan
                      // against the purchase is $449,000, which is 64.1%.
                      const price = parseFloat(String(bcPrice || '0').replace(/,/g, '')) || 0
                      const buying = purchaseLoanOf(bc)
                      const loanAmt = buying > 0
                        ? buying
                        : parseFloat((d.loanAmount || '0').replace(/,/g, '')) || 0
                      const pct = price > 0 ? Math.round((loanAmt / price) * 1000) / 10 : 0
                      return pct > 0 ? `${pct}%` : '\u2014'
                    })()}
                  </div>
                </Field>
              </div>
            )})()}

            {/* GLOBAL LOAN SPLITS - on every scenario, not just refinances.
                Gating this on the refinance template meant a purchase could only
                ever have the one split the BC gave it, and no way to add a
                second. Fabio, 3 Sep 2026: "I thought LO had the ability of
                adding multiple splits??" It always could - on refinances. */}
            {(
              <div className="border-t border-gray-100 pt-4">

                {/* THE SECURITIES, READ ONLY, FROM THE BC.
                  *
                  * 12 Oct 2026. A complex refinance arrived on this tab as a flat
                  * list of splits with no property on them, so neither the
                  * comparison nor the LO email could say which loan sat against
                  * which house - and the LVR above divides by ONE property value,
                  * which is not what a three-security deal has.
                  *
                  * Shown rather than editable, like the construction strip above:
                  * which house a loan is secured by is the structure, and the BC
                  * owns the structure. See lib/securities.ts. */}
                {canHaveManySecurities(bc.template) && (() => {
                  const secs = securitiesWithPurchase(bc, ff, deal?.purchase_address)
                  if (secs.length === 0) return null
                  const t = totalsOf(secs)
                  const drawnOn = (id: string) => d.refinanceSplits
                    .filter(x => x.securityId === id)
                    .reduce((sum, x) => sum + (Number(String(x.amount).replace(/[^0-9.]/g, '')) || 0), 0)
                  return (
                    <div className="rounded-xl border border-dashed border-field-line bg-page px-4 py-3 mb-4">
                      <div className="flex items-baseline gap-2 mb-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Secured by {secs.length} propert{secs.length === 1 ? 'y' : 'ies'}
                        </span>
                        <a href={`/deals/${deal.id}?stage=BC`}
                           className="ml-auto text-[11.5px] text-brand-ink hover:underline">Open BC tab &rarr;</a>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {secs.map(sec => {
                          const l = lvrOf(sec)
                          const drawn = drawnOn(sec.id)
                          return (
                            <div key={sec.id} className="flex items-baseline gap-3 flex-wrap text-[12px]">
                              <span className="text-ink flex-1 min-w-[170px]">{sec.address || 'Address not recorded'}</span>
                              <span className="text-gray-400 w-[90px]">{sec.use}</span>
                              <span className="text-gray-400 w-[96px] text-right">
                                {drawn > 0 ? `$${formatNumber(String(drawn))} drawn` : 'nothing drawn'}
                              </span>
                              <span className="text-brand-ink w-[54px] text-right font-semibold">
                                {l === null ? '\u2014' : lvrPct(l)}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                      {t.lvr !== null && (
                        <div className="mt-2 pt-2 border-t border-card-line flex items-baseline gap-3 text-[12px]">
                          <b className="text-ink">Across all of them</b>
                          <span className="text-gray-400 ml-auto">
                            ${formatNumber(String(t.limit))} against ${formatNumber(String(t.value))}
                          </span>
                          <b className="text-brand-ink">{lvrPct(t.lvr)}</b>
                        </div>
                      )}
                      {/* THE LVR BOX ABOVE IS NOT THIS NUMBER, and on a
                        * multi-security deal it is the wrong one to quote. */}
                      <p className="mt-1.5 text-[11px] text-gray-400 leading-snug">
                        The LVR box above measures against a single property value. On this deal the
                        figure a lender assesses is the one here.
                      </p>
                    </div>
                  )
                })()}

                <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-3">Global loan splits — define the deal structure</div>
                {(() => {
                  // THE SPLITS, UNDER THE HOUSE EACH ONE IS AGAINST.
                  //
                  // 12 Oct 2026. Fabio: "I now need the ability in LO to say
                  // Property 1 these splits Property 2 these splits". Six loans
                  // across three houses arrived here as a flat list with nothing
                  // saying which was which.
                  //
                  // ONLY WHERE THERE IS SOMETHING TO GROUP BY. A deal with one
                  // security, or no securities ticked at all, keeps the plain
                  // list below - grouping one house under a heading of its own
                  // name is noise. See lib/lo-by-property.ts.
                  const secs = canHaveManySecurities(bc.template) ? securitiesWithPurchase(bc, ff, deal?.purchase_address) : []
                  if (secs.length < 2) return null
                  const { groups, loose } = groupLoSplits(d.refinanceSplits, secs)

                  const splitRow = (split: any, idx: number) => (
                    <div key={split.id} className="bg-card border border-gray-100 rounded-lg p-3">
                      <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 1fr 1fr 24px' }}>
                        <div>
                          <label className="text-xs text-gray-500 block mb-1">Label</label>
                          <input className={inp} value={split.label} onChange={e => updateRefinanceSplit(idx, 'label', e.target.value)} placeholder="Loan to be refinanced" />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 block mb-1">Amount</label>
                          <input className={inp} value={split.amount} onChange={e => updateRefinanceSplit(idx, 'amount', e.target.value)} />
                        </div>
                        <div>
                          {/* MOVED HERE, NOT RE-ASKED ON THE BC. A split can be
                              put against another house without leaving this tab,
                              but the list it chooses from is the securities
                              ticked on the BC - the lending options cannot
                              invent a fourth property. */}
                          <label className="text-xs text-gray-500 block mb-1">Security</label>
                          <select className={sel} value={split.securityId || ''}
                                  onChange={e => updateRefinanceSplit(idx, 'securityId', e.target.value)}>
                            <option value="">— not against a security —</option>
                            {secs.map(x => <option key={x.id} value={x.id}>{x.address || 'Address not recorded'}</option>)}
                          </select>
                        </div>
                        <div className="flex items-end pb-2">
                          {d.refinanceSplits.length > 1 && (
                            <button onClick={() => removeRefinanceSplit(idx)} className="text-gray-300 hover:text-red-400 text-sm transition">✕</button>
                          )}
                        </div>
                      </div>
                    </div>
                  )

                  return (
                    <div className="space-y-3 mb-3">
                      {groups.map((g, i) => {
                        const c = propertyColour(i)
                        const sec = g.security!
                        const l = lvrOf(sec)
                        return (
                          <div key={sec.id} className="rounded-xl overflow-hidden border border-gray-100"
                               style={{ borderLeft: `5px solid ${c.bar}` }}>
                            <div className="flex items-baseline gap-2.5 flex-wrap px-3 py-2"
                                 style={{ background: c.band, color: c.ink }}>
                              {/* The number is here for the same reason it is in
                                  the email: the colour must never be the only
                                  thing telling two properties apart. */}
                              <span className="w-5 h-5 rounded text-[11px] font-bold text-white flex items-center justify-center shrink-0"
                                    style={{ background: c.bar }}>{i + 1}</span>
                              <b className="text-[12.5px]">{sec.address || 'Address not recorded'}</b>
                              <span className="text-[11px] opacity-80">
                                {(() => {
                                  const cash = (v: any) => {
                                    const n = Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0
                                    return n > 0 ? `$${formatNumber(String(Math.round(n)))}` : ''
                                  }
                                  const val = cash(sec.value), lim = cash(sec.limit)
                                  return [sec.use, val && `value ${val}`,
                                    lim && `limit ${lim}${l === null ? '' : ` · ${lvrPct(l)} LVR`}`]
                                    .filter(Boolean).join(' · ')
                                })()}
                              </span>
                            </div>
                            <div className="p-3 space-y-2 bg-page">
                              {g.rows.length === 0 && (
                                <p className="text-[11.5px] text-gray-400 m-0">No loan against this property yet.</p>
                              )}
                              {g.rows.map(r => splitRow(r.split, r.index))}
                              <button onClick={() => addRefinanceSplit(sec.id)}
                                className="text-[11.5px] text-brand-ink border border-dashed border-brand rounded-lg px-2.5 py-1 hover:bg-info-bg transition">
                                + Add a split here
                              </button>
                            </div>
                          </div>
                        )
                      })}

                      {/* MONEY NO PROPERTY IS CARRYING. Never hidden - a split
                          whose security was untceked would otherwise vanish from
                          a grouped list in silence. */}
                      {loose.rows.length > 0 && (
                        <div className="rounded-xl overflow-hidden border border-chase-edge">
                          <div className="px-3 py-2 bg-chase-bg text-chase text-[12.5px] font-semibold">
                            {loose.rows.length} split{loose.rows.length === 1 ? '' : 's'} against no security
                            <span className="font-normal"> — pick one on the split, or tick the property on the BC.</span>
                          </div>
                          <div className="p-3 space-y-2 bg-page">
                            {loose.rows.map(r => splitRow(r.split, r.index))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })()}
                {(!canHaveManySecurities(bc.template) || securitiesWithPurchase(bc, ff, deal?.purchase_address).length < 2) && (
                <div className="space-y-2 mb-3">
                  {d.refinanceSplits.map((split, idx) => (
                    <div key={split.id} className="bg-gray-50 border border-gray-100 rounded-lg p-3">
                      <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 1fr 24px' }}>
                        <div>
                          <label className="text-xs text-gray-500 block mb-1">Label</label>
                          <input className={inp} value={split.label} onChange={e => updateRefinanceSplit(idx, 'label', e.target.value)} placeholder="Loan to be refinanced" />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500 block mb-1">Amount</label>
                          <input className={inp} value={split.amount} onChange={e => updateRefinanceSplit(idx, 'amount', e.target.value)} />
                        </div>
                        <div className="flex items-end pb-2">
                          {d.refinanceSplits.length > 1 && (
                            <button onClick={() => removeRefinanceSplit(idx)} className="text-gray-300 hover:text-red-400 text-sm transition">✕</button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                )}
                <div className="flex gap-2 flex-wrap">
                  <button onClick={() => addRefinanceSplit()} className="text-sm text-brand-ink border border-dashed border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">+ Add split</button>
                  <button onClick={addEquityRelease} className="text-sm text-brand-ink border border-dashed border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">+ Add equity release</button>
                </div>
              </div>
            )}
          </div>

          {/* Broker personalisation */}
          <div className="bg-card border border-gray-100 rounded-xl p-5">
            <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-4">Broker personalisation</div>
            <label className="text-xs text-gray-500 block mb-1">Broker signature</label>
            <select className="w-full rounded-lg px-3 py-2 text-sm border border-gray-200 focus:outline-none focus:border-brand mb-3" value={d.brokerSig} onChange={e => setD({ ...d, brokerSig: e.target.value })}>
              {brokersList.map((b: any, i: number) => (
                <option key={i} value={b.name}>{b.name}</option>
              ))}
            </select>
            <label className="text-xs text-gray-500 block mb-1">Brand</label>
            {brandWarning && (
              <p className="mb-1 text-[11px] text-chase leading-relaxed">{brandWarning}</p>
            )}
            <select className="w-full rounded-lg px-3 py-2 text-sm border border-gray-200 focus:outline-none focus:border-brand mb-3"
              value={d.brandId} onChange={e => setD({ ...d, brandId: e.target.value })}>
              {availableBrands.map((br: any) => (
                <option key={br.id} value={br.id}>{br.name}</option>
              ))}
            </select>
            <textarea spellCheck="true" className={`${d.brokerPersonalisation ? "border-green-200 bg-card" : "border-dashed border-field-line bg-page"} w-full rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand min-h-[80px] resize-y border`} value={d.brokerPersonalisation}
              onFocus={() => focusField(ownRef.current, 'brokerPersonalisation')}
              onBlur={() => blurField(ownRef.current, 'brokerPersonalisation')}
              onChange={e => { markDirty(ownRef.current, 'brokerPersonalisation'); setD({ ...d, brokerPersonalisation: e.target.value }) }} placeholder="✏ Add your personalised opening message..." />
          </div>

          {/* REQUIRED PRIOR TO SUBMISSION.
              18 Nov 2026. "Documents required" read as the document list and is
              not it - the real one is the DOCUMENTS panel in the rail, with its
              chase clock and its upload link. This is a typed note that rides
              on the lending options email and the PDF, and the name now says
              when it matters rather than what it is. */}
          <div className="bg-card border border-gray-100 rounded-xl p-5">
            <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-4">Required prior to submission</div>
            <div className="space-y-2 mb-3">
              {d.documentsRequired.map((doc, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-sm flex-1">{doc}</span>
                  <button onClick={() => setD({ ...d, documentsRequired: d.documentsRequired.filter((_, idx) => idx !== i) })} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input className={inp} value={newDoc} onChange={e => setNewDoc(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && newDoc.trim()) { setD({ ...d, documentsRequired: [...d.documentsRequired, newDoc.trim()] }); setNewDoc('') } }} placeholder="e.g. Latest payslips — add and press Enter" />
              <button onClick={() => { if (newDoc.trim()) { setD({ ...d, documentsRequired: [...d.documentsRequired, newDoc.trim()] }); setNewDoc('') } }} className="bg-ink text-page text-sm px-4 rounded-lg">Add</button>
            </div>
          </div>

          {/* TWO OPTIONS, ONE BANK, AND NOTHING SAYS WHICH.
              Only reachable on a deal recommended before 16 Sep 2026, when the
              choice was saved as a bank name. Loud rather than guessed: the
              wrong guess prints a real rate against the wrong product. */}
          {recommendationIsAmbiguous(d) && (
            <div className="flex items-center gap-3 bg-chase-bg border-2 border-chase-edge rounded-xl px-4 py-3">
              <span className="text-chase text-base">⚠</span>
              <div>
                <div className="text-xs font-semibold text-chase">Two options are both {d.recommendedLender} — please pick which one</div>
                <div className="text-xs text-chase">This deal was recommended before the portal recorded the product as well as the bank. Until one is chosen, the client email and the compliance wording treat it as not yet recommended.</div>
              </div>
            </div>
          )}

          {/* Recommendation warning */}
          {!recommendedOption(d) && !recommendationIsAmbiguous(d) && d.lenders.some(l => l.lenderName) && (
            <div className="flex items-center gap-3 bg-chase-bg border border-chase-edge rounded-xl px-4 py-3">
              <span className="text-chase text-base">⚠</span>
              <div>
                <div className="text-xs font-medium text-chase">No recommended option set</div>
                <div className="text-xs text-chase">Click "Set as recommended" on your preferred option.</div>
              </div>
            </div>
          )}

          {/* WHAT WAS DECIDED BEFORE ANY LENDER WAS LOOKED AT.
              Fabio, 3 Oct 2026: "research criteria and important things to
              note are at the top before all products". They were under the
              options, which is the wrong way round - these are the reasons
              the options are what they are. */}
          {/* Research criteria */}
          <div className="bg-card border border-gray-100 rounded-xl p-5">
            <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-4">Research criteria</div>
            <div className="space-y-2 mb-3">
              {CRITERIA_OPTIONS.map(c => (
                <label key={c} className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={d.criteriaUsed.includes(c)} onChange={() => toggleCriteria(c)} />
                  {c}
                </label>
              ))}
              {d.criteriaUsed.filter(c => !CRITERIA_OPTIONS.includes(c)).map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="checkbox" checked readOnly />
                  <span className="text-sm flex-1">{c}</span>
                  <button onClick={() => setD({ ...d, criteriaUsed: d.criteriaUsed.filter(x => x !== c) })} className="text-xs text-red-400">Remove</button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input className={inp} value={newCriteria} onChange={e => setNewCriteria(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && newCriteria.trim()) { setD({ ...d, criteriaUsed: [...d.criteriaUsed, newCriteria.trim()] }); setNewCriteria('') } }} placeholder="Add custom criteria and press Enter" />
              <button onClick={() => { if (newCriteria.trim()) { setD({ ...d, criteriaUsed: [...d.criteriaUsed, newCriteria.trim()] }); setNewCriteria('') } }} className="bg-ink text-page text-sm px-4 rounded-lg">Add</button>
            </div>
            {/* IMPORTANT THINGS TO NOTE, UNDER THE CRITERIA RATHER THAN IN
                A CARD OF ITS OWN. docs/approved-looks/lo.html draws the two as
                one card with a sub heading, because they are both what was
                decided before any lender was looked at. */}
            <div className="mt-5 pt-4 border-t border-card-line">
            <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-4">Important things to note (included in email, one per line)</div>
            <textarea spellCheck="true" className={inp + ' min-h-40 resize-y'} value={d.importantNotes || ''}
              onFocus={() => focusField(ownRef.current, 'importantNotes')}
              onBlur={() => blurField(ownRef.current, 'importantNotes')}
              onChange={e => { markDirty(ownRef.current, 'importantNotes'); setD({ ...d, importantNotes: e.target.value }) }} placeholder="One note per line..." />
            </div>
          </div>

          {/* Lender options */}
          {d.lenders.map((lender, i) => {
            const isRec = isRecommended(d, lender)
            const isEmpty = !lender.lenderId
            const lenderSplits = resolveLenderSplits(lender, d.refinanceSplits)
            // THE SAME HOUSES, IN THE SAME ORDER, UNDER EVERY LENDER.
            //
            // 12 Oct 2026. You read one column down and across to the next
            // instead of holding two split lists in your head. The heading is
            // drawn BETWEEN the rows rather than wrapped around them, so a
            // split is still edited exactly where it was and nothing below this
            // line had to change.
            //
            // Worked out here rather than inside the loop: "is this the first
            // split on this house" is a question about the list, and a map
            // built per row would answer it wrong. See lib/lo-by-property.ts.
            const cmpSecs = canHaveManySecurities(bc.template) ? securitiesWithPurchase(bc, ff, deal?.purchase_address) : []
            const headingAt: Record<number, { n: number; address: string }> = {}
            if (cmpSecs.length > 1) {
              const place = new Map(cmpSecs.map((x, n) => [x.id, { n, address: x.address }]))
              const done = new Set<string>()
              lenderSplits.forEach((sp: any, n: number) => {
                const id = String(sp?.securityId || '')
                const hit = place.get(id)
                if (!hit || done.has(id)) return
                done.add(id)
                headingAt[n] = hit
              })
            }
            return (
              <div key={i} className={`rounded-xl p-5 border transition-all ${isRec ? 'border-brand bg-info-bg' : isEmpty ? 'border-dashed border-card-line bg-page' : 'bg-card border-gray-100'}`}>
                <div className="flex justify-between items-center mb-4">
                  <div className="flex items-center gap-2">
                    <div className="text-xs font-medium text-gray-400 uppercase tracking-widest">Option {i + 1}</div>
                    {isRec && <span className="text-[10px] bg-brand text-on-brand px-2 py-0.5 rounded-full font-medium">★ Recommended</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    {!isRec && lender.lenderName && (
                      <button onClick={() => setD({ ...d, recommendedOptionId: lender.id, recommendedLender: lender.lenderName })} className="text-xs text-brand-ink border border-brand rounded-lg px-2.5 py-1 hover:bg-info-bg transition">★ Set as recommended</button>
                    )}
                    {d.lenders.length > 1 && <button onClick={() => removeLender(i)} className="text-xs text-red-400 hover:text-red-600">Remove</button>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <Field label="Lender">
                    <select className={sel} value={lender.lenderId} onChange={e => selectLenderName(i, e.target.value)}>
                      <option value="">— select lender —</option>
                      {uniqueLenders.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Product">
                    <select className={sel} value={lender.lenderProductId} onChange={e => selectProduct(i, e.target.value)} disabled={!lender.lenderId}>
                      <option value="">— select product —</option>
                      {getProductsForLender(lender.lenderId).map(p => <option key={p.id} value={p.id}>{p.product_name}</option>)}
                    </select>
                  </Field>
                </div>

                {lender.lenderProductId && (
                  <div className="mb-4 p-4 bg-info-bg border border-info-edge rounded-xl">
                    <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-3">
                      Fees
                      <span className="ml-2 normal-case text-[10px] bg-info-bg text-brand-ink px-1.5 py-0.5 rounded font-medium">auto-filled · editable</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      {/* IS THE FEE INSIDE THE LOAN, OR PAID ON THE DAY?
                          14 Oct 2026. ORDE add their $4,053 application fee to
                          the loan, so the split reads $1,162,053 against a base
                          of $1,158,000. The fee bought none of the house, so the
                          cash the client needs is HIGHER than total cost minus
                          that figure - and the email had been saying lower.
                          Off by default: most lenders charge it at settlement,
                          where it is already counted as money to find. */}
                      <LibraryField label="Application fee" value={lender.applicationFee} onChange={v => updateLender(i, 'applicationFee', v)}
                        under={lender.applicationFee ? (
                          <label className="flex items-center gap-2 mt-1.5 px-2.5 py-1.5 bg-card border border-card-line rounded-lg cursor-pointer">
                            <input type="checkbox" className="accent-done w-3.5 h-3.5"
                              checked={!!lender.feeInLoan}
                              onChange={e => updateLender(i, 'feeInLoan', e.target.checked as any)} />
                            <span className="text-[11.5px] font-medium text-done">Added to the loan</span>
                          </label>
                        ) : undefined} />
                      <LibraryField label="Annual fee" value={lender.annualFee} onChange={v => updateLender(i, 'annualFee', v)} />
                      {/* NOT ON A BRIDGE. Bridging has its own Monthly fee box in
                          the Bridging structure block below, beside the
                          establishment and doc processing fees - the same field,
                          where somebody writing a bridge is already looking. Two
                          boxes onto one value is how figures come to disagree. */}
                      {!isBridging && (
                        <LibraryField label="Monthly fee" value={lender.monthlyFee} onChange={v => updateLender(i, 'monthlyFee', v)} />
                      )}
                      <LibraryField label="Valuation fee" value={lender.valuationFee} onChange={v => updateLender(i, 'valuationFee', v)} />
                      <LibraryField label={rowLegalFeeLabel(lender)} value={lender.legalFee} onChange={v => updateLender(i, 'legalFee', v)} />
                      <LibraryField label="Rate lock fee" value={lender.rateLockFee} onChange={v => updateLender(i, 'rateLockFee', v)} />
                      <LibraryField label="Early repayment fee" value={lender.earlyRepaymentFee} onChange={v => updateLender(i, 'earlyRepaymentFee', v)} />
                      <LibraryField label="Discharge fee" value={lender.dischargeFee} onChange={v => updateLender(i, 'dischargeFee', v)} />
                    </div>
                    <LibraryField label="Offset account" value={lender.offsetAccount} onChange={v => updateLender(i, 'offsetAccount', v)} />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <Field label="Approval days">
                    <select className={sel} value={lender.approvalDays} onChange={e => updateLender(i, 'approvalDays', e.target.value)}>
                      <option value="">— select —</option>
                      <option>1-2 business days</option><option>3-5 business days</option><option>5-7 business days</option><option>7-10 business days</option><option>10+ business days</option>
                    </select>
                  </Field>
                  <Field label="Special note (optional)">
                    <input className={inp} value={lender.specialNote} onChange={e => updateLender(i, 'specialNote', e.target.value)} placeholder="e.g. Rate increases after 3 months" />
                  </Field>
                </div>

                {/* WHAT THE LENDER LIBRARY KNOWS ABOUT THIS PRODUCT.
                  *
                  * Copied onto the deal the moment the product is chosen, and
                  * then read by absolutely nothing - not the email, not the
                  * PDFs, not the notes. On Natasha & Richard Chapman that meant
                  * the portal held "Annual fee waived with $1000+/month
                  * deposit" against ING, the lender you recommended, and told
                  * the client "Annual fee: $299/yr" with no mention of it.
                  *
                  * It is NOT put in the email automatically. Some library notes
                  * are for the client and some are for us - "Package product,
                  * offset on variable only" is not a sentence to send anybody -
                  * and a machine cannot tell those apart. So it is shown here,
                  * and one press puts it in the special note, which does go. */}
                {String(lender.libraryNotes || '').trim() && (
                  <div className="flex items-start gap-2 -mt-1 mb-3 text-[12px] text-muted">
                    <span className="text-faint flex-none">From the lender library:</span>
                    <span className="flex-1 text-ink">{lender.libraryNotes}</span>
                    {!String(lender.specialNote || '').trim() && (
                      <button type="button"
                        onClick={() => updateLender(i, 'specialNote', String(lender.libraryNotes || '').trim())}
                        className="flex-none text-brand-ink hover:underline">
                        Tell the client
                      </button>
                    )}
                  </div>
                )}

                {/* THE LOAN, WITH THIS LENDER. Every scenario, not just a
                    refinance.

                    17 Sep 2026, Dylan Smyth and Megan Isherwood - an investment
                    purchase with Interest Only ticked on the product and P&I on
                    the deal structure. The rows existed on that deal all along:
                    adding a lender option creates them whatever the scenario. It
                    was only this box that was hidden, so the rows nobody could
                    see were the ones driving the deal structure, the client
                    email, the handover and the compliance wording.

                    Bridging keeps its own structure below - it is one loan with
                    a peak and an end debt, not a set of splits. */}
                {!isRefinance && !isBridging && d.refinanceSplits.length === 0 && (
                  <div className="border-t border-gray-100 pt-4 mb-4 text-xs text-gray-400">
                    Add a split under <span className="font-medium text-gray-500">Global loan splits</span> above
                    to set the rate and repayment type for this lender.
                  </div>
                )}
                {!isBridging && (
                  <div className="border-t border-gray-100 pt-4 mb-4">
                    <div className="flex justify-between items-center mb-3">
                      <div className="text-xs font-medium text-gray-400 uppercase tracking-widest">
                        Loan splits
                        <span className="ml-2 normal-case text-[10px] bg-info-bg text-brand-ink px-1.5 py-0.5 rounded font-medium">pre-filled · editable per lender</span>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => syncLenderSplits(i)} className="text-xs text-gray-400 border border-gray-200 rounded-lg px-2.5 py-1 hover:bg-gray-50 transition">↺ Sync from top</button>
                        <button onClick={() => combineLenderSplits(i)} title="Merge this lender's splits into a single loan"
                          className="text-xs text-gray-400 border border-gray-200 rounded-lg px-2.5 py-1 hover:bg-gray-50 transition">Combine into one loan</button>
                      </div>
                    </div>
                    {lenderSplits.length === 0 && (
                      <div className="text-xs text-chase bg-chase-bg border border-chase-edge rounded-lg px-3 py-2 mb-3">
                        No splits loaded — click "Sync from top" to pre-fill from the global splits above, or add splits there first.
                      </div>
                    )}
                    <div className="space-y-2">
                      {lenderSplits.map((split, sidx) => (
                        <div key={split.id}>
                        {headingAt[sidx] && (() => {
                          const c = propertyColour(headingAt[sidx].n)
                          return (
                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg mb-2"
                                 style={{ background: c.band, color: c.ink, borderLeft: `4px solid ${c.bar}` }}>
                              {/* The number, because the colour is never the
                                  only thing telling two properties apart. */}
                              <span className="w-4 h-4 rounded text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                                    style={{ background: c.bar }}>{headingAt[sidx].n + 1}</span>
                              <b className="text-[11.5px]">{headingAt[sidx].address || 'Address not recorded'}</b>
                            </div>
                          )
                        })()}
                        <div className="bg-gray-50 border border-gray-100 rounded-lg p-3">
                          <div className="flex items-center mb-2">
                            <div className="text-xs font-medium text-gray-500">{split.label || `Split ${sidx + 1}`}</div>
                            <button onClick={() => removeLenderSplit(i, sidx)} title="Remove this split from this lender only"
                              className="ml-auto text-gray-300 hover:text-red-400 text-sm transition">✕</button>
                          </div>
                          {/* No LVR box. An LVR is the whole loan over the
                              property value, not a property of one split - three
                              typed boxes were three chances to disagree about a
                              question with one answer. It is calculated below. */}
                          <div className="grid grid-cols-5 gap-2">
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">Amount</label>
                              <NumberInput value={split.amount} onChange={v => updateLenderSplit(i, sidx, 'amount', v)} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">Rate % p.a.</label>
                              <input className={inp} value={split.rate} onChange={e => updateLenderSplit(i, sidx, 'rate', e.target.value)} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">Repayment</label>
                              <NumberInput value={split.repayment} onChange={v => updateLenderSplit(i, sidx, 'repayment', v)} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">Type</label>
                              <select className={sel} value={split.repaymentType} onChange={e => updateLenderSplit(i, sidx, 'repaymentType', e.target.value)}>
                                <option value="">— choose —</option>
                                <option>P&I</option>
                                <option>IO</option>
                                <option>Fixed P&I</option>
                                <option>Fixed IO</option>
                              </select>
                            </div>
                            {/* Only on an interest only split, and never as a
                                number nobody chose - blank prints nothing rather
                                than "interest only over 30 years". */}
                            {/\bIO\b/i.test(split.repaymentType || '') && (
                              <div>
                                <label className="text-xs text-gray-400 block mb-1">IO period (years)</label>
                                <select className={sel} value={split.ioYears || ''}
                                  onChange={e => updateLenderSplit(i, sidx, 'ioYears', e.target.value)}>
                                  <option value="">— select —</option>
                                  <option>1</option><option>2</option><option>3</option><option>4</option><option>5</option>
                                </select>
                              </div>
                            )}
                          </div>
                          {typeContradictsProduct(split, lender) && (
                            <div className="mt-2 text-xs text-chase bg-chase-bg border border-chase-edge rounded-lg px-2.5 py-1.5">
                              This split says <strong>{split.repaymentType}</strong>, but this product
                              only has {typesOffered(lender).join(' and ')} ticked above. Whichever is
                              right, the compliance wording reads the ticks and the deal structure
                              reads the split, so they will not agree.
                            </div>
                          )}
                        </div>
                        </div>
                      ))}
                    </div>
                    {/* One answer, calculated, so the form and the client's email
                        cannot say different things. */}
                    {lenderSplits.length > 0 && (() => {
                      const tot = lenderTotal(lenderSplits)
                      // THE SECURITIES, NOT THE ONE OLD FIELD.
                      //
                      // 15 Oct 2026. This line read "no property value on this
                      // deal yet" directly under a panel listing $830,000 and
                      // $995,000 with an LVR against each. It was reading
                      // d.propertyValue - the single field that existed before
                      // a deal could be secured by more than one house, and
                      // which is empty on every deal that now uses securities.
                      const secured = securitiesWithPurchase(bc, ff, deal?.purchase_address)
                        .reduce((t: number, sec: any) =>
                          t + (Number(String(sec?.value || '').replace(/[^0-9.]/g, '')) || 0), 0)
                      const against = secured || d.propertyValue
                      const lvr = lenderLvr(lenderSplits, String(against || ''))
                      return (
                        <div className="mt-3 text-[12.5px] bg-info-bg border border-info-edge rounded-lg px-3 py-2 text-ink">
                          <strong>Total lending ${tot.toLocaleString('en-AU')}</strong>
                          {lvr > 0
                            ? <> &middot; LVR <strong>{lvr}%</strong>
                                <span className="text-muted"> &mdash; against ${Number(String(against).replace(/[^0-9.]/g, '') || 0).toLocaleString('en-AU')} of security. Calculated, not typed.</span></>
                            : <span className="text-chase"> &mdash; no security value on this deal yet, so there is no LVR to show.</span>}
                        </div>
                      )
                    })()}
                  </div>
                )}

                {/* Purchase/Bridging: existing rate modules */}
                {!isRefinance && (
                  isBridging ? (
                    <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-4">
                      <div className="text-xs font-medium text-gray-400 uppercase tracking-widest col-span-2 mb-1">Bridging structure</div>
                      <Field label="Variable rate % p.a."><input className={inp} value={lender.bridgingRate} onChange={e => updateLender(i, 'bridgingRate', e.target.value)} /></Field>
                      <Field label="Loan term (months)"><input className={inp} value={lender.bridgingTerm} onChange={e => updateLender(i, 'bridgingTerm', e.target.value)} /></Field>
                      <Field label="Bridging loan amount"><NumberInput value={lender.bridgingLoanAmount} onChange={v => updateLender(i, 'bridgingLoanAmount', v)} placeholder="e.g. 800,000" /></Field>
                      <Field label="Estimated interest"><input className={inp} value={lender.estimatedInterest} onChange={e => updateLender(i, 'estimatedInterest', e.target.value)} placeholder="e.g. $12,000" /></Field>
                      <Field label="Establishment fee"><NumberInput value={lender.establishmentFee} onChange={v => updateLender(i, 'establishmentFee', v)} /></Field>
                      <Field label="Monthly fee"><NumberInput value={lender.monthlyFee} onChange={v => updateLender(i, 'monthlyFee', v)} /></Field>
                      <Field label="Doc processing fee"><NumberInput value={lender.docProcessingFee} onChange={v => updateLender(i, 'docProcessingFee', v)} /></Field>
                    </div>
                  ) : (
                    <div className="border-t border-gray-100 pt-4">
                      {/* RATE MODULES AS CHIPS, WITH A PANEL PER TICKED ONE.
                          docs/approved-looks/mods.html, layout 3 - the one Fabio
                          picked. Four stacked boxes, three of them usually empty,
                          pushed everything below them off the screen. The ticks
                          now sit on one line and only a module that is ON opens a
                          panel. EVERY BOX IS THE ONE THAT WAS THERE. */}
                      {/* HIDDEN ONCE EVERY SPLIT CARRIES ITS OWN RATE.
                          15 Oct 2026. Fabio: "the loan splits, it's already
                          pre-filled from the BC. Why do I have rate modules at
                          the bottom?" Because they were built before the splits
                          were priced, and on a deal like his they are the same
                          numbers typed a second time. They still earn their
                          place when you want to show a client variable against
                          fixed, so they are offered rather than removed. */}
                      {lenderSplits.length > 0 && lenderSplits.every((x: any) => String(x?.rate || '').trim())
                        && !MODULES.some(({ key }) => (lender as any)?.[key]?.on) ? (
                        <button type="button" onClick={() => setShowModules(prev => ({ ...prev, [lender.id]: true }))}
                          className="text-[11.5px] text-brand-ink hover:underline mb-2">
                          Every split already has a rate &mdash; show rate modules anyway
                        </button>
                      ) : null}
                      <div className={`text-xs font-medium text-gray-400 uppercase tracking-widest mb-2 ${
                        lenderSplits.length > 0 && lenderSplits.every((x: any) => String(x?.rate || '').trim())
                        && !MODULES.some(({ key }) => (lender as any)?.[key]?.on)
                        && !showModules[lender.id] ? 'hidden' : ''}`}>
                        Rate modules <span className="normal-case tracking-normal text-gray-400">&mdash; tick the ones this product offers</span>
                      </div>
                      <div className={`flex flex-wrap gap-1.5 mb-3 ${
                        lenderSplits.length > 0 && lenderSplits.every((x: any) => String(x?.rate || '').trim())
                        && !MODULES.some(({ key }) => (lender as any)?.[key]?.on)
                        && !showModules[lender.id] ? 'hidden' : ''}`}>
                        {MODULES.map(({ key, label }) => (
                          // `relative` IS LOAD-BEARING. DO NOT DROP IT.
                          //
                          // 14 Oct 2026. Fabio: "the page keeps rolling, never
                          // did that", on the Lending Options tab only. The
                          // numbers off his own console:
                          //
                          //   body 930   the inner scroller, exactly one screen
                          //   doc  4834  the whole document
                          //
                          // The real content sits in that 930px scroller. The
                          // sr-only input below is position:absolute, and with
                          // no positioned ancestor its containing block was the
                          // document - so it landed 4833px down the PAGE,
                          // outside the scroller, and stretched the document to
                          // 4834. One almost entirely empty second scrollbar.
                          //
                          // This is the only sr-only in the app, which is why
                          // no other page did it. One word contains the input.
                          <label key={key} title={label}
                            className={`relative inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] cursor-pointer transition-colors ${
                              lender[key].enabled
                                ? 'border-info bg-info-bg text-info font-semibold'
                                : 'border-line bg-card text-muted hover:text-body'}`}>
                            <input type="checkbox" className="sr-only" aria-label={label} checked={lender[key].enabled} onChange={e => updateRateModule(i, key, 'enabled', e.target.checked)} />
                            <span aria-hidden className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center text-[9px] leading-none ${
                              lender[key].enabled ? 'border-info bg-info text-page' : 'border-field-line'}`}>
                              {lender[key].enabled ? '\u2713' : ''}
                            </span>
                            {label}
                          </label>
                        ))}
                      </div>
                      {MODULES.filter(m => lender[m.key].enabled).map(({ key, label, showIO, showFixed }) => (
                        <div key={key} className="border border-gray-100 rounded-lg p-3 mb-2 last:mb-0">
                          <div className="text-[12.5px] font-semibold text-ink mb-2">{label}</div>
                          <div className="grid grid-cols-4 gap-2">
                            <Field label="Rate % p.a."><input className={inp} value={lender[key].rate} onChange={e => updateRateModule(i, key, 'rate', e.target.value)} /></Field>
                            <Field label="Monthly repayment"><NumberInput value={lender[key].repayment} onChange={v => updateRateModule(i, key, 'repayment', v)} /></Field>
                            <Field label="Loan term (years)"><input className={inp} value={lender[key].loanTerm} onChange={e => updateRateModule(i, key, 'loanTerm', e.target.value)} /></Field>
                            {showIO && <Field label="IO period (years)"><select className={sel} value={lender[key].ioYears} onChange={e => updateRateModule(i, key, 'ioYears', e.target.value)}><option value="">— select —</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></Field>}
                            {showFixed && <Field label="Fixed for (years)"><select className={sel} value={lender[key].fixedYears} onChange={e => updateRateModule(i, key, 'fixedYears', e.target.value)}><option value="">— select —</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></Field>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            )
          })}

          {d.lenders.length < 3 && (
            <button onClick={addLender} className="w-full py-3 border border-dashed border-gray-300 rounded-xl text-sm text-gray-400 hover:border-brand hover:text-brand-ink transition">
              + Add another lender option
            </button>
          )}

          {/* ONE PRODUCT, AND WHY.
            *
            * 17 Nov 2026. The compliance notes carried this, in capitals,
            * inside a document that goes to a lender: "** ONLY ONE LENDER
            * OPTION RECORDED — there is not enough on this deal to write this
            * box. Please write it yourself. **" A broker deleted it and typed
            * the reason by hand on every file like it.
            *
            * Fabio: "if we are issuing a lending option that only has one
            * lender, we need to force my credit team to give me an answer,
            * because that answer then goes into the compliance notes."
            *
            * SO THIS ONE STOPS THE SEND, and it is the only thing in the notes
            * that does. Every other gap is a warning on the list above the
            * note. This is different because the answer has to exist BEFORE
            * the option goes out - that is the moment it is true and the
            * moment the person who knows it is sitting here. */}
          {oneProduct && (
            <div className={`rounded-xl border-2 p-5 ${
              needsReason ? 'border-chase-edge bg-chase-bg' : 'border-card-line bg-card'}`}>
              <div className="mb-1 text-xs font-medium uppercase tracking-widest text-gray-400">
                Only one product &mdash; why?
              </div>
              <p className="mb-3 text-[12.5px] leading-relaxed text-body">
                {needsReason ? ASK_FOR_IT
                  : 'This goes into the compliance notes word for word.'}
              </p>
              <div className="mb-3 flex flex-wrap gap-2">
                {WHY_ONE_LENDER.map(why => {
                  const on = d.oneLenderReason === why
                  return (
                    <button key={why} type="button"
                      onClick={() => { markDirty(ownRef.current, 'oneLenderReason'); setD({ ...d, oneLenderReason: on ? '' : why }) }}
                      className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold ${
                        on ? 'border-ink bg-ink text-page' : 'border-field-line bg-card text-ink hover:bg-page'}`}>
                      {why}
                    </button>
                  )
                })}
              </div>
              {/* ANYTHING ELSE, IN THEIR OWN WORDS. A broker explaining an
                * unusual deal is not improved by being paraphrased, so what
                * is typed here reaches the notes exactly as typed. */}
              <input className={inp}
                placeholder="Or type the reason — it goes into the compliance notes as written"
                value={WHY_ONE_LENDER.includes(d.oneLenderReason as any) ? '' : (d.oneLenderReason || '')}
                onFocus={() => focusField(ownRef.current, 'oneLenderReason')}
                onBlur={() => blurField(ownRef.current, 'oneLenderReason')}
                onChange={e => { markDirty(ownRef.current, 'oneLenderReason'); setD({ ...d, oneLenderReason: e.target.value }) }} />
            </div>
          )}

          {/* Recommendation */}
          <div className={`rounded-xl p-5 border-2 transition-all ${recommendedOption(d) && d.recommendationNote ? "bg-card border-green-200" : "bg-card border-chase-edge"}`}>
            <div className="flex items-center justify-between mb-4">
              <div className="text-xs font-medium text-gray-400 uppercase tracking-widest">Recommendation</div>
              {recommendedOption(d) && !d.recommendationNote && (
                <span className="text-xs text-chase bg-chase-bg border border-chase-edge rounded-lg px-2.5 py-1">⚠ Add why this product is in the client&#39;s best interests</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Field label="Recommended lender">
                <select className={sel} value={d.recommendedOptionId} onChange={e => {
                  // The OPTION, not the bank. Picking "Bankwest — Simple" out of
                  // two Bankwest rows used to save the word "Bankwest" and lose
                  // the rest. The name is kept beside the id because a lot of
                  // wording still reads it on its own.
                  const chosen = d.lenders.find(l => l.id === e.target.value)
                  setD({ ...d, recommendedOptionId: e.target.value, recommendedLender: chosen?.lenderName || '' })
                }}>
                  <option value="">Select recommended lender</option>
                  {d.lenders.filter(l => l.lenderName).map(l => <option key={l.id} value={l.id}>{l.lenderName} — {l.productName}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Recommendation paragraph">
              <textarea spellCheck="true" className={inp + ' min-h-[100px] resize-y'} value={d.recommendationNote}
              onFocus={() => focusField(ownRef.current, 'recommendationNote')}
              onBlur={() => blurField(ownRef.current, 'recommendationNote')}
              onChange={e => { markDirty(ownRef.current, 'recommendationNote'); setD({ ...d, recommendationNote: e.target.value }) }} placeholder="Based on your situation, I would recommend proceeding with..." />
              {(() => {
                const rec = recommendedOption(d)
                const mismatchedLender = rec && d.lenders.find(l =>
                  l.lenderName &&
                  l.lenderName !== rec.lenderName &&
                  d.recommendationNote.toLowerCase().includes(l.lenderName.toLowerCase()) &&
                  !d.recommendationNote.toLowerCase().includes(String(rec.lenderName || '').toLowerCase())
                )
                return mismatchedLender && (
                  <div className="mt-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-600">
                    Your note mentions {mismatchedLender.lenderName}, but you've selected {recommendedLabel(d)} as the recommended option — please confirm this is correct.
                  </div>
                )
              })()}
            </Field>
            <button onClick={generateRecommendation} disabled={generatingRec || !recommendedOption(d)} className="mt-2 text-sm text-brand-ink border border-brand rounded-lg px-4 py-2 hover:bg-info-bg transition disabled:opacity-40">
              {generatingRec ? 'Generating...' : '✦ AI draft recommendation'}
            </button>
            <button onClick={() => { setFlagOpen(v => !v); setFlagNote('') }}
              className="mt-2 ml-2 text-xs text-gray-400 hover:text-chase underline">Flag an issue</button>
            {loStyleNotes.length > 0 && (
              <span className="ml-2 text-[11px] text-gray-400">
                {loStyleNotes.length} style note{loStyleNotes.length === 1 ? '' : 's'} applied
              </span>
            )}
            {flagOpen && (
              <div className="mt-2 bg-chase-bg border border-chase-edge rounded-lg p-3">
                <textarea spellCheck="true" className={inp + ' min-h-[60px] resize-y bg-card'} autoFocus
                  placeholder="What was wrong with this recommendation?"
                  value={flagNote} onChange={e => setFlagNote(e.target.value)} />
                <div className="flex gap-2 mt-2">
                  <button onClick={submitFlag} disabled={flagSubmitting || !flagNote.trim()}
                    className="text-xs bg-chase text-white rounded-lg px-3 py-1.5 hover:opacity-90 disabled:opacity-40">
                    {flagSubmitting ? 'Submitting...' : 'Submit flag'}
                  </button>
                  <button onClick={() => { setFlagOpen(false); setFlagNote('') }}
                    className="text-xs text-gray-400 hover:text-gray-600">Cancel</button>
                </div>
              </div>
            )}
            {flagMsg && (
              <div className={`mt-2 text-xs ${flagMsg.startsWith('NOT SENT') ? 'text-red-600' : 'text-green-600'}`}>{flagMsg}</div>
            )}

            {/* "WHAT MADE THIS ONE HARD" USED TO SIT HERE.
              *
              * 14 Oct 2026. Removed. It asked the same question the handover
              * box asks when the BC is sent - a box built a day AFTER this one,
              * to replace it. The note at the top of components/Handover.tsx
              * says this version "was thrown out for exactly that reason", and
              * it never actually was. Fabio, finding it still on the page: "we
              * removed that when we added notes when sending BC and LO didnt
              * we?"
              *
              * THE WORDS MOVED, NOT JUST THE QUESTION. The two lists were not
              * the same thing twice - this one was detailed (Off the plan,
              * Self-employed under 2 yrs) and the handover's was general
              * (Servicing was tight), and lib/paco.ts only ever read this one.
              * So this list is now HARD in lib/handover-notes.ts, and deleting
              * the question here costs Paco nothing. */}
          {/* THE CLIENT'S DECISION, AT THE FOOT OF THE RECOMMENDATION IT IS ABOUT.
            *
            * Fabio, 3 Oct 2026: "clients decison tab dont like that it is at
            * bottom". It was the second last thing on the tab, under the
            * research. docs/approved-looks/lo.html draws it as the foot of the
            * recommendation card - option 3, which he picked.
            *
            * WHERE IT CAN BE CHANGED.
            *
            * Fabio, 25 Sep 2026: "how do we avoid this as this happens all the
            * time customers change their mind a button perhaps??"
            *
            * This question was only ever asked inside the box that opens when a
            * deal is moved to compliance - and that box also emails the client.
            * So the only way to correct the answer was to email them a second
            * time, which nobody was ever going to do. The answer sat as first
            * given, while the deal moved on around it.
            *
            * Out here it can be read and changed any day of the week, and
            * nothing is sent to anybody. The compliance tab follows it, and the
            * compliance notes go stale on their own the moment it changes,
            * because they are stamped with the lender they were written about.
            * See lib/client-agreement.ts. */}
          {/* WHY THE EXISTING LENDER IS STARRED, said on the screen where the
            * recommendation is made rather than left for somebody to work out.
            * 20 Oct 2026 - see whyTheExistingLender in lib/top-up.ts. The same
            * sentence is what the compliance pack uses. */}
          {isTopUp(d.bcTemplate) && existingLenderOn(bc, ff) && (
            <div className="mt-4 rounded-lg border border-info-edge bg-info-bg px-3.5 py-2.5">
              <div className="text-[12.5px] text-info leading-relaxed">
                <span className="font-semibold">This is a top up with {existingLenderOn(bc, ff)}.</span>{' '}
                {whyTheExistingLender(existingLenderOn(bc, ff))}
              </div>
              <div className="text-[11.5px] text-gray-500 mt-1 leading-relaxed">
                Compare the panel as usual. If you recommend somebody else, the loan is moving and the
                deal is a refinance rather than a top up &mdash; change the scenario on the BC so the
                compliance pack says what actually happened.
              </div>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-card-line">
            <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-4">The client&apos;s decision</div>

            {/* THEY ASKED TO TALK BEFORE PROCEEDING. 19 Oct 2026.
              *
              * The second button on the lending options email. The deal has NOT
              * moved and no lender has been recorded - see markWantsCall in
              * lib/proceed-flow.ts. The assigned broker has an email saying the
              * same thing, because Fabio's point on 19 Oct was that a flag
              * nobody is looking at is not a flag: "unless we see on the
              * portal, it doesn't flag the broker to go and have a look at it."
              *
              * It stays up until somebody records a decision below, which is
              * the job it is asking for. */}
            {deal.lo_wants_call && !d.clientAgreedLender && (
              <div className="rounded-lg p-3.5 border border-waiting-edge bg-waiting-bg mb-3">
                <div className="text-[13px] leading-relaxed text-waiting font-semibold">
                  {deal.lo_client_proceeded
                    ? 'The client says they pressed proceed by mistake'
                    : 'The client asked to talk it through before proceeding'}
                </div>
                <div className="text-xs text-gray-500 mt-1 leading-relaxed">
                  Pressed on their own page{deal.lo_wants_call_at ? ` ${dayMonth(deal.lo_wants_call_at, false)}` : ''}.
                  {deal.lo_client_proceeded
                    ? ' The deal has already moved to Compliance and has not been pulled back \u2014 that is yours to decide once you have spoken to them.'
                    : ' Nothing has moved and nothing has been submitted.'}
                  {' '}Call them, then record what they decided below.
                </div>
              </div>
            )}

            {decisionOpen || !d.clientAgreedLender ? (
              <div className={`rounded-lg p-3.5 border ${d.clientAgreedLender ? 'bg-page border-gray-100' : deal.lo_proceeded_lender ? 'bg-done-bg border-done-edge' : 'bg-chase-bg border-chase-edge'}`}>
                {/* THE CLIENT ANSWERED IT THEMSELVES, AND THIS BOX IS STILL THE
                  * ANSWER. 19 Oct 2026.
                  *
                  * lo_proceeded_lender is what the client confirmed on their own
                  * page - stronger evidence than anybody here ticking a box, and
                  * it is shown so nobody has to go looking for it.
                  *
                  * IT IS NOT WRITTEN INTO clientAgreedLender BY THE PORTAL. That
                  * field is what the compliance pack reads, every reader of it
                  * goes through lib/client-agreement.ts, and a regulated answer
                  * that appeared because a web page loaded is not an answer a
                  * person gave. So the evidence is put in front of the broker
                  * and the Yes beside it is one press. */}
                <div className={`text-[13px] leading-relaxed ${d.clientAgreedLender ? 'text-gray-500' : deal.lo_proceeded_lender ? 'text-done' : 'text-chase'}`}>
                  {!d.clientAgreedLender && (deal.lo_proceeded_lender
                    ? <><span className="font-semibold">&#10003; The client confirmed {deal.lo_proceeded_lender} themselves</span>
                        {deal.lo_proceeded_at ? <span className="text-gray-500"> on their own page, {dayMonth(deal.lo_proceeded_at, false)}</span> : null}
                        <span className="text-gray-500"> &mdash; </span></>
                    : <><span className="font-semibold">Not recorded</span> &mdash; </>)}
                  Did the client agree with <span className="font-semibold">{decisionLenderName(d) || 'the recommendation'}</span>?
                </div>
                <div className="flex gap-2 mt-2.5">
                  <button onClick={() => setD(prev => ({ ...prev, clientAgreedLender: 'Yes', clientChosenLender: '', clientChosenLenderOther: '', clientChosenLenderReason: '' }))}
                    className={`px-3 py-1.5 text-xs rounded-lg border ${d.clientAgreedLender === 'Yes' ? 'border-brand text-brand-ink bg-brand/5 font-medium' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                    Yes, they went with {decisionLenderName(d) || 'it'}</button>
                  <button onClick={() => setD(prev => ({ ...prev, clientAgreedLender: 'No' }))}
                    className={`px-3 py-1.5 text-xs rounded-lg border ${d.clientAgreedLender === 'No' ? 'border-brand text-brand-ink bg-brand/5 font-medium' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                    No, they chose someone else</button>
                </div>
                {d.clientAgreedLender === 'No' && (
                  <div className="mt-3 flex flex-col gap-2">
                    <select className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg bg-card" value={d.clientChosenLender}
                      onChange={e => setD(prev => ({ ...prev, clientChosenLender: e.target.value }))}>
                      <option value="">Select the lender the client chose</option>
                      {d.lenders.filter(l => l.lenderName).map((l, i) => <option key={i} value={l.lenderName}>{l.lenderName}</option>)}
                      <option value="__other__">Other (not previously considered)</option>
                    </select>
                    {d.clientChosenLender === '__other__' && (
                      <input className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg" placeholder="Lender name"
                        value={d.clientChosenLenderOther} onChange={e => setD(prev => ({ ...prev, clientChosenLenderOther: e.target.value }))} />
                    )}
                    <input className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg" placeholder="Why did they choose differently?"
                      value={d.clientChosenLenderReason} onChange={e => setD(prev => ({ ...prev, clientChosenLenderReason: e.target.value }))} />
                  </div>
                )}
                <div className="flex justify-end gap-2 mt-3">
                  {decisionOpen && (
                    // Puts back exactly what was there when the button was
                    // pressed. Half-changing a compliance answer and walking
                    // away is worse than not starting.
                    <button onClick={() => { if (decisionWas.current) setD(prev => ({ ...prev, ...decisionWas.current })); setDecisionOpen(false) }}
                      className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50">Cancel</button>
                  )}
                  <button disabled={!d.clientAgreedLender}
                    onClick={() => { setD(prev => ({ ...prev, clientDecisionAt: new Date().toISOString(), clientDecisionBy: me?.name || '' })); setDecisionOpen(false) }}
                    className="px-3 py-1.5 text-xs rounded-lg bg-ink text-page font-medium hover:opacity-90 disabled:opacity-40">Record it</button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4 rounded-lg p-3.5 bg-page border border-gray-100">
                <div className="text-[13.5px] leading-relaxed">
                  {d.clientAgreedLender === 'Yes' ? (
                    <span><span className="text-done font-bold mr-1">&#10003;</span>
                      The client agreed with <span className="font-semibold">{decisionLenderName(d) || 'the recommendation'}</span></span>
                  ) : (
                    <span>The client chose <span className="font-semibold">{d.clientChosenLender === '__other__' ? d.clientChosenLenderOther : d.clientChosenLender || 'another lender'}</span>
                      {decisionLenderName(d) ? <>, not the recommended {decisionLenderName(d)}</> : null}</span>
                  )}
                  {(d.clientChosenLenderReason || d.clientDecisionAt) && (
                    <div className="text-xs text-gray-400 mt-1">
                      {d.clientChosenLenderReason && <>&ldquo;{d.clientChosenLenderReason}&rdquo;</>}
                      {d.clientChosenLenderReason && d.clientDecisionAt && ' · '}
                      {d.clientDecisionAt && <>recorded {dayMonth(d.clientDecisionAt, false)}{d.clientDecisionBy ? ` by ${d.clientDecisionBy}` : ''}</>}
                    </div>
                  )}
                </div>
                <button onClick={() => {
                    decisionWas.current = {
                      clientAgreedLender: d.clientAgreedLender, clientChosenLender: d.clientChosenLender,
                      clientChosenLenderOther: d.clientChosenLenderOther, clientChosenLenderReason: d.clientChosenLenderReason,
                    }
                    setDecisionOpen(true)
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 whitespace-nowrap flex-shrink-0">
                  They changed their mind</button>
              </div>
            )}
          </div>

          </div>

          {/* Additional notes */}
          <div className="bg-card border border-gray-100 rounded-xl p-5">
            <div className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-4">Additional notes</div>
            <textarea spellCheck="true" className={inp + ' min-h-[80px] resize-y'} value={d.additionalNotes}
              onFocus={() => focusField(ownRef.current, 'additionalNotes')}
              onBlur={() => blurField(ownRef.current, 'additionalNotes')}
              onChange={e => { markDirty(ownRef.current, 'additionalNotes'); setD({ ...d, additionalNotes: e.target.value }) }} placeholder="e.g. Debt recycling wording, rate reduction requested..." />
          </div>

          {/* The internal notes box that used to sit here saved to the LO's own
              internalNotes field. The deal's notes are one field now, in the
              strip above the tabs. */}

          <div className="flex items-center justify-between">
            
            <button onClick={generateEmail} disabled={generating} className="bg-brand text-on-brand px-6 py-2.5 rounded-lg text-sm font-medium hover:opacity-90 transition disabled:opacity-50">
              {generating ? 'Generating email...' : 'Generate LO email'}
            </button>
          </div>
        </div>
      )}

      {activeTab === 'preview' && (
        <div>
          {freshness.state === 'figures-moved' && (
            <div className="mb-3 border border-chase-edge bg-chase-bg rounded-xl px-4 py-3.5 flex items-start gap-3">
              <span className="text-[15px] leading-none mt-[2px]">⚠</span>
              <div className="text-[13px] text-chase flex-1">
                <b className="text-ink">
                  {freshness.changes.length === 1 ? 'A figure has changed' : `${freshness.changes.length} figures have changed`} since this email was written.
                </b>
                <div className="mt-1.5">
                  {freshness.changes.map((c, i) => (
                    <div key={i} className="text-[12.5px]">{c}</div>
                  ))}
                </div>
                <div className="mt-1.5 text-[12.5px]">
                  The email below still has the old {freshness.changes.length === 1 ? 'number' : 'numbers'} — a rate or a
                  repayment is what the client decides on. Regenerating carries your own wording through and rebuilds the
                  rest. Nothing is blocked, and this clears itself once you do.
                </div>
              </div>
              <button onClick={generateEmail} disabled={generating}
                className="flex-none px-3 py-1.5 text-[12.5px] font-semibold rounded-lg bg-ink text-page disabled:opacity-50">
                {generating ? 'Regenerating…' : 'Regenerate email'}
              </button>
            </div>
          )}
          {freshness.state === 'stale' && (
            <div className="mb-3 border border-chase-edge bg-chase-bg rounded-xl px-4 py-3.5 flex items-start gap-3">
              <span className="text-[15px] leading-none mt-[2px]">⚠</span>
              <div className="text-[13px] text-chase flex-1">
                <b className="text-ink">This email was written for {loTemplateLabel(freshness.wasFor)}.</b>
                {' '}The deal is now on <b className="text-ink">{loTemplateLabel(freshness.nowOn)}</b>, so every
                card and note below is for a different deal. Regenerate before you send it — nothing is blocked, but
                this one is worth a look.
              </div>
              <button onClick={generateEmail} disabled={generating}
                className="flex-none px-3 py-1.5 text-[12.5px] font-semibold rounded-lg bg-ink text-page disabled:opacity-50">
                {generating ? 'Regenerating…' : 'Regenerate email'}
              </button>
            </div>
          )}
          {/* Was a fixed h-[800px] frame, so the email scrolled inside a box while
              the BC preview next door ran down the page. The frame stays - it is
              what keeps the portal's CSS out of the email - and measures itself.
              See components/EmailPreview.tsx. */}
          <div className="bg-card border border-gray-100 rounded-xl overflow-hidden">
            {emailHtml ? (
              <EmailPreview html={emailHtml} title={`Email preview \u2014 ${deal.deal_name}`} />
            ) : (
              <div className="p-8 text-center text-sm text-gray-400">Generate the email first to see a preview</div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
