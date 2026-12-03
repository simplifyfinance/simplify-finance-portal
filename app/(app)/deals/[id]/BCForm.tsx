'use client'
import OrderValuation from '@/components/OrderValuation'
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
import { dutyStateOf } from '@/lib/duty-state'
import { useFromTemplate } from '@/lib/deal-labels'
import { useState, useEffect, useRef } from 'react'
import { dayMonthYear, dayMonth, longDate } from '@/lib/same-date-everywhere'
import { supabase } from '@/lib/supabase'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import CurrencyInput from './CurrencyInput'
import { can } from '@/lib/permissions'
import { templateLabel } from '@/lib/templates'
import { auDate } from '@/lib/client-position'
import { PURPOSES, isDebtRecycling, limitCheck } from '@/lib/debt-recycling'
import { isComplexRefinance, canHaveManySecurities, canReleaseEquity,
         groupsOf } from '@/lib/complex-refinance'
import { figuresAfterScenarioChange, splitsAfterScenarioChange } from '@/lib/a-scenario-keeps-its-own-figures'
import { ffProperties, securitiesOf, securitiesWithPurchase, totalsOf, groupBySecurity,
         orphanSplits, canBuyAndRefinance, purchaseLoanOf,
        BEING_PURCHASED, BEING_PURCHASED_LABEL,
         lvrOf, pct, legacyAddress } from '@/lib/securities'
import { securityIdsOf } from '@/lib/securities'
import { autoTagSplits, findPurchaseSplit } from '@/lib/split-security-tag'
import { copyBeforeAsking } from '@/lib/send-again'
import { isInterestOnly } from '@/lib/deal-structure'
import { boxesFor, firstDischargedBalance } from '@/lib/security-figures'
import { tabsOf, canAdd, canSwap, swapTo, addScenario, removeScenario, whyNotDelete, renameLive,
         labelOf, scenarioCount, downstreamStarted, parkedOf } from '@/lib/bc-scenarios'
import { proceedCredit } from '@/lib/deal-status'
import { emailParagraphs, htmlToPlainText, copyHtmlAndPlain} from '@/lib/rich-text'
import { totalCost, fundsToContribute, constructionLvr, LAND_FUNDING } from '@/lib/construction'
import { SALE_PROCEEDS_USE, isSellAndBuild } from '@/lib/sale-build'
import { emailFreshness, needsAttention, notesAfterScenarioChange,
  emailAfterScenarioChange } from '@/lib/email-freshness'
import { missingForEmail, missingSentence } from '@/lib/bc-ready'
import { dealFigures } from '@/lib/deal-figures'
import { useLiveColumn } from '@/components/useLiveColumn'
import { newOwnership, focusField, blurField, markDirty, settleSaved, applyOwned } from '@/lib/field-ownership'
import { LMI_CAPITALISED, LMI_SETTLEMENT, lmiAmount, looksAlreadyCapitalised,
         lmiBySecurity, lmiTreatmentsDisagree } from '@/lib/lmi'
import { propertyChecklist } from '@/lib/property-checklist'
import { altLvrPurchase, altLvrEquity, altEstimatedRepayment, altNeedsLmi, altLmiUnanswered,
         loanFromDeposit, depositFromLoan } from '@/lib/alt-scenario'
import { repaymentMismatch, balancesDisagree, repaymentOf } from '@/lib/split-cards'
import { scenarioChangeCost, keepSplits, splitsAdded, type ChangeCost } from '@/lib/scenario-change'
import { useDraft } from '@/components/useDraft'
import DraftBanner from '@/components/DraftBanner'
import { money as fmtMoney } from '@/lib/money'
import { useSaveIndicator } from '@/components/useSaveIndicator'
import type { SaveStatus } from '@/lib/save-indicator'
import { useKeepalive } from '@/components/useKeepalive'
import { GUARANTORS } from '@/lib/family-pledge-copy'

// WORKED OUT, NOT TYPED.
//
// These seven are in the saved record but have no box and no setter - they are
// read off the fact find or calculated from other boxes every render, and they
// recompute themselves the moment anything they depend on lands. Merging them
// would be merging an answer rather than an input. Named here so the guard in
// lib/bc-fields.test.ts can tell "derived on purpose" from "somebody added a
// field and forgot it can be merged", which is the same silent failure that put
// thirteen fields in the database and none of them in the client email.
const BC_DERIVED = ['firstName', 'lastName', 'dependants', 'joint', 'incomeBase', 'lvrPercent', 'netProceeds',
                    'ccLimit', 'carLoan']

// A finished "client agreed" is not something to hide. It used to disappear the
// instant it was pressed, which made "already done" look exactly like "broken".
function agreedDay(v: any): string {
  if (!v) return ''
  const d = new Date(v)
  return isNaN(d.getTime()) ? '' : ' ' + dayMonth(d)
}

// Number('120,000') is NaN, so every comma-formatted salary annualised to zero
// and the BC's income figure came out short by the whole amount. The fact find
// stores money comma-formatted - readMoney is what reads it.

// The self-employed maths, the PAYG annualising and the per-applicant total all
// used to be written out again here, Number() fault and all. Two copies of a
// calculation is two places for it to be wrong, and fixing one would have left
// the other reporting zero. See lib/income-calculations.ts.

function buildHousingExpenseLine(app: any): string {
  const addresses: any[] = app?.addresses || []
  const current = addresses.find((a) => a.isCurrent)
  if (!current || !current.housingExpenseAmount) return ''
  if (current.residentialStatus === 'Renting') {
    return `Rent $${current.housingExpenseAmount}/${current.housingExpenseFrequency === 'Weekly' ? 'week' : 'month'}`
  }
  if (current.residentialStatus === 'Boarding') {
    return `Board $${current.housingExpenseAmount}/${current.housingExpenseFrequency === 'Weekly' ? 'week' : 'month'}`
  }
  return ''
}

// The properties and liabilities block now lives in lib/property-checklist.ts
// as propertyChecklist(). It was here, with no test on it, and reached the
// client carrying two facts out of eleven - and the loan status dropdown it
// printed had never matched a single one of its own three options.
//
// The income breakdown the email prints now lives in lib/income-calculations.ts
// as incomeBreakdownFor(). It was here, and it added bonus, commission, overtime
// and allowances into one "PAYG income" figure before the email ever saw them.

const TEMPLATES = [
  { id: 'refinance_equity', label: 'Refinance + equity release' },
  { id: 'top_up', label: 'Top up' },
  { id: 'top_up_purchase', label: 'Top up + purchase' },
  { id: 'refinance_only', label: 'Refinance only' },
  { id: 'oo_purchase', label: 'OO purchase' },
  { id: 'oo_lvr_compare', label: 'OO purchase — LVR comparison' },
  { id: 'investment_purchase', label: 'Investment purchase' },
  { id: 'investment_equity', label: 'Equity release + purchase' },
  { id: 'buy_sell', label: 'Buy / sell' },
  { id: 'fhb', label: 'First home buyer' },
  { id: 'bridging', label: 'Bridging loan' },
  { id: 'family_pledge', label: 'Family pledge' },
  { id: 'smsf', label: 'SMSF purchase' },
  { id: 'construction', label: 'Construction loan' },
  { id: 'debt_recycling', label: 'Debt recycling' },
  { id: 'complex_refinance', label: 'Complex refinance' },
  { id: 'custom', label: 'Custom (all fields)' },
]

const TEMPLATE_DEFAULTS: Record<string, any> = {
  refinance_equity: { splits: [{ label: 'Existing loan refinanced', amount: '', rate: '6.14', type: 'P&I' }, { label: 'Equity access', amount: '', rate: '6.14', type: 'P&I' }] },
  refinance_only: { splits: [{ label: 'Refinanced loan', amount: '', rate: '6.14', type: 'P&I' }] },
  // THE EXISTING LOAN IS A SPLIT, AND THAT IS THE WHOLE DESIGN.
  //
  // 20 Oct 2026. Everything downstream adds up the splits against a property -
  // the LVR, the LMI gate, the structure strip, the compliance pack. Leave the
  // loan that is already there out of the splits and all of them are wrong at
  // once: $500,000 + $300,000 against $1,000,000 reads 30% instead of 80%.
  // See lib/top-up.ts.
  top_up: { splits: [
    { label: 'Existing loan', amount: '', rate: '6.14', type: 'Interest only', ioYears: '5' },
    { label: 'Loan increase', amount: '', rate: '6.14', type: 'Interest only', ioYears: '5' },
  ] },
  top_up_purchase: { splits: [
    { label: 'Existing loan', amount: '', rate: '6.14', type: 'Interest only', ioYears: '5' },
    { label: 'Loan increase', amount: '', rate: '6.14', type: 'Interest only', ioYears: '5' },
    { label: 'New purchase', amount: '', rate: '6.39', type: 'Interest only', ioYears: '5' },
  ] },
  oo_purchase: { splits: [{ label: 'Owner-occupied loan', amount: '', rate: '6.14', type: 'P&I' }] },
  oo_lvr_compare: { splits: [{ label: '80% LVR option', amount: '', rate: '6.14', type: 'P&I' }, { label: '90% LVR option', amount: '', rate: '6.39', type: 'P&I' }] },
  investment_purchase: { splits: [{ label: 'Investment loan', amount: '', rate: '6.39', type: 'P&I' }] },
  investment_equity: { splits: [{ label: 'Existing loan refinanced', amount: '', rate: '6.14', type: 'P&I' }, { label: 'Equity access', amount: '', rate: '6.14', type: 'P&I' }, { label: 'New purchase', amount: '', rate: '6.39', type: 'P&I' }] },
  buy_sell: { splits: [{ label: 'End Debt', amount: '', rate: '6.14', type: 'P&I' }] },
  fhb: { splits: [{ label: 'Owner-occupied loan', amount: '', rate: '6.14', type: 'P&I' }] },
  bridging: { splits: [{ label: 'Bridging loan', amount: '', rate: '7.50', type: 'Interest only' }, { label: 'End loan', amount: '', rate: '6.14', type: 'P&I' }] },
  family_pledge: { splits: [{ label: 'Main loan', amount: '', rate: '6.14', type: 'P&I' }, { label: 'Guarantee portion', amount: '', rate: '6.14', type: 'P&I' }] },
  smsf: { splits: [{ label: 'SMSF loan', amount: '', rate: '7.20', type: 'P&I' }] },
  construction: { splits: [{ label: 'Land loan', amount: '', rate: '6.14', type: 'P&I' }, { label: 'Construction loan', amount: '', rate: '6.39', type: 'Interest only' }] },
  debt_recycling: { splits: [
    { label: 'Home', amount: '', rate: '6.14', type: 'P&I', purpose: 'owner_occupied' },
    { label: 'Investment', amount: '', rate: '6.39', type: 'Interest only', purpose: 'investment' },
  ] },
  // Two properties out of the box, because one is what the ordinary refinance
  // templates already do and two is the reason this scenario exists.
  complex_refinance: { splits: [
    { label: 'Home loan', amount: '', rate: '6.14', type: 'P&I', purpose: 'owner_occupied' },
    { label: 'Investment loan', amount: '', rate: '6.39', type: 'Interest only', purpose: 'investment' },
  ] },
}

// existingBalance: what is owed on THIS property today. Fabio, 16 Sep 2026, on a
// refinance carrying two splits: "each split is its own property and loan". The
// deal's own Existing loan balance in Scenario details is untouched and every
// other screen still reads that one - this is optional, per split, and only that
// split's card in the client email uses it. See lib/split-cards.ts.
// purpose / fundsUsedFor: what this split's money was used for - the one thing
// those scenarios' emails say about a split beyond its figures.
// property: complex refinance only. Which house the split is against, and what
// the whole email is grouped by. See lib/debt-recycling.ts, lib/complex-refinance.ts.
// securityId: WHICH HOUSE THIS SPLIT IS AGAINST, by the fact find property's own
// id. `property` is the old free-text address, kept so deals recorded before
// 12 Oct 2026 still read - it is never written to again. See lib/securities.ts
// for why an id and not an address.
type Split = { label: string; amount: string; rate: string; type: string; ioYears?: string; existingBalance?: string; deposit?: string; lmiApplicable?: string; lmi?: string; repayment?: string; interestCapitalised?: string; purpose?: string; fundsUsedFor?: string; property?: string; securityId?: string; staying?: boolean }

// WHICH SPLIT BUYS THE HOUSE - decided in lib/split-security-tag.ts, where the
// auto-tagger reads the same answer. 30 Oct 2026: it was written out here as
// well, the two copies drifted, and a purchase split with an empty label was
// edited by the panel and tagged by nothing.

type AltScenario = {
  label?: string
  id: string
  purchasePrice: string
  deposit: string
  depositSource: string
  stampDuty: string
  loanAmount: string
  rate: string
  repayment?: string
  type: string
  lmiApplicable: string
  lmi: string
  // Added 24 Sep 2026. `type` has been on this record since it was written and
  // was hard-set to P&I with no control to change it; `ioYears` and
  // `lmiTreatment` were never here at all. See lib/alt-scenario.ts.
  ioYears?: string
  lmiTreatment?: string
  ccPayoff: boolean
  ccPayoffAmount: string
  hecsPayoff: boolean
  hecsPayoffAmount: string
  carLoanPayoff: boolean
  personalLoanPayoff: boolean
  nonBankLender: boolean
  equityReleaseAmount?: string
}

const CONSTRUCTION_NOTE = 'Construction cost estimates are indicative only and subject to builder contracts and council approvals.'

const TEMPLATE_NOTES: Record<string, string[]> = {
  refinance_equity: [],
  refinance_only: [],
  oo_purchase: [],
  oo_lvr_compare: [],
  investment_purchase: ['We have assumed a minimum rental yield of 4% p.a. Please note, rental yield is a key component in determining your borrowing capacity for an investment purchase.'],
  investment_equity: ['We have assumed a minimum rental yield of 4% p.a. Please note, rental yield is a key component in determining your borrowing capacity for an investment purchase.'],
  buy_sell: [
    'This is your estimated borrowing capacity as of today and it can change by the time you are ready to apply.',
    'The figures used for the proposed sale are only estimated amounts. If you were to sell the property for less we would need to re-work your numbers.',
    'You will also need to ascertain if there are any further fees on the finalisation of your sale (e.g. Capital Gains Tax).',
  ],
  fhb: [],
  bridging: [
    'These are only estimates — if the valuation on your current property comes in lower than the expected sale price, we will need to re-work your numbers.',
    'Bridging loan interest is capitalised during the bridging period and will increase the total loan balance.',
  ],
  family_pledge: ['Family guarantee arrangements are subject to lender eligibility criteria and guarantor assessment.'],
  smsf: [
    'We have assumed a minimum rental yield of 4% p.a. Rental yield is a key component in determining your borrowing capacity for an investment purchase.',
    'Confirmation of your rollover amount to your SMSF is required.',
    'Please advise if you did NOT receive financial advice when setting up your SMSF.',
    'Please note, lenders will require you to obtain independent financial and legal advice at your own cost as you will be a guarantor on the application.',
  ],
  construction: [CONSTRUCTION_NOTE],
  // THE TAX LINE IS NOT OPTIONAL ON THIS ONE. Simplify Finance holds a credit
  // licence, not a tax agent registration - see lib/debt-recycling.ts.
  // The accountant line is NOT here. It is written into the structure card in
  // the email itself, under the figures it is about, because this is editable
  // text a broker can delete and that one is not ours to lose.
  complex_refinance: [
    'The existing split structure has been kept as it is. Combining splits, or redrawing from one for a different purpose, changes what that split was used for.',
  ],
  debt_recycling: [
    'Keeping each split to a single purpose is what allows the purpose of the borrowing to stay clear over time. Redrawing from a split, or paying one down and using it again for something else, changes what that split was used for.',
  ],
  custom: [],
}

// THE NOTES A SCENARIO PRE-FILLS, ONCE THE ANSWERS INSIDE IT ARE TAKEN INTO
// ACCOUNT. Only buy / sell has one: the three sale warnings either way, plus
// the construction caveat when the proceeds are funding a build. Everything
// else is its template's list unchanged.
function templateNotesFor(template: string, saleProceedsUse: string): string[] {
  const base = TEMPLATE_NOTES[template] || []
  if (isSellAndBuild({ template, saleProceedsUse })) return [...base, CONSTRUCTION_NOTE]
  return base
}

// NO AMBER. lib/colours.ts: four status colours, each meaning one thing, and
// amber is deliberately absent - it measured 1.2 out of 100 from the chase red
// to a red-green colourblind reader, which is another way of writing
// "identical". It was doing two jobs here. "Not filled in yet" is now an empty
// dashed box, because empty already says unfinished. "Needs your attention"
// wears the chase wash, the same as a card that needs you on the board.
// Fabio, 3 Oct 2026: "I dont like the amber ... didnt we stop that??"
const inputCls = "px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-brand bg-field w-full"
function fieldCls(value: string) {
  return value && value.trim() && value !== '0'
    ? "px-2.5 py-1.5 text-sm border border-green-200 rounded-lg focus:outline-none focus:border-brand bg-field w-full"
    : "px-2.5 py-1.5 text-sm border border-dashed border-field-line rounded-lg focus:outline-none focus:border-brand bg-page w-full"
}
import { buysNothing, BUYING_TEMPLATES as SHARED_BUYING_TEMPLATES } from '@/lib/buying'
import { offersAnalysis, whyNotOffered, analyse, analysedBalance, releasedAlongside,
         currentRateOf, refinancedSplit, yearsAndMonths } from '@/lib/repayment-analysis'
import { isTopUp, increaseFor, lendingAgainst, limitDisagreement, splitsForSecurity } from '@/lib/top-up'
import { offsetIsOn, toggleOffset, offsetsAfterRemoving } from '@/lib/offset-splits'
import { PROPERTY_SUBTYPES } from '@/lib/fact-find-options'
import { annualIncomeOfApplicant, incomeBreakdownFor } from '@/lib/income-calculations'
import { newGuard, saveGuarded } from '@/lib/save-conflict'
import { readMoney, formatAsTyped, money, moneyOrBlank } from '@/lib/money'

const selectCls = "px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-brand bg-field w-full"

// One copy, in lib/money.ts. This was written out identically here and in the
// other form.
const formatNumber = formatAsTyped

// The scenarios that carry a loan being paid out. Same list the "Existing loan
// balance" field is shown for, named once so the field and the auto-fill cannot
// drift apart - they already had, which is how a purchase ended up holding one.
// The scenarios where something is being bought, and so where "house or
// strata" is a question with an answer.
//
// 20 Oct 2026. This was a second copy of lib/buying.ts BUYING_TEMPLATES, and it
// did not get top_up_purchase when the shared one did - so the form stopped
// asking house or strata on a scenario that buys a house. Two lists of the same
// fact, free to disagree, which is the whole reason lib/buying.ts exists.
const BUYING_TEMPLATES = SHARED_BUYING_TEMPLATES as readonly string[]

const REFINANCING_TEMPLATES = ['refinance_equity', 'refinance_only', 'investment_equity', 'buy_sell', 'bridging', 'debt_recycling', 'complex_refinance']

// WHAT THE CARD UNDER THE TEMPLATE BUTTONS IS ABOUT.
//
// 29 Oct 2026. Fabio, on a Buy / sell: it "asks 'property being refinanced'...
// same box for being sold and purchased so sentence needs to match the
// intention of the boxes in that section."
//
// Nothing is refinanced on a buy and sell. That card holds the sale - expected
// price, agent fees, net proceeds - and the purchase - suburb, property type,
// price, stamp duty - in one place, so it is named after both, because it is
// both. The existing loan balance in it is the loan on the house being sold.
//
// EMPTY WHERE EACH PROPERTY CARRIES ITS OWN FIGURES. 15 Oct 2026: once the
// securities are ticked, what is left in the card belongs to the loan rather
// than to a house, and a heading naming one house is a lie about what it holds.
function scenarioBoxHeading(template: string, manySecurities: boolean): string {
  if (manySecurities) return ''
  if (template === 'buy_sell') return 'Sale and purchase'
  return REFINANCING_TEMPLATES.includes(template) ? 'Property being refinanced' : 'Scenario details'
}


const STATES = ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT'] as const

// THE LABEL IS ATTACHED TO THE BOX, NOT JUST SITTING ABOVE IT.
//
// This drew a <label> as a sibling of the input, which looks identical and means
// nothing: the box has no name. A screen reader announces "edit text, blank",
// and on 9 Sep 2026 the browser check could not find the broker summary notes at
// all - it went looking for the box labelled "Broker summary notes" and there
// wasn't one, only some grey text that happened to be above it.
//
// Wrapping the input in the label attaches the two, for everybody: assistive
// software, the robot, and anyone clicking a caption expecting the cursor to
// land in the field under it.
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-gray-500">{label}</span>
      {children}
    </label>
  )
}

function NumberInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const cls = value && value.trim() && value !== '0'
    ? "pl-5 pr-2.5 py-1.5 text-sm border border-green-200 rounded-lg focus:outline-none focus:border-brand bg-field w-full"
    : "pl-5 pr-2.5 py-1.5 text-sm border border-dashed border-field-line rounded-lg focus:outline-none focus:border-brand bg-page w-full"
  return (
    <div className="relative">
      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">$</span>
      <input className={cls} placeholder={placeholder} value={value}
        onChange={e => onChange(formatNumber(e.target.value))} />
    </div>
  )
}

type BCFormProps = { deal: any; whoElseHere?: string; me?: { id?: string | null; name?: string | null }; onDataChange?: (d: any) => void; onStageChange?: (stage: string) => void; userRole?: string; onSaveStatus?: (s: SaveStatus) => void }

// WHY THIS FORM NEVER REBUILDS ITSELF.
//
// For a few hours on 7 Sep 2026 it did. Unlike the other three tabs this form
// does not hold its record in one piece of state - it is fifty odd useStates,
// all seeded from bc_data when the component first runs - so the only way to
// show a version somebody else had saved was to build the whole form again from
// it, by changing its key.
//
// That is the one and only thing in this file with the power to replace every
// field at once, and on the morning it existed, Alexis_Janes_INV_Preapp_2026
// lost a finished BC. I could not prove it was this, and that is exactly the
// reason it is gone: nothing else here could empty a form in one go, BC does not
// need it - it shows the banner and asks the person to reload, which is what it
// did for weeks without incident - and no diagnosis is worth a second deal.
//
// If BC is ever to merge like the other three, it needs one piece of state
// first. Not a remount.
export default function BCForm({ deal, onDataChange, onStageChange, userRole, onSaveStatus, whoElseHere, me }: BCFormProps) {
  // The database is the only store. No browser-side copy and no fallback: a per-browser
  // cache keyed only by deal id showed one user another user's state, and an empty cache
  // rendered a blank form that the autosave then wrote back over the real record.
  // bc_data arrives on the deal prop, already fetched server-side.
  const s = (deal.bc_data && Object.keys(deal.bc_data).length > 0) ? deal.bc_data : {}
  const ff = deal.fact_find_data || {}
  const ffApp = (ff.applicants || [])[0] || {}
  const ffApp2 = (ff.applicants || [])[1] || {}
  const ffLiabs: any[] = ff.liabilities || []

  const [activeTab, setActiveTab] = useState<'form' | 'preview'>('form')
  // UNTICKED UNTIL SOMEBODY TICKS IT BACK.
  //
  // 10 Nov 2026. Fabio: "when I untick the box saying I don't need it it is
  // taking off html which is great but when I refresh the deal card it comes
  // back!" It did. This was state that died with the page, on purpose -
  // dropping a question said "not in this one", not "the answer is known".
  //
  // The reasoning was sound and the behaviour was not. A broker who has just
  // read the fact find knows things the portal cannot see, and making them say
  // so again after every refresh taught them the list was noise. It is saved
  // with everything else on the tab now.
  //
  // THE ROW DOES NOT DISAPPEAR. It stays on the list, unticked, with its reason
  // showing - so a gap nobody has filled is never invisible, and putting it
  // back is one click. See components/WhatWeStillNeed.tsx.
  const [questionsDropped, setQuestionsDropped] = useState<string[]>(
    Array.isArray(s.questionsDropped) ? s.questionsDropped : [])
  const [template, setTemplate] = useState(s.template || 'oo_purchase')
  const [splits, setSplits] = useState<Split[]>(s.splits || TEMPLATE_DEFAULTS['oo_purchase'].splits)
  const firstName = ffApp.firstName || deal.clients?.first_name || ''
  const lastName = ffApp.lastName || deal.clients?.last_name || ''
  const dependants = ff.dependants || '0'
  const joint = ff.applicants?.length > 1 ? 'Yes' : 'No'
  // THE BC'S INCOME IS THE FACT FIND'S INCOME. Worked out every time, not
  // remembered.
  //
  // These were pieces of state, seeded from bc_data if it had anything and
  // otherwise from the fact find. Nothing on this form can change them - there
  // is no box for them and nothing ever calls a setter - so the only thing that
  // seeding achieved was to FREEZE the figure the first time somebody opened the
  // BC. Correct an income in the fact find afterwards and the BC kept the old
  // one for ever, on every total, every client email and every set of notes,
  // with nothing on screen to say the two disagreed.
  //
  // And the total was added up with Number(), which this codebase has been bitten
  // by more than any other single thing: Number('146,380') is NaN, and NaN || 0
  // is zero. readMoney is the one way money is read here. See lib/money.ts.
  const incomeApplicant1 = String(annualIncomeOfApplicant(ffApp) || '')
  const incomeApplicant2 = String(annualIncomeOfApplicant(ffApp2) || '')
  const incomeBase = (readMoney(incomeApplicant1) ?? 0)
    + (joint === 'Yes' ? (readMoney(incomeApplicant2) ?? 0) : 0)
  const [incomeOther, setIncomeOther] = useState(s.incomeOther || '')
  const [incomeRental, setIncomeRental] = useState(s.incomeRental || '')
  // THE LAST TWO FROZEN COPIES, THAWED.
  //
  // These were seeded off the fact find the first time anybody opened the BC and
  // then never looked again - so paying out a car loan, or dropping a card limit
  // from $15,000 to $10,000, left the BC and the compliance notes quoting the
  // old figure for the life of the deal. No box on this form ever set them; the
  // seeding was the only thing that ever wrote them.
  //
  // Exactly the fault that made Alexis Janes's income read $146,380 on the fact
  // find and $0 everywhere else. The income was fixed on 8 Sep by reading it
  // live every time instead of remembering it. These are the last two.
  const ccLimit = String(ffLiabs.find((l: any) => l.liabilityType === 'Credit card')?.limitAmount || '')
  const carLoan = String(ffLiabs.find((l: any) => l.liabilityType === 'Car loan')?.repaymentAmount || '')
  // personalLoan, hecs, health and living used to sit here too, each copying a
  // figure off the fact find the first time somebody opened this tab and then
  // never looking again. They had no box on this form and nothing read them.
  //
  // They are the losing half of a duplication that was already settled: the
  // "Based on your numbers" box in the client email builds those lines from the
  // fact find liabilities every time it is generated - Credit card, Car loan,
  // Personal loan, HECS, Health Insurance - correctly formatted and never
  // frozen. See propertyChecklist in lib/property-checklist.ts, and the note in
  // app/api/generate-email/route.ts saying these were cut from the email for
  // double-counting. The storage outlived them by a few months.
  //
  // Living expenses are not a BC figure at all. Fabio, 8 Sep 2026.
  const [suburb, setSuburb] = useState(s.suburb || '')
  // HIDING THE BOX IS NOT ENOUGH - THE VALUE HAS TO BE RIGHT.
  //
  // 29 Oct 2026. Everything downstream reads `propertyType`: the broker notes,
  // the compliance wording, the documents list. Hiding the dropdown on an
  // investment purchase while leaving 'Owner-occupied' sitting underneath it
  // would be the Nader fault exactly - a field nobody can see, carrying a guess,
  // printing itself onto a client's document.
  //
  // So where the template answers it, the template IS the answer.
  const [propertyTypeTyped, setPropertyType] = useState(s.propertyType || '')
  const propertyType = useFromTemplate(template) || propertyTypeTyped
  // HOUSE OR STRATA, for the property being bought. The document checklist has
  // wanted this since it was written: without it, insurance evidence goes on
  // every purchase to be safe, and the checklist has to explain that it is only
  // there because nobody said. A house needs it; a unit or townhouse does not.
  const [purchasePropertySubtype, setPurchasePropertySubtype] = useState(s.purchasePropertySubtype || '')
  const [purchasePrice, setPurchasePrice] = useState(s.purchasePrice || '')
  const [deposit, setDeposit] = useState(s.deposit || '')
  const [depositSource, setDepositSource] = useState(s.depositSource || '')
  const [stampDuty, setStampDuty] = useState(s.stampDuty || '')
  // Duty is a state tax and the rates differ, so the email has to say which one
  // it is. It was printed as NSW for everybody, which was wrong the moment a
  // client bought anywhere else.
  // THROUGH dutyStateOf, SO AN OLD DEAL HEALS ITSELF. Deals written while the
  // New purchase box was labelled "State" have their state sitting in the suburb
  // field. Reading it through lib/duty-state.ts means the dropdown opens on the
  // right answer instead of blank, and the next save puts it where it belongs.
  // Nothing is rewritten behind anybody's back - somebody has to save the deal.
  const [dutyState, setDutyState] = useState(dutyStateOf(s))
  const [existingLoanBal, setExistingLoanBal] = useState(s.existingLoanBal || '')

  // WHERE $1279283.98 CAME FROM.
  //
  // This filled itself from the fact find and got three things wrong at once. It
  // took properties[0].loans[0] - the first loan on the first property, whether
  // or not this deal touches it. It ran on EVERY scenario, so Chapman's OO
  // purchase quietly carried the balance of the home they are selling, in a box
  // the purchase form does not even display - and funds to complete then read
  // that as debt being refinanced and called a plain purchase mixed. And it
  // stored the raw string, so a balance the fact find held as 1279283.98 was
  // printed straight into a client's email with no commas and stray cents,
  // because everything else in this form arrives via NumberInput and is already
  // formatted.
  //
  // Now: only on a scenario that actually refinances, only from a loan the fact
  // find says is going at settlement, and formatted the way every other figure
  // here is.
  //
  // AND IT HAD NEVER ONCE FIRED. 29 Oct 2026. It waited for a loan marked "To
  // be refinanced". The fact find's dropdown offers Ongoing, Refinance and To
  // be paid out - that phrase is not one of them and never has been, so this
  // box has been typed by hand on every refinance the portal has ever done.
  // The words are decided in lib/security-figures.ts now, beside the three
  // boxes on the securities block that ask the same question.
  useEffect(() => {
    if (existingLoanBal) return
    if (!REFINANCING_TEMPLATES.includes(template)) return
    const found = firstDischargedBalance(ff.properties)
    if (found) setExistingLoanBal(formatNumber(String(found)))
  }, [ff.properties, template])
  const [newPurchasePrice, setNewPurchasePrice] = useState(s.newPurchasePrice || '')
  const [newPurchaseDeposit, setNewPurchaseDeposit] = useState(s.newPurchaseDeposit || '')
  const [newPurchaseSuburb, setNewPurchaseSuburb] = useState(s.newPurchaseSuburb || '')
  const [newPurchasePropertyType, setNewPurchasePropertyType] = useState(s.newPurchasePropertyType || 'Owner-occupied')
  const [newPurchaseDepositSource, setNewPurchaseDepositSource] = useState(s.newPurchaseDepositSource || '')
  const [newPurchaseStampDuty, setNewPurchaseStampDuty] = useState(s.newPurchaseStampDuty || '')
  const [newPurchaseLoanTerm, setNewPurchaseLoanTerm] = useState(s.newPurchaseLoanTerm || '30')

  function handleNewPurchasePriceChange(val: string) {
    setNewPurchasePrice(val)
    const price = parseFloat(val.replace(/,/g, '')) || 0
    const dep = parseFloat(newPurchaseDeposit.replace(/,/g, '')) || 0
    const sd = parseFloat((newPurchaseStampDuty || '0').replace(/,/g, '')) || 0
    if (dep > 0) {
      setNewPurchaseSplitField('amount', formatNumber(Math.max(0, Math.round(price - (dep - sd))).toString()))
    }
  }

  function handleNewPurchaseDepositChange(val: string) {
    setNewPurchaseDeposit(val)
    const price = parseFloat(newPurchasePrice.replace(/,/g, '')) || 0
    const dep = parseFloat(val.replace(/,/g, '')) || 0
    const sd = parseFloat((newPurchaseStampDuty || '0').replace(/,/g, '')) || 0
    if (price > 0) {
      setNewPurchaseSplitField('amount', formatNumber(Math.max(0, Math.round(price - (dep - sd))).toString()))
    }
  }

  // THE PURCHASE LOAN IS FOUND, NOT COUNTED TO.
  //
  // 20 Oct 2026. This was splits[2] everywhere, which held while the only
  // scenario with a purchase panel always had exactly three splits in a fixed
  // order. Top up + purchase breaks that the moment "Added to the current loan"
  // collapses two splits into one - the purchase is then splits[1], and every
  // field in the panel would have been writing into the topped-up loan.
  //
  // THE TAG BEATS THE LABEL BEATS THE POSITION, the same order lib/securities.ts
  // uses in purchaseLoanOf. Position is last so deals saved before the tag
  // existed still find theirs.
  function setNewPurchaseSplitField(field: string, val: string) {
    setSplits(prev => {
      const next = [...prev]
      let i = findPurchaseSplit(next)
      if (i < 0) {
        next.push({ label: 'New purchase', amount: '', rate: '6.39', type: 'P&I',
                    securityId: BEING_PURCHASED } as any)
        i = next.length - 1
      }
      // WHAT THIS PANEL EDITS IS THE PURCHASE. It said so only on a split it
      // had just created, so a deal whose third split already existed never
      // carried the tag - and then nothing downstream knew the house it buys
      // is the security. 30 Oct 2026.
      next[i] = { ...next[i], [field]: val, securityId: BEING_PURCHASED } as any
      return next
    })
  }

  function handleNewPurchaseStampDutyChange(val: string) {
    setNewPurchaseStampDuty(val)
    const price = parseFloat(newPurchasePrice.replace(/,/g, '')) || 0
    const dep = parseFloat(newPurchaseDeposit.replace(/,/g, '')) || 0
    const sd = parseFloat((val || '0').replace(/,/g, '')) || 0
    if (price > 0 && dep > 0) {
      setNewPurchaseSplitField('amount', formatNumber(Math.max(0, Math.round(price - (dep - sd))).toString()))
    }
  }

  function handleExistingLoanBalChange(val: string) {
    setExistingLoanBal(val)
    if (['refinance_equity', 'refinance_only', 'investment_equity'].includes(template)) {
      setSplits(prev => prev.map((sp, idx) => idx === 0 ? { ...sp, amount: formatNumber(val) } : sp))
    }
  }

  // THE BOX AND THE SPLIT ARE ONE FIGURE. 20 Oct 2026.
  //
  // Fabio, looking at a top up with 200,000 in the split and the increasing-by
  // box empty: "is the increasing box suppose to say something?" It was, and
  // nothing was keeping the two in step - the same link handleEquityReleaseChange
  // below has drawn for a refinance since the day that scenario was built.
  //
  // TWO FIGURES FOR ONE THING IS THE FAULT THIS PORTAL KEEPS PAYING FOR. The
  // LVR, the LMI gate and the submission notes all read the securities; the
  // client email and the deal structure read the splits. Let them drift and
  // one screen tells a client $200,000 while another tells a lender nothing.
  function setIncreaseOn(id: string, val: string) {
    setSecurityIncreases({ ...securityIncreases, [id]: val })
    if (!isTopUp(template)) return
    // The increase split for THIS security. Matched on the security and the
    // label, so a deal with three properties puts the figure on the right one.
    setSplits(prev => {
      const i = prev.findIndex(sp => String(sp.securityId || '') === id
        && /increase/i.test(String(sp.label || '')))
      if (i < 0) return prev
      return prev.map((sp, idx) => idx === i ? { ...sp, amount: formatNumber(val) } : sp)
    })
  }

  // ONE FACILITY OR TWO, AND THE SPLITS FOLLOW THE BUTTON.
  //
  // 20 Oct 2026. Fabio, asked whether these controls had a purpose: the merge
  // button changed the client email's boxes and nothing else. His own rule, the
  // same day: "if we add into the current split, let's estimate the repayments,
  // which is the 500 plus the 300. But if we mark it as a second split, then we
  // can do the repayments just on that split." The repayment comes off the
  // splits, so until this existed pressing the button never moved it - a
  // difference of $2,558 a month on his example, on a client's screen.
  //
  // RATES ARE CARRIED ACROSS, which is what he asked for when he chose this
  // over warning him and leaving it alone. The figures all come from boxes he
  // has already filled in; only the shape of the splits is rewritten.
  //
  // NOTHING THAT IS NOT BEING TOPPED UP IS TOUCHED. The purchase split on a top
  // up + purchase, and anything pointed at a property that is not ticked, are
  // kept exactly as they are and put back after.
  function applyIncreaseMerged(merged: boolean) {
    setIncreaseMerged(merged)
    if (!isTopUp(template)) return
    setSplits(prev => {
      const ids = securityIds.map(String).filter(Boolean)
      if (ids.length === 0) return prev
      const props = ffProperties(ff)
      const mine = (id: string) => prev.filter(sp => String(sp.securityId || '') === id)
      const rebuilt: Split[] = []
      for (const id of ids) {
        const had = mine(id)
        // The rate to carry is the one on the new money where there is one,
        // because that is the rate somebody last thought about. The existing
        // loan's own rate is kept separately so a merge does not overwrite it
        // with the increase's rate and an unmerge cannot get it back.
        const newMoney = had.find(x => !x.staying) || had[0]
        const old = had.find(x => x.staying)
        const address = String(props.find((x: any) => String(x?.id) === id)?.address || '')
        const num = (v: any) => parseFloat(String(v || '0').replace(/[^0-9.]/g, '')) || 0
        rebuilt.push(...splitsForSecurity({
          id, address,
          balance: num(securityBalances[id]),
          // Read straight off the boxes rather than through buildBcData(),
          // which is declared further down this component. The tick wins over
          // the figure here exactly as increaseFor does in lib/top-up.ts.
          increase: securityDollarForDollar[id] ? 0 : num(securityIncreases[id]),
          dollarForDollar: !!securityDollarForDollar[id],
        }, {
          merged,
          rate: newMoney?.rate || '6.14',
          type: newMoney?.type || 'Interest only',
          ioYears: newMoney?.ioYears || '5',
          existingRate: old?.rate,
          existingIoYears: old?.ioYears,
        }).map(x => ({
          // THE PURPOSE SURVIVES THE REBUILD. lib/top-up.ts builds the shape of
          // the splits; it has never held what the money is for. Dropped here,
          // purposeSummary() comes back empty and the submission notes refuse to
          // write at all - "No split has a purpose recorded" - because somebody
          // pressed a layout button.
          ...x,
          purpose: newMoney?.purpose || old?.purpose,
          fundsUsedFor: newMoney?.fundsUsedFor || old?.fundsUsedFor,
        })) as Split[])
      }
      const untouched = prev.filter(sp => !ids.includes(String(sp.securityId || '')))
      return [...rebuilt, ...untouched]
    })
  }

  function handleEquityReleaseChange(val: string) {
    setEquityRelease(val)
    if (['refinance_equity', 'investment_equity'].includes(template)) {
      setSplits(prev => prev.map((sp, idx) => idx === 1 ? { ...sp, amount: formatNumber(val) } : sp))
    }
  }

  const [salePrice, setSalePriceRaw] = useState(s.salePrice || '')
  const [agentFees, setAgentFeesRaw] = useState(s.agentFees || '')
  const [additionalSavings, setAdditionalSavingsRaw] = useState(s.additionalSavings || '')

  function recomputeDeposit(sp: string, af: string, sav: string) {
    const spN = parseFloat(sp.replace(/,/g, '')) || 0
    const afN = parseFloat(af.replace(/,/g, '')) || 0
    const elN = parseFloat(existingLoanBal.replace(/,/g, '')) || 0
    const savN = parseFloat(sav.replace(/,/g, '')) || 0
    const net = Math.max(0, Math.round(spN - afN - elN))
    setDeposit(formatNumber((net + savN).toString()))
  }

  function setSalePrice(val: string) { setSalePriceRaw(val); recomputeDeposit(val, agentFees, additionalSavings) }
  function setAgentFees(val: string) { setAgentFeesRaw(val); recomputeDeposit(salePrice, val, additionalSavings) }
  function setAdditionalSavings(val: string) { setAdditionalSavingsRaw(val); recomputeDeposit(salePrice, agentFees, val) }

  const netProceeds = (() => {
    const spN = parseFloat(salePrice.replace(/,/g, '')) || 0
    const afN = parseFloat(agentFees.replace(/,/g, '')) || 0
    const elN = parseFloat(existingLoanBal.replace(/,/g, '')) || 0
    return Math.max(0, Math.round(spN - afN - elN))
  })()
  const [propertyValue, setPropertyValue] = useState(s.propertyValue || '')
  const [equityRelease, setEquityRelease] = useState(s.equityRelease || '')
  const [lvr, setLvr] = useState(s.lvr || '80%')
  const [lvrCustom, setLvrCustom] = useState(s.lvrCustom || '')
  const [lmi, setLmi] = useState(s.lmi || '')
  const [lmiApplicable, setLmiApplicable] = useState(s.lmiApplicable || '')
  // Capitalised onto the loan, or paid at settlement. Empty means nobody has
  // said - which is its own answer everywhere downstream. See lib/lmi.ts.
  const [lmiTreatment, setLmiTreatment] = useState(s.lmiTreatment || '')
  const [loanTerm, setLoanTerm] = useState(s.loanTerm || '30')
  const [fhog, setFhog] = useState(s.fhog || '')
  const [guarantorName, setGuarantorName] = useState(s.guarantorName || '')
  const [bridgingPeriod, setBridgingPeriod] = useState(s.bridgingPeriod || '')
  // TYPED, NEVER WORKED OUT. Fabio, 30 Sep 2026: "I want just a box labeleld
  // Peak Debt where the team adds the figures (system dont check)". Same rule
  // as the construction repayments - the person writing the deal knows the real
  // figure, and a calculated one is a guess wearing a decimal point.
  const [peakDebt, setPeakDebt] = useState(s.peakDebt || '')
  // THE CONTAINER THE WHOLE DEBT RECYCLING EMAIL IS DRAWN AROUND. Typed, never
  // worked out: on a restructure the limit is a fact the lender sets, and the
  // splits inside it are what the broker is deciding. See lib/debt-recycling.ts.
  const [totalLimit, setTotalLimit] = useState(s.totalLimit || '')
  // WHICH SPLIT THE OFFSET IS ATTACHED TO. Not a detail: against an investment
  // split it reduces interest on borrowing the client may be claiming, against
  // the owner-occupied one it reduces interest on the portion with no investment
  // purpose behind it. Held as that split's label - see offsetSplitLabel().
  // A LIST. Shipped this morning as one choice; a client can hold offsets against
  // several splits. The single value is still read so a deal saved in between
  // keeps its answer - see offsetSplitLabels().
  // THE LIMIT APPROVED AGAINST EACH PROPERTY, keyed by its address. A property
  // can be approved for more than is drawn at settlement, and a client told the
  // drawn figure with no limit beside it cannot see what is still available.
  const [propertyLimits, setPropertyLimits] = useState<Record<string, string>>(
    (s.propertyLimits && typeof s.propertyLimits === 'object') ? s.propertyLimits : {})

  // WHICH PROPERTIES THIS LOAN IS SECURED BY, and what is approved against each.
  //
  // 12 Oct 2026. Ticked from the fact find and held by id. Before this there was
  // no field saying which of a client's properties were security at all, so the
  // total security value - and therefore the real LVR - could not be worked out.
  // See lib/securities.ts.
  const [securityIds, setSecurityIds] = useState<string[]>(
    Array.isArray(s.securityIds) ? s.securityIds.map(String) : [])
  // WHAT IS OWED ON EACH SECURITY, AND WHAT IS COMING OUT OF IT.
  //
  // 15 Oct 2026. Fabio, on a deal refinancing two properties at once: "only
  // allows me to have one property being refinanced." He was right - the
  // securities list let him tick two houses and then there was exactly one
  // Existing loan balance and one Equity release amount underneath, which
  // belonged to neither of them in particular.
  //
  // Keyed by the fact find property's id, the same way securityLimits already
  // is. By id, never by address - see lib/securities.ts.
  const [securityBalances, setSecurityBalances] = useState<Record<string, string>>(
    s.securityBalances && typeof s.securityBalances === 'object' ? s.securityBalances : {})
  const [securityReleases, setSecurityReleases] = useState<Record<string, string>>(
    s.securityReleases && typeof s.securityReleases === 'object' ? s.securityReleases : {})
  // A TOP UP INCREASES; IT DOES NOT RELEASE. 20 Oct 2026.
  //
  // Kept apart from securityReleases on purpose. They are the same shape and a
  // different thing: a release comes out of a refinance, an increase is new
  // money on a loan that is staying. Sharing the field would mean a deal that
  // changed template silently carried one as the other into the LVR.
  const [securityIncreases, setSecurityIncreases] = useState<Record<string, string>>(
    s.securityIncreases && typeof s.securityIncreases === 'object' ? s.securityIncreases : {})
  // THE TICK, PER SECURITY. Fabio, 20 Oct 2026: "do a little tick box and say
  // next to the security saying this is a dollar for dollar refi, not a top
  // up." Ticked, the increase is ignored rather than cleared - so unticking
  // gets the figure back. See isDollarForDollar in lib/top-up.ts.
  const [securityDollarForDollar, setSecurityDollarForDollar] = useState<Record<string, boolean>>(
    s.securityDollarForDollar && typeof s.securityDollarForDollar === 'object' ? s.securityDollarForDollar : {})
  // One facility or two, on the securities being topped up. Not presentation:
  // merged means one split at the new total, so every repayment downstream is
  // worked out on the whole of it.
  const [increaseMerged, setIncreaseMerged] = useState<boolean>(!!s.increaseMerged)

  // LMI IS PRICED ON THE SECURITY, SO IT IS ASKED ON THE SECURITY.
  //
  // 20 Oct 2026. Fabio: "LVR and LMI loans always per property". The deal-level
  // LMI boxes sit beside the deal-level LVR and that whole group is hidden the
  // moment a deal has ticked securities - so on every top up, every complex
  // refinance and every equity release with securities, nothing asked about LMI
  // at all. See lib/lmi.ts for how these add up into the one figure the rest of
  // the portal reads.
  const [securityLmiApplicable, setSecurityLmiApplicable] = useState<Record<string, string>>(
    s.securityLmiApplicable && typeof s.securityLmiApplicable === 'object' ? s.securityLmiApplicable : {})
  const [securityLmi, setSecurityLmi] = useState<Record<string, string>>(
    s.securityLmi && typeof s.securityLmi === 'object' ? s.securityLmi : {})
  const [securityLmiTreatment, setSecurityLmiTreatment] = useState<Record<string, string>>(
    s.securityLmiTreatment && typeof s.securityLmiTreatment === 'object' ? s.securityLmiTreatment : {})
  const [securityLimits, setSecurityLimits] = useState<Record<string, string>>(
    (s.securityLimits && typeof s.securityLimits === 'object') ? s.securityLimits : {})
  // WHICH SPLITS CARRY AN OFFSET - BY POSITION, NOT BY NAME.
  //
  // 12 Oct 2026. Three houses, each with a split called "Investment equity loan
  // split", and the tick was stored by that name - so ticking one ticked all
  // three and the client email named the loan without naming the house. The
  // whole fault, and why position rather than an id, is in lib/offset-splits.ts.
  //
  // A record saved before today holds names and is read as names, so no deal
  // changes its meaning on its own. The moment somebody ticks a box here it is
  // written as positions.
  const [offsetSplits, setOffsetSplits] = useState<string[]>(
    Array.isArray(s.offsetSplits) ? s.offsetSplits : (s.offsetSplit ? [s.offsetSplit] : []))
  const [offsetSplitIdx, setOffsetSplitIdx] = useState<number[] | null>(
    Array.isArray(s.offsetSplitIdx) ? s.offsetSplitIdx.map(Number).filter(Number.isInteger) : null)
  // Defaults to a purchase, which is what every construction deal written
  // before today was. See lib/construction.ts.
  const [landFunding, setLandFunding] = useState(s.landFunding || 'purchase')
  // WHAT THE SALE PROCEEDS ARE GOING INTO. Buy / sell only. Defaults to 'buy',
  // which is what every buy and sell written before today was. See
  // lib/sale-build.ts for why this is an answer and not a template.
  const [saleProceedsUse, setSaleProceedsUse] = useState(s.saleProceedsUse || 'buy')
  const [landLoanBalance, setLandLoanBalance] = useState(s.landLoanBalance || '')
  const [constructionCost, setConstructionCostRaw] = useState(s.constructionCost || '')
  function setConstructionCost(val: string) { setConstructionCostRaw(val); recomputeAsIfComplete(landValue, val) }
  const [landValue, setLandValueRaw] = useState(s.landValue || '')
  const [asIfCompleteValue, setAsIfCompleteValue] = useState(s.asIfCompleteValue || '')
  // THE REPAYMENT ANALYSIS. 21 Oct 2026 - a tick box on the two refinance
  // scenarios, and the whole of the standalone one. See lib/repayment-analysis.ts.
  const [repaymentAnalysis, setRepaymentAnalysis] = useState<boolean>(!!s.repaymentAnalysis)
  const [analysisYearsRemaining, setAnalysisYearsRemaining] = useState(s.analysisYearsRemaining || '')
  const [analysisCurrentRepayment, setAnalysisCurrentRepayment] = useState(s.analysisCurrentRepayment || '')
  const [analysisCurrentRate, setAnalysisCurrentRate] = useState(s.analysisCurrentRate || '')
  const [compareOptions, setCompareOptions] = useState(s.compareOptions || false)
  const [altScenarios, setAltScenarios] = useState<AltScenario[]>(s.altScenarios || [])
  const [optionLabel, setOptionLabel] = useState(s.optionLabel || '')

  function addAltScenario() {
    setAltScenarios(prev => [...prev, {
      id: Math.random().toString(36).slice(2), label: '', purchasePrice: '', deposit: '', depositSource: '', stampDuty: '',
      loanAmount: '', rate: '6.14', type: 'P&I', lmiApplicable: '', lmi: '',
      ccPayoff: false, ccPayoffAmount: '', hecsPayoff: false, hecsPayoffAmount: '', carLoanPayoff: false, personalLoanPayoff: false, nonBankLender: false
    }])
  }
  function removeAltScenario(id: string) { setAltScenarios(prev => prev.filter(a => a.id !== id)) }
  function updateAltScenario(id: string, field: keyof AltScenario, value: any) {
    setAltScenarios(prev => prev.map(a => a.id === id ? { ...a, [field]: value } : a))
  }
  // THE THREE FIGURES THAT MOVE EACH OTHER, and the fourth that never did.
  //
  // Each of these reads the scenario out of `prev` rather than out of the render
  // it was defined in, so two keystrokes in one tick cannot use a stale row.
  // The arithmetic itself is in lib/alt-scenario.ts, shared with the email.
  const altMoney = (n: number) => formatNumber(String(n))

  function handleAltPurchasePriceChange(id: string, val: string) {
    setAltScenarios(prev => prev.map(a => a.id === id
      ? { ...a, purchasePrice: val, loanAmount: altMoney(loanFromDeposit(val, a.deposit, a.stampDuty)) }
      : a))
  }
  function handleAltDepositChange(id: string, val: string) {
    setAltScenarios(prev => prev.map(a => a.id === id
      ? { ...a, deposit: val, loanAmount: altMoney(loanFromDeposit(a.purchasePrice, val, a.stampDuty)) }
      : a))
  }
  function handleAltStampDutyChange(id: string, val: string) {
    setAltScenarios(prev => prev.map(a => a.id === id
      ? { ...a, stampDuty: val, loanAmount: altMoney(loanFromDeposit(a.purchasePrice, a.deposit, val)) }
      : a))
  }
  // THE DIRECTION THE ALTERNATIVE NEVER HAD. Typing a loan amount here used to
  // recalculate nothing at all, so the deposit beside it kept whatever it had
  // said before - a wrong figure, printed to the client with confidence. The
  // main scenario has worked it back out since it was built.
  function handleAltLoanAmountChange(id: string, val: string) {
    setAltScenarios(prev => prev.map(a => a.id === id
      ? { ...a, loanAmount: val, deposit: a.purchasePrice ? altMoney(depositFromLoan(a.purchasePrice, val, a.stampDuty)) : a.deposit }
      : a))
  }
  const isMultiOption = template === 'oo_lvr_compare'

  function recomputeAsIfComplete(land: string, constr: string) {
    const landN = parseFloat(land.replace(/,/g, '')) || 0
    const constrN = parseFloat(constr.replace(/,/g, '')) || 0
    setAsIfCompleteValue(formatNumber((landN + constrN).toString()))
  }

  function setLandValue(val: string) { setLandValueRaw(val); recomputeAsIfComplete(val, constructionCost) }
  const [brokerNotes, setBrokerNotes] = useState(s.brokerNotes || '')
  const [templateNotes, setTemplateNotes] = useState(
    s.templateNotes !== undefined ? s.templateNotes
      : templateNotesFor(s.template || 'oo_purchase', s.saleProceedsUse || 'buy').join('\n')
  )

  // THE ONE DERIVED FACT, AND IT IS NOT DEFINED HERE. Every reader in the
  // portal asks lib/sale-build.ts; so does the form.
  const sellAndBuild = isSellAndBuild({ template, saleProceedsUse })
  // Shows the land, the build cost and the "as if complete" valuation - the
  // construction template, or a buy and sell answered that way.
  const showsBuild = template === 'construction' || sellAndBuild

  const purchaseLinkTemplates = ['oo_purchase', 'investment_purchase', 'fhb', 'buy_sell']
  // A build has no purchase price box, so nothing can be linked to one. Without
  // this the LVR below would be worked out against an empty price and come back
  // zero, and a zero LVR prints a hardcoded "80%" on the client email.
  const isPurchaseLinked = purchaseLinkTemplates.includes(template) && !sellAndBuild

  function handlePurchasePriceChange(val: string) {
    setPurchasePrice(val)
    if (!isPurchaseLinked) return
    const price = parseFloat(val.replace(/,/g, '')) || 0
    const dep = parseFloat(deposit.replace(/,/g, '')) || 0
    const sd = parseFloat(stampDuty.replace(/,/g, '')) || 0
    // ONLY WHERE THERE IS ONE LOAN TO FILL IN.
    //
    // 30 Oct 2026. This wrote price-minus-deposit into splits[0] whatever else
    // was on the deal, so a purchase split into two loans had its first one
    // rewritten and its second left alone - and the two stopped adding up to
    // the purchase. Where a broker has built a structure, the portal does not
    // get to overwrite half of it; the convenience is for the deal with one
    // loan on it, which is what these templates seed.
    const realCount = splits.filter(sp => String(sp?.amount || '').trim() || String(sp?.label || '').trim()).length
    if (dep > 0) {
      // Stamp duty is paid out of the deposit, so only the remainder reduces the loan.
      if (realCount <= 1) {
        setSplits(prev => prev.map((sp, idx) => idx === 0 ? { ...sp, amount: formatNumber(Math.max(0, Math.round(price - (dep - sd))).toString()) } : sp))
      }
    } else {
      const loanAmt = splits.reduce((t, sp) => t + (parseFloat((sp?.amount || '0').replace(/,/g, '')) || 0), 0)
      if (loanAmt > 0) setDeposit(formatNumber(Math.max(0, Math.round(price - loanAmt + sd)).toString()))
    }
  }

  function handleDepositChange(val: string) {
    setDeposit(val)
    if (!isPurchaseLinked) return
    const price = parseFloat(purchasePrice.replace(/,/g, '')) || 0
    const dep = parseFloat(val.replace(/,/g, '')) || 0
    const sd = parseFloat(stampDuty.replace(/,/g, '')) || 0
    if (price > 0) {
      setSplits(prev => prev.map((sp, idx) => idx === 0 ? { ...sp, amount: formatNumber(Math.max(0, Math.round(price - (dep - sd))).toString()) } : sp))
    }
  }

  // Stamp duty previously had no handler, so changing it never recalculated the
  // loan. Entering deposit first and stamp duty second left the old figure.
  function handleStampDutyChange(val: string) {
    setStampDuty(val)
    if (!isPurchaseLinked) return
    const price = parseFloat(purchasePrice.replace(/,/g, '')) || 0
    const dep = parseFloat(deposit.replace(/,/g, '')) || 0
    const sd = parseFloat(val.replace(/,/g, '')) || 0
    if (price > 0 && dep > 0) {
      setSplits(prev => prev.map((sp, idx) => idx === 0 ? { ...sp, amount: formatNumber(Math.max(0, Math.round(price - (dep - sd))).toString()) } : sp))
    }
  }

  function handleLoanAmountChange(i: number, val: string) {
    updateSplitAmount(i, val)
    if (!isPurchaseLinked || i !== 0) return
    const price = parseFloat(purchasePrice.replace(/,/g, '')) || 0
    const loanAmt = parseFloat(val.replace(/,/g, '')) || 0
    const sd = parseFloat(stampDuty.replace(/,/g, '')) || 0
    if (price > 0) {
      setDeposit(formatNumber(Math.max(0, Math.round(price - loanAmt + sd)).toString()))
    }
  }

  const isRefinanceLinked = ['refinance_equity', 'refinance_only', 'investment_equity'].includes(template)
  const isBridgingLinked = template === 'bridging'
  const isConstructionLinked = showsBuild
  // THE ONE LVR GOES WHEN THERE IS MORE THAN ONE HOUSE. It was worked out from
  // the single Property value and Existing loan balance, and both of those now
  // live on each security. The securities list shows an LVR per property and a
  // total across them, which is the honest version of this number.
  const manySecurities = canHaveManySecurities(template) && securityIds.length > 0
  const showCalculatedLvr = (isPurchaseLinked || isRefinanceLinked || isBridgingLinked || isConstructionLinked)
    && !manySecurities

  // EVERY SPLIT, NOT THE FIRST ONE. 30 Oct 2026.
  //
  // This read splits[0] over the purchase price, so a purchase split into two
  // loans had its LVR worked out on one of them. Understated - and this is the
  // figure that decides whether the LMI questions are asked at all, so the
  // answer was "no LMI to think about" on a deal that needs it. The identical
  // line was fixed in the construction branch on 9 Oct and left here.
  const splitsTotal = (list: Split[]) =>
    list.reduce((sum, sp) => sum + (parseFloat((sp?.amount || '0').replace(/,/g, '')) || 0), 0)

  let lvrPercent = 0
  if (isPurchaseLinked) {
    const price = parseFloat(purchasePrice.replace(/,/g, '')) || 0
    const loanAmt = splitsTotal(splits)
    lvrPercent = price > 0 ? Math.ceil((loanAmt / price) * 1000) / 10 : 0
  } else if (isRefinanceLinked) {
    const value = parseFloat(propertyValue.replace(/,/g, '')) || 0
    // THE REFINANCE PART IS EVERY SPLIT THAT IS NOT BUYING THE HOUSE.
    //
    // 30 Oct 2026. This took the first two and called them the refinance. On
    // the Ollie Murphy deal the refinance part is splits 1, 2 and 4 - the third
    // is the purchase and the fourth is more equity out of the same house. The
    // one that buys it is named by findPurchaseSplit, the same answer the New
    // purchase panel and the tagger read.
    const buyIdx = template === 'investment_equity' ? findPurchaseSplit(splits) : -1
    const relevantSplits = buyIdx >= 0 ? splits.filter((_, i) => i !== buyIdx) : splits
    const totalLoan = splitsTotal(relevantSplits)
    lvrPercent = value > 0 ? Math.ceil((totalLoan / value) * 1000) / 10 : 0
  } else if (isBridgingLinked) {
    const price = parseFloat(purchasePrice.replace(/,/g, '')) || 0
    const endDebt = parseFloat((splits[1]?.amount || '0').replace(/,/g, '')) || 0
    lvrPercent = price > 0 ? Math.ceil((endDebt / price) * 1000) / 10 : 0
  } else if (isConstructionLinked) {
    // Every split, not the land loan on its own. Reading splits[0] here reported
    // 40% on a deal lending $1.6m against a $2m as-if-complete valuation, and
    // told the client there was no LMI to think about.
    lvrPercent = constructionLvr(asIfCompleteValue, splits)
  }

  // THE PORTAL IS ADDING THE PREMIUM, so the split boxes hold the base loan and
  // say so. See lib/lmi.ts.
  const lmiBc = { lmiApplicable, lmi, lmiTreatment, existingLoanBal, purchasePrice, newPurchasePrice, deposit }
  const lmiPremium = lmiAmount(lmiBc)
  const capitalisedLmi = lmiPremium !== null && lmiTreatment === LMI_CAPITALISED
  const asNum = (v: any) => parseFloat(String(v ?? '').replace(/,/g, '')) || 0
  const splitSum = (amount: any) => {
    const base = asNum(amount)
    if (!base || !lmiPremium) return ''
    return ` ${fmtMoney(base)} + ${fmtMoney(lmiPremium)} = ${fmtMoney(base + lmiPremium)}`
  }
  const splitTotal = splits.reduce((t, sp) => t + asNum(sp?.amount), 0)
  const lmiDoubleCounted = looksAlreadyCapitalised(lmiBc, splitTotal || null)

  // THE FIELDS THE TWO CALCULATED BUILD BOXES READ, IN ONE PLACE.
  //
  // 22 Oct 2026. They each built their own object literal, and both left the
  // LMI out - so a 90% construction deal with the premium payable at
  // settlement showed a total cost and a contribution that were both short by
  // the premium, while the LMI boxes sat three fields above saying otherwise.
  // Fabio: "construction loan it is not allowing for LMi so the funds to
  // complete is incorrect".
  //
  // The same trap as 9 Oct, when one of these two passed three fields and the
  // other passed five. One object, read twice, so the next field added to
  // lib/construction.ts cannot reach one box and miss the other.
  const buildFields = { landFunding, landValue, landLoanBalance, constructionCost, stampDuty,
                        lmiApplicable, lmi, lmiTreatment }
  const [internalNotes, setInternalNotes] = useState(s.internalNotes || '')
  const [brokerSig, setBrokerSig] = useState(s.brokerSig || deal.assigned_broker || 'Fabio')
  const [brokersList, setBrokersList] = useState<any[]>([])
  const [brandsList, setBrandsList] = useState<{ id: string; name: string }[]>([{ id: 'simplify', name: 'Simplify Finance' }])
  const [brand, setBrand] = useState(s.brand || '')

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

  // WHICH BRANDS THIS BROKER HOLDS - worked out in one place for both forms.
  // See lib/the-brand-follows-the-broker.ts for why this stopped being a
  // name comparison, and what it now does when it cannot tell.
  const availableBrands = brandsOffered(brokersList, brokerSig, brandsList as any)
  const brandWarning = brandUncertainty(brokersList, brokerSig)

  useEffect(() => {
    const settle = brandToSettleOn(brokersList, brokerSig, brandsList as any, brand)
    if (settle !== null) setBrand(settle)
  }, [brokerSig, brandsList, brokersList])
  const [checklist, setChecklist] = useState<string[]>(s.checklist || [])
  const [newCheck, setNewCheck] = useState('')
  const [generating, setGenerating] = useState(false)
  const [emailHtml, setEmailHtml] = useState(s.emailHtml || '')
  // WHICH SCENARIO THE SAVED EMAIL WAS WRITTEN FOR.
  //
  // The email above is a saved copy, not something rebuilt when you look at it,
  // so on its own it cannot tell you whether it still matches the deal. This is
  // what makes that answerable. Emails generated before today have no stamp -
  // see emailFreshness(), which says "unknown" rather than guessing.
  const [emailHtmlTemplate, setEmailHtmlTemplate] = useState<string>(s.emailHtmlTemplate || '')
  // AND THE FIGURES IT WAS WRITTEN FROM.
  //
  // Same idea one level down. The scenario stamp catches a purchase email left
  // on a refinance deal; this catches the income, the limits and the values
  // moving on the fact find under an email that already looks finished. Taken
  // at generate time and compared against the deal every time the preview is
  // drawn. Emails written before today have none, which reads as "no changes
  // to report" rather than a false alarm.
  const [emailFigures, setEmailFigures] = useState<any>(s.emailFigures || null)
  // WHICH QUESTIONS THE SAVED EMAIL WAS BUILT WITHOUT. 30 Oct 2026 - untick one
  // after generating and the saved wording still carried it, with nothing
  // saying so. See emailFreshness() in lib/email-freshness.ts.
  const [emailQuestions, setEmailQuestions] = useState<string[] | null>(
    Array.isArray(s.emailQuestions) ? s.emailQuestions : null)
  // WHAT THE CLEARED WORDING WAS WRITTEN FOR.
  //
  // 2 Nov 2026. Changing the scenario now takes the saved email down with it -
  // see emailAfterScenarioChange() in lib/email-freshness.ts for why a warning
  // was not enough. Emptying a preview without a word is its own way of losing
  // somebody's work, so this remembers the scenario it was written for and the
  // screen says what happened. Saved on the BC, so a reload still explains the
  // empty preview, and cleared the moment the email is generated again.
  const [emailResetFrom, setEmailResetFrom] = useState<string>(s.emailResetFrom || '')
  const [emailError, setEmailError] = useState('')
  const [bcCompletedAt, setBcCompletedAt] = useState<string | null>(deal.bc_completed_at || null)
  const [markingComplete, setMarkingComplete] = useState(false)
  // THE HANDOVER BOX. Asked for by Fabio's team, 13 Oct 2026: credit had no way
  // to tell the broker WHY, so it was happening in Slack or not at all. It sits
  // in front of this button and never blocks it - see components/Handover.tsx.
  const [handingOver, setHandingOver] = useState(false)
  // SENDING IT BACK TO CREDIT - see components/SendItBack.tsx.
  const [sendingBack, setSendingBack] = useState(false)
  // See the same state on the lending options tab. Both tabs keep their buttons
  // after a client agrees, and both ask the same question first - 25 Nov 2026.
  const [undoThen, setUndoThen] = useState<null | { what: 'again' | 'back'; copied?: boolean }>(null)
  // Which button opened the box, so onSent knows where to go next.
  const [thenSend, setThenSend] = useState(false)

  // WHO IS DOING THIS STAGE. Me, or the credit queue - never a person. The
  // same handler runs on the lending options, so the two screens cannot drift.
  const [handErr, setHandErr] = useState('')
  async function handOwner(choice: 'me' | 'queue') {
    setHandErr('')
    const out = await handStageOver(supabase, deal.id, 'bc', choice, brokerSig || deal.assigned_broker || 'Broker')
    if (!out.ok) { setHandErr(out.error); return }
    window.location.reload()
  }
  const canSendToClient = can(userRole, 'sendClientEmails')

  const [showAllTemplates, setShowAllTemplates] = useState(false)
  // THE SAVE LINE beside the deal name. What it says, and when it is allowed to
  // say it, lives in components/useSaveIndicator.ts - shared, so BC cannot end up
  // telling Kylie a different story from the Fact Find.
  const save = useSaveIndicator(onSaveStatus)
  // A COPY OF UNSAVED WORK THAT SURVIVES THE TAB DYING. Kept only while the
  // database does not have it, offered rather than applied, and never written to
  // the database by anything here. See lib/draft-store.ts.
  //
  // BC holds its record in sixty pieces of state rather than one object, so the
  // copy is buildBcData() - the same single list the autosave and the client
  // email are both built from - and it goes back through BC_SETTERS.
  const draft = useDraft({ meId: me?.id, dealId: deal.id, column: 'bc_data', stored: deal.bc_data || {} })
  const [clientProceeded, setClientProceeded] = useState<boolean>(!!deal.client_proceeded)
  const [proceedInfo, setProceedInfo] = useState(() => proceedCredit(deal, 'BC'))
  // Whose copy is on screen — see lib/save-conflict.ts. This form writes on
  // OPEN as well as on edit, so without the guard simply opening a deal card
  // somebody else is working in overwrites what they have typed.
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
  const guardRef = useRef(newGuard(deal.bc_data))
  // WHICH BOX IS IN USE RIGHT NOW. See lib/field-ownership.ts - nothing external
  // may write a field that is focused or has unsaved changes.
  const ownRef = useRef(newOwnership())
  // What the database last agreed with. OPENING THIS FORM IS NOT EDITING IT:
  // the fields seed themselves from the fact find where bc_data is blank, so the
  // very first run produces a value that differs from the stored record and used
  // to be written back 700ms after the tab appeared. Two people with the deal
  // open therefore moved the record under each other before either had typed.
  // The seeded values are still written the moment somebody actually edits
  // something - they are just no longer written by looking.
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
  // What the owned boxes hold RIGHT NOW, readable when a save finishes. A save
  // that wrote exactly what is still on screen means that box is no longer
  // dirty; one that wrote something older means she has carried on typing and
  // it stays hers.
  const liveOwned = useRef<Record<string, any>>({})

  const touchedRef = useRef(false)
  const markTouched = () => { touchedRef.current = true }


  // PUTTING SOMEBODY ELSE'S BOXES BACK ONTO THIS SCREEN.
  //
  // The Fact Find holds its whole tab in one object, so folding in another
  // person's work is one setD. The BC holds sixty separate pieces of state, and
  // for that reason alone it was the one tab that could not merge: when Melissa
  // and Kylie were both in it, the later save wrote the whole tab from one
  // screen and the other's boxes went with it. Warned about, recoverable from
  // History - but somebody had to notice.
  //
  // This is the missing half. Given a merged record it puts each value back in
  // its own box, so the save path can do here exactly what it already does on
  // the Fact Find. Nothing else about it is BC-specific.
  //
  // The RAW setters on purpose. setSalePrice() and friends also recompute the
  // deposit from whatever else is on screen; the merged record already carries
  // the merged deposit, and recomputing it here would mix half of theirs with
  // half of ours and call the result a merge.
  liveOwned.current = { brokerNotes, templateNotes, internalNotes }

  const BC_SETTERS: Record<string, (v: any) => void> = {
    template: setTemplate, splits: setSplits, incomeOther: setIncomeOther, incomeRental: setIncomeRental,
    suburb: setSuburb, propertyType: setPropertyType,
    questionsDropped: setQuestionsDropped,
    purchasePropertySubtype: setPurchasePropertySubtype, purchasePrice: setPurchasePrice,
    deposit: setDeposit, stampDuty: setStampDuty, dutyState: setDutyState, lvr: setLvr,
    lvrCustom: setLvrCustom, lmiApplicable: setLmiApplicable, lmiTreatment: setLmiTreatment, loanTerm: setLoanTerm,
    brokerNotes: setBrokerNotes, templateNotes: setTemplateNotes, internalNotes: setInternalNotes,
    brokerSig: setBrokerSig, checklist: setChecklist, emailHtml: setEmailHtml,
    emailHtmlTemplate: setEmailHtmlTemplate, emailFigures: setEmailFigures,
    emailQuestions: setEmailQuestions, emailResetFrom: setEmailResetFrom,
    existingLoanBal: setExistingLoanBal, propertyValue: setPropertyValue,
    newPurchasePrice: setNewPurchasePrice, newPurchaseDeposit: setNewPurchaseDeposit,
    newPurchaseSuburb: setNewPurchaseSuburb, newPurchasePropertyType: setNewPurchasePropertyType,
    newPurchaseDepositSource: setNewPurchaseDepositSource, newPurchaseStampDuty: setNewPurchaseStampDuty,
    newPurchaseLoanTerm: setNewPurchaseLoanTerm, salePrice: setSalePriceRaw, agentFees: setAgentFeesRaw,
    additionalSavings: setAdditionalSavingsRaw, equityRelease: setEquityRelease,
    depositSource: setDepositSource, lmi: setLmi, fhog: setFhog, guarantorName: setGuarantorName,
    bridgingPeriod: setBridgingPeriod, peakDebt: setPeakDebt, totalLimit: setTotalLimit,
    offsetSplits: setOffsetSplits, offsetSplitIdx: setOffsetSplitIdx, propertyLimits: setPropertyLimits,
    securityIds: setSecurityIds, securityLimits: setSecurityLimits,
    securityBalances: setSecurityBalances, securityReleases: setSecurityReleases,
    securityIncreases: setSecurityIncreases, securityDollarForDollar: setSecurityDollarForDollar,
    increaseMerged: setIncreaseMerged,
    securityLmiApplicable: setSecurityLmiApplicable, securityLmi: setSecurityLmi,
    securityLmiTreatment: setSecurityLmiTreatment,
    constructionCost: setConstructionCostRaw,
    landValue: setLandValueRaw, landFunding: setLandFunding, landLoanBalance: setLandLoanBalance,
    saleProceedsUse: setSaleProceedsUse,
    asIfCompleteValue: setAsIfCompleteValue,
    repaymentAnalysis: setRepaymentAnalysis,
    analysisYearsRemaining: setAnalysisYearsRemaining,
    analysisCurrentRepayment: setAnalysisCurrentRepayment,
    analysisCurrentRate: setAnalysisCurrentRate,
    compareOptions: setCompareOptions, optionLabel: setOptionLabel, altScenarios: setAltScenarios,
    brand: setBrand,
  }

  // Only the boxes the record actually carries. A record saved before a field
  // existed must not blank that field out on the person merging.
  // AND IT GOES AROUND THE BOX SOMEBODY IS TYPING IN.
  //
  // Kylie, 15 Sep 2026, broker notes on Jacob Joson: "letters are being
  // deleted". Live editing was already off, so nothing was being pushed at her
  // screen - this was her OWN save coming back. onAdopt and onMerge both land
  // here, and this used to call setBrokerNotes() with the copy read out of the
  // form 700ms earlier. Every character typed in that gap was gone and the
  // caret jumped to the end.
  //
  // Nothing is lost by holding a field back. saveGuarded has already written
  // the merged record to the database; the only thing that does not happen is
  // this screen being rewritten underneath a cursor.
  function applyBcData(incoming: any) {
    // WHAT IS ON SCREEN GOES IN TOO.
    //
    // 14 Oct 2026. Without it this protects the three boxes that call
    // markDirty and nothing else - so Kylie's repayment figure and her
    // checklist item were both overwritten by her own save coming back, which
    // reads on screen as a field that refuses to be typed in. Handed the live
    // record, applyOwned can see that a box no longer matches what was last
    // saved and leave it alone.
    applyOwned(incoming, BC_SETTERS, ownRef.current, buildBcData())
  }

  // SOMEBODY ELSE JUST SAVED. Their fields land here without disturbing a
  // single thing this person has typed. See components/useLiveColumn.ts.
  useLiveColumn({ dealId: deal.id, column: 'bc_data', meId: me?.id, guard: guardRef.current,
                  current: () => buildBcData(), apply: applyBcData })

  // ONE LAST WRITE AS THE PAGE GOES. See components/useKeepalive.ts - a refresh
  // inside the 700ms the autosave waits used to take the sentence with it.
  useKeepalive({ dealId: deal.id, column: 'bc_data', own: ownRef.current, current: () => buildBcData() })

  // SWITCHING SCENARIO IS THREE COLUMNS IN ONE WRITE, AND THEN A RELOAD.
  //
  // The form autosaves bc_data continuously. A swap that left this component
  // holding the old scenario in memory would have the next autosave write it
  // straight back over the one just brought out - so the page is reloaded and
  // every box re-seeds from the database. A swap is a deliberate, rare act;
  // paying a reload for certainty is the right trade.
  //
  // What gets parked is what is ON SCREEN, not deal.bc_data, which is only as
  // fresh as the last save that landed.
  const [scenarioBusy, setScenarioBusy] = useState(false)
  const [scenarioError, setScenarioError] = useState('')

  async function writeScenarios(patch: any) {
    setScenarioBusy(true); setScenarioError('')
    const { data, error } = await supabase.from('deals').update(patch).eq('id', deal.id).select('id')
    if (error || !data?.length) {
      setScenarioBusy(false)
      setScenarioError(error?.message || 'That did not save. Nothing was changed.')
      return
    }
    window.location.reload()
  }

  const liveDeal = () => ({ ...deal, bc_data: buildBcData() })

  const [showMoveToLoPopup, setShowMoveToLoPopup] = useState(false)
  const [sendingMoveToLo, setSendingMoveToLo] = useState(false)
  const [moveToLoMsg, setMoveToLoMsg] = useState('')

  // THE PENDING SAVE, SO IT CAN BE MADE TO HAPPEN RATHER THAN CANCELLED.
  //
  // 14 Sep 2026, Aaron Hooper. The LO tab ended this same effect with
  // `return () => clearTimeout(...)`, so changing tab within the save delay
  // CANCELLED the write and the work was gone - thrown away by us, not lost in a
  // collision. This tab had the identical line.
  //
  // BC holds its fields in sixty separate pieces of state, so rather than
  // restructure its save, the pending write is kept in a ref and run on the way
  // out. The debounce effect below cannot flush in its own cleanup - that runs on
  // every keystroke - so the flush lives in an effect of its own that only ever
  // tears down when the form actually leaves the screen.
  const pendingSave = useRef<null | (() => void)>(null)

  useEffect(() => {
    const flush = () => { const run = pendingSave.current; pendingSave.current = null; run?.() }
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => { document.removeEventListener('visibilitychange', onHide); flush() }
  }, [])

  useEffect(() => {
    const data = buildBcData()
    if (touchedRef.current) draft.keep(data)
    // The save line stops saying "saved" NOW, not in 700ms. See
    // components/useSaveIndicator.ts - the first run of this effect is the form
    // arriving on screen and does not count.
    //
    // `save` is deliberately NOT in the dependency list below. That list is this
    // form's field list, not React's - lib/bc-fields.test.ts checks it name for
    // name against buildBcData(), and anything else in there reads as a field
    // that never reaches the database. useSaveIndicator hands back one object
    // that does not change between renders, so there is nothing to depend on.
    save.changed()
    const write = () => {
    // ONCE A PAUSE, NOT ONCE A KEYSTROKE.
    //
    // This ran on every character. It hands the whole record up to the deal
    // page, which sets state, which re-renders the header, the pipeline, the
    // documents strip and this form - on every letter somebody types. A
    // keystroke arriving during that render is swallowed, and a letter goes
    // missing out of a finished sentence with nothing to explain it. Kylie,
    // 9 Sep 2026: "it is deleting letters, and spaces, and dots."
    //
    // Nothing needs it sooner than this. It exists so the other tabs and the
    // figures see current data, and they are not being looked at mid-sentence.
      onDataChange?.(data)

      // Verify the write actually landed. RLS denials return zero rows with NO error, so
      // checking `error` alone reports success on a write that saved nothing. The save
      // line previously moved here regardless of outcome - the form said "Saved" while
      // nothing reached the database, which is why silent failures went unnoticed for
      // weeks. See components/useSaveIndicator.ts.
      const now = JSON.stringify(data)
      // The very first run is the form arriving on screen, never a person.
      // Nobody has touched this form, so whatever changed did not come from a
      // person - the record loading in, a default being applied, somebody else's
      // fields folded in. That is arrival, not an edit, and arrival never writes.
      if (!touchedRef.current) { savedRef.current = now; save.settled(); return }
      if (now === savedRef.current) { save.settled(); return }
      ;(async () => {
        const token = save.starting()
        const out = await saveGuarded({
          supabase, dealId: deal.id, column: 'bc_data', guard: guardRef.current, savedBy: me, tabLabel: 'BC — Borrowing capacity', value: data,
          // Nothing typed here and somebody else has saved: show their version
          // rather than sitting on a copy that is already out of date. This is
          // Kylie opening a deal Melissa has just finished in.
          onAdopt: stored => applyBcData(stored),
          // Both of us typing, in different boxes. Theirs go on screen without
          // rebuilding the form, so the caret stays put and the box being typed
          // into is never touched. Only the same box, both of us, different
          // values still comes back as an overwrite - see lib/deal-merge.ts.
          onMerge: merged => applyBcData(merged),
        })
        if (out.kind === 'superseded') return
        if (out.kind === 'error') { console.error('BC autosave:', out.message); save.failed(out.message, out.technical); return }
        if (out.kind === 'saved') savedRef.current = now
        // An overwrite and a merge both landed in the database. Showing no
        // "Saved" stamp after them reads as "nothing happened", which is the
        // opposite of what occurred.
        // 'settled' and 'behind' mean the database had nothing to do: in sync, but
        // no moment worth putting a time on.
        save.landed(token, out.kind === 'saved' || out.kind === 'merged' || out.kind === 'overwrote')
        // It is in the database now, so the copy has done its job.
        draft.clear()
        // THE BOX IS ONLY CLEAN IF WHAT WE WROTE IS STILL WHAT IS IN IT.
        // Compared against the screen as it is NOW, not as it was when this
        // save was built - anything typed while it was in flight keeps the box
        // hers and keeps it protected.
        //
        // It also records what reached the database, which is what the last
        // write on the way out carries so the server can refuse to overwrite
        // anybody else. See lib/keepalive-patch.ts.
        settleSaved(ownRef.current, data, liveOwned.current)
      })()
    }
    pendingSave.current = write
    const timeoutId = setTimeout(() => { pendingSave.current = null; write() }, 700)
    // Only the timer is cancelled here - this runs on every keystroke. What was
    // pending stays in pendingSave and is written by the effect above when the
    // form actually leaves.
    return () => clearTimeout(timeoutId)
  }, [template, splits, firstName, lastName, dependants, joint, incomeBase, incomeOther, incomeRental, ccLimit, carLoan, suburb, propertyType, purchasePropertySubtype, purchasePrice, deposit, stampDuty, dutyState, lvr, lvrCustom, lmiApplicable, lmiTreatment, lvrPercent, loanTerm, brokerNotes, templateNotes, internalNotes, brokerSig, checklist, emailHtml, emailHtmlTemplate, emailFigures, emailQuestions, emailResetFrom, existingLoanBal, propertyValue, newPurchasePrice, newPurchaseDeposit, newPurchaseSuburb, newPurchasePropertyType, newPurchaseDepositSource, newPurchaseStampDuty, newPurchaseLoanTerm, salePrice, agentFees, netProceeds, additionalSavings, equityRelease, depositSource, lmi, fhog, guarantorName, bridgingPeriod, peakDebt, totalLimit, offsetSplits, offsetSplitIdx, propertyLimits, securityIds, securityLimits, securityBalances, securityReleases, securityIncreases, securityDollarForDollar, increaseMerged, securityLmiApplicable, securityLmi, securityLmiTreatment, constructionCost, landValue, landFunding, landLoanBalance, asIfCompleteValue, saleProceedsUse, repaymentAnalysis, analysisYearsRemaining, analysisCurrentRepayment, analysisCurrentRate, compareOptions, optionLabel, altScenarios, brand, questionsDropped])

  // Single source of truth for BC form fields. Used by BOTH the autosave and the
  // email payload, so a new field reaches the database and the client email together.
  // These were previously two hand-written lists, and they drifted apart.
  function buildBcData() {
    return { template, splits, firstName, lastName, dependants, joint, incomeBase, incomeOther, incomeRental, ccLimit, carLoan, suburb, propertyType, purchasePropertySubtype, purchasePrice, deposit, stampDuty, dutyState, lvr, lvrCustom, lmiApplicable, lmiTreatment, lvrPercent, loanTerm, brokerNotes, templateNotes, internalNotes, brokerSig, checklist, emailHtml, emailHtmlTemplate, emailFigures, emailQuestions, emailResetFrom, existingLoanBal, propertyValue, newPurchasePrice, newPurchaseDeposit, newPurchaseSuburb, newPurchasePropertyType, newPurchaseDepositSource, newPurchaseStampDuty, newPurchaseLoanTerm, salePrice, agentFees, netProceeds, additionalSavings, equityRelease, depositSource, lmi, fhog, guarantorName, bridgingPeriod, peakDebt, totalLimit, offsetSplits, offsetSplitIdx, propertyLimits, securityIds, securityLimits, securityBalances, securityReleases, securityIncreases, securityDollarForDollar, increaseMerged, securityLmiApplicable, securityLmi, securityLmiTreatment, constructionCost, landValue, landFunding, landLoanBalance, asIfCompleteValue, saleProceedsUse, repaymentAnalysis, analysisYearsRemaining, analysisCurrentRepayment, analysisCurrentRate, compareOptions, optionLabel, altScenarios, brand, questionsDropped }
  }

  // Does the saved email still match the scenario the deal is on? Read in three
  // places: the banner, the Send buttons, and the guard inside getCleanEmailHtml.
  // Read fresh off the deal every render: the fact find is the live copy, the
  // saved stamp is the old one, and the difference between them is the warning.
  const nowFigures = dealFigures(deal)
  const freshness = emailFreshness({ emailHtml, emailHtmlTemplate, emailFigures, emailQuestions },
                                   template, nowFigures, questionsDropped)
  // Shown, never acted on. Nothing here switches a button off - see
  // needsAttention() for why.
  const emailNeedsAttention = needsAttention(freshness)

  // WHICH BOXES THIS EMAIL WANTED AND DID NOT GET.
  //
  // An empty box no longer prints a placeholder into a client's email - the line
  // simply is not there. Which means a half-finished card now LOOKS finished,
  // just shorter, so the broker has to be told before he presses send.
  // Fabio, 8 Sep 2026: "the broker needs to see it is wrong before sending."
  // Advisory only. It never stops anybody sending anything.
  // THE SAME LIST THE EMAIL GETS, OR THE WARNING IS A LIE.
  //
  // 3 Dec 2026. Fabio, looking at Kevin Keys: "that red sign makes no sense
  // because all the splits are in the email."
  //
  // He was right, and it was not one bad split - it was all of them, on every
  // Complex Refinance since 12 Oct. A split points at a property by id, and
  // propertyOf() resolves that id against bc.ffProperties. The email is handed
  // that list in its payload; buildBcData() has never carried it, because the
  // BC holds no property of its own and must not invent one. So the check asked
  // a question with the answer sheet taken away and reported every split as
  // having no property while the email printed all four addresses.
  //
  // Built from the fact find here, the same way and in the same shape as the
  // email payload builds it, so the two cannot disagree about what is missing.
  const ffPropsForCheck = (ff.properties || []).map((pr: any) => ({
    id: pr?.id || '', address: pr?.address || '', value: pr?.value || '',
  }))
  const missingBoxes = missingForEmail(template, { ...buildBcData(), ffProperties: ffPropsForCheck })

  // WHAT A SCENARIO CHANGE WOULD COST, while it can still be stopped. Null the
  // rest of the time, and then nothing is asked. See lib/scenario-change.ts.
  // EITHER DOOR. `id` is a template chip, `use` is the buy-or-build question -
  // both change which splits the email describes, so both ask the same
  // question in the same words rather than growing a second dialog.
  const [askScenario, setAskScenario] = useState<
    { id?: string; use?: string; cost: ChangeCost; adds: number } | null>(null)

  function applyAsk(ask: { id?: string; use?: string }, splitsChoice: 'keep' | 'replace') {
    if (ask.use) applyUse(ask.use, splitsChoice)
    else if (ask.id) applyTemplate(ask.id, splitsChoice)
  }

  // THE REPAYMENT IS FILLED IN FOR YOU, AND IS STILL YOURS.
  //
  // 15 Oct 2026. Fabio, on an equity access split that showed no repayment
  // while the one above it did: "yes, I want the interest-only repayments to
  // be there, but it's always editable. So yeah, pre-populate, and then I
  // choose if it's right or wrong."
  //
  // The box used to stay empty and the figure was only worked out later, when
  // the email was built - so a split with a typed repayment and one without
  // looked like one calculating and one broken. They were both doing the same
  // thing; only one had a number in it.
  //
  // ONLY EVER INTO AN EMPTY BOX. repaymentOf() returns what is typed if
  // anything is, so this can never write over a figure somebody entered - the
  // rule from 16 Sep 2026 stands: "our typed repayments take over".
  // IT KEEPS UP WHILE IT IS OURS, AND STOPS THE MOMENT IT IS YOURS.
  //
  // The first version filled an empty box and never touched it again, which is
  // worse than useless: typing an amount fills the repayment off "2", and by
  // the time the amount reads 290,000 the repayment still says the figure for
  // two dollars. So we remember what WE put there. If the box still holds our
  // own last answer, it is ours to update. The moment it holds anything else,
  // somebody typed it and we never touch it again.
  const ourRepayment = useRef<Record<number, string>>({})
  useEffect(() => {
    let changed = false
    const next = splits.map((s, i) => {
      const worked = repaymentOf({ ...s, repayment: '' } as any, loanTerm).replace(/^\$/, '')
      const now = String(s.repayment || '').trim()
      // Theirs. Leave it exactly as it is - the rule from 16 Sep 2026.
      if (now && now !== ourRepayment.current[i]) return s
      if (!worked || now === worked) { if (worked) ourRepayment.current[i] = worked; return s }
      ourRepayment.current[i] = worked
      changed = true
      return { ...s, repayment: worked }
    })
    if (changed) setSplits(next)
  }, [splits, loanTerm])

  // AND THE OTHER WAY ROUND, ONCE.
  //
  // 20 Oct 2026. The box writes to the split - see setIncreaseOn - but a figure
  // typed straight into the split, or a deal built before that link existed,
  // left the box empty. Fabio: "is the increasing box suppose to say
  // something?" It was, and an empty box is not cosmetic: financeSought() reads
  // the securities, so the submission notes would have told a lender this deal
  // was asking for nothing.
  //
  // ONLY WHERE THE BOX IS EMPTY. A figure in it is somebody's answer and is
  // never overwritten by a split - the same line this form draws everywhere
  // else between what a person typed and what the portal worked out.
  useEffect(() => {
    if (!isTopUp(template)) return
    const next = { ...securityIncreases }
    let changed = false
    for (const sp of splits) {
      const id = String(sp?.securityId || '')
      if (!id || !/increase/i.test(String(sp?.label || ''))) continue
      const amount = String(sp?.amount || '').trim()
      if (!amount) continue
      if (String(next[id] || '').trim()) continue
      next[id] = amount
      changed = true
    }
    if (changed) setSecurityIncreases(next)
  }, [template, splits, securityIncreases])

  // A SPLIT WITH NO HOUSE AGAINST IT IS THE ROOT OF ALL THREE COMPLAINTS.
  //
  // 20 Oct 2026. Fabio's screen: owes $942,441, increasing by nothing, and
  // "drawn $942,441" beside a deal with a $200,000 increase split sitting right
  // there. One cause. The increase split had no securityId, so it belonged to
  // no property: the increasing-by box could not find it, the drawn figure was
  // short by $200,000, and the per-property LVR was working off the typed limit
  // instead of the lending.
  //
  // On a scenario with ONE security there is nothing to decide - every split is
  // against that house. The dropdown on each split exists for the deals with
  // two, and asking somebody to fill it in on a deal with one is asking them to
  // restate the only answer available.
  //
  // THE PURCHASE IS THE EXCEPTION AND IT NAMES ITSELF. The split that buys the
  // house points at the reserved id, never at a property being topped up -
  // which is the Alter Street fault, where a purchase loan parked on a house
  // that was not buying anything printed 124%.
  //
  // NEVER OVERWRITES. A split that already names a house keeps it.
  //
  // 29 Oct 2026. The gate was `isTopUp` and the purchase rule inside it was
  // not a top-up rule, so Equity release + purchase - which buys a house and
  // is not a top up - never tagged its purchase split. Both rules, each gated
  // on its own question, now live in lib/split-security-tag.ts.
  useEffect(() => {
    const next = autoTagSplits(splits, template, securityIds)
    if (next) setSplits(next as any)
  }, [template, splits, securityIds])

  // A DEAL-LEVEL BOX HOLDS A DEAL-LEVEL FIGURE. THE TOTAL, NOT THE FIRST.
  //
  // 15 Oct 2026 this mirrored the FIRST security's balance into existingLoanBal
  // so the existing email kept working. 53 places read that box, and on a deal
  // with two houses every one of them was handed one house's number and told it
  // was the deal's.
  //
  // The lending options email was the one that showed: it works out an equity
  // release as lending minus that balance, so on the Avard deal the second
  // house's whole refinanced loan printed to a client as $131,608 of equity on
  // a deal releasing nothing. 16 Oct 2026, and the LO now reads the BC rather
  // than subtracting - but this box was still wrong, for everything else too.
  useEffect(() => {
    if (!manySecurities) return
    const sum = (store: Record<string, string>) => {
      const total = securityIds.reduce((t, id) =>
        t + (parseFloat(String(store[id] || '').replace(/[^0-9.]/g, '')) || 0), 0)
      return total > 0 ? String(total) : ''
    }
    const bal = sum(securityBalances)
    const rel = sum(securityReleases)
    if (bal && bal !== existingLoanBal) setExistingLoanBal(bal)
    if (rel && rel !== equityRelease) setEquityRelease(rel)
  }, [manySecurities, securityIds, securityBalances, securityReleases, existingLoanBal, equityRelease])

  // Drawn in one place and checked in another, because a disabled control is
  // a courtesy and this is a rule. See lib/bc-scenarios.ts.
  const frozen = downstreamStarted(deal)

  function selectTemplate(id: string) {
    if (id === template) return
    // THE RULE, NOT THE BUTTON. The chips are hidden when this is true, so
    // reaching here means something else called it - a keyboard, a stale
    // render, a future caller. The scenario does not change either way.
    if (frozen) return
    // Clicking a chip used to run setSplits(defaults) on the spot, and every
    // amount, rate, label, repayment and per-property balance went with it - no
    // confirmation, nothing in deal_history to put back, and the autosave wrote
    // the empty version 700ms later. Fabio, 16 Sep 2026.
    const cost = scenarioChangeCost(splits, TEMPLATE_DEFAULTS[template]?.splits)
    if (cost) {
      setAskScenario({ id, cost, adds: splitsAdded(splits, TEMPLATE_DEFAULTS[id]?.splits) })
      return
    }
    applyTemplate(id, 'replace')
  }

  function applyTemplate(id: string, splitsChoice: 'keep' | 'replace') {
    const previous = template
    setTemplate(id)
    // "Custom (all fields)" is in the list of scenarios but has no split setup
    // behind it, so this used to throw and take the page down. It means "leave
    // my structure alone and show me everything", so leaving the splits alone
    // is also the right behaviour.
    const defaults = TEMPLATE_DEFAULTS[id]
    if (splitsChoice === 'keep') {
      // Keep every typed split and add whatever the new scenario still needs,
      // blank. One split moving to bridging keeps its own and gains an end loan
      // waiting to be filled, rather than an email describing a loan that is not
      // there. Splits beyond what the scenario expects are never dropped.
      if (defaults) setSplits(prev => keepSplits(prev, defaults.splits) as Split[])
    } else if (defaults) {
      setSplits(defaults.splits.map((s: Split) => ({ ...s })))
    }
    // Never overwrite anything the broker has typed. But if the notes are still
    // word for word what the OLD scenario put there, nobody has written
    // anything and leaving them means a first home buyer is told about rental
    // yield. notesAfterScenarioChange() is the one that tells those apart.
    setTemplateNotes((prev: string) =>
      notesAfterScenarioChange(prev,
        templateNotesFor(previous, saleProceedsUse),
        templateNotesFor(id, saleProceedsUse)))
    // AND THE WORDING GOES WITH THE SCENARIO.
    //
    // 2 Nov 2026, Fabio on a Brad Cain deal: refinance + equity + purchase
    // changed to refinance and equity, and "the wording template on html is
    // showing original detail". It was - the email is a saved copy, and until
    // now a scenario change only warned that it no longer matched.
    //
    // A moved figure is a judgement for the broker. A changed scenario is not:
    // every paragraph of that email describes a deal that no longer exists.
    // See emailAfterScenarioChange() in lib/email-freshness.ts, including why
    // this is not the portal rewriting an email behind somebody's back.
    resetEmailFor(templateLabel(previous))
    // AND THE FIGURES THAT BELONGED TO THE OLD SCENARIO GO WITH IT.
    //
    // 17 Aug 2026, Fabio on Bradley Cain Refi Cash Out 2026_2026_Copy: "when I
    // clone a deal and change the template I dont want the working or the old
    // security to carry". A clone brings the whole bc_data across, which is
    // what it is for, and until now a scenario change cleared the splits, the
    // notes and the wording and left the figures exactly where they were.
    //
    // They were invisible and still being read. A purchase does not draw an
    // Existing loan balance box, so the refinance's $350,000 sat in the record
    // unseen and printed inside a card headed NEW PURCHASE; the house ticked as
    // security on the refinance was counted beside the one being bought and put
    // the LVR on the lending options at 96.6%.
    //
    // NOT THE BROKER'S OWN PARAGRAPH. Asked directly: "dont clear my paragrah".
    // See lib/a-scenario-keeps-its-own-figures.ts, which holds the whole rule
    // and reads its list of boxes off lib/bc-ready.ts rather than keeping a
    // second one.
    const cleared = figuresAfterScenarioChange(buildBcData(), id)
    for (const key of cleared.keys) BC_SETTERS[key]?.(cleared.values[key])
    // And the copy of it that Keep carries onto the splits themselves.
    setSplits(prev => splitsAfterScenarioChange(prev, id) as Split[])
  }

  // Taken down, and said out loud. Both places a scenario changes come through
  // here, so they cannot disagree about what happens to the wording.
  function resetEmailFor(previousLabel: string) {
    const next = emailAfterScenarioChange({ emailHtml }, previousLabel)
    if (!next) return
    setEmailHtml(next.emailHtml)
    setEmailHtmlTemplate(next.emailHtmlTemplate)
    setEmailFigures(next.emailFigures)
    setEmailQuestions(next.emailQuestions)
    setEmailResetFrom(next.resetFrom || '')
  }

  // ANSWERING THE QUESTION IS A CHANGE OF SCENARIO IN EVERYTHING BUT NAME.
  //
  // It changes which splits the email describes - one end debt, or a land loan
  // and a construction facility - so it goes through the same two guards the
  // template chips do: frozen once lending options have been started, and
  // keep-or-replace where splits have been typed.
  function applyUse(next: string, splitsChoice: 'keep' | 'replace') {
    const previous = saleProceedsUse
    setSaleProceedsUse(next)
    const defaults = next === 'build'
      ? TEMPLATE_DEFAULTS.construction.splits
      : TEMPLATE_DEFAULTS.buy_sell.splits
    if (splitsChoice === 'keep') setSplits(prev => keepSplits(prev, defaults) as Split[])
    else setSplits(defaults.map((x: Split) => ({ ...x })))
    setTemplateNotes((prev: string) =>
      notesAfterScenarioChange(prev,
        templateNotesFor(template, previous),
        templateNotesFor(template, next)))
    // Same rule. This changes which splits the email describes - one end debt,
    // or a land loan and a construction facility - so the wording is as wrong
    // as it would be after a template chip.
    resetEmailFor(templateLabel(template))
  }

  function selectUse(next: string) {
    if (next === saleProceedsUse) return
    if (frozen) return
    const want = next === 'build'
      ? TEMPLATE_DEFAULTS.construction.splits
      : TEMPLATE_DEFAULTS.buy_sell.splits
    const cost = scenarioChangeCost(splits, want)
    if (cost) { setAskScenario({ use: next, cost, adds: splitsAdded(splits, want) }); return }
    applyUse(next, 'replace')
  }

  function updateSplit(i: number, key: keyof Split, val: string) {
    setSplits(prev => prev.map((s, idx) => idx === i ? { ...s, [key]: val } : s))
  }

  function handleOptionLvrChange(i: number, pctStr: string) {
    const pct = parseFloat(pctStr) || 0
    const price = parseFloat(purchasePrice.replace(/,/g, '')) || 0
    if (price > 0 && pct > 0) {
      const loanAmt = Math.round(price * pct / 100)
      const dep = Math.round(price - loanAmt)
      setSplits(prev => prev.map((sp, idx) => idx === i ? { ...sp, label: pctStr, amount: formatNumber(loanAmt.toString()), deposit: formatNumber(dep.toString()) } : sp))
    } else {
      setSplits(prev => prev.map((sp, idx) => idx === i ? { ...sp, label: pctStr } : sp))
    }
  }

  function updateSplitAmount(i: number, val: string) {
    setSplits(prev => prev.map((s, idx) => idx === i ? { ...s, amount: formatNumber(val) } : s))
  }

  function addSplit() {
    if (template === 'oo_lvr_compare') {
      setSplits(prev => [...prev, { label: `Option ${prev.length + 1}`, amount: '', rate: '6.14', type: 'P&I', deposit: '', lmiApplicable: '', lmi: '' }])
    } else {
      setSplits(prev => [...prev, { label: `Split ${prev.length + 1}`, amount: '', rate: '6.14', type: 'P&I' }])
    }
  }

  function removeSplit(i: number) {
    // THE OFFSET TICKS MOVE WITH THE LIST.
    //
    // They are positions now, so removing a split from the middle would leave
    // every tick after it pointing one loan too far down - an offset silently
    // sliding onto the wrong split, which is worse than the fault this replaced.
    // Worked out BEFORE the list changes, off the record as it stands.
    // See lib/offset-splits.ts.
    setOffsetSplitIdx(offsetsAfterRemoving(buildBcData(), i))
    setSplits(prev => prev.filter((_, idx) => idx !== i))
  }

  const effectiveLvr = lvr === 'Other' ? lvrCustom : lvr

  async function markBCComplete() {
    setMarkingComplete(true)
    const nowIso = new Date().toISOString()
    const { error } = await supabase.from('deals').update({ bc_completed_at: nowIso }).eq('id', deal.id)
    if (error) { setMarkingComplete(false); alert('Error marking BC complete: ' + error.message); return }
    setBcCompletedAt(nowIso)
    try {
      await fetch('/api/notify-broker-stage-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: deal.id, stage: 'BC' })
      })
    } catch (e) {
      // Non-fatal — completion itself succeeded even if the notification failed
    }
    setMarkingComplete(false)
  }

  // sendEmail decides only whether the CLIENT hears about it. Both ways record
  // that they agreed and both move the deal - see the note on the dialog below.
  async function handleMoveToLo(sendEmail = true) {
    setSendingMoveToLo(true)
    setMoveToLoMsg('')
    try {
      const res = await fetch('/api/send-next-steps-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dealId: deal.id, stage: 'BC', sendEmail })
      })
      const data = await res.json()
      if (!data.ok) { setMoveToLoMsg(data.error || 'Failed'); setSendingMoveToLo(false); return }
      setClientProceeded(true)
      setProceedInfo({ when: new Date().toISOString(), who: data.by ? `recorded by ${data.by}` : 'recorded by our office' })
      setShowMoveToLoPopup(false)
      // WHICH OF THE TWO HAPPENED, IN WORDS. "no email on file" used to cover
      // both a missing address and a deliberate choice not to write, so nobody
      // could tell them apart afterwards.
      setMoveToLoMsg(data.alreadyProceeded ? 'Already moved to LO'
        : data.emailSent ? 'Moved to LO — client emailed'
        : data.notSentOnPurpose ? 'Moved to LO — client not emailed'
        : 'Moved to LO — no email on file for client')
      onStageChange?.('LO')
    } catch (e: any) {
      setMoveToLoMsg(e.message)
    }
    setSendingMoveToLo(false)
  }

  const [sendToClientMsg, setSendToClientMsg] = useState('')

  function getCleanEmailHtml() {
    // Three different buttons reach this. Rather than trusting each one to have
    // checked, the thing that produces the HTML refuses to produce the wrong
    // email at all.
    // This used to refuse to produce the HTML at all when the email was out of
    // date. It no longer does: the banner above the preview says what has moved
    // and names it, and the send is the broker's call. See needsAttention().
    // NEVER A PLACEHOLDER IN WHAT IS SENT.
    //
    // This greeted a client with a literal "Hi [Client First Name]," whenever
    // the name was blank. The brackets look deliberate on a screen and mortifying
    // in an inbox. No name means no name - "Hello," is a greeting; an unfilled
    // form field is not.
    const fn = String(firstName ?? '').trim()
    const jfn = String(ffApp2.firstName ?? '').trim()
    const greetingName = (joint === 'Yes' && jfn && fn) ? `${fn} and ${jfn}` : (fn || jfn)
    const greeting = greetingName ? `Hi ${greetingName},` : 'Hello,'
    let clean = `<p style="font-size:14px;color:#333;margin-bottom:14px;line-height:1.6">${greeting}</p>`
    // Every paragraph the broker typed, kept as a paragraph. This used to be one
    // <p>, and HTML does not care about newlines - so a carefully laid out note
    // arrived at the client as a single wall of text.
    clean += emailParagraphs(brokerNotes, { colour: '#333', trailing: true })
    // The broker-only block is marked in the generated HTML, so removing it does
    // not depend on how it is styled. If the marker is ever missing, fail loudly
    // rather than mail a client a box headed "Broker personalisation".
    if (!/<!--BROKER-BOX-->[\s\S]*?<!--\/BROKER-BOX-->/.test(emailHtml)) {
      throw new Error('The broker personalisation block could not be found in the generated email.')
    }
    return emailHtml.replace(/<!--BROKER-BOX-->[\s\S]*?<!--\/BROKER-BOX-->/, clean)
  }

  // Puts the email on the clipboard as rich HTML, with a readable plain-text
  // alternative for anything that cannot take HTML. Never writes markup as text.
  // One copy, in lib/rich-text.ts.
  async function copyEmailToClipboard() {
    await copyHtmlAndPlain(getCleanEmailHtml())
  }

  async function copyEmailOnly() {
    try {
      await copyEmailToClipboard()
      setSendToClientMsg('Email copied — paste (Cmd+V) into the body in Outlook')
    } catch (e: any) {
      setSendToClientMsg(e?.message || 'Could not copy the email.')
    }
    setTimeout(() => setSendToClientMsg(''), 6000)
  }

  /**
   * `preCopied` - the wording is already on the clipboard, put there by the
   * click that opened the "send it again?" dialog. See lib/send-again.ts.
   */
  async function sendToClient(preCopied = false) {
    try {
      if (!preCopied) await copyEmailToClipboard()
      const subject = 'Your Borrowing Capacity'
      const applicantEmails = (deal.fact_find_data?.applicants || [])
        .map((a: any) => a.emailPersonal)
        .filter((e: string) => !!e)
      const to = applicantEmails.length > 0 ? Array.from(new Set(applicantEmails)).join(',') : (deal.clients?.email || '')
      const bccParam = deal.salestrekker_bcc ? `&bcc=${encodeURIComponent(deal.salestrekker_bcc)}` : ''
      const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}${bccParam}`
      // Persist and notify BEFORE navigating to mailto. Navigation can abort
      // in-flight requests, which previously lost Ellie's notification silently.
      const wasNotYetCompleted = !bcCompletedAt
      const nowIso = new Date().toISOString()
      // WHEN EACH QUESTION FIRST WENT OUT, RECORDED AS THE EMAIL GOES.
      //
      // Not when it was generated - a preview nobody sent has asked nobody
      // anything, and a client chased for a question they never received is
      // worse than one asked twice. The date is never moved on a later send:
      // how long somebody has been waiting is measured from the first ask.
      const updates: any = {
        bc_sent_at: nowIso,
      }
      if (!deal.assigned_credit_officer && !bcCompletedAt) {
        updates.bc_completed_at = nowIso
        setBcCompletedAt(nowIso)
      }
      const { error: updErr } = await supabase.from('deals').update(updates).eq('id', deal.id)
      if (updErr) console.error('[sendToClient] deal update failed', updErr)

  // THE FILE WRITES ITSELF WHEN THE EMAIL GOES.
  //
  // 29 Oct 2026. Catherine, item 6: keep a record of what we said to a client.
  // The portal has always known - it built the email and it stamped the time -
  // and it threw the record away afterwards, so a file note had two entries on
  // it and neither was an email.
  //
  // ONE LINE IN THE LOG, AND THE WORDING FOLDED BEHIND IT. public.deal_notes is
  // the log and always was; this just tells it about the emails. See
  // lib/email-as-text.ts for why the wording and not the web page.
  //
  // AND IT NEVER STOPS THE EMAIL. A log that can refuse to let a client be
  // emailed is a worse problem than a missing line, so it is attempted after
  // everything that matters and anything it throws is swallowed.
      try {
        const asked = goingOut(deal, questionsDropped).length
        await addSystemNote(deal.id,
          `Borrowing capacity emailed to ${to || 'the client'} by ${brokerSig || deal.assigned_broker || 'a broker'}.`
            + (asked ? ` Carried ${asked} ${asked === 1 ? 'question' : 'questions'}.` : ''),
          { id: me?.id || null, name: me?.name || brokerSig || '' },
          sentEmailAsText({
            what: 'Borrowing capacity sent', subject, to, bcc: deal.salestrekker_bcc,
            // `brand`, not deal.brand_id - that column does not exist, so this
            // note has recorded no brand since it was written. 12 Nov 2026.
            by: brokerSig || deal.assigned_broker, brand: brand || undefined,
            at: new Date(nowIso), html: emailHtml,
          }))
      } catch (e) { console.error('[sendToClient] file note failed', e) }

      let notifyFailed = false
      if (wasNotYetCompleted) {
        const trigger = deal.assigned_credit_officer ? 'bc_sent' : 'bc_action'
        try {
          const res = await fetch('/api/notify-salestrekker', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dealId: deal.id, trigger }),
            keepalive: true
          })
          if (!res.ok) {
            notifyFailed = true
            console.error('[notify-salestrekker] responded', res.status, await res.text())
          }
        } catch (err) {
          notifyFailed = true
          console.error('[notify-salestrekker] request failed', err)
        }
      }

      window.location.href = mailto
      setSendToClientMsg(notifyFailed
        ? 'Email copied — but the SalesTrekker notification did not send. Tell Fabio.'
        : 'Email copied — paste (Cmd+V) into the body in Outlook')
    } catch (e: any) {
      setSendToClientMsg(e?.message || 'Could not copy the email — nothing was sent.')
    }
    setTimeout(() => setSendToClientMsg(''), 6000)
  }

  async function generateEmail() {
    setGenerating(true)
    setEmailError('')
    const templateLabel = TEMPLATES.find(t => t.id === template)?.label || template
    const splitsText = splits.map(s => `${s.label}: $${s.amount} @ ${s.rate}% p.a. (${s.type})`).join('\n')
    const checklistText = checklist.length
      ? checklist.join(', ')
      : `Income $${incomeBase} p.a., ${dependants} dependants${ccLimit ? `, CC limit $${ccLimit}` : ''}${carLoan ? `, car loan $${carLoan}/mo` : ''}`

    const prompt = `Client: ${firstName} ${lastName}${joint === 'Yes' ? ' & partner' : ''}
Template: ${templateLabel}
Suburb/State: ${suburb || 'not specified'}
Property type: ${propertyType}
Purchase price: $${purchasePrice}
Deposit: $${deposit}
LVR: ${effectiveLvr}
Loan term: ${loanTerm} years
Loan structure:
${splitsText}
Broker notes: ${brokerNotes || 'None'}
Key assumptions: ${checklistText}`

    try {
      const res = await fetch('/api/generate-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ broker: brokerSig, brand, dealId: deal.id, formData: { ...buildBcData(), incomeBreakdown: [
          ...incomeBreakdownFor(ffApp, firstName || 'Applicant 1'),
          ...(joint === 'Yes' ? incomeBreakdownFor(ffApp2, ffApp2.firstName || 'Applicant 2') : [])
        ], housingExpense: buildHousingExpenseLine(ffApp), factFindChecklist: propertyChecklist(ff), jointFirstName: ffApp2.firstName || '',
          // The values behind the property cards. The BC holds no value per
          // property and must not invent one - these come from the fact find.
          // THE ID TRAVELS WITH THEM. The email groups its property cards by
          // resolving each split's securityId against this list - without the
          // id every split on a deal recorded after 12 Oct 2026 lands in "Other
          // lending" and the client gets one unheaded card instead of a card
          // per house. See propertyOf in lib/complex-refinance.ts.
          ffProperties: (ff.properties || []).map((pr: any) => ({
            id: pr?.id || '', address: pr?.address || '', value: pr?.value || '' })),
          // BOTH SCENARIOS, WHEN THERE ARE TWO. The email builder puts them side
          // by side; with one, nothing changes and it builds exactly the email
          // it builds today. See lib/bc-scenarios.ts.
          scenarioLabel: labelOf(buildBcData()),
          secondScenario: parkedOf(deal)[0]?.bc || null,
          questionsDropped,
          additionalNotes: templateNotes.split('\n').map((n: string) => n.trim()).filter(Boolean) } })
      })
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        setEmailError(err?.error || `Server error: ${res.status}`)
        setGenerating(false)
        return
      }
      const data = await res.json()
      if (data.html) { setEmailHtml(data.html); setEmailHtmlTemplate(template); setEmailFigures(dealFigures(deal)); setEmailQuestions(questionsDropped); setEmailResetFrom(''); if (data.brokerFirstName) { await supabase.from('deals').update({ broker_first_name: data.brokerFirstName }).eq('id', deal.id) } setActiveTab('preview') }
      else setEmailError('No email returned. Try again.')
    } catch (e: any) {
      setEmailError(`Error: ${e.message}`)
    }
    setGenerating(false)
  }

  return (
    <div onInputCapture={markTouched} onChangeCapture={markTouched}>
      {draft.offer && (
        <DraftBanner at={draft.offer.at}
          onRestore={() => { applyBcData(draft.offer!.value); markTouched(); draft.taken() }}
          onDiscard={draft.dismiss} />
      )}
      {/* ONE ROW, AT THE TOP, WHERE THE TABS USED TO BE.
          23 Oct 2026. What was here: two pills, a grey rule, and a black
          button that moved the deal to the lending options. Fabio, looking at
          this beside the same row on the LO: "see right now theres NO
          consistency". The two screens used different words, different shapes
          and different colours for the same four things, and on the LO the tab
          you were standing on was the same solid black as the button that
          moved the deal.
          The view switch, who is doing it, and every action are now one row,
          drawn by one component, identical on both screens. */}
      {/* WHAT THE BROKER SAID, ABOVE EVERYTHING ELSE ON THE SCREEN.
          27 Oct 2026. A credit assessor who opens this deal from an email or
          from the board has never seen the day's list, and the one thing they
          must not do is start reworking without reading why. */}
      <ReworkBanner rework={reworkOn(deal, 'bc')} what="BC" />

      <WhatNow
        stage="bc"
        deal={deal}
        view={activeTab === 'preview' ? 'email' : 'form'}
        onView={v => setActiveTab(v === 'email' ? 'preview' : 'form')}
        canAllocate={!bcCompletedAt}
        emailStale={emailNeedsAttention}
        onOwnerChange={handOwner}
        actions={[
          // Credit handing it back. Only while somebody else is carrying
          // it, and only until they have.
          ...(deal.assigned_credit_officer && !bcCompletedAt ? [{
            label: markingComplete ? 'Marking...' : 'Done',
            tone: 'done' as const,
            onClick: () => setHandingOver(true),
            primary: true,
            title: 'Tells the broker the BC is ready for their review',
          }] : []),
          {
            label: 'Send to client',
            tone: 'info' as const,
            doneLabel: 'Sent to client',
            onClick: () => {
              if (!canSendToClient) return
              // Already answered once on the handover - never asked twice.
              if (bcCompletedAt) { sendToClient(); return }
              setThenSend(true); setHandingOver(true)
            },
            primary: !(deal.assigned_credit_officer && !bcCompletedAt),
            done: !!deal.bc_sent_at,
            waiting: !canSendToClient || !emailHtml,
            since: deal.bc_sent_at ? dayMonth(deal.bc_sent_at) : undefined,
            // SENDING IT AGAIN. The green tick is a fact, not a lock.
            again: canSendAgain(deal, 'bc') && canSendToClient && emailHtml ? {
              label: 'Send again',
              title: 'Sends this email to the same people again',
              // THE COPY HAPPENS ON THE CLICK, THE QUESTION AFTER IT.
              // 30 Oct 2026 - see lib/send-again.ts. Asking first spent the
              // click, the clipboard write was refused, and this button did
              // nothing at all.
              onClick: async () => {
                // THE CLIENT AGREED, SO THE QUESTION IS A BIGGER ONE - and the
                // clipboard copy still happens here, on the live click.
                if (undoesTheAgreement(deal, 'bc')) {
                  let copied = true
                  try { await copyEmailToClipboard() } catch { copied = false }
                  setUndoThen({ what: 'again', copied })
                  return
                }
                const next = await copyBeforeAsking(copyEmailToClipboard, () =>
                  confirm('Send this email to the client again?\n\nThey get it at the same addresses as last time.'))
                if (next === 'cancelled') return
                if (next === 'could-not-copy') {
                  setSendToClientMsg('Could not copy the email — nothing was sent.')
                  setTimeout(() => setSendToClientMsg(''), 6000)
                  return
                }
                await sendToClient(true)
              },
            } : undefined,
            title: !canSendToClient ? 'Only a broker can send this to the client'
                 : freshness.state === 'stale' ? 'Heads up: this email was written for a different scenario.'
                 : freshness.state === 'figures-moved' ? 'Heads up: figures have changed since this email was written.'
                 : freshness.state === 'questions-moved' ? 'Heads up: the questions have changed since this email was written. Rebuild it.' : '',
          },
          {
            tone: 'done' as const,
            label: deal.client_proceeded
              ? `Client agreed${agreedDay(proceedInfo.when)}`
              : 'Client agreed',
            onClick: () => setShowMoveToLoPopup(true),
            done: !!deal.client_proceeded,
            waiting: !deal.bc_sent_at && !deal.client_proceeded,
            since: deal.client_proceeded ? proceedInfo.who : undefined,
            title: 'They pressed Proceed in the email, or we record it here',
          },
          // SEND IT BACK. Only a broker, and only where credit did the work.
          // 25 Nov 2026: the client agreeing is no longer a third rule that
          // hides this - it is a question asked first. See canSendBack() in
          // lib/send-it-back.ts, which is where both rules live.
          ...(canSendToClient && canSendBack(deal, 'bc').ok ? [{
            label: '\u21BA Send it back',
            tone: 'urgent' as const,
            onClick: () => {
              if (undoesTheAgreement(deal, 'bc')) { setUndoThen({ what: 'back' }); return }
              setSendingBack(true)
            },
            title: 'Tells credit this BC needs doing again, and why',
          }] : []),
        ]}
      />


      {/* WHAT WE STILL NEED FROM THE CLIENT.
          27 Oct 2026. Between the strip and the preview, because the broker is
          already here when they press Send. Unticking a line takes it out of
          the preview underneath straight away - the panel and the email are the
          same list, so there is never a question about what actually goes. */}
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
        <UndoTheAgreement deal={deal} stage="bc"
          byName={brokerSig || deal.assigned_broker || 'Broker'}
          what={undoThen.what === 'again' ? 'send it again' : 'send it back'}
          onCancel={() => setUndoThen(null)}
          onDone={async () => {
            const was = undoThen
            setUndoThen(null)
            if (was.what === 'back') { setSendingBack(true); return }
            if (was.copied === false) {
              setSendToClientMsg('Could not copy the email — nothing was sent. The agreement has come off.')
              setTimeout(() => setSendToClientMsg(''), 6000)
              return
            }
            await sendToClient(true)
          }} />
      )}

      {sendingBack && (
        <SendItBack deal={deal} stage="bc" byName={brokerSig || deal.assigned_broker || 'Broker'}
          onCancel={() => setSendingBack(false)}
          onDone={() => window.location.reload()} />
      )}

      {sendToClientMsg && (
        <div className="mb-3 text-[12.5px] text-info bg-info-bg border border-info-edge rounded-lg px-3 py-1.5 inline-block">{sendToClientMsg}</div>
      )}
      {handErr && (
        <div className="mb-3 text-[12.5px] text-chase bg-chase-bg border border-chase-edge rounded-lg px-3 py-1.5 inline-block">{handErr}</div>
      )}
      <div className="mb-4" />

      {/* Follows the button. This message only existed inside Preview & share,
          so pressing the button from the BC form tab said nothing at all. */}
      {moveToLoMsg && (
        <div className="mb-4 text-xs text-green-600 bg-green-50 border border-green-200 rounded-lg px-3 py-2 inline-block">
          {moveToLoMsg}
        </div>
      )}



      {/* THE DIALOG LIVES AT THE TOP LEVEL, NOT INSIDE A TAB.
        *
        * 17 Sep 2026, the same fault on the BC: "we are clicking on client
        * agreed move to LO, nothing happens."
        *
        * The button sits above the tabs and is always on screen. This dialog was
        * written inside the Preview & share block, so pressing the button from
        * the form tab set the flag and drew nothing at all - no dialog, no
        * error, nothing in the console. It worked from Preview and nowhere else.
        *
        * The same half-fix was made on 16 Sep, when the button and its green
        * message were moved up beside the tabs and the dialog was left behind.
        * Out here it opens from whichever tab somebody is looking at. */}
      {showMoveToLoPopup && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          {/* TWO WAYS OUT, NOT ONE.
            *
            * 12 Oct 2026. Fabio: "sometimes we need the deal to go from BC
            * straight to LO ... we dont so need that blockage to be an option".
            * Until now the only way to avoid emailing the client was Cancel,
            * which left the deal on BC and the client never recorded as having
            * agreed - so the choice was between an email nobody wanted and a
            * deal that could not move.
            *
            * Both buttons record the agreement and move the deal. Emailing stays
            * the dark one, because it is still the normal case. */}
          {/* WIDER, AND A SIZE UP ON THE TEXT. Fabio, 12 Oct 2026: "I like the box
              just need the pop up box to be slightly larger hard to read on
              current size". This dialog asks somebody to decide whether an email
              goes to a real client, so it is the wrong place to be squinting. */}
          <div className="bg-card rounded-2xl p-7 w-[560px] shadow-xl">
            <div className="text-[17px] font-semibold mb-1.5 text-ink">Client agreed — move to LO</div>
            <p className="text-[13.5px] text-gray-500 mb-4 leading-relaxed">This records that they agreed and moves the deal to Lending options. Choose whether they get the next-steps email.</p>
            <div className="flex flex-col gap-2 mb-5">
              <div className="border border-gray-200 rounded-xl px-3 py-2.5">
                <div className="text-[14px] font-semibold text-ink mb-1">Email the client and move</div>
                <div className="text-[12.5px] text-gray-500 leading-relaxed">Sends the next-steps email, including the bank statement link if one is entered &mdash; the same thing they would get if they had clicked &quot;ready to proceed&quot; themselves.</div>
              </div>
              <div className="border border-gray-200 rounded-xl px-3 py-2.5">
                <div className="text-[14px] font-semibold text-ink mb-1">Just move to LO</div>
                <div className="text-[12.5px] text-gray-500 leading-relaxed">No email goes out. Use this when they have already sent their statements, or you are taking it straight to a lender.</div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowMoveToLoPopup(false)} className="px-4 py-2.5 text-[13.5px] border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleMoveToLo(false)} disabled={sendingMoveToLo}
                className="px-4 py-2.5 text-[13.5px] border border-gray-300 text-ink rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50">
                {sendingMoveToLo ? 'Moving...' : 'Just move to LO'}
              </button>
              <button onClick={() => handleMoveToLo(true)} disabled={sendingMoveToLo}
                className="px-4 py-2.5 text-[13.5px] bg-ink text-page rounded-lg font-medium hover:opacity-90 disabled:opacity-50">
                {sendingMoveToLo ? 'Sending...' : 'Email the client and move'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'form' && (
        <div>
          {/* TWO SCENARIOS ON ONE DEAL, instead of cloning the deal.
              The tab you are on IS the scenario everything downstream is built
              from - which is only safe while nothing downstream exists, and that
              is exactly why the swap disappears once it does. See
              lib/bc-scenarios.ts. */}
          {(scenarioCount(deal) > 1 || canAdd(deal)) && (
            <div className="bg-card border border-gray-100 rounded-xl p-4 mb-4">
              <div className="flex items-center gap-2 flex-wrap">
                {/* A DELETE ON THE TAB ITSELF. 15 Oct 2026 - the only way to remove a
                    scenario was a grey "Remove the other" link at the far right, which
                    could never remove the one you were looking at. Fabio: "if I remove
                    the investment purchase scenario, it deletes everything within that
                    scenario." See removeScenario in lib/bc-scenarios.ts. */}
                {tabsOf(liveDeal()).map((t, tabIndex) => {
                  const cannot = whyNotDelete(liveDeal(), tabIndex)
                  return (
                  <span key={t.label + t.parkedIndex} className={t.live
                      ? 'inline-flex items-center gap-2 bg-done-bg border border-done-edge text-done rounded-lg pl-3 pr-1.5 py-1.5 text-[12.5px] font-semibold'
                      : canSwap(deal)
                        ? 'inline-flex items-center gap-2 bg-card border border-gray-200 text-gray-600 rounded-lg pl-3 pr-1.5 py-1.5 text-[12.5px]'
                        : 'inline-flex items-center gap-2 bg-panel border border-dashed border-gray-200 text-faint rounded-lg pl-3 pr-1.5 py-1.5 text-[12.5px]'}>
                    {t.live && <span className="w-[7px] h-[7px] rounded-full bg-done inline-block" />}
                    <button disabled={scenarioBusy || (!t.live && !canSwap(deal))}
                      onClick={() => { if (t.live) return
                        const w = swapTo(liveDeal(), t.parkedIndex); if (w) writeScenarios(w) }}
                      title={!t.live && !canSwap(deal)
                        ? 'Lending options have been started on the other scenario. Clone the deal to change it.'
                        : ''}
                      className={t.live ? 'cursor-default' : 'hover:text-brand-ink transition'}>
                      {t.label}
                    </button>
                    {scenarioCount(deal) > 1 && (
                      <button disabled={scenarioBusy || !!cannot}
                        title={cannot || `Delete "${t.label}" and everything in it`}
                        aria-label={`Delete ${t.label}`}
                        onClick={() => {
                          if (cannot) return
                          if (!window.confirm(`Delete "${t.label}"? Everything typed into it goes with it.`)) return
                          const w = removeScenario(liveDeal(), tabIndex); if (w) writeScenarios(w) }}
                        className={cannot
                          ? 'w-[18px] h-[18px] rounded-md text-faint cursor-default'
                          : 'w-[18px] h-[18px] rounded-md text-gray-400 hover:text-chase hover:bg-chase-bg transition'}>
                        &times;
                      </button>
                    )}
                  </span>
                )})}
                {canAdd(deal) && (
                  <button disabled={scenarioBusy}
                    onClick={() => { const w = addScenario(liveDeal(), 'Second scenario'); if (w) writeScenarios(w) }}
                    className="text-xs text-brand-ink hover:underline px-1">+ Add scenario</button>
                )}
                {scenarioCount(deal) > 1 && (
                  <div className="ml-auto flex items-center gap-3">
                    <button disabled={scenarioBusy}
                      onClick={() => { const name = window.prompt('Call this scenario', labelOf(buildBcData()))
                        if (name && name.trim()) writeScenarios(renameLive(liveDeal(), name.trim())) }}
                      className="text-[11.5px] text-gray-400 hover:text-ink">Rename</button>
                  </div>
                )}
              </div>
              {scenarioCount(deal) > 1 && (
                <div className="text-[11.5px] text-done mt-2.5">
                  {downstreamStarted(deal)
                    ? <span className="text-chase">Lending options have been started on this scenario, so it is the one going ahead. To change it now, clone the deal.</span>
                    : <>This is the scenario going ahead &mdash; lending options and compliance are built from it.</>}
                </div>
              )}
              {/* WHAT THE CLIENT SAID. Recorded when they pressed one of the two
                  buttons in the email - a preference, not a switch. Somebody
                  here still chooses. See markProceeded in lib/proceed-flow.ts. */}
              {(deal.client_chose_scenario === 1 || deal.client_chose_scenario === 2) && (
                <div className="text-[11.5px] text-done mt-2 font-semibold">
                  The client pressed Option {deal.client_chose_scenario}
                  {deal.client_chose_scenario_at ? ` on ${auDate(deal.client_chose_scenario_at)}` : ''}
                  {' \u2014 '}
                  {tabsOf(deal)[deal.client_chose_scenario - 1]?.label || ''}
                </div>
              )}
              {scenarioError && <div className="text-[11.5px] text-red-600 mt-2">{scenarioError}</div>}
            </div>
          )}

          <div className="bg-card border border-gray-100 rounded-xl p-4 mb-4">
            <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">BC template</div>
            {/* THE SAME GUARD AS THE SCENARIO TABS, AND THE SAME SENTENCE.
                *
                * 9 Oct 2026. This was the unlocked half of the pair: the tabs
                * above refuse to swap once the lending options have been
                * started, and these chips would change the scenario underneath
                * a finished LO, a sent email and completed compliance without
                * a word. Both are "change the scenario"; both are now the same
                * rule, read from the same function. */}
            {frozen ? (
              <div className="flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-2 bg-info-bg border border-info-edge rounded-lg px-3.5 py-2">
                  <svg className="text-done" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.4 L6.2 11.4 L13 4.6"/></svg>
                  <span className="text-sm font-semibold text-info">{templateLabel(template)}</span>
                </span>
                <span className="text-[11.5px] text-chase leading-relaxed">
                  Lending options have been started on this scenario, so it is the one going ahead.
                  To change it now, clone the deal.
                </span>
              </div>
            ) : deal.bc_completed_at && !showAllTemplates ? (
              <div className="flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-2 bg-info-bg border border-info-edge rounded-lg px-3.5 py-2">
                  <svg className="text-done" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.4 L6.2 11.4 L13 4.6"/></svg>
                  <span className="text-sm font-semibold text-info">{templateLabel(template)}</span>
                </span>
                <button onClick={() => setShowAllTemplates(true)} className="text-xs text-brand-ink hover:underline">Change scenario</button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map(t => (
                  <button key={t.id} onClick={() => selectTemplate(t.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${template === t.id ? 'bg-brand border-brand text-on-brand' : 'border-gray-200 text-gray-600 hover:border-brand hover:text-brand-ink'}`}>
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* KEEP OR REPLACE. Only ever on screen when the click would actually
              cost something - see scenarioChangeCost in lib/scenario-change.ts.
              A broker setting a fresh deal up and flicking between scenarios
              never sees it. */}
          {askScenario && (
            <div className="fixed inset-0 z-50 bg-black/25 flex items-center justify-center p-4"
                 onClick={() => setAskScenario(null)}>
              <div className="bg-card rounded-2xl shadow-xl max-w-md w-full p-5" onClick={e => e.stopPropagation()}>
                <div className="text-[15px] font-semibold mb-2">
                  Change to {askScenario.use
                    ? (SALE_PROCEEDS_USE.find(o => o.value === askScenario.use)?.label || askScenario.use)
                    : (TEMPLATES.find(t => t.id === askScenario.id)?.label || askScenario.id)}?
                </div>
                <p className="text-xs text-gray-500 leading-relaxed mb-3">
                  That scenario sets up its own loan splits. You have typed into the ones you have now.
                </p>
                <div className="bg-chase-bg border border-chase-edge rounded-lg px-3 py-2.5 mb-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-red-700 mb-1.5">Would be replaced</div>
                  {askScenario.cost.lines.map((l, i) => (
                    <div key={i} className="text-xs text-chase py-0.5">{l}</div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => { applyAsk(askScenario, 'keep'); setAskScenario(null) }}
                    className="text-xs font-semibold bg-brand text-ink rounded-lg px-3.5 py-2">
                    Keep my splits{askScenario.adds > 0 ? ` (adds ${askScenario.adds} blank)` : ''}
                  </button>
                  <button onClick={() => { applyAsk(askScenario, 'replace'); setAskScenario(null) }}
                    className="text-xs font-semibold border border-gray-200 text-gray-600 rounded-lg px-3.5 py-2 hover:border-gray-300">
                    Replace them
                  </button>
                  <button onClick={() => setAskScenario(null)}
                    className="text-xs text-gray-400 rounded-lg px-3 py-2 hover:text-gray-600">Cancel</button>
                </div>
              </div>
            </div>
          )}

          {/* ONE COLUMN, NOT TWO.

              The form was a two-column grid: a Notes card on the left and
              everything else on the right. On a complex refinance with four
              splits the right column ran for pages while the left sat empty
              under the Notes card, and each split had half the width it needed
              - a property address wrapped over three lines.

              One column gives the splits their width back, and the page now
              runs in the order the work is done: the numbers, then the words
              that go to the client. Fabio, 3 Oct 2026. */}
          <div className="flex flex-col gap-4">
              {/* SECURITIES FIRST, THEN THE SPLITS AGAINST THEM.
                  Fabio, 12 Oct 2026: "securities tab should be at the top". It
                  was the last thing inside the Loan splits card, which is the
                  wrong way round - you choose the houses, then you split against
                  them, and the split's Security dropdown is a list of whatever
                  was ticked here. Below the splits it was a list nobody had
                  filled in yet by the time they needed it. Same block, moved. */}
                  {/* THE SECURITIES, TICKED FROM THE FACT FIND.
                    *
                    * 12 Oct 2026. Fabio: "I want the ability of adding multiple
                    * securities ... ensure carries to LO and Compliance".
                    *
                    * This block used to list whatever the splits had TYPED, keyed
                    * by the address string. So nothing recorded which properties
                    * were actually security, the total security value could not
                    * be worked out, and two spellings of one house were two rows.
                    *
                    * The fact find already holds every property with its id,
                    * value, use and type. Ticking is the whole job - nothing is
                    * retyped, and a value corrected on the fact find corrects the
                    * LVR here, because it is read rather than copied.
                    *
                    * See lib/securities.ts. */}
                  {canHaveManySecurities(template) && (() => {
                    const props = ffProperties(ff)
                    if (props.length === 0) {
                      return (
                        <div className="border border-chase-edge bg-chase-bg rounded-lg p-3 text-[12px] text-chase">
                          No properties on the fact find yet, so there is nothing to secure this against.
                          Add them on the Fact Find tab and they appear here.
                        </div>
                      )
                    }
                    const bcNow = buildBcData()
                    const secs = securitiesOf(bcNow, ff)
                    // THE TOTAL COUNTS THE HOUSE BEING BOUGHT. 20 Oct 2026 - on
                    // a top up + purchase this added up the properties they
                    // already own and stopped, so the deal-level LVR left out
                    // both the purchase price and the loan buying it. That is
                    // the figure a lender assesses across the security it takes.
                    const secsAll = securitiesWithPurchase(bcNow, ff, deal?.purchase_address)
                    const t = totalsOf(secsAll)
                    const buyRow = secsAll.find(x => x.id === BEING_PURCHASED)
                    // Grouped against every security including the purchase,
                    // so the row below can show what is drawn on it.
                    const groups = groupBySecurity(splits, secsAll)
                    const orphans = orphanSplits(splits, secs)
                    const drawnOf = (id: string) => groups.find(g => g.security.id === id)?.drawn || 0
                    const toggle = (id: string) => setSecurityIds(
                      securityIds.includes(id) ? securityIds.filter(x => x !== id) : [...securityIds, id])

                    return (
                      <div className="border border-gray-100 rounded-lg p-3 bg-card">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">
                          Securities for this loan
                        </div>
                        <p className="text-[11px] text-gray-400 mb-2.5">
                          {props.length} propert{props.length === 1 ? 'y' : 'ies'} on the fact find.
                          Tick the ones this loan is secured by.
                        </p>

                        {/* ONE FACILITY OR TWO. 20 Oct 2026, and not presentation.
                          *
                          * Fabio: "if we add into the current split, let's estimate the
                          * repayments, which is the 500 plus the 300. But if we mark it as a
                          * second split, then we can do the repayments just on that split."
                          *
                          * Merged means ONE split holding the new total, so every repayment
                          * downstream is worked out on the whole $800,000 - $4,093 a month
                          * against $1,535 on a client's screen. */}
                        {isTopUp(template) && (
                          <div className="flex items-center gap-2 mb-3 flex-wrap">
                            <span className="text-[11px] text-gray-400">On the ones being topped up:</span>
                            {[[false, 'A separate split'], [true, 'Added to the current loan']].map(([v, label]) => (
                              <button key={String(label)} type="button"
                                onClick={() => applyIncreaseMerged(v as boolean)}
                                aria-pressed={increaseMerged === v}
                                className={`text-[11.5px] rounded-lg px-3 py-[5px] border transition ${
                                  increaseMerged === v
                                    ? 'border-brand text-brand-ink bg-brand/5 font-medium'
                                    : 'border-gray-200 text-gray-500 hover:bg-page'}`}>
                                {label as string}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-col gap-1">
                          {props.map(p => {
                            const on = securityIds.includes(String(p.id))
                            const sec = secs.find(x => x.id === String(p.id))
                            const l = sec ? lvrOf(sec) : null
                            // WHAT THE THREE BOXES ALREADY KNOW. Shown as the
                            // placeholder, never written - see the note in
                            // lib/security-figures.ts. A zero is not shown at
                            // all: a $0 in a box reads as an answer.
                            const known = boxesFor(bcNow, ff, String(p.id))
                            const ghost = (n: number) => n > 0 ? formatNumber(String(Math.round(n))) : undefined
                            return (
                              <div key={String(p.id)}
                                   className={`flex items-center gap-3 flex-wrap rounded-lg px-2 py-1.5 ${on ? '' : 'opacity-55'}`}>
                                <button type="button" onClick={() => toggle(String(p.id))}
                                  aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${p.address || 'this property'} as security`}
                                  className={`shrink-0 w-4 h-4 rounded border-[1.5px] flex items-center justify-center text-[10px] font-bold ${
                                    on ? 'bg-ink border-ink text-page' : 'bg-card border-gray-300 text-transparent'}`}>
                                  &#10003;
                                </button>
                                <span className="text-[12.5px] text-ink flex-1 min-w-[170px]">
                                  {p.address || 'Address not recorded'}
                                </span>
                                <span className="text-[11px] text-gray-400 w-[96px]">{p.ownershipType || ''}</span>
                                <span className="text-[11px] text-gray-400 w-[86px] text-right">
                                  {fmtMoney(Number(String(p.value || '').replace(/[^0-9.]/g, '')) || 0)}
                                </span>
                                {on ? (
                                  <>
                                    {/* OWES / RELEASING / LIMIT, per property. The one set of
                                        these fields that used to sit below belonged to
                                        whichever house you had in your head. 15 Oct 2026. */}
                                    <div className="w-[128px]">
                                      <NumberInput value={securityBalances[String(p.id)] || ''}
                                        placeholder={ghost(known.owes)}
                                        onChange={(v: string) => setSecurityBalances({ ...securityBalances, [String(p.id)]: v })} />
                                      <span className="block text-[10px] text-gray-400 mt-0.5">owes now</span>
                                    </div>
                                    {/* NOT ON A SCENARIO THAT RELEASES NOTHING.
                                        16 Oct 2026 - see canReleaseEquity in
                                        lib/complex-refinance.ts. */}
                                    {canReleaseEquity(template) && !isTopUp(template) && (
                                      <div className="w-[128px]">
                                        <NumberInput value={securityReleases[String(p.id)] || ''}
                                          placeholder={ghost(known.releasing)}
                                          onChange={(v: string) => setSecurityReleases({ ...securityReleases, [String(p.id)]: v })} />
                                        <span className="block text-[10px] text-gray-400 mt-0.5">releasing</span>
                                      </div>
                                    )}
                                    {/* INCREASING, NOT RELEASING. 20 Oct 2026. A top up adds to a
                                        loan that is staying where it is - and the LVR counts this
                                        PLUS what is owed now. $500,000 + $300,000 against
                                        $1,000,000 is 80%, never the 30% you get from the increase
                                        on its own. See lib/top-up.ts. */}
                                    {isTopUp(template) && (
                                      <div className="w-[128px]">
                                        <div className={securityDollarForDollar[String(p.id)] ? 'opacity-40 pointer-events-none' : ''}>
                                          <NumberInput value={securityIncreases[String(p.id)] || ''}
                                            onChange={(v: string) => setIncreaseOn(String(p.id), v)} />
                                        </div>
                                        <span className="block text-[10px] text-gray-400 mt-0.5">
                                          {securityDollarForDollar[String(p.id)] ? 'no increase' : 'increasing by'}
                                        </span>
                                      </div>
                                    )}
                                    <div className="w-[128px]">
                                      <NumberInput value={securityLimits[String(p.id)] || ''}
                                        placeholder={ghost(known.limit)}
                                        onChange={(v: string) => setSecurityLimits({ ...securityLimits, [String(p.id)]: v })} />
                                      <span className="block text-[10px] text-gray-400 mt-0.5">new limit</span>
                                    </div>
                                    <span className="text-[11px] text-gray-400 w-[52px] text-right">
                                      {l === null ? '' : pct(l)}
                                    </span>
                                    <span className="text-[11px] text-gray-400 w-[110px] text-right">
                                      drawn {fmtMoney(drawnOf(String(p.id)))}
                                    </span>
                                    {/* A VALUATION IS OF A HOUSE, SO IT IS ON THE HOUSE.
                                      * 4 Nov 2026. A deal with a house being refinanced and
                                      * one being bought has two of them - different lenders,
                                      * different weeks - and a single button at the top of
                                      * the page could not say which it meant. See
                                      * components/OrderValuation.tsx. */}
                                    <OrderValuation deal={deal} me={me}
                                      security={{ id: String(p.id), address: String(p.address || ''),
                                        use: String(p.ownershipType || ''),
                                        value: String(p.value || ''),
                                        limit: String(securityLimits[String(p.id)] || known.limit || '') }} />
                                    {/* THE TICK CHANGES THE ARITHMETIC, NOT THE LABEL. Ticked,
                                        there is no increase split, the LVR is the balance alone,
                                        and this property contributes nothing to funds to complete
                                        - a dollar for dollar refinance releases no cash. */}
                                    {isTopUp(template) && (
                                      <button type="button"
                                        onClick={() => setSecurityDollarForDollar({
                                          ...securityDollarForDollar,
                                          [String(p.id)]: !securityDollarForDollar[String(p.id)],
                                        })}
                                        aria-pressed={!!securityDollarForDollar[String(p.id)]}
                                        className={`shrink-0 text-[10.5px] font-semibold rounded-full px-2.5 py-[3px] border transition ${
                                          securityDollarForDollar[String(p.id)]
                                            ? 'bg-waiting-bg border-waiting-edge text-waiting'
                                            : 'bg-card border-gray-200 text-gray-400 hover:bg-page'}`}
                                        title="This loan moves to the lender at the same balance. No increase, and no cash released.">
                                        {securityDollarForDollar[String(p.id)] ? '\u2713 dollar for dollar' : 'dollar for dollar?'}
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-[11px] text-gray-400 flex-1 text-right">not security</span>
                                )}
                                {/* THE THREE FIGURES THAT CANNOT ALL BE TRUE.
                                    20 Oct 2026 - owes $942,441, increasing by $200,000,
                                    new limit $1,599,941 on one row, and nothing said so.
                                    The LVR follows the limit, so a mistyped limit is a
                                    wrong LVR in front of a client. */}
                                {/* OVER 80% ON THIS PROPERTY, SO THE QUESTION IS
                                    ASKED HERE. 20 Oct 2026 - a lender prices the
                                    premium on the house it takes, and these boxes
                                    were switched off entirely on any deal with
                                    ticked securities. See lib/lmi.ts. */}
                                {on && l !== null && l > 80 && (() => {
                                  const id = String(p.id)
                                  const applies = securityLmiApplicable[id] || ''
                                  return (
                                    <div className="basis-full ml-7 mt-1 mb-0.5 bg-chase-bg border border-chase-edge
                                                    rounded-lg px-3 py-2 flex items-center gap-2.5 flex-wrap">
                                      <span className="text-[11.5px] text-chase flex-1 min-w-[200px] leading-snug">
                                        <b>Over 80% on this property.</b>{' '}
                                        {fmtMoney(Number(String(sec?.limit || '').replace(/[^0-9.]/g, '')) || 0)} against{' '}
                                        {fmtMoney(Number(String(sec?.value || '').replace(/[^0-9.]/g, '')) || 0)}.
                                        LMI is a consideration here.
                                      </span>
                                      <span>
                                        <select className={selectCls} value={applies}
                                          onChange={e => setSecurityLmiApplicable({ ...securityLmiApplicable, [id]: e.target.value })}>
                                          <option value="">Select</option>
                                          <option value="Applicable">LMI applicable</option>
                                          <option value="Waived">LMI waived</option>
                                        </select>
                                        <span className="block text-[9.5px] text-chase mt-0.5">status</span>
                                      </span>
                                      {applies === 'Applicable' && (
                                        <>
                                          <span className="w-[112px]">
                                            <NumberInput value={securityLmi[id] || ''}
                                              onChange={(v: string) => setSecurityLmi({ ...securityLmi, [id]: v })} />
                                            <span className="block text-[9.5px] text-chase mt-0.5">estimate</span>
                                          </span>
                                          <span>
                                            <select className={selectCls} value={securityLmiTreatment[id] || ''}
                                              onChange={e => setSecurityLmiTreatment({ ...securityLmiTreatment, [id]: e.target.value })}>
                                              <option value="">Select</option>
                                              <option value={LMI_CAPITALISED}>Capitalised</option>
                                              <option value={LMI_SETTLEMENT}>Paid at settlement</option>
                                            </select>
                                            <span className="block text-[9.5px] text-chase mt-0.5">how it is paid</span>
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  )
                                })()}

                                {on && limitDisagreement(bcNow, String(p.id)) && (
                                  <p className="basis-full text-[11px] text-chase leading-relaxed pl-7 pr-2">
                                    {limitDisagreement(bcNow, String(p.id))}
                                  </p>
                                )}
                              </div>
                            )
                          })}

                          {/* THE HOUSE NOBODY OWNS YET, AS A ROW LIKE ANY OTHER.
                            * 20 Oct 2026. Read only: there is no fact find
                            * property to tick, nothing owed on it and nothing to
                            * top up. It is here so the purchase carries its own
                            * LVR instead of leaning on a house that is only
                            * being topped up - the Alter Street fault of 15 Oct,
                            * where one property carried three loans and printed
                            * 124%. Its value is the purchase price and its limit
                            * is the loan that buys it; neither is invented, both
                            * are already on this form. */}
                          {buyRow && (
                            <div className="flex items-center gap-3 flex-wrap rounded-lg px-2 py-1.5">
                              {/* TICKED, AND NOT A BUTTON. An empty box on this
                                  list means "not security", and the loan that
                                  buys a house is always secured by it - there
                                  is nothing here to decide. 29 Oct 2026, Fabio:
                                  "I cannot link the new purchase to the
                                  security at the top." */}
                              <span title="Always security for the loan that buys it"
                                className="shrink-0 w-4 h-4 rounded border-[1.5px] border-gray-300 bg-gray-200
                                           text-gray-500 flex items-center justify-center text-[10px] font-bold">
                                &#10003;
                              </span>
                              <span className="text-[12.5px] text-ink flex-1 min-w-[170px]">
                                {BEING_PURCHASED_LABEL}
                              </span>
                              <span className="text-[11px] text-gray-400 w-[96px]">
                                {newPurchasePropertyType || ''}
                              </span>
                              <span className="text-[11px] text-gray-400 w-[86px] text-right">
                                {fmtMoney(Number(String(buyRow.value || '').replace(/[^0-9.]/g, '')) || 0)}
                              </span>
                              <span className="text-[11px] text-gray-400 w-[128px]">nothing owed yet</span>
                              {isTopUp(template) && (
                                <span className="text-[11px] text-gray-400 w-[128px]">nothing to top up</span>
                              )}
                              <span className="text-[11px] text-gray-500 w-[128px] text-right tabular-nums">
                                {fmtMoney(Number(String(buyRow.limit || '').replace(/[^0-9.]/g, '')) || 0)}
                              </span>
                              <span className="text-[11px] text-gray-400 w-[52px] text-right">
                                {lvrOf(buyRow) === null ? '' : pct(lvrOf(buyRow) as number)}
                              </span>
                              <span className="text-[11px] text-gray-400 w-[110px] text-right">
                                drawn {fmtMoney(groups.find(g => g.security.id === BEING_PURCHASED)?.drawn || 0)}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* NO COMBINED TOTAL. See the note on 29 Oct 2026 - two
                          * houses carrying two loans are two transactions, and
                          * one percentage across them describes neither. Each
                          * row above carries its own.
                          *
                          * The strip stays for what IS about one house: the
                          * premium recorded against it, and the two properties
                          * that cannot agree how it is paid. */}
                        {secs.length > 0 && (
                          <div className="mt-2.5 pt-2.5 border-t border-card-line flex items-center gap-3 flex-wrap text-[12px]">
                            {/* THE ONE FIGURE THE REST OF THE PORTAL READS, shown
                                beside the properties that produced it. */}
                            {(() => {
                              const rows = lmiBySecurity(bcNow)
                              if (rows.length === 0) return null
                              const total = rows.reduce((x, r) => x + r.amount, 0)
                              // secsAll, not secs: the house being bought
                              // can carry the premium and it is not on the
                              // fact find. 29 Oct 2026.
                              const names = rows.map(r =>
                                secsAll.find(x => x.id === r.id)?.address || 'a security').join(', ')
                              return (
                                <span className="basis-full text-[11.5px] text-chase mt-1.5">
                                  LMI of <b>{fmtMoney(total)}</b> recorded against {names}.
                                  That is the figure every screen downstream reads.
                                </span>
                              )
                            })()}
                            {/* NO SINGLE ANSWER, SO IT IS NOT INVENTED. */}
                            {lmiTreatmentsDisagree(bcNow) && (
                              <span className="basis-full text-[11.5px] text-chase mt-1 leading-relaxed">
                                Two properties record LMI and they are paid differently. The funds to
                                complete cannot be worked out until they agree.
                              </span>
                            )}
                          </div>
                        )}

                        {/* A VALUE MISSING MAKES THE TOTAL TOO LOW AND THE LVR TOO
                          * HIGH. A number that looks precise and is not is worse
                          * than no number, so it is said here. */}
                        {secs.length > 0 && !t.valuedAll && (
                          <p className="mt-1.5 text-[11px] text-chase leading-snug">
                            One of these has no value on the fact find, so the total is understated
                            and the LVR is overstated.
                          </p>
                        )}

                        {/* A SECURITY WITH NO SPLIT ON IT - THE MIRROR OF THE LINE BELOW.
                          * 16 Oct 2026. The warning under this one catches money
                          * with no house. This catches a house with no money:
                          * ticked as security, a balance typed against it, and
                          * no split pointing at it - so it never opens a card
                          * and the client email simply does not mention a
                          * property the lender is taking. Silent, and on the
                          * one screen where silence is the whole failure. */}
                        {(() => {
                          const bare = secs.filter(x =>
                            (groups.find(g => g.security.id === x.id)?.splits.length || 0) === 0)
                          if (bare.length === 0) return null
                          return (
                            <p className="mt-1.5 text-[11px] text-chase leading-snug">
                              {bare.length === 1 ? 'This property is' : `These ${bare.length} properties are`} security
                              with no split against {bare.length === 1 ? 'it' : 'them'}
                              &mdash; {bare.map(x => x.address || 'address not recorded').join(', ')}.
                              {bare.length === 1 ? ' It' : ' They'} will not appear in the client email.
                            </p>
                          )
                        })()}

                        {/* MONEY NO PROPERTY IS CARRYING. These used to vanish. */}
                        {orphans.length > 0 && (
                          <p className="mt-1.5 text-[11px] text-chase leading-snug">
                            {orphans.length} split{orphans.length === 1 ? '' : 's'}{' '}not against any security
                            &mdash; {orphans.map(o => o.label || 'unnamed').join(', ')}. Pick one on the split,
                            or tick the property it belongs to.
                          </p>
                        )}
                      </div>
                    )
                  })()}

              <div className="bg-card border border-gray-100 rounded-xl p-4">
                {/* IT IS THE PROPERTY BEING REFINANCED, SO IT SAYS SO. 15 Oct 2026 -
    "Scenario details" told nobody which house these figures were
    about, and on a deal with two securities that is the only
    question worth answering. */}
                <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">{
                  /* THREE NAMES, BECAUSE IT IS THREE DIFFERENT BOXES.
                   *
                   * 15 Oct 2026. Fabio, with two securities ticked and one set
                   * of figures underneath them: "I don't understand why that
                   * box is there then."
                   *
                   * He was right. Once each property carries its own balance,
                   * release and limit, what is left in here is the loan term
                   * and the state - things about the whole loan, not about a
                   * property. Calling it "Property being refinanced" at that
                   * point is a lie about what it holds. */
                  /* 15 Oct 2026, and the heading goes with it: "the two tick
                   * boxes is all you need ... that first box that says property
                   * details needs to go." What is left under it is the loan
                   * term and the state, which belong to the loan rather than to
                   * a house, so they are shown without a heading at all. */
                  scenarioBoxHeading(template, manySecurities)}</div>
                {/* WHAT THE SALE PROCEEDS ARE GOING INTO.
                    It governs the whole card below it, so it sits at the top of
                    the card rather than beside the boxes it turns on and off.
                    Drawn as the offset-accounts row already is. 9 Oct 2026. */}
                {template === 'buy_sell' && (
                  <div className="flex items-center gap-2 flex-wrap mb-3">
                    <span className="text-[11px] text-gray-500 mr-1">Sale proceeds are going into</span>
                    {SALE_PROCEEDS_USE.map(o => (
                      <button key={o.value} type="button" onClick={() => selectUse(o.value)}
                        disabled={frozen}
                        className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          saleProceedsUse === o.value
                            ? 'bg-info-bg border-info-edge text-info font-semibold'
                            : 'border-gray-200 text-gray-600 hover:border-brand hover:text-brand-ink'
                        } ${frozen ? 'opacity-60 cursor-not-allowed' : ''}`}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {/* IT IS THE SUBURB BOX, ON EVERY TEMPLATE.
                      It writes into `suburb`, it is read as the suburb by the
                      broker notes, the security address and the pre-approval,
                      and lib/bc-ready.ts asks for "Suburb" when it is empty.
                      It has only ever BEEN the suburb.
                      29 Oct 2026. It said "Suburb" on the templates that buy
                      nothing and "State" on every other one - two rows above a
                      second box also called State, which is the real one. So a
                      purchase deal collected a state code into its suburb, and
                      the client's security address read "WA" where a suburb
                      belongs. The ternary is gone: there is one honest label
                      and it does not depend on the template.
                      Deals already written are repaired at read time, where it
                      is safe to do it - see lib/duty-state.ts. */}
                  {/* AND ONLY WHERE THE DEAL DOES NOT ALREADY KNOW.
                      10 Nov 2026. Fabio, on an Equity release + purchase whose
                      ticked security reads "28 Jarvis St, Oura NSW 2650": "what
                      is the point of the suburb question here really."
                      None, on that screen. The email heading has read the ticked
                      addresses since 16 Oct - one box cannot name two houses -
                      and bc-ready stopped asking for it on 15 Oct. It was a box
                      nobody read, sitting under the answer.
                      It is still a real question where there is nothing ticked
                      and no address: a pre-approval for somebody who has not
                      found a house. So it is asked there and nowhere else, and
                      it says which suburb it means, because "Suburb" on a
                      refinance and "Suburb" on a purchase are two questions. */}
                  {securityIdsOf({ template, securityIds }).length === 0 && (
                    <Field label={buysNothing(template)
                      ? 'Suburb of the property' : 'Suburb they\u2019re buying in'}>
                      <input className={inputCls} value={suburb} onChange={e => setSuburb(e.target.value)} />
                    </Field>
                  )}
                  {/* ONLY WHERE THE TEMPLATE DOES NOT ALREADY KNOW.
                      29 Oct 2026, Fabio: "if I select Investment Purchase,
                      Property type preloads INV". It does, because an
                      investment purchase is an investment - lib/deal-labels.ts
                      has said so since the chips were built, and that map is
                      also what sets the deal's transaction type for the
                      settlements board.
                      So the question is not asked where it is already answered.
                      A second box holding the same fact is a box that can
                      disagree with it, and the one that loses is whichever the
                      next document happens to read. First home buyer has worked
                      this way all along; now so do the rest. */}
                  {!useFromTemplate(template) && (
                    <Field label="Property type">
                      <select className={selectCls} value={propertyType} onChange={e => setPropertyType(e.target.value)}>
                        <option value="">— select —</option>
                        <option>Owner-occupied</option>
                        <option>Investment</option>
                      </select>
                    </Field>
                  )}
                  {/* Amber until answered, the same way the LO marks a split
                      with no purpose - it is not optional, it decides a
                      document. */}
                  {BUYING_TEMPLATES.includes(template) && (
                    <Field label="House or strata?">
                      <select className={selectCls + (purchasePropertySubtype ? '' : ' border-dashed border-field-line bg-page')}
                              value={purchasePropertySubtype}
                              onChange={e => setPurchasePropertySubtype(e.target.value)}>
                        <option value="">Not recorded</option>
                        {PROPERTY_SUBTYPES.map(x => <option key={x} value={x}>{x}</option>)}
                      </select>
                    </Field>
                  )}
                  {["oo_purchase", "investment_purchase", "refinance_equity"].includes(template) && (
                    <div className="flex items-center gap-2 col-span-2">
                      <input type="checkbox" id="compareOptions" checked={compareOptions} onChange={e => setCompareOptions(e.target.checked)} />
                      <label htmlFor="compareOptions" className="text-xs text-gray-600">Compare multiple options (e.g. different scenarios based on paying down liabilities)</label>
                    </div>
                  )}
                  {["oo_purchase", "investment_purchase", "refinance_equity"].includes(template) && compareOptions && (
                    <div className="col-span-2">
                      <Field label="Option 1 description (appears in the client email)">
                        <input className={inputCls} value={optionLabel} onChange={e => setOptionLabel(e.target.value)} placeholder="e.g. Purchasing a new property" />
                      </Field>
                    </div>
                  )}
                  {!buysNothing(template) && !["refinance_equity", "refinance_only", "investment_equity", "top_up_purchase", "construction"].includes(template) && !sellAndBuild && <Field label="Purchase price"><NumberInput value={purchasePrice} onChange={handlePurchasePriceChange} /></Field>}
                  {/* THE CONTRIBUTION BOX, BACK ON THE FAMILY PLEDGE.
                      15 Sep 2026. The deposit box was hidden on this template,
                      yet the client email prints "Your contribution required"
                      from it AND the "what is missing before you can send"
                      check asks for it - so it told the team something was
                      missing that they had nowhere to type. It is the same
                      field, under the name this template calls it. */}
                  {template === 'family_pledge' && (
                    <Field label="Contribution required (from own savings)">
                      <NumberInput value={deposit} onChange={handleDepositChange} />
                    </Field>
                  )}
                  {!buysNothing(template) && !["refinance_equity", "refinance_only", "oo_lvr_compare", "investment_equity", "top_up_purchase", "family_pledge", "construction"].includes(template) && <Field label="Deposit"><NumberInput value={deposit} onChange={handleDepositChange} />
                    {(() => {
                      const dep = parseFloat(deposit.replace(/,/g, '')) || 0
                      const sd = parseFloat(stampDuty.replace(/,/g, '')) || 0
                      if (dep <= 0 || sd <= 0) return null
                      if (sd >= dep) return <div className="text-[11px] text-red-500 mt-1">Stamp duty exceeds the deposit</div>
                      return <div className="text-[11px] text-gray-500 mt-1">${formatNumber(Math.round(dep - sd).toString())} into the property after stamp duty</div>
                    })()}
                  </Field>}
              {!buysNothing(template) && !["refinance_equity", "refinance_only", "oo_lvr_compare", "investment_equity", "top_up_purchase", "family_pledge", "buy_sell"].includes(template) && (
                <Field label="Deposit source">
                  <select className={selectCls} value={depositSource} onChange={e => setDepositSource(e.target.value)}>
                    <option value="">Select source</option>
                    <option value="Savings">Savings</option>
                    <option value="Equity">Equity</option>
                    <option value="Gift">Gift</option>
                    <option value="Combination">Combination of savings &amp; equity</option>
                  </select>
                </Field>
              )}
                  {/* NO PURCHASE, NO DUTY. A build on land somebody already
                      owns has none, so the box is not there to be left blank and
                      then reported as missing. lib/construction.ts. */}
                  {/* NO PURCHASE, NO DUTY, AND NO STATE TO WORK IT OUT IN.
                      buysNothing() in front of both - see lib/buying.ts. */}
                  {!buysNothing(template)
                    && !["refinance_equity", "refinance_only", "investment_equity", "top_up_purchase"].includes(template)
                    && !(showsBuild && landFunding !== 'purchase')
                    && <Field label="Stamp duty"><NumberInput value={stampDuty} onChange={handleStampDutyChange} /></Field>}
                  {/* A PROPERTY IS IN A STATE WHETHER OR NOT DUTY IS PAYABLE.
                      29 Oct 2026, Fabio: "State dropdown to choose - all
                      templates." It used to share stamp duty's condition, so a
                      refinance had nowhere to record the state at all - the
                      second half of the fault written up in lib/duty-state.ts
                      on 30 Sep. Stamp duty keeps its own condition above,
                      because duty really is only payable sometimes. */}
                  {(
                    <Field label="State">
                      <select className={selectCls} value={dutyState} onChange={e => setDutyState(e.target.value)}>
                        <option value="">Select</option>
                        {STATES.map(x => <option key={x} value={x}>{x}</option>)}
                      </select>
                    </Field>
                  )}
              {REFINANCING_TEMPLATES.includes(template) && !(manySecurities) && <Field label="Existing loan balance"><NumberInput value={existingLoanBal} onChange={handleExistingLoanBalChange} /></Field>}
              {isDebtRecycling(template) && (
                <Field label="Total limit after restructure">
                  <NumberInput value={totalLimit} onChange={setTotalLimit} />
                  <span className="text-[11px] text-gray-500 leading-snug">
                    The facility the splits sit inside. Usually the same as the existing balance &mdash; the point of the email is that the total has not moved.
                  </span>
                </Field>
              )}
              {(isDebtRecycling(template) || isComplexRefinance(template)) && (
                <Field label="Offset accounts sit against">
                  {/* TICK EVERY SPLIT THAT CARRIES ONE. A dropdown could only
                      ever say one, and the email would then name fewer accounts
                      than the client has. Nothing ticked and the sentence is
                      simply not in the email. */}
                  <div className="flex flex-col gap-1.5 border border-gray-200 rounded-lg px-3 py-2 bg-field">
                    {splits.filter(x => (x.label || '').trim()).length === 0 && (
                      <span className="text-[11px] text-gray-400">Name a split first.</span>
                    )}
                    {(() => {
                      const bcNow = buildBcData()
                      const str = (v: any) => String(v ?? '').trim()
                      const houses = new Set(splits.map((x: any) => str(x?.securityId)).filter(Boolean))
                      const addressFor = (x: any) => {
                        const id = str(x?.securityId)
                        if (!id) return ''
                        const hit = (ff.properties || []).find((p: any) => str(p?.id) === id)
                        return hit ? str(hit.address) : ''
                      }
                      return splits.map((x: any, i: number) => {
                        if (!(x.label || '').trim()) return null
                        const addr = houses.size > 1 ? addressFor(x) : ''
                        return (
                          <label key={i} className="flex items-center gap-2 text-[12.5px] text-ink cursor-pointer">
                            <input type="checkbox" checked={offsetIsOn(bcNow, i)}
                              onChange={() => setOffsetSplitIdx(toggleOffset(bcNow, i))} />
                            <span>{x.label}</span>
                            {/* THE HOUSE, BECAUSE THE NAME ALONE IS NOT ENOUGH.
                                Six splits, three pairs with the same two names -
                                without this there is no way to tell which row is
                                which. Only drawn when there IS more than one. */}
                            {addr && <span className="text-gray-400 text-[11.5px]">&mdash; {addr}</span>}
                          </label>
                        )
                      })
                    })()}
                  </div>
                </Field>
              )}
              {template === "buy_sell" && <Field label="Expected sale price"><NumberInput value={salePrice} onChange={setSalePrice} /></Field>}
              {template === "buy_sell" && <Field label="Agent fees / selling costs"><NumberInput value={agentFees} onChange={setAgentFees} /></Field>}
              {template === "buy_sell" && (
                <Field label="Net proceeds (calculated)">
                  <div className={inputCls + " bg-gray-50 text-gray-700"}>{netProceeds > 0 ? `$${formatNumber(netProceeds.toString())}` : '\u2014'}</div>
                </Field>
              )}
              {template === "buy_sell" && <Field label="Additional contribution (optional)"><NumberInput value={additionalSavings} onChange={setAdditionalSavings} /></Field>}
              {template === "buy_sell" && (
                <Field label="Deposit source">
                  <select className={selectCls} value={depositSource} onChange={e => setDepositSource(e.target.value)}>
                    <option value="">Select source</option>
                    <option value="Savings">Savings</option>
                    <option value="Gift">Gift</option>
                    <option value="Combination">Combination of savings &amp; gift</option>
                  </select>
                </Field>
              )}
              {["refinance_equity", "refinance_only", "investment_equity"].includes(template) && !(manySecurities) && <Field label="Property value"><NumberInput value={propertyValue} onChange={setPropertyValue} /></Field>}
              {["refinance_equity", "investment_equity"].includes(template) && !(manySecurities) && <Field label="Equity release amount"><NumberInput value={equityRelease} onChange={handleEquityReleaseChange} /></Field>}

                  {showCalculatedLvr && (
                    <Field label="LVR (calculated)">
                      <div className={inputCls + " bg-gray-50 text-gray-700"}>{lvrPercent > 0 ? `${lvrPercent}%` : '\u2014'}</div>
                    </Field>
                  )}
                  {showCalculatedLvr && lvrPercent > 80 && (
                    <Field label="LMI status">
                      <select className={selectCls} value={lmiApplicable} onChange={e => setLmiApplicable(e.target.value)}>
                        <option value="">Select</option>
                        <option value="Applicable">LMI applicable</option>
                        <option value="Waived">LMI waived</option>
                      </select>
                    </Field>
                  )}
                  {showCalculatedLvr && lvrPercent > 80 && lmiApplicable === 'Applicable' && (
                    <Field label="LMI estimate">
                      <CurrencyInput className={inputCls} value={lmi} onChange={setLmi} />
                    </Field>
                  )}
                  {/* THE QUESTION NOTHING USED TO ASK. Until this is answered the
                      loan amount and the LMI sit beside each other saying nothing
                      about whether one is inside the other - see lib/lmi.ts. */}
                  {showCalculatedLvr && lvrPercent > 80 && lmiApplicable === 'Applicable' && (
                    <Field label="How is the LMI paid?">
                      <select className={selectCls} value={lmiTreatment} onChange={e => setLmiTreatment(e.target.value)}>
                        <option value="">Select</option>
                        <option value={LMI_CAPITALISED}>Capitalised onto the loan</option>
                        <option value={LMI_SETTLEMENT}>Paid at settlement</option>
                      </select>
                      {lmiDoubleCounted && (
                        <span className="text-[11px] text-chase bg-chase-bg border border-chase-edge rounded-lg px-2 py-1.5 leading-snug">
                          &#9888; Check the split is the BASE loan. Taking the {fmtMoney(lmiPremium || 0)} back off
                          it lands exactly on a figure already recorded on this deal, which is what typing the
                          capitalised amount in looks like.
                        </span>
                      )}
                    </Field>
                  )}
                  {!showCalculatedLvr && template !== "oo_lvr_compare" && <Field label="LVR">
                 <select className={selectCls} value={lvr} onChange={e => setLvr(e.target.value)}>
                      <option>80%</option>
                      <option>90%</option>
                      <option>95%</option>
                      <option>Other</option>
                    </select>
                  </Field>}
                  {!showCalculatedLvr && template !== "oo_lvr_compare" && lvr === 'Other' && (
                <Field label="Custom LVR">
                      <input className={inputCls} placeholder="e.g. 85%" value={lvrCustom} onChange={e => setLvrCustom(e.target.value)} />
                    </Field>
                  )}
                  <Field label="Loan term (years)"><input className={inputCls} value={loanTerm} onChange={e => setLoanTerm(e.target.value)} /></Field>
              {/* A LIST, NOT A TYPED NAME. The guarantor goes into the client
                  email in a sentence - "using your parents' property as
                  security" - so the handful of answers that actually occur are
                  offered rather than retyped, and anything else is still
                  typeable. Fabio confirmed the list on 15 Sep 2026. */}
              {template === 'family_pledge' && (
                <Field label="Guarantor">
                  <select className={selectCls}
                    value={GUARANTORS.includes(guarantorName) ? guarantorName : (guarantorName ? '__other__' : '')}
                    onChange={e => setGuarantorName(e.target.value === '__other__' ? '' : e.target.value)}>
                    <option value="">Select guarantor</option>
                    {GUARANTORS.map(g => <option key={g} value={g}>{g}</option>)}
                    <option value="__other__">Other — type it</option>
                  </select>
                  {!GUARANTORS.includes(guarantorName) && guarantorName !== '' && (
                    <input className={inputCls + ' mt-2'} value={guarantorName}
                      onChange={e => setGuarantorName(e.target.value)} placeholder="e.g. John and Mary Smith" />
                  )}
                </Field>
              )}
              {template === 'bridging' && <Field label="Bridging period (months)"><input className={inputCls} value={bridgingPeriod} onChange={e => setBridgingPeriod(e.target.value)} placeholder="e.g. 6" /></Field>}
              {/* PEAK DEBT IS ITS OWN FIGURE, and it was never on this form.
                  The email printed the BRIDGING LOAN and labelled it the peak
                  debt - two different numbers, and every bridging email sent so
                  far understated it by whatever the capitalised interest came
                  to. Fabio, 30 Sep 2026. Typed here, nothing calculated and
                  nothing checked; blank leaves the row off the email. */}
              {template === 'bridging' && (
                <Field label="Peak debt">
                  <NumberInput value={peakDebt} onChange={setPeakDebt} />
                  <div className="text-[11px] text-gray-500 mt-1">
                    The bridging loan and end debt combined, plus the interest capitalised over the
                    bridging period. Leave it blank and the email simply does not show the line.
                  </div>
                </Field>
              )}
              {/* HOW THE LAND IS BEING FUNDED, and everything below follows.
                  Fabio, 30 Sep 2026, on a client who already owned theirs: the
                  email told them to contribute $900,000 they did not need to
                  find. Land value was being used both as the security and as a
                  cost. See lib/construction.ts. */}
              {showsBuild && (
                <Field label="The land">
                  <select className={selectCls} value={landFunding}
                    onChange={e => setLandFunding(e.target.value)}>
                    {LAND_FUNDING.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </Field>
              )}
              {showsBuild && (
                <Field label={landFunding === 'purchase' ? 'Land value' : 'Land value (current)'}>
                  <NumberInput value={landValue} onChange={setLandValue} />
                </Field>
              )}
              {showsBuild && landFunding === 'owned_with_loan' && (
                <Field label="Existing land loan being paid out">
                  <NumberInput value={landLoanBalance} onChange={setLandLoanBalance} />
                </Field>
              )}
              {showsBuild && <Field label="Construction cost"><NumberInput value={constructionCost} onChange={setConstructionCost} /></Field>}
              {showsBuild && (
                <Field label="Total cost (calculated)">
                  <div className={inputCls + " bg-gray-50 text-gray-700"}>
                    {(() => {
                      const total = totalCost(buildFields)
                      return total > 0 ? `$${formatNumber(String(total))}` : '\u2014'
                    })()}
                  </div>
                </Field>
              )}
              {showsBuild && <Field label={'"As if complete" valuation'}><NumberInput value={asIfCompleteValue} onChange={setAsIfCompleteValue} /></Field>}
              {/* Total cost less EVERY split, and called what it is: cash the
                  client finds across the land settlement and the build, not a
                  deposit on a purchase. It read splits[0] only, so on a deal with
                  a land loan and a construction loan it asked for the build twice. */}
              {showsBuild && (
                <Field label="Funds to contribute (calculated)">
                  <div className={inputCls + " bg-gray-50 text-gray-700"}>
                    {(() => {
                      // THE SAME FIVE FIELDS THE TOTAL COST BOX TWO FIELDS UP
                      // PASSES, AND FOR THE SAME REASON.
                      //
                      // 9 Oct 2026. This built its figures from three, leaving
                      // out how the land is held and the land loan balance -
                      // and landFundingOf() treats a missing answer as "being
                      // purchased". So on a client who already owned their land
                      // with a loan on it, this box added the whole land value
                      // in as a cost and dropped the payout: $1,850,000 instead
                      // of $1,731,000, and $880,000 to contribute instead of
                      // $761,000. Overstated by $119,000, which is exactly
                      // their equity in the land.
                      //
                      // The email had it right all along, so the same screen
                      // showed a total cost of $1,731,000 and worked the funds
                      // out from $1,850,000, two fields apart.
                      const d = buildFields
                      return totalCost(d) > 0 ? `$${formatNumber(String(fundsToContribute(d, splits)))}` : '\u2014'
                    })()}
                  </div>
                </Field>
              )}
                </div>
              </div>


              {/* ITS OWN CARD, NOT A FIGURE AMONG FIGURES.
                *
                * 21 Oct 2026. It first landed inside the Scenario details grid,
                * between Suburb and Existing loan balance, where it read as one
                * more loan figure. Fabio: "where is the refinance tick box???"
                *
                * It is neither a property figure nor a scenario setting - it is
                * a block of the client email, with three figures of its own. A
                * card says that without anybody having to read a word, the same
                * way Securities has one. Drawn only on the two refinance
                * scenarios, so nobody else ever sees an extra card. */}
                {/* THE REPAYMENT ANALYSIS. 21 Oct 2026, Fabio: show a client what
                    happens if they keep paying what they pay now after moving to a
                    lower rate. See lib/repayment-analysis.ts for the maths and for
                    why it is never offered on interest only. */}
                {offersAnalysis(template) && (() => {
                  const bcNow = buildBcData()
                  const why = whyNotOffered(bcNow)
                  const on = repaymentAnalysis
                  const released = releasedAlongside(bcNow)
                  const a = !why && on ? analyse({
                    balance: analysedBalance(bcNow),
                    currentRate: analysisCurrentRate || currentRateOf(bcNow, ff),
                    yearsRemaining: analysisYearsRemaining,
                    currentRepayment: analysisCurrentRepayment,
                    newRate: refinancedSplit(bcNow)?.rate,
                  }) : null
                  return (
                    <div className="bg-card border border-gray-100 rounded-xl p-4">
                      <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">
                        Repayment analysis
                      </div>
                      <div className="flex items-start gap-2">
                        <input type="checkbox" id="repaymentAnalysis" className="mt-[3px]"
                          checked={repaymentAnalysis} disabled={!!why}
                          onChange={e => setRepaymentAnalysis(e.target.checked)} />
                        <label htmlFor="repaymentAnalysis"
                          className={`text-[13px] font-medium ${why ? 'text-gray-400' : 'text-ink'}`}>
                          Include a repayment analysis in the client email
                        </label>
                      </div>
                      {/* WHAT IT IS FOR, IN ONE LINE. A tick box with no words
                          beside it gets ticked by somebody who has not thought
                          about what the client ends up reading. */}
                      {!why && (
                        <p className="text-[11.5px] text-gray-400 leading-relaxed mt-1 ml-5">
                          Shows the client what happens if they keep paying what they pay now after
                          moving to the lower rate.
                        </p>
                      )}
                      {/* WHY IT IS OFF, BESIDE IT. A greyed box with no reason is a
                          support call, and somebody will ask why it shows on one
                          deal and not another. */}
                      {why && <p className="text-[11px] text-chase leading-snug mt-1 ml-5">{why}</p>}

                      {on && !why && (
                        <div className="mt-3 pt-3 border-t border-line-soft">
                          <p className="text-[11px] text-gray-400 mb-2.5 leading-relaxed">
                            Off their statement. The years remaining is the figure everything else
                            follows from &mdash; it is their REMAINING term, not the original 30.
                          </p>
                          <div className="grid grid-cols-3 gap-2.5">
                            <Field label="Years remaining">
                              <input className={inputCls} value={analysisYearsRemaining}
                                onChange={e => setAnalysisYearsRemaining(e.target.value)} />
                            </Field>
                            <Field label="Current repayment (monthly)">
                              <NumberInput value={analysisCurrentRepayment}
                                onChange={setAnalysisCurrentRepayment} />
                            </Field>
                            <Field label="Rate they are on today">
                              <input className={inputCls}
                                value={analysisCurrentRate || currentRateOf(bcNow, ff)}
                                onChange={e => setAnalysisCurrentRate(e.target.value)} />
                            </Field>
                          </div>

                          {released > 0 && (
                            <p className="text-[11px] text-info leading-relaxed mt-2.5">
                              The analysis covers the {fmtMoney(analysedBalance(bcNow))} being
                              refinanced only. The {fmtMoney(released)} equity release is a separate
                              split with its own repayment, and the email says so.
                            </p>
                          )}

                          {a ? (
                            <div className="flex gap-2.5 flex-wrap mt-3">
                              <div className="flex-1 min-w-[140px] bg-done-bg border border-done-edge rounded-lg px-3 py-2">
                                <div className="text-[17px] font-bold text-done leading-tight">
                                  {fmtMoney(a.interestSaved)}</div>
                                <div className="text-[10.5px] text-done">interest saved</div>
                              </div>
                              <div className="flex-1 min-w-[140px] bg-done-bg border border-done-edge rounded-lg px-3 py-2">
                                <div className="text-[17px] font-bold text-done leading-tight">
                                  {yearsAndMonths(a.monthsSaved)}</div>
                                <div className="text-[10.5px] text-done">off the loan</div>
                              </div>
                              <div className="flex-1 min-w-[140px] bg-page border border-gray-200 rounded-lg px-3 py-2">
                                <div className="text-[17px] font-bold text-ink leading-tight">
                                  {fmtMoney(a.extraPerMonth)}</div>
                                <div className="text-[10.5px] text-gray-500">a month freed up</div>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[11px] text-chase leading-snug mt-2.5">
                              Not enough recorded yet. The analysis needs the years remaining, the
                              current repayment, the rate they are on and a lower new rate on the
                              split. It will not appear in the email until it has them.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })()}

              <div className="bg-card border border-gray-100 rounded-xl p-4">
                <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">{isMultiOption ? "Loan Options — Multiple Deposits" : "Loan splits"}</div>
                {/* THE PARTS AGAINST THE WHOLE. The same shape as the deposit
                    cross-check in the funds strip: it names a disagreement between
                    two figures the broker typed and changes neither. */}
                {(() => {
                  const off = balancesDisagree(splits, existingLoanBal)
                  if (!off) return null
                  return (
                    <div className="mb-3 text-xs text-chase bg-chase-bg border border-chase-edge rounded-lg px-3 py-2 leading-snug">
                      &#9888; The balances on the splits add up to {fmtMoney(off.parts)}, but Scenario details says {fmtMoney(off.deal)}. One of the two needs another look.
                    </div>
                  )
                })()}
                <div className="flex flex-col gap-3">
                  {splits.map((s, i) => {
                    // THE PURCHASE SPLIT IS EDITED IN THE PANEL, NOT HERE.
                    //
                    // 20 Oct 2026. This was pinned to one template and to the
                    // third split. Top up + purchase has the same panel, so the
                    // purchase was drawn twice; and merging the two top-up
                    // splits moves it to position 1, so the hide would have
                    // fallen on the wrong card. Same question both places now -
                    // does this scenario have the panel, and which split is the
                    // purchase.
                    // THE HOLE SAYS WHAT IT IS. See the note above - this card
                    // is hidden because the New purchase panel edits it, and
                    // the number went with it. 30 Oct 2026.
                    if (canBuyAndRefinance(template) && i === findPurchaseSplit(splits)) return (
                      <div key={i} className="rounded-xl border border-dashed border-card-line bg-page
                                               px-3.5 py-2.5 flex items-center gap-2.5">
                        <span className="w-[18px] h-[18px] flex-none rounded-full bg-page border border-card-line
                                         text-[10px] font-bold text-faint inline-flex items-center justify-center">{i + 1}</span>
                        <span className="text-xs text-muted">New purchase</span>
                        <span className="ml-auto text-[11px] text-brand-ink">
                          edited in the New purchase panel below &darr;
                        </span>
                      </div>
                    )
                    const priceNum = parseFloat(purchasePrice.replace(/,/g, '')) || 0
                    const optAmountNum = parseFloat((s.amount || '0').replace(/,/g, '')) || 0
                    const optLvrPercent = priceNum > 0 ? Math.ceil((optAmountNum / priceNum) * 1000) / 10 : 0
                    return (
                    // A SPLIT IS A CARD WITH A HEADER, NOT A GREY RECTANGLE.
                    //
                    // 3 Oct 2026. Four splits on a complex refinance, each one
                    // a grey box on a grey page, ran together into one wall.
                    // Fabio: "on complex scenarios multiple splits they are all
                    // blending". The fix is not colour - the header strip here
                    // is the same one the rail cards already wear, so a split
                    // reads as its own thing without introducing anything new.
                    <div key={i} className="bg-card border border-card-line rounded-xl p-3">
                      <div className="-mx-3 -mt-3 mb-3 px-3.5 py-2.5 bg-gray-50 border-b border-card-line rounded-t-xl flex items-center gap-2.5">
                        <span className="w-[18px] h-[18px] flex-none rounded-full bg-card border border-card-line text-[10px] font-bold text-gray-500 inline-flex items-center justify-center">{i + 1}</span>
                        <span className="text-xs font-medium text-brand-ink">{isMultiOption ? `Option ${i + 1}` : `Split ${i + 1}`}</span>
                        {splits.length > 1 && <button onClick={() => removeSplit(i)} className="ml-auto text-xs text-gray-400 hover:text-red-500">Remove</button>}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {template === "oo_lvr_compare" ? (
                          <>
                            <Field label="LVR %">
                              <select className={selectCls} value={['80%', '90%', '95%'].includes(s.label) ? s.label : (s.label ? 'Other' : '')} onChange={e => {
                                if (e.target.value === 'Other') { updateSplit(i, 'label', '') } else { handleOptionLvrChange(i, e.target.value) }
                              }}>
                                <option value="">Select</option>
                                <option value="80%">80%</option>
                                <option value="90%">90%</option>
                                <option value="95%">95%</option>
                                <option value="Other">Other</option>
                              </select>
                            </Field>
                            {!['80%', '90%', '95%'].includes(s.label) && (
                              <Field label="Custom LVR %">
                                <input className={inputCls} placeholder="e.g. 85%" value={s.label} onChange={e => handleOptionLvrChange(i, e.target.value)} />
                              </Field>
                            )}
                          </>
                        ) : (
                          <Field label="Label"><input className={inputCls} value={s.label} onChange={e => updateSplit(i, 'label', e.target.value)} /></Field>
                        )}
                        {/* THE BOX SAYS WHAT BELONGS IN IT. With the LMI capitalised
                            the portal adds the premium, so typing the capitalised
                            figure in here adds it twice. Fabio, 16 Sep 2026: "be
                            clear we need to input BASE Loan." */}
                        <Field label={capitalisedLmi ? "Base loan amount \u2014 before LMI" : "Amount"}>
                          <input className={inputCls} value={s.amount} onChange={e => handleLoanAmountChange(i, e.target.value)} />
                          {capitalisedLmi && (
                            <span className="text-[11px] text-info leading-snug">
                              Do not add the LMI here \u2014 the portal adds it.{splitSum(s.amount)}
                            </span>
                          )}
                        </Field>
                        {/* WHAT THIS SPLIT'S MONEY WAS USED FOR.
                            The only thing the debt recycling email says about a
                            split beyond its figures, and the only thing we are
                            licensed to say: a purpose is a fact about the loan,
                            a deductibility is tax advice. Left blank, the email
                            prints no purpose line at all rather than guessing
                            one. See lib/debt-recycling.ts. */}
                        {/* WHICH HOUSE THIS LOAN IS AGAINST. The whole email is
                            grouped by it. Offered from the fact find so one
                            property cannot become two cards through two
                            spellings of its address, and still typeable for
                            anything the fact find does not hold. */}
                        {/* PICKED, NOT TYPED.
                          *
                          * 12 Oct 2026. This was a text box that OFFERED the fact
                          * find addresses and then saved whatever was typed - so
                          * "12 Smith St" and "12 Smith Street" became two
                          * properties, two limits and two cards in the client
                          * email for one house. A blank one pointed at nothing
                          * and dropped out of the grouping in silence.
                          *
                          * Now it is the securities ticked above, by id. One
                          * house cannot become two and nothing is orphaned
                          * without the screen saying so. See lib/securities.ts.
                          *
                          * A DEAL RECORDED BEFORE TODAY keeps its typed address
                          * and says so, rather than being quietly re-pointed at
                          * whichever property looks closest. */}
                        {canHaveManySecurities(template) && (() => {
                          const secs = securitiesOf(buildBcData(), ff)
                          const typed = legacyAddress(s)
                          return (
                            <Field label="Security">
                              <select className={selectCls} value={s.securityId || ''}
                                onChange={e => updateSplit(i, 'securityId', e.target.value)}>
                                <option value="">
                                  {secs.length ? 'Which security is this against?' : 'Tick a security above first'}
                                </option>
                                {secs.map(sec => (
                                  <option key={sec.id} value={sec.id}>{sec.address || 'Address not recorded'}</option>
                                ))}
                                {/* THE HOUSE THAT IS NOT BOUGHT YET.
                                    Without it the new purchase split has to sit
                                    against one of the existing houses, which is
                                    how Alter Street came to read 124%. Offered
                                    only where the scenario buys something. */}
                                {!buysNothing(template) && (
                                  <option value={BEING_PURCHASED}>{BEING_PURCHASED_LABEL}</option>
                                )}
                              </select>
                              {typed && (
                                <p className="mt-1 text-[11px] text-chase leading-snug">
                                  Recorded as &ldquo;{typed}&rdquo; before securities were a list.
                                  Pick it above and this split joins the grouping.
                                </p>
                              )}
                            </Field>
                          )
                        })()}
                        {/* OWNER OCCUPIED OR INVESTMENT - ON EVERY SCENARIO.
                          *
                          * 16 Oct 2026. Fabio, on the Compliance tab of an
                          * Equity release + purchase: "where are the boxes to
                          * mark OO and INV loans?"
                          *
                          * There were two, and neither was reachable from here.
                          * This block was gated to Debt recycling and Complex
                          * refinance, so thirteen templates never drew it; the
                          * other one lives in the deal structure strip, which is
                          * editable on the Lending options tab and read-only on
                          * Compliance - the tab that was complaining.
                          *
                          * So the question is asked where the splits are built.
                          * It is the same field, written the same way, and the
                          * strip still shows it. The property's recorded use
                          * fills it in when nobody has - see
                          * purposeFromTheProperty in lib/split-purpose.ts - and
                          * an answer typed here beats it. */}
                        <Field label="Purpose">
                          <select className={selectCls} value={s.purpose || ''} onChange={e => updateSplit(i, 'purpose', e.target.value)}>
                            <option value="">&mdash; select &mdash;</option>
                            {PURPOSES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                          </select>
                        </Field>
                        {/* WHAT THE MONEY WAS FOR, in the broker's own words.
                          * Only where the email prints it - on the two
                          * scenarios that exist because each split carries a
                          * history. Everywhere else it is a box nobody reads. */}
                        {(isDebtRecycling(template) || isComplexRefinance(template)) && (
                          <Field label={isComplexRefinance(template) ? "Original purpose of funds" : "What the funds were used for"}>
                            <input className={inputCls} value={s.fundsUsedFor || ''}
                              placeholder="e.g. purchase 12 Example Road"
                              onChange={e => updateSplit(i, 'fundsUsedFor', e.target.value)} />
                          </Field>
                        )}
                        {isRefinanceLinked && (
                          <Field label="Existing balance on this property">
                            <CurrencyInput className={inputCls} value={s.existingBalance || ""} onChange={v => updateSplit(i, 'existingBalance', v)} />
                          </Field>
                        )}
                        {template === "oo_lvr_compare" && <Field label="Deposit required"><NumberInput value={s.deposit || ""} onChange={v => updateSplit(i, 'deposit', v)} /></Field>}<Field label="Rate"><input className={inputCls} value={s.rate} onChange={e => updateSplit(i, 'rate', e.target.value)} /></Field>
                        <Field label="Type"><select className={selectCls} value={s.type} onChange={e => updateSplit(i, 'type', e.target.value)}><option>P&I</option><option>Interest only</option></select></Field>
                        {/* HOW LONG THE INTEREST ONLY LASTS.
                            Until now this lived on Lending Options and nowhere
                            else, so the BC - where a client first hears about
                            interest only - said "Interest only over 30 years",
                            which reads as thirty years of it. Same 1 to 5 as the
                            LO. Left blank, the email says "Interest only" and
                            stops, rather than printing the loan term as if it
                            were the answer. See repaymentTypeLine in
                            lib/split-cards.ts. */}
                        {isInterestOnly(s.type) && (
                          <Field label="IO period (years)">
                            <select className={selectCls} value={s.ioYears || ''} onChange={e => updateSplit(i, 'ioYears', e.target.value)}>
                              <option value="">— select —</option>
                              <option>1</option><option>2</option><option>3</option><option>4</option><option>5</option>
                            </select>
                          </Field>
                        )}
                        {!(template === "bridging" && i === 0) && (
                          <Field label="Repayment">
                            <CurrencyInput className={inputCls} value={s.repayment || ""} onChange={v => updateSplit(i, 'repayment', v)} />
                            {/* TYPED AGAINST THE WRONG REPAYMENT TYPE. Only ever shown
                                when the figure lands exactly on the OTHER type's
                                arithmetic - a broker typing the lender's own number is
                                not second-guessed. Nothing is changed and nothing is
                                blocked. See repaymentMismatch in lib/split-cards.ts. */}
                            {(() => {
                              const m = repaymentMismatch(s, loanTerm)
                              if (!m) return null
                              return (
                                <span className="text-[11px] text-chase bg-chase-bg border border-chase-edge rounded-lg px-2 py-1.5 leading-snug">
                                  &#9888; {fmtMoney(m.typed)} is the {m.looksLike} repayment for this split, but the type says {m.thisLabel} ({fmtMoney(m.thisType)}). Check which is right &mdash; the email sends what is typed here.
                                </span>
                              )
                            })()}
                          </Field>
                        )}
                        {template === "bridging" && i === 0 && (
                          <Field label="Estimated interest capitalised">
                            <CurrencyInput className={inputCls} value={s.interestCapitalised || ""} onChange={v => updateSplit(i, 'interestCapitalised', v)} />
                          </Field>
                        )}
                        {isMultiOption && (
                          <Field label="LVR (calculated)">
                            <div className={inputCls + " bg-field text-gray-700"}>{optLvrPercent > 0 ? `${optLvrPercent}%` : '\u2014'}</div>
                          </Field>
                        )}
                        {isMultiOption && optLvrPercent > 80 && (
                          <Field label="LMI status">
                            <select className={selectCls} value={s.lmiApplicable || ''} onChange={e => updateSplit(i, 'lmiApplicable', e.target.value)}>
                              <option value="">Select</option>
                              <option value="Applicable">LMI applicable</option>
                              <option value="Waived">LMI waived</option>
                            </select>
                          </Field>
                        )}
                        {isMultiOption && optLvrPercent > 80 && s.lmiApplicable === 'Applicable' && (
                          <Field label="LMI estimate">
                            <CurrencyInput className={inputCls} value={s.lmi || ''} onChange={v => updateSplit(i, 'lmi', v)} />
                          </Field>
                        )}
                      </div>
                    </div>
                    )
                  })}
                  {/* THE SPLITS AGAINST THE LIMIT. Warn loudly, never block -
                      the same rule as the peak debt box and the balances line
                      above. A send refused at 6pm is the worse failure. */}
                  {isDebtRecycling(template) && (() => {
                    const c = limitCheck(buildBcData())
                    if (!c.words) return null
                    return (
                      <div className={c.matches
                        ? 'text-xs text-done bg-done-bg border border-done-edge rounded-lg px-3 py-2 leading-snug'
                        : 'text-xs text-chase bg-chase-bg border border-chase-edge rounded-lg px-3 py-2 leading-snug'}>
                        {c.matches ? '' : '\u26a0 '}{c.words}
                      </div>
                    )
                  })()}
                  <button onClick={addSplit} className="text-xs text-brand-ink hover:underline text-left">{isMultiOption ? "+ Add option" : "+ Add split"}</button>
                </div>
              </div>

              {/* THE PURCHASE DETAILS, ON EVERY SCENARIO THAT BUYS SOMETHING.
                *
                * 20 Oct 2026. Fabio: "remember when purchasing you keep section
                * of purchase details and ensure they are linked on top up plus
                * purchase". This was gated on one template name, so on a top up
                * + purchase the panel never drew - while lib/bc-ready.ts went on
                * refusing to send the email until newPurchasePrice and
                * newPurchaseStampDuty were filled in. There was nowhere to fill
                * them in. The scenario asks the question now, not the name. */}
              {canBuyAndRefinance(template) && (() => {
                const pIdx = findPurchaseSplit(splits)
                const pSplit: any = pIdx >= 0 ? splits[pIdx] : {}
                // THE SAME FUNCTION THE SECURITIES ROW USES. This worked its
                // own out with Math.ceil, so one house read 87.2% here and
                // 87.1% six inches up the page. 29 Oct 2026.
                const buyLvr = lvrOf({ value: newPurchasePrice, limit: pSplit?.amount })
                const buyApplies = securityLmiApplicable[BEING_PURCHASED] || ''
                return (
                <div className="bg-card border-2 border-brand/40 rounded-xl p-4">
                  <div className="text-xs font-medium text-brand-ink uppercase tracking-wider mb-3">New purchase</div>
                  <div className="grid grid-cols-2 gap-2">
                    {/* THE BOX THAT WAS LYING. This said "State" and wrote into
                        newPurchaseSuburb - the SUBURB - so anybody typing NSW into
                        it filled the suburb with "NSW" and left dutyState, which
                        every stamp duty label in the portal reads, empty. The
                        client email then said "Stamp duty" with no state on it.
                        Fabio, 30 Sep 2026: "refinance and purchase template the
                        State is not coming accross?"
                        Two fields now, each writing where its name says. */}
                    <Field label="State">
                      <select className={selectCls} value={dutyState} onChange={e => setDutyState(e.target.value)}>
                        <option value="">Select</option>
                        {STATES.map(x => <option key={x} value={x}>{x}</option>)}
                      </select>
                    </Field>
                    <Field label="Suburb"><input className={inputCls} value={newPurchaseSuburb} onChange={e => setNewPurchaseSuburb(e.target.value)} /></Field>
                    <Field label="Property type"><select className={selectCls} value={newPurchasePropertyType} onChange={e => setNewPurchasePropertyType(e.target.value)}><option>Owner-occupied</option><option>Investment</option></select></Field>
                    <Field label="Purchase price"><NumberInput value={newPurchasePrice} onChange={handleNewPurchasePriceChange} /></Field>
                    <Field label="Deposit/Equity"><NumberInput value={newPurchaseDeposit} onChange={handleNewPurchaseDepositChange} /></Field>
                    <Field label="Deposit source">
                      <select className={selectCls} value={newPurchaseDepositSource} onChange={e => setNewPurchaseDepositSource(e.target.value)}>
                        <option value="">Select source</option>
                        <option value="Savings">Savings</option>
                        <option value="Equity">Equity</option>
                        <option value="Gift">Gift</option>
                        <option value="Combination">Combination of savings &amp; equity</option>
                      </select>
                    </Field>
                    <Field label="Stamp duty"><NumberInput value={newPurchaseStampDuty} onChange={handleNewPurchaseStampDutyChange} /></Field>
                    <Field label="LVR (calculated)">
                      <div className={inputCls + " bg-gray-50 text-gray-700"}>
                        {buyLvr === null ? '\u2014' : pct(buyLvr)}
                      </div>
                    </Field>
                    {/* OVER 80% ON THE HOUSE BEING BOUGHT, SO THE QUESTION IS
                      * ASKED HERE - beside the LVR that raises it, the same way
                      * every ticked security asks it beside its own.
                      *
                      * 29 Oct 2026. Fabio: "equity release and purchase
                      * scenario on the purchase LVR is above 80% and you are
                      * not giving me LMI." Three of the four LVR boxes on this
                      * form were followed by these; this one never was, so a
                      * premium on the purchase reached no email, no funds to
                      * complete and no compliance pack.
                      *
                      * IT WRITES WHERE THE OTHER SECURITIES WRITE, keyed by the
                      * house being bought. lib/lmi.ts adds the per-property
                      * answers into the one figure the rest of the portal
                      * reads, so nothing downstream needs telling. */}
                    {buyLvr !== null && buyLvr > 80 && (
                      <Field label="LMI status">
                        <select className={selectCls} value={buyApplies}
                          onChange={e => setSecurityLmiApplicable({
                            ...securityLmiApplicable, [BEING_PURCHASED]: e.target.value })}>
                          <option value="">Select</option>
                          <option value="Applicable">LMI applicable</option>
                          <option value="Waived">LMI waived</option>
                        </select>
                        <span className="block text-[11px] text-chase mt-1 leading-snug">
                          {pct(buyLvr)} on the property being purchased.
                        </span>
                      </Field>
                    )}
                    {buyLvr !== null && buyLvr > 80 && buyApplies === 'Applicable' && (
                      <Field label="LMI estimate">
                        <NumberInput value={securityLmi[BEING_PURCHASED] || ''}
                          onChange={(v: string) => setSecurityLmi({
                            ...securityLmi, [BEING_PURCHASED]: v })} />
                      </Field>
                    )}
                    {buyLvr !== null && buyLvr > 80 && buyApplies === 'Applicable' && (
                      <Field label="How is the LMI paid?">
                        <select className={selectCls} value={securityLmiTreatment[BEING_PURCHASED] || ''}
                          onChange={e => setSecurityLmiTreatment({
                            ...securityLmiTreatment, [BEING_PURCHASED]: e.target.value })}>
                          <option value="">Select</option>
                          <option value={LMI_CAPITALISED}>Capitalised onto the loan</option>
                          <option value={LMI_SETTLEMENT}>Paid at settlement</option>
                        </select>
                      </Field>
                    )}
                    <Field label="Loan term (years)"><input className={inputCls} value={newPurchaseLoanTerm} onChange={e => setNewPurchaseLoanTerm(e.target.value)} /></Field>
                    <Field label="Loan amount">
                      <NumberInput value={pSplit?.amount || ''} onChange={v => {
                        setNewPurchaseSplitField('amount', v)
                        const price = parseFloat((newPurchasePrice || '0').replace(/,/g, '')) || 0
                        const loanAmt = parseFloat((v || '0').replace(/,/g, '')) || 0
                        const sd = parseFloat((newPurchaseStampDuty || '0').replace(/,/g, '')) || 0
                        if (price > 0) setNewPurchaseDeposit(formatNumber(Math.max(0, Math.round(price - loanAmt + sd)).toString()))
                      }} />
                      {(() => {
                        const dep = parseFloat((newPurchaseDeposit || '0').replace(/,/g, '')) || 0
                        const sd = parseFloat((newPurchaseStampDuty || '0').replace(/,/g, '')) || 0
                        if (dep <= 0 || sd <= 0) return null
                        if (sd >= dep) return <div className="text-[11px] text-red-500 mt-1">Stamp duty exceeds the deposit</div>
                        return <div className="text-[11px] text-gray-500 mt-1">${formatNumber(Math.round(dep - sd).toString())} into the property after stamp duty</div>
                      })()}
                    </Field>
                    <Field label="Rate">
                      <input className={inputCls} value={pSplit?.rate || ''} onChange={e => setNewPurchaseSplitField('rate', e.target.value)} />
                    </Field>
                    <Field label="Type">
                      <select className={selectCls} value={pSplit?.type || 'P&I'} onChange={e => setNewPurchaseSplitField('type', e.target.value)}>
                        <option>P&I</option>
                        <option>Interest only</option>
                      </select>
                    </Field>
                    <Field label="Repayment"><CurrencyInput className={inputCls} value={pSplit?.repayment || ''} onChange={v => setNewPurchaseSplitField('repayment', v)} /></Field>
                    {/* INTEREST ONLY NEVER TRAVELS ALONE. Fabio, 20 Oct 2026:
                      * "make sure you always add how many years interest only,
                      * because you tend to forget." */}
                    {isInterestOnly(pSplit?.type) && (
                      <Field label="Interest only years">
                        <select className={selectCls} value={pSplit?.ioYears || ''}
                          onChange={e => setNewPurchaseSplitField('ioYears', e.target.value)}>
                          <option value="">&mdash; select &mdash;</option>
                          <option>1</option><option>2</option><option>3</option><option>4</option><option>5</option>
                        </select>
                      </Field>
                    )}
                  </div>
                </div>
                )
              })()}

              {["oo_purchase", "investment_purchase", "refinance_equity"].includes(template) && compareOptions && altScenarios.map((alt, idx) => {
                const isRefiEquityAlt = template === 'refinance_equity'
                // ONE COPY OF THE ARITHMETIC. This was worked out here and worked
                // out again, separately, inside the email route - two figures on
                // the same deal that could drift apart. See lib/alt-scenario.ts.
                const lvr = isRefiEquityAlt
                  ? altLvrEquity(alt, existingLoanBal, propertyValue)
                  : altLvrPurchase(alt)
                const altLvr = lvr.percent
                const altIsIO = /interest only|^io$/i.test(alt.type || '')
                const altEstimate = altEstimatedRepayment(alt, loanTerm)
                return (
                <div key={alt.id} className="bg-card border-2 border-brand/40 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-xs font-medium text-brand-ink uppercase tracking-wider">Alternative scenario {idx + 1}</div>
                    <button onClick={() => removeAltScenario(alt.id)} className="text-xs text-gray-400 hover:text-red-500">Remove</button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <Field label={`Option ${idx + 2} description (appears in the client email)`}>
                        <input className={inputCls} value={alt.label || ''} onChange={e => updateAltScenario(alt.id, 'label', e.target.value)} placeholder="e.g. Purchasing an existing property" />
                      </Field>
                    </div>
                    {isRefiEquityAlt ? (
                      <Field label="Equity release amount"><CurrencyInput className={inputCls} value={alt.equityReleaseAmount || ''} onChange={v => updateAltScenario(alt.id, 'equityReleaseAmount', v)} /></Field>
                    ) : (
                      <>
                    <Field label="Purchase price"><NumberInput value={alt.purchasePrice} onChange={v => handleAltPurchasePriceChange(alt.id, v)} /></Field>
                    <Field label="Deposit"><NumberInput value={alt.deposit} onChange={v => handleAltDepositChange(alt.id, v)} /></Field>
                    <Field label="Deposit source">
                      <select className={selectCls} value={alt.depositSource} onChange={e => updateAltScenario(alt.id, 'depositSource', e.target.value)}>
                        <option value="">Select source</option>
                        <option value="Savings">Savings</option>
                        <option value="Equity">Equity</option>
                        <option value="Gift">Gift</option>
                        <option value="Combination">Combination of savings &amp; equity</option>
                      </select>
                    </Field>
                    <Field label="Stamp duty"><NumberInput value={alt.stampDuty} onChange={v => handleAltStampDutyChange(alt.id, v)} /></Field>
                    <Field label="Loan amount"><input className={inputCls} value={alt.loanAmount} onChange={e => handleAltLoanAmountChange(alt.id, e.target.value)} /></Field>
                    <Field label="Rate"><input className={inputCls} value={alt.rate} onChange={e => updateAltScenario(alt.id, 'rate', e.target.value)} /></Field>
                    {/* THE BOX THAT WAS NEVER BUILT. `type` has sat on this record
                        since the alternative was written, hard-set to P&I when the
                        box is created, and the email works the repayment off it -
                        so an interest only option printed the P&I figure and said
                        nothing about it. Same control, same words, same place as a
                        loan split above. */}
                    <Field label="Repayment type">
                      <select className={selectCls} value={alt.type || 'P&I'} onChange={e => updateAltScenario(alt.id, 'type', e.target.value)}>
                        <option>P&I</option><option>Interest only</option>
                      </select>
                    </Field>
                    {altIsIO && (
                      <Field label="IO period (years)">
                        <select className={selectCls} value={alt.ioYears || ''} onChange={e => updateAltScenario(alt.id, 'ioYears', e.target.value)}>
                          <option value="">— select —</option>
                          <option>1</option><option>2</option><option>3</option><option>4</option><option>5</option>
                        </select>
                      </Field>
                    )}
                    <Field label="Repayment">
                      <CurrencyInput className={inputCls} value={alt.repayment || ''} onChange={v => updateAltScenario(alt.id, 'repayment', v)} />
                      {/* Left empty the email works one out anyway, so the broker
                          sees it here first rather than in the client's inbox. */}
                      {!alt.repayment && altEstimate && (
                        <span className="text-[11px] text-gray-500 leading-snug">
                          {altEstimate} a month if left blank
                        </span>
                      )}
                    </Field>
                      </>
                    )}
                    <Field label="LVR (calculated)">
                      <div className={inputCls + " bg-gray-50 text-gray-700"}>
                        {altLvr > 0 ? `${altLvr}%` : '\u2014'}
                        {lvr.includesLmi && <span className="text-[11px] text-gray-500"> incl. LMI</span>}
                      </div>
                      {altLmiUnanswered(alt) && (
                        <span className="text-[11px] text-gray-500 leading-snug">
                          {lvr.base}% before LMI. Say how the LMI is paid and this figure follows the answer.
                        </span>
                      )}
                    </Field>
                    {/* GATED ON THE LVR BEFORE THE PREMIUM. Using the figure that
                        has the premium in it would show the question, which adds
                        the premium, which shows the question - the answer chasing
                        its own tail. */}
                    {altNeedsLmi(lvr) && (
                      <Field label="LMI status">
                        <select className={selectCls} value={alt.lmiApplicable} onChange={e => updateAltScenario(alt.id, 'lmiApplicable', e.target.value)}>
                          <option value="">Select</option>
                          <option value="Applicable">LMI applicable</option>
                          <option value="Waived">LMI waived</option>
                        </select>
                      </Field>
                    )}
                    {altNeedsLmi(lvr) && alt.lmiApplicable === 'Applicable' && (
                      <Field label="LMI estimate">
                        <CurrencyInput className={inputCls} value={alt.lmi} onChange={v => updateAltScenario(alt.id, 'lmi', v)} />
                      </Field>
                    )}
                    {/* THE QUESTION THE ALTERNATIVE NEVER ASKED. It used to inherit
                        whatever Option 1 answered, so a deal where Option 1
                        capitalises and Option 2 does not stated it wrongly, and
                        confidently. Same wording as the main scenario above. */}
                    {altNeedsLmi(lvr) && alt.lmiApplicable === 'Applicable' && (
                      <Field label="How is the LMI paid?">
                        <select className={selectCls} value={alt.lmiTreatment || ''} onChange={e => updateAltScenario(alt.id, 'lmiTreatment', e.target.value)}>
                          <option value="">Select</option>
                          <option value={LMI_CAPITALISED}>Capitalised onto the loan</option>
                          <option value={LMI_SETTLEMENT}>Paid at settlement</option>
                        </select>
                      </Field>
                    )}
                  </div>
                  <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mt-4 mb-2">To achieve this option</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={alt.ccPayoff} onChange={e => updateAltScenario(alt.id, 'ccPayoff', e.target.checked)} />
                      <label className="text-xs text-gray-600">Reduce credit card limit by</label>
                    </div>
                    {alt.ccPayoff && <CurrencyInput className={inputCls} value={alt.ccPayoffAmount} onChange={v => updateAltScenario(alt.id, 'ccPayoffAmount', v)} />}
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={alt.hecsPayoff} onChange={e => updateAltScenario(alt.id, 'hecsPayoff', e.target.checked)} />
                      <label className="text-xs text-gray-600">Reduce HECS by</label>
                    </div>
                    {alt.hecsPayoff && <CurrencyInput className={inputCls} value={alt.hecsPayoffAmount} onChange={v => updateAltScenario(alt.id, 'hecsPayoffAmount', v)} />}
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={alt.carLoanPayoff} onChange={e => updateAltScenario(alt.id, 'carLoanPayoff', e.target.checked)} />
                      <label className="text-xs text-gray-600">Close car loan</label>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={alt.personalLoanPayoff} onChange={e => updateAltScenario(alt.id, 'personalLoanPayoff', e.target.checked)} />
                      <label className="text-xs text-gray-600">Close personal loan</label>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" checked={alt.nonBankLender} onChange={e => updateAltScenario(alt.id, 'nonBankLender', e.target.checked)} />
                      <label className="text-xs text-gray-600">Non-bank lender</label>
                    </div>
                  </div>
                </div>
                )
              })}
              {["oo_purchase", "investment_purchase", "refinance_equity"].includes(template) && compareOptions && (
                <button onClick={addAltScenario} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition self-start">
                  + Add alternative scenario
                </button>
              )}

              {/* THE EMAIL HALF, UNDER ONE LINE AND IN ONE CARD.
                  Everything above this is the deal. Everything below it is what
                  the client reads. The checklist and the notes were two cards
                  saying the same kind of thing, so they are one. */}
              <div className="flex items-center gap-3 mt-2">
                <span className="h-px flex-1 bg-line" />
                <span className="text-[9.5px] font-bold tracking-[0.11em] uppercase text-gray-400">What goes in the email</span>
                <span className="h-px flex-1 bg-line" />
              </div>

              <div className="bg-card border border-gray-100 rounded-xl p-4">
                <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">"Based on your numbers" checklist</div>
                <div className="flex flex-col gap-2 mb-2">
                  {checklist.map((item, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-sm">
                      {/* The tick carries the done colour, on the done wash, so
                          a glance down the list reads as a list of things that
                          are settled rather than a column of grey marks. Both
                          values come from globals.css and have a dark pair, so
                          this follows the theme without a second thought. */}
                      <span className="w-[17px] h-[17px] flex-none rounded-full bg-done-bg text-done text-[10px] font-bold inline-flex items-center justify-center">✓</span>
                      <span className="flex-1">{item}</span>
                      <button onClick={() => setChecklist(c => c.filter((_,idx) => idx !== i))} className="text-xs text-gray-300 hover:text-red-400">✕</button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input className={`${inputCls} flex-1`} placeholder="Add item..." value={newCheck} onChange={e => setNewCheck(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && newCheck) { setChecklist(c => [...c, newCheck]); setNewCheck('') }}} />
                  <button onClick={() => { if (newCheck) { setChecklist(c => [...c, newCheck]); setNewCheck('') }}}
                    className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Add</button>
                </div>

                <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mt-5 pt-4 border-t border-gray-100 mb-3">Notes</div>
                <div className="flex flex-col gap-2">
                  <Field label="Broker summary notes (included in email)">
                    <textarea spellCheck="true" className={`${brokerNotes ? "border-green-200 bg-field" : "border-dashed border-field-line bg-page"} px-2.5 py-1.5 text-sm rounded-lg focus:outline-none focus:border-brand w-full min-h-16 resize-y border`} value={brokerNotes}
                      onFocus={() => focusField(ownRef.current, 'brokerNotes')}
                      onBlur={() => blurField(ownRef.current, 'brokerNotes')}
                      onChange={e => { markDirty(ownRef.current, 'brokerNotes'); setBrokerNotes(e.target.value) }} placeholder="✏ Add your personalised opening message — this goes directly into the client email..." />
                  </Field>
                  <Field label="Important things to note (included in email, one per line — pre-filled per template)">
                    <textarea spellCheck="true" className={`${inputCls} min-h-40 resize-y`} value={templateNotes}
                      onFocus={() => focusField(ownRef.current, 'templateNotes')}
                      onBlur={() => blurField(ownRef.current, 'templateNotes')}
                      onChange={e => { markDirty(ownRef.current, 'templateNotes'); setTemplateNotes(e.target.value) }} placeholder="One note per line..." />
                  </Field>
                  {/* The internal notes box that used to sit here saved to
                      bc_data.internalNotes - a different field from the one on
                      Fact Find, with the same label. The deal's notes are now one
                      field, in the strip above the tabs. */}
                  <Field label="Broker signature">
                    <select className={selectCls} value={brokerSig} onChange={e => setBrokerSig(e.target.value)}>
                      {brokersList.map((b: any, i: number) => (
                        <option key={i} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Brand">
                    {brandWarning && (
                      <p className="mt-1 text-[11px] text-chase leading-relaxed">{brandWarning}</p>
                    )}
                    <select className={selectCls} value={brand} onChange={e => setBrand(e.target.value)}>
                      {availableBrands.map((br: any) => (
                        <option key={br.id} value={br.id}>{br.name}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>

              {emailError && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-600">{emailError}</div>
              )}

              <div className="flex justify-end gap-2">
                {/* THE SAME SHAPE AS "Client agreed - move to LO", because it
                    is the same kind of thing: the button that moves the work on.
                    It was the bright blue with a sparkle on it, which read as
                    decoration next to a row of real controls. */}
                <button onClick={generateEmail} disabled={generating}
                  className="px-4 py-2 text-sm bg-ink border border-ink text-page rounded-lg font-semibold hover:bg-ink/90 transition disabled:opacity-50">
                  {generating ? 'Generating...' : 'Generate email'}
                </button>
              </div>
          </div>
        </div>
      )}

      {/* THE BOX POPS WHEN THE DEAL MOVES, WHOEVER MOVED IT.
          22 Oct 2026. Fabio: "Always have the box pop up whne they move
          stages". It only ever appeared on the credit-to-broker handover,
          because that is the only button it was wired to. A broker who did
          the BC themselves pressed Send to client and the deal moved with
          nothing written down - so Paco learned from the deals that went
          through credit and from none of the others, which is half the file.
          Same box, same questions. What changes is what happens after it:
          a handover marks the BC complete, a broker's own send goes on to
          open the email. */}
      {handingOver && (
        <HandoverBox dealId={deal.id} stage="bc" lenders={[]}
          toWhom={String(deal.assigned_broker || 'the broker').split(' ')[0]}
          onCancel={() => { setHandingOver(false); setThenSend(false) }}
          onSent={() => {
            setHandingOver(false)
            if (thenSend) { setThenSend(false); sendToClient() } else { markBCComplete() }
          }} />
      )}

      {activeTab === 'preview' && (
        <div>
          {/* THE EMAIL IS A SAVED COPY, so it can be out of date with the deal
              sitting next to it. Say so here, where somebody is about to send
              it, rather than letting the preview look perfectly normal. */}
          {missingBoxes.length > 0 && (
            <div className="mb-3 border border-chase-edge bg-chase-bg rounded-xl px-4 py-3.5 flex items-start gap-3">
              <span className="text-[15px] leading-none mt-[2px]">⚠</span>
              <div className="text-[13px] text-chase flex-1 leading-[1.6]">
                <b className="text-ink">
                  {missingBoxes.length === 1 ? 'One box on the BC is empty' : `${missingBoxes.length} boxes on the BC are empty`},
                  {' '}so {missingBoxes.length === 1 ? 'that line is' : 'those lines are'} missing from the email below.
                </b>
                <div className="mt-1.5">
                  {missingBoxes.map((m, i) => (
                    <div key={i} className="text-[12.5px]">
                      <b className="text-ink">{m.label}</b> <span className="text-muted">— {m.where}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-1.5 text-[12.5px]">
                  Fill them in on the BC form and regenerate, or send as it is — nothing is blocked.
                </div>
              </div>
            </div>
          )}
          {/* THE WORDING WAS TAKEN DOWN WITH THE SCENARIO.
            * 2 Nov 2026. Blue, not red: nothing has gone wrong. The portal
            * tidied up after a change the broker made on purpose, and the
            * alternative - an empty preview with no explanation - is its own
            * way of losing somebody's work. See emailAfterScenarioChange() in
            * lib/email-freshness.ts. */}
          {!emailHtml && emailResetFrom && (
            <div className="mb-3 border border-info-edge bg-info-bg rounded-xl px-4 py-3.5 flex items-start gap-3">
              <span className="text-[15px] leading-none mt-[1px] text-info">&#8635;</span>
              <div className="text-[13px] text-body flex-1 leading-relaxed">
                <b className="text-ink">The wording was written for {emailResetFrom}, so it has been cleared.</b>
                {' '}The deal is now on <b className="text-ink">{templateLabel(template)}</b>. Press
                {' '}<b className="text-ink">Generate email</b> and it is rebuilt from the scenario the deal is
                on now. Your broker notes are untouched, and anything already emailed to the client is in the
                file notes.
              </div>
              <button onClick={generateEmail} disabled={generating}
                className="flex-none px-3 py-1.5 text-[12.5px] font-semibold rounded-lg bg-ink text-page disabled:opacity-50">
                {generating ? 'Generating…' : 'Generate email'}
              </button>
            </div>
          )}
          {/* TICKED OR UNTICKED SINCE IT WAS WRITTEN.
            * 30 Oct 2026, Fabio: "when I untick these boxes they are still
            * showing on the email." The questions block is built on the server
            * when the email is generated, so the saved wording still carries
            * the old list - and Send to client sends the saved wording while
            * the deal records the live one. */}
          {freshness.state === 'questions-moved' && (
            <div className="mb-3 rounded-lg border border-chase-edge bg-chase-bg px-3 py-2.5">
              <p className="m-0 text-[12.5px] text-chase leading-relaxed">
                <b className="text-ink">The questions have changed since this email was written.</b>
                {' '}It still carries the old list. Press <b className="text-ink">Generate email</b> again
                and the ones you have unticked come off it.
              </p>
            </div>
          )}
          {freshness.state === 'stale' && (
            <div className="mb-3 border border-chase-edge bg-chase-bg rounded-xl px-4 py-3.5 flex items-start gap-3">
              <span className="text-[15px] leading-none mt-[2px]">⚠</span>
              <div className="text-[13px] text-chase flex-1">
                <b className="text-ink">This email was written for {templateLabel(freshness.wasFor)}.</b>
                {' '}The deal is now on <b className="text-ink">{templateLabel(freshness.nowOn)}</b>, so every
                card and note below is for a different deal. Regenerate before you send it — nothing is blocked, but
                this one is worth a look.
              </div>
              <button onClick={generateEmail} disabled={generating}
                className="flex-none px-3 py-1.5 text-[12.5px] font-semibold rounded-lg bg-ink text-page disabled:opacity-50">
                {generating ? 'Regenerating…' : 'Regenerate email'}
              </button>
            </div>
          )}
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
                  The email below still has the old {freshness.changes.length === 1 ? 'number' : 'numbers'}. Regenerating
                  carries your own wording through and rebuilds the rest — nothing here is blocked, and this warning
                  clears itself once you do.
                </div>
              </div>
              <button onClick={generateEmail} disabled={generating}
                className="flex-none px-3 py-1.5 text-[12.5px] font-semibold rounded-lg bg-ink text-page disabled:opacity-50">
                {generating ? 'Regenerating…' : 'Regenerate email'}
              </button>
            </div>
          )}
          {emailHtml ? (
            <div className="bg-card border border-gray-100 rounded-xl overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b border-gray-100 flex justify-between">
                <span className="text-xs text-gray-500">Email preview — {deal.deal_name}</span>
                <span className="text-xs text-brand-ink">{freshness.state === 'stale' ? `Out of date — written for ${templateLabel(freshness.wasFor)}` : freshness.state === 'figures-moved' ? 'Out of date — the figures have changed' : 'AI generated'}</span>
              </div>
              <div dangerouslySetInnerHTML={{ __html: emailHtml }} />
            </div>
          ) : (
            <div className="bg-card border border-gray-100 rounded-xl p-12 text-center">
              <div className="text-2xl mb-2">✉️</div>
              <div className="text-sm font-medium text-gray-500 mb-1">No email generated yet</div>
              <div className="text-xs text-gray-400 mb-4">Fill in the BC form and click "Generate email"</div>
              <button onClick={() => setActiveTab('form')} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Go to BC form</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
