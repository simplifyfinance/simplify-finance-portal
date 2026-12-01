'use client'
import { sendToBeRead, readAnswer } from '@/lib/send-a-document-to-be-read'
import RunServiceability from '@/components/RunServiceability'
import { inDateOrder, outOfOrder } from '@/lib/employment-in-order'
import DropZone from '@/components/DropZone'
import SelfEmployedFromReturns from '@/components/SelfEmployedFromReturns'
import { isLowDoc } from '@/lib/low-doc'
import WhoSharesThisDeal from '@/components/WhoSharesThisDeal'
import SectionHeader from '@/components/SectionHeader'
import { checkedWrite } from '@/lib/checked-write'
import { copyPlan, copyAddresses, recorded } from '@/lib/copy-history'
import { useState, useEffect, useRef, useCallback } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import AddressAutocomplete from './AddressAutocomplete'
import AbnAutocomplete from './AbnAutocomplete'
import CurrencyInput from './CurrencyInput'
import BankSelect from './BankSelect'

import { seYearTotalFF, calculateSeAssessableIncome } from '@/lib/income-calculations'
import { selfEmployedFacts } from '@/lib/self-employed-facts'
import InternalNotes from '@/components/InternalNotes'
import PayslipIncome from '@/components/PayslipIncome'
import { addSystemNote } from '@/components/DealFile'
import type { Fields } from '@/lib/income-to-fact-find'
import { SELF_EMPLOYED_STRUCTURES, RESIDENCY_STATUSES, OTHER_INCOME_TYPES, ASSET_TYPES, LIABILITY_STATUSES, LIMIT_REDUCED, optionsFor } from '@/lib/fact-find-options'
import { withLimitConditions, conditionsChanged } from '@/lib/limit-to-send'
import { LOAN_PURPOSES, sameAsPropertyLabel } from '@/lib/loan-purpose'
import { RELATIONSHIP_STATUSES, needsPartner, partnerOptions, applyRelationship } from '@/lib/relationship'
import { totalHistoryMonths, REQUIRED_HISTORY_MONTHS, gapsInHistory, gapInWords } from '@/lib/fact-find'
import { newGuard, saveGuarded } from '@/lib/save-conflict'
import { newOwnership, focusField, blurField, markDirty, keepOwned, settleSaved } from '@/lib/field-ownership'
import { useSaveIndicator } from '@/components/useSaveIndicator'
import { useDraft } from '@/components/useDraft'
import DraftBanner from '@/components/DraftBanner'
import type { SaveStatus } from '@/lib/save-indicator'
import { useKeepalive } from '@/components/useKeepalive'
import { withDefaults } from '@/lib/record-defaults'
import NoApplicants from '@/components/NoApplicants'
import { useLiveColumn } from '@/components/useLiveColumn'
import { financialYears, nextFY } from '@/lib/financial-years'
import { householdsOf, householdIdFor, isOneHousehold, canAddHousehold, nextHouseholdId,
         pinHouseholds, setDependants, setDependantAges, HOUSEHOLD_IDS,
         type HouseholdId } from '@/lib/households'


type Address = {
  id: string
  address: string
  residentialStatus: string
  isCurrent: boolean
  startDate: string
  endDate: string
  housingExpenseAmount: string
  housingExpenseFrequency: string
}

type Employment = {
  id: string
  isCurrent: boolean
  employmentPriority: string
  employmentBasis: string
  occupation: string
  startDate: string
  endDate: string
  onProbation: boolean
  employerName: string
  employerAbn: string
  employerAcn: string
  employerType: string
  employerAddress: string
  contactPersonName: string
  contactPersonDetails: string
  employmentType: string
  // Sole trader or company. Decides five of the documents on the request list -
  // a sole trader needs personal returns and notices of assessment, a company
  // needs company returns, financials and BAS on top. The fact find could not
  // tell them apart before, so neither could anything downstream.
  selfEmployedStructure: string
}

type Income = {
  id: string
  incomeType: string
  employmentId: string
  grossSalary: string
  grossSalaryFrequency: string
  bonusAmount: string
  bonusFrequency: string
  overtimeEssentialAmount: string
  overtimeEssentialFrequency: string
  overtimeNonEssentialAmount: string
  overtimeNonEssentialFrequency: string
  commissionAmount: string
  commissionFrequency: string
  allowanceAmount: string
  allowanceFrequency: string
  seBusinessName: string
  seAbn: string
  // WHICH ROUTE THIS INCOME IS BEING DONE BY - 22 Nov 2026.
  //
  // 'simple'  the returns were dropped and read. See components/SelfEmployedFromReturns.tsx.
  // 'complex' typed by hand - trusts, partnerships, more than one business,
  //           low doc, or a director's salary. The screen below, unchanged.
  // ''        not answered yet, which is what a new income row is.
  //
  // Fabio set the boundary: "SIMPLE ONLY read company and individual, doesnt
  // read trust, multiple entities etc - so we need to GUIDE my team."
  seRoute: string
  /** What the reader made of each dropped document. Drawn, never calculated from. */
  seDocuments: any[]
  /** Which column of the comparison was pressed, and by whom. */
  seChosenColumn: string
  seLockedBy: string
  seLockedAt: string
  seAssessmentMethod: string
  /**
   * WHAT WE ARE DECLARING, ON A LOW DOC ASSESSMENT.
   *
   * A year, before tax, typed by somebody who has read the BAS or the
   * accountant's letter. There is no calculation behind it and there is not
   * meant to be - see lib/low-doc.ts. Empty on every income before 29 Oct 2026
   * and on every full-doc one after it.
   */
  seLowDocIncome: string
  seGrowthMethod: string
  seGrowthPercentOption: string
  seGrowthPercentCustom: string
  seYear1FY: string
  seYear1Salary: string
  seYear1NetProfit: string
  seYear1Depreciation: string
  seYear1Interest: string
  seYear1Super: string
  seYear1OneOff: string
  seYear1Other: string
  seYear2FY: string
  seYear2Salary: string
  seYear2NetProfit: string
  seYear2Depreciation: string
  seYear2Interest: string
  seYear2Super: string
  seYear2OneOff: string
  seYear2Other: string
  seDirectorSalary: string
  seDirectorSalaryFrequency: string
  seDirectorProfitable: string
  otherIncomeType: string
  otherIncomeAmount: string
  /**
   * WHAT THE PAYSLIPS SAID, KEPT.
   *
   * The reading and the choices, not the totals - see components/PayslipIncome.
   * Saved the moment a payslip is read, so the working is still there when
   * somebody comes back to the tab. Undefined on every income recorded before
   * 28 Oct 2026, which simply means no payslip was ever dropped on it.
   */
  payslipRead?: any
}

type FactFindApplicant = {
  id: string
  title: string
  firstName: string
  middleName: string
  lastName: string
  preferredName: string
  previousName: string
  gender: string
  dob: string
  phoneMobile: string
  emailPersonal: string
  // Citizen, resident or on a visa. Non-resident and visa deals carry their own
  // document requirements, and nothing on the fact find could say which.
  residencyStatus: string
  // Who these people are to each other. Printed on the broker notes that go to
  // the lender. The id of the other applicant, never a copy of their name - see
  // lib/relationship.ts.
  relationshipStatus: string
  // WHICH ROOF. Blank means household 1, which is almost every deal - see
  // lib/households.ts. Two applicants who are not a couple are two households,
  // with their own dependants and their own living expenses.
  household?: string
  relatedToApplicantId: string
  addresses: Address[]
  employment: Employment[]
  income: Income[]
  clientId?: string
}

type Asset = {
  id: string
  assetType: string
  description: string
  value: string
  bsb: string
  accountNumber: string
  regNumber: string
  membershipNumber: string
  // A CAR IS A MAKE, A MODEL AND A YEAR, NOT A SENTENCE.
  //
  // 27 Oct 2026. Catherine: "Car details, including make, model, year and
  // estimated value." There was one free text Description box, so whatever was
  // typed could not be checked, counted or asked for - and the portal could not
  // tell a car that was recorded properly from one that said "the ute".
  make: string
  model: string
  year: string
  ownership: Record<string, string>
}

type PropertyLoan = {
  id: string
  lenderName: string
  bsb: string
  accountNumber: string
  // NEVER READ. Every loan recorded before 28 Oct 2026 carries 'Owner occupied'
  // here because that was the value it was born with, so it is not evidence of
  // anything. A real answer lives in `purpose` - see lib/loan-purpose.ts.
  mortgageType: string
  /** 'Owner occupied' | 'Investment' | '' for "same as the property". */
  purpose: string
  limitAmount: string
  balance: string
  interestRate: string
  repaymentAmount: string
  repaymentFrequency: string
  repaymentType: string
  interestOnlyExpiryDate: string
  rateType: string
  // WHEN A FIXED RATE ENDS.
  //
  // The sharpest trigger in the whole client book: a date that rings the client
  // for you. The rate type has been recorded since this form was written and the
  // date it runs out never was, so a fixed loan could be found but never chased.
  fixedRateExpiryDate: string
  loanTermExpiryDate: string
  remainingLoanTermYears: string
  status: string
  ownership: Record<string, string>
}

type FactFindProperty = {
  id: string
  address: string
  ownershipType: string
  futureUse: string
  zoning: string
  propertySubtype: string
  value: string
  runningCosts: string
  runningCostsFrequency: string
  bodyCorpAmount: string
  bodyCorpFrequency: string
  rentalIncome: string
  rentalIncomeFrequency: string
  ownership: Record<string, string>
  loans: PropertyLoan[]
}

type Liability = {
  id: string
  liabilityType: string
  lenderName: string
  accountNumber: string
  limitAmount: string
  // What the limit is coming down to before settlement, when it is. Its own
  // field rather than overwriting limitAmount, because the assessment and the
  // email both need to say what it was AND what it will be.
  newLimitAmount: string
  balance: string
  repaymentAmount: string
  repaymentFrequency: string
  status: string
  ownership: Record<string, string>
}

type FactFindData = {
  applicants: FactFindApplicant[]
  assets: Asset[]
  properties: FactFindProperty[]
  liabilities: Liability[]
  dependants: string
  // HOW OLD THEY ARE, NOT JUST HOW MANY.
  //
  // 27 Oct 2026. Catherine, Operations Manager, listing what keeps coming back
  // from credit: "Number of dependants and their ages." The count has been here
  // since this form was written and the ages never were, so two dependants aged
  // 2 and 4 and two aged 19 and 22 looked identical to the portal - and they are
  // not the same household to a lender.
  //
  // Fabio, the same day, when the portal started ASKING clients for the ages
  // with nowhere to type the answer: "you didnt add age of dependetns so how are
  // we completing that???!" Fair. One box per dependant, beside the count.
  dependantAges?: string[]
  // Per household, used only when there is more than one. The total above stays
  // the truth for everything that already reads it - see lib/households.ts.
  householdDependants?: Record<string, string>
  // The ages, per household, same arrangement as the counts above. The flat
  // dependantAges stays the truth for the six files that read it and is kept as
  // the households' lists end to end - see lib/households.ts.
  householdDependantAges?: Record<string, string[]>
  // Somebody has said these applicants live together, so stop suggesting they
  // might not. A real answer, recorded, not a dismissal.
  householdsDismissed?: string
  internalNotes: string
  // Where the deposit is coming from. A gift needs a gift letter on file, and
  // this only existed on the BC - by which point the documents have already
  // been asked for.
  depositSource: string
  loanPurpose: string
  goals2Years: string
  goals10Years: string
}

// ONE BOX PER DEPENDANT, AND NEVER MORE THAN THE COUNT SAYS.
//
// Drop the count from three to two and the third age goes with it, rather than
// sitting in the record as an age belonging to nobody. Raise it again and the
// two that were there are still there.
//
// 1 Dec 2026: THEY FOLLOW THE HOUSEHOLD. These were drawn only on the single
// box, so splitting the households silently lost the one field credit keeps
// asking for - Catherine, 27 Oct: "Number of dependants and their ages."
function dependantAgeBoxes(d: any, setD: any, id: HouseholdId, count: number,
                           ages: string[]) {
  if (!count) return null
  const setAge = (i: number, v: string) => setD((prev: any) => {
    const next = [...(dependantAgesOf(prev, id))]
    while (next.length < count) next.push('')
    next[i] = v
    return { ...prev, ...setDependantAges(prev, id, next.slice(0, count)) }
  })
  return (
    <span className="flex items-center gap-1.5 pl-2 ml-1 border-l border-gray-200">
      <span className="text-xs text-gray-500 whitespace-nowrap">
        {count === 1 ? 'Age' : 'Ages'}
      </span>
      {Array.from({ length: count }).map((_, i) => (
        <input key={i} type="number" min="0" max="120"
          aria-label={count === 1 ? 'Age of the dependant' : `Age of dependant ${i + 1}`}
          placeholder="—"
          className={`w-11 text-center text-sm rounded-md px-1 py-0.5 border ${
            String(ages[i] ?? '').trim()
              ? 'border-gray-200 text-ink'
              : 'border-red-300 bg-red-50/40 text-ink'}`}
          value={ages[i] ?? ''} onChange={e => setAge(i, e.target.value)} />
      ))}
    </span>
  )
}

// What is typed right now, before this keystroke is written.
function dependantAgesOf(ff: any, id: HouseholdId): string[] {
  const per = ff?.householdDependantAges
  if (per && Array.isArray(per[id])) return per[id].map((x: any) => String(x ?? ''))
  return id === '1' && Array.isArray(ff?.dependantAges)
    ? ff.dependantAges.map((x: any) => String(x ?? '')) : []
}

const countOf = (v: any) => Math.max(0, Math.min(10, Number(String(v ?? '0').trim()) || 0))

function uid() {
  return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)
}

// monthsBetween and totalHistoryMonths used to be written out here as well as
// in lib/fact-find.ts, so the warning on screen and the still-to-confirm list
// could disagree about the same 24 months. One copy. See lib/fact-find.ts.

// NOTHING IS BORN WITH AN ANSWER NOBODY GAVE.
//
// 28 Oct 2026. Every record the fact find creates used to arrive with boxes
// already filled in - a loan that said "Owner occupied", an income that said
// "Last 2 financial years", a property that said "Fully detached house". The
// form hid the ones that did not apply; the documents printed every box that
// had a value in it, and a default has a value.
//
// That cost a whole afternoon of corrections from the compliance team on one
// deal. The documents were fixed first, because that fixed every deal already
// in the book. This is the other half: a record created from today carries no
// guess at all, so there is nothing for a future reader - an export, a new
// report, a lender integration - to mistake for an answer.
//
// Fabio, 28 Oct 2026: "I want everything new to stop guessing... when I press
// that button, there is no guessing. The data comes from the boxes that are on
// the fact find and the compliance."
//
// WHAT IS DELIBERATELY STILL SET:
//   - frequencies (Annually, Monthly, Weekly). A frequency with no amount
//     beside it prints nothing and is read by nothing. Blanking them would
//     break the maths that reads an amount AND a frequency together.
//   - employmentPriority: 'Primary'. The first job is the primary one by
//     definition; it is structure, not an answer about this person.
//   - isCurrent / onProbation. A boolean has no empty.
const defaultAddress = (isCurrent: boolean): Address => ({
  id: uid(), address: '', residentialStatus: '', isCurrent, startDate: '', endDate: '',
  housingExpenseAmount: '', housingExpenseFrequency: 'Weekly'
})

const defaultEmployment = (isCurrent: boolean): Employment => ({
  id: uid(), isCurrent, employmentPriority: 'Primary', employmentBasis: '', employmentType: '', endDate: '',
  occupation: '', startDate: '', onProbation: false, employerName: '', employerAbn: '',
  employerAcn: '', employerType: '', employerAddress: '',
  contactPersonName: '', contactPersonDetails: '', selfEmployedStructure: ''
})

const defaultIncome = (type: string = 'PAYG'): Income => ({
  id: uid(), incomeType: type, employmentId: '',
  grossSalary: '', grossSalaryFrequency: 'Annually',
  bonusAmount: '', bonusFrequency: 'Annually',
  overtimeEssentialAmount: '', overtimeEssentialFrequency: 'Annually',
  overtimeNonEssentialAmount: '', overtimeNonEssentialFrequency: 'Annually',
  commissionAmount: '', commissionFrequency: 'Annually',
  allowanceAmount: '', allowanceFrequency: 'Annually',
  seBusinessName: '', seAbn: '', seRoute: '', seDocuments: [],
  seChosenColumn: '', seLockedBy: '', seLockedAt: '',
  seAssessmentMethod: '', seLowDocIncome: '',
  seGrowthMethod: '', seGrowthPercentOption: '', seGrowthPercentCustom: '',
  seYear1FY: '', seYear1Salary: '', seYear1NetProfit: '',
  seYear1Depreciation: '', seYear1Interest: '', seYear1Super: '', seYear1OneOff: '', seYear1Other: '',
  seYear2FY: '', seYear2Salary: '', seYear2NetProfit: '',
  seYear2Depreciation: '', seYear2Interest: '', seYear2Super: '', seYear2OneOff: '', seYear2Other: '',
  seDirectorSalary: '', seDirectorSalaryFrequency: 'Annually', seDirectorProfitable: '',
  otherIncomeType: '', otherIncomeAmount: ''
})

const defaultApplicant = (): FactFindApplicant => ({
  id: uid(), title: '', firstName: '', middleName: '', lastName: '', preferredName: '',
  previousName: '', gender: '', dob: '', phoneMobile: '', emailPersonal: '',
  residencyStatus: '', relationshipStatus: '', relatedToApplicantId: '', household: '',
  addresses: [defaultAddress(true)],
  employment: [defaultEmployment(true)],
  income: []
})

const defaultAsset = (): Asset => ({
  id: uid(), assetType: '', description: '', value: '',
  bsb: '', accountNumber: '', regNumber: '', membershipNumber: '',
  make: '', model: '', year: '', ownership: {}
})

// A LOAN NO LONGER STARTS OUT CLAIMING TO BE OWNER OCCUPIED.
//
// 28 Oct 2026, on Nader Gharsa's file. The property is marked Investment and
// both loans against it printed "Owner occupied" on the sheet that went to the
// compliance team. Nobody chose it - every loan was born with it.
//
// The documents now take the purpose from the PROPERTY the loan is secured
// against, which is an answer a person actually gave and cannot disagree with
// itself. See lib/factfind-form-content.ts.
const defaultPropertyLoan = (): PropertyLoan => ({
  id: uid(), lenderName: '', bsb: '', accountNumber: '', mortgageType: '', purpose: '',
  limitAmount: '', balance: '', interestRate: '', repaymentAmount: '', repaymentFrequency: 'Monthly',
  repaymentType: '', interestOnlyExpiryDate: '', rateType: '',
  fixedRateExpiryDate: '',
  loanTermExpiryDate: '', remainingLoanTermYears: '', status: '', ownership: {}
})

// 28 Oct 2026. valuationMethod and rpDataEstimatedValue were removed from this
// record. Neither ever had a box on this form. They existed only as a value a
// new property was born with, and three documents printed it as a fact. See
// lib/box-security.ts.
const defaultProperty = (): FactFindProperty => ({
  id: uid(), address: '', ownershipType: '', futureUse: '',
  zoning: '', propertySubtype: '', value: '',
  runningCosts: '', runningCostsFrequency: 'Monthly',
  bodyCorpAmount: '', bodyCorpFrequency: 'Monthly',
  rentalIncome: '', rentalIncomeFrequency: 'Weekly',
  ownership: {}, loans: []
})

// EVERY DROPDOWN BOUND TO ONE OF THESE CARRIES A BLANK OPTION.
//
// 28 Oct 2026, reported by Ellie Morella against the credit card fields. A
// <select> whose value matches none of its options shows THE FIRST ONE - so a
// field left empty on purpose displayed "Credit card", "Owner occupied",
// "Interest only" or "Variable" and the record held nothing. The blank option
// is what lets the control say "nothing chosen" out loud. See
// lib/a-dropdown-cannot-invent-an-answer.test.ts, which fails the ship if one
// of these loses it.
const defaultLiability = (): Liability => ({
  id: uid(), liabilityType: '', lenderName: '', accountNumber: '', newLimitAmount: '',
  limitAmount: '', balance: '', repaymentAmount: '', repaymentFrequency: 'Monthly',
  status: '', ownership: {}
})

function defaultOwnershipSplit(applicants: FactFindApplicant[]): Record<string, string> {
  const n = applicants.length
  if (n === 0) return {}
  const pct = n === 1 ? '100' : (100 / n).toFixed(2).replace(/\.00$/, '')
  const result: Record<string, string> = {}
  applicants.forEach(a => { result[a.id] = pct })
  return result
}


function OwnershipSplit({ applicants, ownership, onChange }: { applicants: FactFindApplicant[]; ownership: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  return (
    <div className={`grid gap-3`} style={{ gridTemplateColumns: `repeat(${applicants.length}, minmax(0,1fr))` }}>
      {applicants.map(a => (
        <div key={a.id}>
          <label className="text-xs text-gray-500 block mb-1">{a.firstName || 'Applicant'} ownership %</label>
          <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand"
            value={ownership[a.id] || ''} onChange={e => onChange({ ...ownership, [a.id]: e.target.value })} />
        </div>
      ))}
    </div>
  )
}

function OwnershipCheckboxes({ applicants, ownership, onChange, label = 'Responsible for this liability' }: { applicants: FactFindApplicant[]; ownership: Record<string, string>; onChange: (v: Record<string, string>) => void; label?: string }) {
  return (
    <div>
      <label className="text-xs text-gray-500 block mb-2">{label}</label>
      <div className="flex flex-wrap gap-4">
        {applicants.map(a => (
          <label key={a.id} className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={ownership[a.id] === 'Yes'}
              onChange={e => onChange({ ...ownership, [a.id]: e.target.checked ? 'Yes' : '' })}
            />
            {a.firstName || 'Applicant'}
          </label>
        ))}
      </div>
    </div>
  )
}

export default function FactFindForm({ deal, onDataChange, onDealFieldChange, onSaveStatus, onDocumentsChanged, whoElseHere, me }: { whoElseHere?: string; me?: { id?: string | null; name?: string | null }; deal: any; onDataChange?: (d: FactFindData) => void; onDealFieldChange?: (field: string, value: string) => void; onSaveStatus?: (s: SaveStatus) => void; onDocumentsChanged?: () => void }) {
  const supabase = createSupabaseBrowser()
  const saveKey = `fact_find_${deal.id}`
  const bc = deal.bc_data || {}

  const getInitialApplicants = (): FactFindApplicant[] => {
    const apps: FactFindApplicant[] = []
    const first = bc.firstName || deal.clients?.first_name || ''
    const last = bc.lastName || deal.clients?.last_name || ''
    if (first || last) {
      const a = defaultApplicant()
      a.firstName = first
      a.lastName = last
      apps.push(a)
    }
    if (bc.joint === 'Yes' && bc.jointFirstName) {
      const a = defaultApplicant()
      a.firstName = bc.jointFirstName
      a.lastName = bc.jointLastName || ''
      apps.push(a)
    }
    return apps.length > 0 ? apps : [defaultApplicant()]
  }

  // THE SAME TRAP AS THE COMPLIANCE TAB, FOUND WHILE FIXING IT.
  //
  // This returned a saved record untouched too, and this page renders
  // d.applicants.map, d.assets.map, d.properties.map and d.liabilities.map. A
  // fact_find_data written by anything other than this form - an import, a
  // clone, a future screen - with any of those four missing would take the page
  // down exactly as Wesley Perrott took down compliance on 10 Sep 2026.
  // Nobody has hit it. It is closed anyway. See lib/record-defaults.ts.
  // EVERY RECORD THAT REACHES THIS SCREEN COMES THROUGH HERE.
  //
  // 10 Sep 2026. On the compliance tab this exact shape - a record shaped on
  // open and handed in raw everywhere else - took Wesley Perrott's tab down.
  // This tab has three other doors too: an adopt, a merge, and somebody else's
  // live save. They all come through here now.
  const shape = (incoming: any): FactFindData => {
    const blank: FactFindData = {
      applicants: getInitialApplicants(),
      assets: [],
      properties: [],
      liabilities: [],
      dependants: '0',
      internalNotes: '',
      dependantAges: [],
      depositSource: '',
      loanPurpose: '',
      goals2Years: '',
      goals10Years: ''
    }
    return withDefaults<FactFindData>(incoming, blank, {
      applicants: 'arrayNotEmpty',   // this page reads d.applicants[activeApplicant]
      assets: 'array',
      properties: 'array',
      liabilities: 'array',
    })
  }

  const initData = (): FactFindData => shape(deal?.fact_find_data)

  const [d, setD] = useState<FactFindData>(initData)
  const [stage, setStage] = useState<'personal' | 'employment' | 'income' | 'assets' | 'properties' | 'liabilities'>('personal')
  const [addIncomeMenuOpen, setAddIncomeMenuOpen] = useState(false)
  const [activeApplicant, setActiveApplicant] = useState(0)
  // Copying an address history across: whether the "this will delete something"
  // question is showing, what was just copied, and what to put back on Undo.
  const [confirmCopy, setConfirmCopy] = useState(false)
  const [copiedCount, setCopiedCount] = useState(0)
  const [undoAddresses, setUndoAddresses] = useState<Address[]>([])
  // Moving to another applicant starts the question again.
  // A fact about a PAIR, so it is written to both. Fabio, 3 Sep 2026:
  // "applicant two, we don't have to worry about it."
  function setRelationship(status: string, partnerId: string) {
    setD(prev => ({ ...prev,
      applicants: applyRelationship(prev.applicants, prev.applicants?.[activeApplicant]?.id, status, partnerId) }))
  }

  useEffect(() => { setConfirmCopy(false); setCopiedCount(0) }, [activeApplicant])
  // THE SAVE LINE beside the deal name. What it says, and when it is allowed to
  // say it, lives in components/useSaveIndicator.ts - shared, so BC cannot end up
  // telling Kylie a different story from the Fact Find.
  const save = useSaveIndicator(onSaveStatus)
  // A COPY OF UNSAVED WORK THAT SURVIVES THE TAB DYING. Kept only while the
  // database does not have it, offered rather than applied, and never written to
  // the database by anything here. See lib/draft-store.ts.
  const draft = useDraft({ meId: me?.id, dealId: deal.id, column: 'fact_find_data',
                           stored: shape(deal.fact_find_data) })

  // Whose copy is on screen, and whether writing it would cost anybody
  // anything — the whole decision lives in lib/save-conflict.ts so all four
  // tabs cannot drift into judging it differently.
  // SEEDED WITH WHAT THE SCREEN HOLDS, NOT WITH THE RAW RECORD.
  //
  // `value` handed to saveGuarded is `d`, which came through shape(). Seeding
  // the guard from the raw record meant "has anybody typed?" compared a shaped
  // thing against a raw one and always answered yes - so merely opening a deal
  // read as an edit, and every merge was judged against a base this screen had
  // never held. See the note on snapshot() in lib/save-conflict.ts.
  const guardRef = useRef(newGuard(shape(deal.fact_find_data)))
  // WHICH BOX IS IN USE RIGHT NOW. See lib/field-ownership.ts - nothing external
  // may write a field that is focused or has unsaved changes. Kylie, 15 Sep
  // 2026, on the BC notes: "letters are being deleted."
  const ownRef = useRef(newOwnership())
  // SOMEBODY ELSE JUST SAVED. Their fields land on this screen without
  // disturbing a single thing this person has typed - see
  // components/useLiveColumn.ts for the rule, and lib/live-deal.ts for why.
  useLiveColumn({ dealId: deal.id, column: 'fact_find_data', meId: me?.id, guard: guardRef.current,
                  current: () => d, apply: v => setD(shape(keepOwned(v, liveD.current, ownRef.current))), shape })

  // ONE LAST WRITE AS THE PAGE GOES. See components/useKeepalive.ts.
  useKeepalive({ dealId: deal.id, column: 'fact_find_data', own: ownRef.current, current: () => liveD.current })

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

  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // What is on screen right now, readable from a handler created several
  // keystrokes ago.
  const liveD = useRef<FactFindData>(d)
  liveD.current = d

  // THE SAVE ITSELF, so it can be fired by the timer OR straight away.
  const writeNow = useCallback(async (value: FactFindData) => {
    onDataChange?.(value)
    const token = save.starting()
    const out = await saveGuarded({
      supabase, dealId: deal.id, column: 'fact_find_data', guard: guardRef.current,
      savedBy: me, tabLabel: 'Fact Find', value, shape,
      // Nothing typed here yet and somebody else has saved: take their version
      // rather than telling this person off for looking at a deal. Shaped, so it
      // is exactly what a fresh load would have put on screen.
      onAdopt: stored => { if (stored) setD(shape(keepOwned(stored, liveD.current, ownRef.current))) },
      // Somebody else saved different fields while this person was typing. Their
      // fields go on screen without rebuilding the form, so the caret stays where
      // it is and the field being typed into is untouched.
      onMerge: merged => setD(shape(keepOwned(merged, liveD.current, ownRef.current))),
    })
    // A newer save is already queued behind this one. Saying anything here would
    // be about a payload that has been overtaken.
    if (out.kind === 'superseded') return
    if (out.kind === 'error') { console.error('Fact find autosave:', out.message); save.failed(out.message, out.technical); return }
    // 'settled' and 'behind' mean the database had nothing to do: in sync, but no
    // moment worth putting a time on.
    save.landed(token, out.kind === 'saved' || out.kind === 'merged' || out.kind === 'overwrote')
    // It is in the database now, so the copy has done its job.
    draft.clear()

    // AND A LIMIT COMING DOWN BECOMES SOMEBODY'S JOB.
    //
    // 13 Oct 2026, Fabio: "handover goes 10,000 condition to be reduced". The
    // assessment now sends the reduced limit, which is only honest if somebody
    // is actually made to do the reduction - so the condition lands on the deal
    // card the moment it is recorded, waiting on the client.
    //
    // It writes nothing when there is nothing new. A fact find is saved thirty
    // times while it is being built and withLimitConditions() matches on the
    // card rather than the sentence, so correcting the figure adds nothing.
    //
    // AND IT IS CHECKED, because this is the one that must not fail quietly.
    // Postgres returns no rows and no error when a policy blocks a write, so a
    // silent failure here means the bank is sent $10,000 and nobody is ever
    // asked to do the reduction. That is the whole fault this condition exists
    // to prevent, so it is reported on screen like any other save.
    const withIt = { ...deal, fact_find_data: value }
    const next = withLimitConditions(withIt)
    if (conditionsChanged(withIt, next)) {
      const failed = await checkedWrite(
        supabase.from('deals').update({ outstanding_items: next }).eq('id', deal.id),
        'The credit card condition')
      if (failed) save.failed(failed, '')
    }
    // Against the screen as it is NOW: anything typed while this was in flight
    // keeps that box protected.
    settleSaved(ownRef.current, value, liveD.current)
  }, [deal.id, me, save])

  // WRITE IT NOW, NOT IN 600 MILLISECONDS.
  //
  // 14 Sep 2026, reproduced by a robot after Kylie lost the Goals boxes on a
  // brand new deal. The save waited 600ms after the last keystroke and there was
  // NOTHING that wrote when the page went away - no save on leaving a box, none
  // on closing the tab, none on this form being taken off screen. Type a
  // sentence, hit refresh or close the tab, and it was gone: not in the deal,
  // not in the kept copies, no error, nothing.
  //
  // The database agreed - her purpose saved and her two goals boxes did not,
  // with no recoverable copy of either anywhere.
  const flush = useCallback(() => {
    if (saveTimeoutRef.current) { clearTimeout(saveTimeoutRef.current); saveTimeoutRef.current = null }
    void writeNow(liveD.current)
  }, [writeNow])

  useEffect(() => {
    // The database is the only store - no localStorage copy.
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    // ONCE A PAUSE, NOT ONCE A KEYSTROKE.
    //
    // This ran on every character. It hands the whole record up to the deal
    // page, which sets state, which re-renders the header, the pipeline, the
    // documents strip and this form - on every letter somebody types. A
    // keystroke arriving during that render is swallowed, and a letter goes
    // missing out of a finished sentence with nothing to explain it. Kylie,
    // 9 Sep 2026: "it is deleting letters, and spaces, and dots."
    // The save line stops saying "saved" NOW, not in 600ms. See
    // components/useSaveIndicator.ts - the first run of this effect is the form
    // arriving on screen and does not count.
    save.changed()
    draft.keep(liveD.current)
    saveTimeoutRef.current = setTimeout(() => { void writeNow(liveD.current) }, 600)
  }, [d, writeNow, save])

  // Leaving the tab, or hiding the window, writes immediately. These are the
  // moments a person believes they have finished.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      // Taken off screen - a tab change, or leaving the deal. Whatever is
      // pending goes now rather than waiting for a timer that may never run.
      flush()
    }
  }, [flush])

  const inp = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-field focus:outline-none focus:border-brand"
  const applicant = d.applicants?.[activeApplicant]

  // WHICH ROW WAS TOUCHED. Every edit inside a list says so, and nothing
  // arriving from the database may write that row's field again until the save
  // carrying it has landed. See lib/field-ownership.ts.
  //
  // Kylie, 14 Sep 2026, with Melissa in the same deal: "If I tick the box after
  // a few seconds - it unticks it. If I remove a data - it goes back." The fact
  // find is mostly ticks and they all live inside a list.
  //
  // The addresses, employment and income editors all go through here with the
  // whole list, so marking the list protects every row in it until it is saved.
  // BY ID, NOT BY POSITION. 3 Nov 2026 - see the note on this patch.
  //
  // `who` is read here, in the render the VALUE came from, and the write below
  // finds that same applicant inside setD. Before this the value came from the
  // applicant on screen at render time and the destination was whichever slot
  // was active when the write ran, which are different people the moment
  // somebody clicks to applicant 2 while a payslip is still being read.
  function updateApplicant(field: keyof FactFindApplicant, value: any) {
    const who = d.applicants?.[activeApplicant]?.id
    if (who) markDirty(ownRef.current, `applicants#${who}.${String(field)}`)
    setD(prev => {
      // AN APPLICANT WITH NO ID IS THE ONLY CASE LEFT FOR POSITION. Records
      // made before applicants had ids still exist, and refusing to write to
      // them would be a worse fault than the one being fixed.
      const apps = prev.applicants.map((a: any, i: number) => {
        const mine = who ? a?.id === who : i === activeApplicant
        return mine ? { ...a, [field]: value } : a
      })
      return { ...prev, applicants: apps }
    })
  }

  useEffect(() => {
    if (!applicant) return
    const eligible = applicant.employment.filter(e => e.isCurrent && (e.employmentType === 'PAYG' || e.employmentType === 'Self-employed'))
    const eligibleIds = new Set(eligible.map(e => e.id))
    let income = applicant.income
    let changed = false

    eligible.forEach(emp => {
      const existing = income.find(inc => inc.employmentId === emp.id)
      if (!existing) {
        const orphan = income.find(inc => !inc.employmentId && (inc.incomeType === 'PAYG' || inc.incomeType === 'Self-employed'))
        if (orphan) {
          income = income.map(inc => inc.id === orphan.id ? { ...inc, employmentId: emp.id, incomeType: emp.employmentType } : inc)
          changed = true
        } else {
          // A DERIVED ID, NOT A RANDOM ONE.
          //
          // This row is created by housekeeping, not by a person - it appears
          // the moment somebody opens a fact find where a job has no income line
          // against it. With a random id, two people opening the same deal each
          // invented a DIFFERENT row, so their two copies of the record could
          // never agree and each was told the other had saved underneath them.
          // Derived from the job it belongs to, everybody's housekeeping arrives
          // at exactly the same row and there is nothing to disagree about.
          income = [...income, { ...defaultIncome(emp.employmentType), id: `inc-${emp.id}`, employmentId: emp.id }]
          changed = true
        }
      } else if (existing.incomeType !== emp.employmentType) {
        income = income.map(inc => inc.id === existing.id ? { ...inc, incomeType: emp.employmentType } : inc)
        changed = true
      }
    })

    const filtered = income.filter(inc => !inc.employmentId || eligibleIds.has(inc.employmentId))
    if (filtered.length !== income.length) {
      income = filtered
      changed = true
    }

    if (changed) {
      updateApplicant('income', income)
    }
  }, [applicant?.employment])

  const [extracting, setExtracting] = useState(false)
  const [extractedData, setExtractedData] = useState<any>(null)
  const [showExtractReview, setShowExtractReview] = useState(false)
  // HOW MANY ANSWERS CAME OFF THE FORM LAYER. 3 Nov 2026 - see
  // lib/the-answers-are-in-the-form.ts. Worth saying out loud: a fact find
  // that is a scan rather than a fillable form reads zero here, and that is
  // the difference between "the client left it blank" and "we could not read
  // what they typed".
  const [typedAnswers, setTypedAnswers] = useState<number | null>(null)

  async function extractFactFindPdf(file: File) {
    setExtracting(true)
    try {
      // HOWEVER BIG IT IS - 22 Nov 2026. Small files go as base64 exactly as
      // they always have; one too big for Vercel's 4.5 MB request body goes
      // into the reading room and only its path is posted. The answer is read
      // as text first, because a 413 is not JSON and res.json() on it is what
      // put "Unexpected token 'R'" in front of Belle.
      // See lib/send-a-document-to-be-read.ts.
      const sent = await sendToBeRead(file)
      const res = await fetch('/api/extract-fact-find', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sent.body)
      })
      const answer = await readAnswer(res)
      if (!answer.ok) {
        alert('Extraction failed: ' + answer.why)
      } else {
        setExtractedData(answer.out.extracted)
        setTypedAnswers(typeof answer.out.typedAnswers === 'number' ? answer.out.typedAnswers : null)
        setShowExtractReview(true)
      }
      await uploadDocument(file)
    } catch (e: any) {
      alert('Error extracting PDF: ' + e.message)
    }
    setExtracting(false)
  }

  function processExtractedAddresses(addresses: any[]) {
    if (!addresses?.length) return [defaultAddress(true)]
    // Only one address can genuinely be "current" - sort by start date (most recent first)
    // and mark just that one current, regardless of what the AI extraction returned.
    const sorted = [...addresses].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
    return sorted.map((addr, i) => ({ ...defaultAddress(i === 0), ...addr, isCurrent: i === 0 }))
  }

  function applyExtractedData() {
    if (!extractedData) return
    setD(prev => {
      const updated = { ...prev }
      if (extractedData.applicants?.length) {
        updated.applicants = extractedData.applicants.map((a: any) => ({
          ...defaultApplicant(),
          ...a,
          addresses: processExtractedAddresses(a.addresses),
          employment: a.employment?.length ? a.employment.map((e: any) => ({ ...defaultEmployment(true), ...e })) : [defaultEmployment(true)],
          income: a.income || []
        }))
      }
      if (extractedData.dependants) updated.dependants = extractedData.dependants
      if (extractedData.assets?.length) updated.assets = extractedData.assets.map((x: any) => ({ ...defaultAsset(), ...x }))
      if (extractedData.properties?.length) updated.properties = extractedData.properties.map((x: any) => ({
        ...defaultProperty(), ...x,
        loans: x.loans?.length ? x.loans.map((l: any) => ({ ...defaultPropertyLoan(), ...l })) : []
      }))
      if (extractedData.liabilities?.length) updated.liabilities = extractedData.liabilities.map((x: any) => ({ ...defaultLiability(), ...x }))
      renameDealForApplicants(updated.applicants)
      return updated
    })
    setShowExtractReview(false)
    setExtractedData(null)
  }

  const [uploadingDoc, setUploadingDoc] = useState(false)
  // HOW MANY ARE UP THERE. A pointer that says "4 documents" is worth reading;
  // one that says "documents are listed at the top" gets skipped.
  const [docCount, setDocCount] = useState(0)
  useEffect(() => {
    let alive = true
    createSupabaseBrowser()
      .from('deal_documents').select('id', { count: 'exact', head: true }).eq('deal_id', deal.id)
      .then(({ count }: any) => { if (alive) setDocCount(count || 0) })
    return () => { alive = false }
  }, [deal.id, uploadingDoc])

  // The multi-file helper went with the second drop zone on 22 Nov 2026 - see
  // the note on the box below. What is left files ONE document: the fact find
  // this tab just read. That is how 230 deals have their fact find on file and
  // it must keep happening.

  async function uploadDocument(file: File) {
    setUploadingDoc(true)
    const filePath = `${deal.id}/${Date.now()}_${file.name}`
    const { error: uploadError } = await supabase.storage.from('deal-documents').upload(filePath, file)
    if (uploadError) {
      alert('Upload failed: ' + uploadError.message)
      setUploadingDoc(false)
      return
    }
    const { data: userData } = await supabase.auth.getUser()
    const { data: inserted, error: insertError } = await supabase.from('deal_documents').insert({
      deal_id: deal.id,
      file_name: file.name,
      file_path: filePath,
      file_type: file.type,
      uploaded_by: userData?.user?.email || 'unknown'
    }).select().single()
    if (insertError) {
      alert('Error saving document record: ' + insertError.message)
    } else if (inserted) {
      // The list is above the tabs now, so it is told rather than updated.
      onDocumentsChanged?.()
    }
    setUploadingDoc(false)
  }

  const [showAddApplicantModal, setShowAddApplicantModal] = useState(false)
  const [applicantSearch, setApplicantSearch] = useState('')
  const [existingClients, setExistingClients] = useState<any[]>([])

  useEffect(() => {
    if (showAddApplicantModal && existingClients.length === 0) {
      supabase.from('clients').select('id, first_name, last_name, email, phone').order('last_name').then(({ data }) => {
        if (data) setExistingClients(data)
      })
    }
  }, [showAddApplicantModal])

  async function renameDealForApplicants(applicants: FactFindApplicant[]) {
    const app1 = applicants[0]
    const app2 = applicants[1]
    // First Last & First Last Year - the same format the New deal box uses.
    // This still built the retired underscore name, and stuck the deal type in
    // the middle of it: adding a second applicant renamed a deal back to
    // "Jane_Smith_Purchase_2026" long after that format was dropped. New deals
    // have no deal type at all now, so it would have written the word
    // "Purchase" onto a refinance.
    const person = (f: any, l: any) => [f, l].map(x => String(x || '').trim()).filter(Boolean).join(' ')
    const namePart = (app2 && (app2.firstName || app2.lastName))
      ? [person(app1?.firstName, app1?.lastName), person(app2.firstName, app2.lastName)].filter(Boolean).join(' & ')
      : person(app1?.firstName, app1?.lastName)
    // Keep the year the deal was created in, wherever it sits in the old name.
    const found = String(deal.deal_name || '').match(/(19|20)\d{2}/)
    const year = found ? found[0] : new Date().getFullYear().toString()
    const newDealName = `${namePart} ${year}`.replace(/\s+/g, ' ').trim()
    const problem = await checkedWrite(
      supabase.from('deals').update({ deal_name: newDealName }).eq('id', deal.id), 'The deal name')
    if (problem) { save.failed(problem); return }
    save.recovered()
    onDealFieldChange?.('deal_name', newDealName)
  }

  function addApplicant() {
    const updatedApplicants = [...d.applicants, defaultApplicant()]
    setD(prev => ({ ...prev, applicants: updatedApplicants }))
    renameDealForApplicants(updatedApplicants)
    setShowAddApplicantModal(false)
  }

  function addExistingApplicant(client: any) {
    const newApplicant: FactFindApplicant = {
      ...defaultApplicant(),
      firstName: client.first_name || '',
      lastName: client.last_name || '',
      emailPersonal: client.email || '',
      phoneMobile: client.phone || '',
      clientId: client.id,
    }
    const updatedApplicants = [...d.applicants, newApplicant]
    setD(prev => ({ ...prev, applicants: updatedApplicants }))
    renameDealForApplicants(updatedApplicants)
    setShowAddApplicantModal(false)
    setApplicantSearch('')
  }

  function removeApplicant(index: number) {
    if (d.applicants.length <= 1) return
    setD(prev => ({ ...prev, applicants: prev.applicants.filter((_, i) => i !== index) }))
    if (activeApplicant >= index && activeApplicant > 0) setActiveApplicant(activeApplicant - 1)
  }

  function updateAddress(id: string, field: keyof Address, value: any) {
    updateApplicant('addresses', applicant.addresses.map(a => a.id === id ? { ...a, [field]: value } : a))
  }
  function addAddress() {
    updateApplicant('addresses', [...applicant.addresses, defaultAddress(false)])
  }
  function removeAddress(id: string) {
    updateApplicant('addresses', applicant.addresses.filter(a => a.id !== id))
  }

  function updateEmployment(id: string, field: keyof Employment, value: any) {
    updateApplicant('employment', applicant.employment.map(e => e.id === id ? { ...e, [field]: value } : e))
  }
  function addEmployment() {
    updateApplicant('employment', [...applicant.employment, defaultEmployment(false)])
  }
  function addSecondaryEmployment() {
    const secondary = { ...defaultEmployment(true), employmentPriority: 'Secondary' }
    updateApplicant('employment', [...applicant.employment, secondary])
  }
  function removeEmployment(id: string) {
    updateApplicant('employment', applicant.employment.filter(e => e.id !== id))
  }

  function updateIncome(id: string, field: keyof Income, value: any) {
    updateApplicant('income', applicant.income.map(i => i.id === id ? { ...i, [field]: value } : i))
  }

  // SIX BOXES AT ONCE, NOT SIX CALLS.
  //
  // updateIncome reads applicant.income as THIS render saw it. Six of them in a
  // row would each overwrite the last and only the final field would land - the
  // payslip would appear to fill one box and clear the other five.
  // AND THE INCOME LIST IS BUILT FROM THE RECORD, NOT FROM THE RENDER.
  //
  // 3 Nov 2026. `applicant.income` is the list as it was when this render
  // happened. A payslip card reports what it read from an effect, seconds
  // later, by which time another income line may have been added or read - and
  // mapping over the old list writes those changes back out again. Reading the
  // applicant out of `prev` keeps every other line as the record has it and
  // changes only the one named.
  function updateIncomeFields(id: string, patch: Partial<Income>) {
    const who = d.applicants?.[activeApplicant]?.id
    if (who) markDirty(ownRef.current, `applicants#${who}.income`)
    setD(prev => {
      const apps = prev.applicants.map((a: any, i: number) => {
        const mine = who ? a?.id === who : i === activeApplicant
        if (!mine) return a
        return { ...a, income: (a?.income || []).map((x: any) => x?.id === id ? { ...x, ...patch } : x) }
      })
      return { ...prev, applicants: apps }
    })
  }

  // WHAT THE PAYSLIP BUTTON DOES. The figures are worked out in lib - this puts
  // them in the boxes and writes the line in the file.
  async function usePayslipFigures(id: string, fields: Fields, note: string) {
    updateIncomeFields(id, {
      ...fields,
      grossSalaryFrequency: 'Annually',
      allowanceFrequency: 'Annually',
      overtimeEssentialFrequency: 'Annually',
      overtimeNonEssentialFrequency: 'Annually',
      commissionFrequency: 'Annually',
      bonusFrequency: 'Annually',
    })
    // The file note never blocks the figures landing. A missing line in the log
    // is a smaller problem than a button that failed AFTER it had already
    // changed the fact find.
    try {
      const { data, error } = await addSystemNote(
        deal.id, note, { id: me?.id || null, name: me?.name || '' })
      if (error || !data?.length) console.error('[payslip] file note not written', error)
    } catch (e) {
      console.error('[payslip] file note not written', e)
    }
  }
  function addIncome(type: string = 'PAYG') {
    updateApplicant('income', [...applicant.income, defaultIncome(type)])
    setAddIncomeMenuOpen(false)
  }
  function removeIncome(id: string) {
    updateApplicant('income', applicant.income.filter(i => i.id !== id))
  }

  function updateAsset(id: string, field: keyof Asset, value: any) {
    markDirty(ownRef.current, `assets#${id}.${String(field)}`)
    setD(prev => ({ ...prev, assets: prev.assets.map(a => a.id === id ? { ...a, [field]: value } : a) }))
  }
  function addAsset() {
    setD(prev => ({ ...prev, assets: [...prev.assets, { ...defaultAsset(), ownership: defaultOwnershipSplit(prev.applicants) }] }))
  }
  function removeAsset(id: string) {
    setD(prev => ({ ...prev, assets: prev.assets.filter(a => a.id !== id) }))
  }

  function updateProperty(id: string, field: keyof FactFindProperty, value: any) {
    markDirty(ownRef.current, `properties#${id}.${String(field)}`)
    setD(prev => ({ ...prev, properties: prev.properties.map(p => p.id === id ? { ...p, [field]: value } : p) }))
  }
  function addProperty() {
    setD(prev => ({ ...prev, properties: [...prev.properties, { ...defaultProperty(), ownership: defaultOwnershipSplit(prev.applicants) }] }))
  }
  function removeProperty(id: string) {
    setD(prev => ({ ...prev, properties: prev.properties.filter(p => p.id !== id) }))
  }
  function addPropertyLoan(propertyId: string) {
    setD(prev => ({
      ...prev,
      properties: prev.properties.map(p => p.id === propertyId ? { ...p, loans: [...p.loans, { ...defaultPropertyLoan(), ownership: defaultOwnershipSplit(prev.applicants) }] } : p)
    }))
  }
  function updatePropertyLoan(propertyId: string, loanId: string, field: keyof PropertyLoan, value: any) {
    markDirty(ownRef.current, `properties#${propertyId}.loans#${loanId}.${String(field)}`)
    setD(prev => ({
      ...prev,
      properties: prev.properties.map(p => p.id === propertyId
        ? { ...p, loans: p.loans.map(l => l.id === loanId ? { ...l, [field]: value } : l) }
        : p)
    }))
  }
  function removePropertyLoan(propertyId: string, loanId: string) {
    setD(prev => ({
      ...prev,
      properties: prev.properties.map(p => p.id === propertyId ? { ...p, loans: p.loans.filter(l => l.id !== loanId) } : p)
    }))
  }

  function updateLiability(id: string, field: keyof Liability, value: any) {
    markDirty(ownRef.current, `liabilities#${id}.${String(field)}`)
    setD(prev => ({ ...prev, liabilities: prev.liabilities.map(l => l.id === id ? { ...l, [field]: value } : l) }))
  }
  function addLiability() {
    setD(prev => ({ ...prev, liabilities: [...prev.liabilities, { ...defaultLiability(), ownership: defaultOwnershipSplit(prev.applicants) }] }))
  }
  function removeLiability(id: string) {
    setD(prev => ({ ...prev, liabilities: prev.liabilities.filter(l => l.id !== id) }))
  }

  const stages = ['personal', 'employment', 'income', 'assets', 'properties', 'liabilities'] as const
  const stageLabels = {
    personal: 'Personal & address', employment: 'Employment', income: 'Income',
    assets: 'Other assets', properties: 'Properties', liabilities: 'Liabilities'
  }

  const applicantTabs = (
    <div className="flex gap-2 mb-4 flex-wrap">
      {d.applicants.map((a, i) => (
        <div key={a.id} className="flex items-center">
          <button onClick={() => setActiveApplicant(i)}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition ${activeApplicant === i ? 'border-brand text-brand-ink bg-brand/5' : 'border-gray-200 text-gray-400'}`}>
            {a.firstName || `Applicant ${i + 1}`}
          </button>
          {d.applicants.length > 1 && (
            <button onClick={() => removeApplicant(i)} className="ml-1 text-xs text-red-400 hover:text-red-600">✕</button>
          )}
        </div>
      ))}
      <button onClick={() => setShowAddApplicantModal(true)} className="px-4 py-2 rounded-lg text-sm font-medium border border-dashed border-gray-300 text-gray-500 hover:border-gray-400">
        + Add applicant
      </button>

      {showAddApplicantModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setShowAddApplicantModal(false)}>
          <div className="bg-card rounded-2xl p-6 w-[420px] max-h-[80vh] overflow-y-auto shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="text-base font-semibold mb-4">Add applicant</div>
            <button onClick={addApplicant} className="w-full text-left px-4 py-3 rounded-lg border border-dashed border-brand text-brand-ink hover:bg-info-bg transition mb-4 text-sm font-medium">
              + New applicant
            </button>
            <p className="text-xs font-medium text-gray-500 mb-2">Or select an existing customer</p>
            <input type="text" placeholder="Search clients..." value={applicantSearch} onChange={e => setApplicantSearch(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-brand mb-2" />
            <div className="max-h-56 overflow-y-auto flex flex-col gap-1">
              {existingClients
                .filter(c => `${c.first_name} ${c.last_name}`.toLowerCase().includes(applicantSearch.toLowerCase()))
                .map(c => (
                  <div key={c.id} onClick={() => addExistingApplicant(c)}
                    className="px-3 py-2 rounded-lg text-sm cursor-pointer hover:bg-gray-50">
                    <p className="font-medium text-ink">{c.first_name} {c.last_name}</p>
                    {c.email && <p className="text-xs text-gray-400">{c.email}</p>}
                  </div>
                ))}
            </div>
            <button onClick={() => setShowAddApplicantModal(false)} className="w-full mt-4 px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
              Cancel
            </button>
          </div>
        </div>
      )}
      {/* ONE BOX, OR ONE PER PERSON.
        *
        * The deal total is written either way and stays the truth, because
        * nineteen files read it - the BC checklist, four compliance boxes, the
        * handover, the summary. Per household sits alongside it and the total is
        * kept as the sum, so nothing downstream can quote a number the
        * households disagree with. See lib/households.ts. */}
      {isOneHousehold(d) ? (
        <div className="flex items-center gap-2 bg-card border border-gray-300 rounded-lg px-3 py-1.5 ml-1">
          <svg className="w-4 h-4 text-gray-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20v-2a4 4 0 0 0-3-3.87M9 20H4v-2a4 4 0 0 1 4-4h1m5-8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm6 4a4 4 0 1 0-8 0" />
          </svg>
          <span className="text-xs text-gray-500 whitespace-nowrap">Dependants</span>
          <input type="number" className="w-12 text-center text-sm border-0 focus:outline-none p-0"
            value={d.dependants || '0'}
            onChange={e => setD(prev => ({ ...prev, ...setDependants(prev, '1', e.target.value) }))} />
          {/* THE AGES, IN THE SAME BOX AS THE COUNT. One small field per
              dependant, appearing only once somebody says there is one. A
              separate section further down the page would be a second place to
              answer the same question. */}
          {dependantAgeBoxes(d, setD, '1', countOf(d.dependants), dependantAgesOf(d, '1'))}
        </div>
      ) : (
        /* NO BANNER, NO BUTTON, NOTHING TO DISMISS. The box simply draws one
           per person once the form already says they are not a couple. Fabio,
           1 Dec 2026, on the version that asked first: "see another fucking
           warning making the screen busy!!" */
        <div className="flex items-center gap-2 flex-wrap ml-1">
          {householdsOf(d).map(h => (
            <div key={h.id} className="flex items-center gap-2 bg-card border border-gray-300 rounded-lg px-3 py-1.5">
              <svg className="w-4 h-4 text-gray-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20v-2a4 4 0 0 0-3-3.87M9 20H4v-2a4 4 0 0 1 4-4h1m5-8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm6 4a4 4 0 1 0-8 0" />
              </svg>
              {/* THEIR NAME, NOT "HOUSEHOLD 2". The person typing knows who
                  Rhys is; they do not know which number he was given. */}
              <span className="text-xs font-semibold text-ink whitespace-nowrap max-w-[150px] truncate"
                    title={h.people.map(p => p.name).join(', ')}>
                {h.people.map(p => p.name.split(/\s+/)[0]).join(' & ') || `Household ${h.id}`}
              </span>
              <span className="text-xs text-gray-500 whitespace-nowrap">dependants</span>
              <input type="number" className="w-12 text-center text-sm border-0 focus:outline-none p-0"
                value={h.dependants}
                onChange={e => setD(prev => ({ ...prev, ...setDependants(prev, h.id, e.target.value) }))} />
              {dependantAgeBoxes(d, setD, h.id, countOf(h.dependants), h.ages)}
            </div>
          ))}
          <span className="text-[11px] text-gray-400">{d.dependants || '0'} in total</span>
        </div>
      )}
    </div>
  )

  // NOBODY ON THE DEAL. See components/NoApplicants.tsx. After every hook, as
  // React requires.
  if (!d.applicants?.length) return <NoApplicants tab="Fact Find" />

  return (
    // LEAVING A BOX WRITES IT. onBlurCapture catches the moment focus leaves any
    // box anywhere in this form, which is the other half of the fix above: the
    // common case is finishing a sentence and clicking the next thing, and that
    // should not depend on a timer at all.
    <div onBlurCapture={() => flush()}>
      <div>
        {draft.offer && (
          <DraftBanner at={draft.offer.at}
            onRestore={() => { setD(shape(draft.offer!.value)); draft.taken() }}
            onDiscard={draft.dismiss} />
        )}
        {/* THE NOTES MOVED TO THE RAIL, 5 Oct 2026. They were in a 480px column
            of their own here - one box, and empty space under it on every deal,
            with the form squeezed into what was left. Fabio: "yes ok to move
            right". Same field, same notes, now on every tab instead of this one.
            See components/DealRail.tsx. */}

        {showExtractReview && extractedData && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          {/* NO CLICK-AWAY. 3 Nov 2026: clicking the dark edge threw the whole
            * extraction away without a word, and the only way back was to
            * upload the file again. The buttons at the bottom say what happens;
            * the backdrop said nothing and did the most destructive thing on
            * the screen. */}
          <div className="bg-card rounded-2xl p-6 w-[480px] max-h-[80vh] overflow-y-auto shadow-xl">
            <div className="text-base font-semibold mb-1">Review extracted data</div>
            <p className="text-xs text-gray-400 mb-3">Check this looks right before applying — you can fine-tune any field afterwards in the normal form.</p>
            {/* WHAT WAS ACTUALLY READ OFF THE FORM. */}
            {typedAnswers !== null && (
              <p className={`text-[11.5px] mb-4 rounded-lg px-2.5 py-2 ${typedAnswers > 0
                ? 'text-done bg-done-bg border border-done-edge'
                : 'text-chase bg-chase-bg border border-chase-edge'}`}>
                {typedAnswers > 0
                  ? `${typedAnswers} typed answers read straight out of the form.`
                  : 'No typed answers could be read out of this file — it is a scan or a flattened PDF, '
                    + 'so everything below was read off the picture and is worth checking twice.'}
              </p>
            )}

            {extractedData.applicants?.map((a: any, i: number) => (
              <div key={i} className="bg-gray-50 rounded-lg p-3 mb-3">
                <p className="text-xs font-semibold text-gray-600 mb-1">Applicant {i + 1}</p>
                <p className="text-sm text-ink">{a.firstName} {a.lastName}{a.dob ? ` · DOB ${a.dob}` : ''}</p>
                {(a.phoneMobile || a.emailPersonal) && <p className="text-xs text-gray-400">{a.phoneMobile}{a.phoneMobile && a.emailPersonal ? ' · ' : ''}{a.emailPersonal}</p>}
                {a.employment?.[0]?.employerName && <p className="text-xs text-gray-500 mt-1">{a.employment[0].occupation} at {a.employment[0].employerName}</p>}
                {a.income?.[0]?.grossSalary && <p className="text-xs text-gray-500">Income: ${a.income[0].grossSalary} {a.income[0].grossSalaryFrequency}</p>}
                {a.addresses?.[0]?.address && <p className="text-xs text-gray-500">{a.addresses[0].address}</p>}
              </div>
            ))}

            {extractedData.assets?.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-3 mb-3">
                <p className="text-xs font-semibold text-gray-600 mb-1">Assets ({extractedData.assets.length})</p>
                {extractedData.assets.map((x: any, i: number) => (
                  <p key={i} className="text-xs text-gray-500">{x.assetType}{x.description ? ` — ${x.description}` : ''}{x.value ? ` — $${x.value}` : ''}</p>
                ))}
              </div>
            )}

            {extractedData.properties?.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-3 mb-3">
                <p className="text-xs font-semibold text-gray-600 mb-1">Properties ({extractedData.properties.length})</p>
                {extractedData.properties.map((x: any, i: number) => (
                  <div key={i} className="mb-1">
                    <p className="text-xs text-gray-500">{x.address || 'Address not found'}{x.ownershipType ? ` — ${x.ownershipType}` : ''}{x.value ? ` — $${x.value}` : ''}</p>
                    {x.loans?.map((l: any, li: number) => (
                      <p key={li} className="text-xs text-gray-400 ml-3">↳ {l.lenderName || 'Lender not found'}{l.balance ? ` — balance $${l.balance}` : ''}{l.limitAmount ? ` — limit $${l.limitAmount}` : ''}</p>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {extractedData.liabilities?.length > 0 && (
              <div className="bg-gray-50 rounded-lg p-3 mb-3">
                <p className="text-xs font-semibold text-gray-600 mb-1">Liabilities ({extractedData.liabilities.length})</p>
                {extractedData.liabilities.map((x: any, i: number) => (
                  <p key={i} className="text-xs text-gray-500">{x.liabilityType}{x.lenderName ? ` (${x.lenderName})` : ''}{x.balance ? ` — balance $${x.balance}` : ''}{x.limitAmount ? ` — limit $${x.limitAmount}` : ''}</p>
                ))}
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button onClick={applyExtractedData} className="flex-1 px-4 py-2 text-sm bg-brand text-on-brand rounded-lg font-medium hover:opacity-90">
                Apply to Fact Find
              </button>
              <button onClick={() => { setShowExtractReview(false); setExtractedData(null) }} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 pt-4 border-t border-gray-100">
          {/* ONE BOX ON THIS TAB, AND IT READS WHAT YOU GIVE IT.
              ==================================================================
              22 Nov 2026. There were two. The second one filed anything and
              read nothing, and its own hint read "Fact finds, screenshots, rate
              sheets" - so it invited people to drop a fact find into the box
              that would not read it.

              WHAT WAS ACTUALLY IN IT, over three months:

                - Mostly the portal's own output. Every "Broker Notes - X.pdf"
                  and "Actual purchase handover - X.pdf" has uploaded_by null.
                  Nobody dropped those; components/DealDocuments.tsx files them
                  when somebody downloads one. They are untouched by this.
                - The files a PERSON dropped were almost all PAYSLIPS. Ria,
                  Mellissa, Kylie and Fabio, on real deals, up to 20 Nov.
                - Three stray emails and one screenshot, in three months.

              THE PAYSLIPS ARE THE FAULT. components/PayslipIncome.tsx files
              NOTHING - it reads a payslip and keeps the figures. So a payslip
              dropped here was stored, read by nothing, and the income section
              stayed empty with nothing on screen to say why. Four people were
              doing it. The box taught them to.

              Fabio, 22 Nov 2026: "They're using the portal incorrectly. The
              payslips should just be going into the payslips section because it
              doesn't save... make it super obvious, because I don't want the
              payslips there."

              SO THE BOX IS GONE AND THE RULE IS WRITTEN WHERE THE MISTAKE WAS
              BEING MADE. Not in a note somewhere, not in training - on the box
              itself, naming the two tabs that do read those documents.

              WHAT THIS COSTS. There is now no way to put an arbitrary file on a
              deal by hand; the list above the tabs only lists. That is three
              files in three months and Fabio's call - those belong in OneDrive,
              which every deal links to. See docs/approved-looks/one-box-fact-finds-only.html. */}
          <div className="mb-2">
            <DropZone multiple={false} accept="application/pdf" busy={extracting}
              title={extracting ? 'Extracting…' : 'Drop the fact find PDF here'}
              hint="The form below fills itself in from it"
              onFiles={files => { if (files[0]) extractFactFindPdf(files[0]) }}>
              {/* THE RULE, ON THE BOX. Said in the order somebody needs it:
                  what belongs here, where the other two go, and what happens if
                  you ignore both - because "is not read by anything" is the
                  part that was invisible and cost the time. */}
              <p className="mt-1.5 mb-0 max-w-[430px] text-center text-[11.5px] leading-relaxed text-body">
                <b className="text-ink">Fact finds only.</b> Payslips go on the{' '}
                <span className="text-brand-ink font-semibold">Income tab</span> and bank statements go on
                the <span className="text-brand-ink font-semibold">Statements tab</span>, where they are
                read. Anything dropped here that is not a fact find is not read by anything.
              </p>
            </DropZone>
          </div>
          {/* THE LIST LIVES ON THE DEAL NOW, above the tabs.
              
              Fabio, 30 Sep 2026, choosing between two lists and one: "B".
              
              It was here and it was dead on every lodged deal - this tab is
              wrapped in a disabled fieldset once a deal is with the lender, and
              a disabled fieldset cannot have exceptions. Rather than keep a
              second copy working around that, there is one list, outside the
              lock, where opening a document always works.
              
              Adding one is still done here, because adding is an edit and edits
              belong inside the lock. See components/DealDocuments.tsx. */}
          {/* READABLE. This said the same thing in text-gray-300, which on white
              is very nearly nothing - so on 30 Sep somebody went looking for the
              list, did not see the line pointing at it, and unlocked a lodged
              deal to find the documents. A pointer nobody can read is not a
              pointer. */}
          <p className="text-xs text-muted">
            {docCount > 0
              ? `${docCount} document${docCount === 1 ? '' : 's'} on this deal — `
              : 'Documents on this deal are listed '}
            <button type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="text-brand-ink font-semibold hover:underline">
              see them at the top of the page &uarr;
            </button>
          </p>
        </div>

        {/* DEAL LINKS MOVED TO THE RAIL, 9 Oct 2026.
            *
            * These three boxes sat at the top of this tab while the rail showed
            * the same three as read-only rows - two places for one set of
            * fields, and the one a person looks at could not be typed into.
            *
            * Fabio: "did we move to the top of the page? I dont like I want
            * under salestrekker and links tab on the right."
            *
            * They are now in components/DealLinks.tsx, which writes the same
            * three columns on the deals row and adds the BCC code beside them.
            * One home. */}
      </div>

      <div className="space-y-4">
      <div className="flex bg-card border border-gray-100 rounded-xl p-1 gap-1 flex-wrap">
        {stages.map(s => (
          <button key={s} onClick={() => setStage(s)}
            className={`flex-1 min-w-[110px] py-2 rounded-lg text-xs font-medium transition ${stage === s ? 'bg-ink text-page' : 'text-gray-400 hover:text-gray-600'}`}>
            {stageLabels[s]}
          </button>
        ))}
      </div>

      {/* RUN SERVICEABILITY. 4 Nov 2026 - under the stage strip rather than at
        * the end, because nobody fills a fact find front to back in one go and
        * the moment you want a capacity is the moment you have just changed a
        * figure. See components/RunServiceability.tsx. */}
      <RunServiceability deal={deal} me={me} />

      {(stage === 'personal' || stage === 'employment' || stage === 'income') && applicantTabs}

      {stage === 'personal' && (
        <div className="bg-card border border-gray-100 rounded-xl p-4">
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">Purpose and goals</div>
          {/* RED ON THE MARK, NOT ON THE PAPER - 17 Nov 2026.
              This was a red slab, then three red boxes under it, then three
              red lines under those: eleven red things saying one thing. Fabio,
              looking at it: "we spoke about this section specifically and we
              mocked that it is a lot less intense than all the red."
              So the rule the rest of the deal page already follows: the
              triangle is red, the sentence that says what is wrong is red,
              and everything else is an ordinary line on an ordinary card.
              AND IT COUNTS PROPERLY. It read "3 of these three are not
              recorded", which is the number twice and neither of them in
              words. */}
          {(() => {
            const missing = [d.loanPurpose, d.goals2Years, d.goals10Years]
              .filter(x => !String(x || '').trim()).length
            if (missing === 0) return null
            return (
              <div className="quiet-warn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17h.01" />
                </svg>
                <span className="key">
                  {missing === 3 ? 'None of these three is recorded.'
                    : missing === 1 ? 'One of these three is not recorded.'
                    : 'Two of these three are not recorded.'}
                </span>
                <span className="rest">
                  They go straight onto the compliance file, and it cannot be written without them.
                </span>
              </div>
            )
          })()}
          <div className="flex flex-col gap-3">
            {/* WHERE THE DEPOSIT COMES FROM IS ASKED ON THE BC, NOT HERE.
                27 Oct 2026. It was the first question on this tab, on every
                deal - including a refinance, a top up and a cash out, where
                there is no deposit to have a source. Fabio: "that question
                that early is useless so if it is not connected to compliance
                or LO remove it as we ask that in BC!"
                It could not simply be hidden on a refinance, because this tab
                is filled in before the BC exists and at that moment nothing
                knows what kind of deal it is. So it is asked once, on the BC,
                where the deal already knows what it is.
                A deal filled in before today keeps its answer and everything
                that reads it still works - see lib/box-deposit.ts, which has
                always preferred the BC and fallen back to this, and
                lib/document-rules.ts, where the gift letter now reads both. */}
            {/* WHO SHARES THIS DEAL. 27 Oct 2026 - a referrer paid a share, or
                two of our brokers splitting one. It is a fact about the deal,
                true from the first phone call, and the broker is the only
                person who knows it. Compliance and credit read it; neither can
                answer it. See components/WhoSharesThisDeal.tsx. */}
            <WhoSharesThisDeal deal={deal} byName={me?.name || deal.assigned_broker || ''} />
            <div>
              <label className="text-xs text-gray-500 block mb-1">Purpose of loan / primary reason for finance{!d.loanPurpose?.trim() && <span className="text-chase font-semibold ml-1">Required</span>}</label>
              <textarea spellCheck="true" aria-label="Purpose of loan / primary reason for finance" className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none min-h-16 resize-y ${d.loanPurpose?.trim() ? 'border-gray-200 focus:border-brand' : 'border-field-line bg-page focus:border-brand'}`} placeholder="What the client told you they want this loan for..." value={d.loanPurpose}
                onFocus={() => focusField(ownRef.current, 'loanPurpose')}
                onBlur={() => blurField(ownRef.current, 'loanPurpose')}
                onChange={e => { markDirty(ownRef.current, 'loanPurpose'); setD(prev => ({ ...prev, loanPurpose: e.target.value })) }} />
              {!d.loanPurpose?.trim() && <p className="text-[11px] text-faint mt-1">Compliance box 1 is written from this</p>}
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Goals — next 2 years{!d.goals2Years?.trim() && <span className="text-chase font-semibold ml-1">Required</span>}</label>
              <textarea spellCheck="true" aria-label="Goals — next 2 years" className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none min-h-16 resize-y ${d.goals2Years?.trim() ? 'border-gray-200 focus:border-brand' : 'border-field-line bg-page focus:border-brand'}`} placeholder="Client's own stated short-term plans..." value={d.goals2Years}
                onFocus={() => focusField(ownRef.current, 'goals2Years')}
                onBlur={() => blurField(ownRef.current, 'goals2Years')}
                onChange={e => { markDirty(ownRef.current, 'goals2Years'); setD(prev => ({ ...prev, goals2Years: e.target.value })) }} />
              {!d.goals2Years?.trim() && <p className="text-[11px] text-faint mt-1">Compliance box 2 is written from this</p>}
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Goals — 2 to 10 years{!d.goals10Years?.trim() && <span className="text-chase font-semibold ml-1">Required</span>}</label>
              <textarea spellCheck="true" aria-label="Goals — 2 to 10 years" className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none min-h-16 resize-y ${d.goals10Years?.trim() ? 'border-gray-200 focus:border-brand' : 'border-field-line bg-page focus:border-brand'}`} placeholder="Client's own stated long-term plans..." value={d.goals10Years}
                onFocus={() => focusField(ownRef.current, 'goals10Years')}
                onBlur={() => blurField(ownRef.current, 'goals10Years')}
                onChange={e => { markDirty(ownRef.current, 'goals10Years'); setD(prev => ({ ...prev, goals10Years: e.target.value })) }} />
              {!d.goals10Years?.trim() && <p className="text-[11px] text-faint mt-1">Compliance box 3 is written from this</p>}
            </div>
          </div>
        </div>
      )}

      {stage === 'personal' && applicant && (
        <div className="bg-card border border-gray-100 rounded-xl p-5 space-y-4">
          <SectionHeader title="Personal details" />
          <div className="grid grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-gray-500 block mb-1">Title</label>
              <select className={inp} value={applicant.title} onChange={e => updateApplicant('title', e.target.value)}>
                <option value="">— select —</option>
                <option value="Mr">Mr</option>
                <option value="Mrs">Mrs</option>
                <option value="Ms">Ms</option>
                <option value="Miss">Miss</option>
                <option value="Dr">Dr</option>
                <option value="Prof">Prof</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">First name</label>
              <input className={inp} value={applicant.firstName} onChange={e => updateApplicant('firstName', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Middle name</label>
              <input className={inp} value={applicant.middleName} onChange={e => updateApplicant('middleName', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Last name</label>
              <input className={inp} value={applicant.lastName} onChange={e => updateApplicant('lastName', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Preferred name</label>
              <input className={inp} value={applicant.preferredName} onChange={e => updateApplicant('preferredName', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Previous name</label>
              <input className={inp} value={applicant.previousName} onChange={e => updateApplicant('previousName', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Gender</label>
              <select className={inp} value={applicant.gender} onChange={e => updateApplicant('gender', e.target.value)}>
                <option value="">Select</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Date of birth</label>
              <input type="date" className={inp} value={applicant.dob} onChange={e => updateApplicant('dob', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Phone mobile</label>
              <input className={inp} value={applicant.phoneMobile} onChange={e => updateApplicant('phoneMobile', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Email</label>
              <input className={inp} value={applicant.emailPersonal} onChange={e => updateApplicant('emailPersonal', e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-gray-500 block mb-1">Residency status</label>
              <select className={inp} value={applicant.residencyStatus || ''} onChange={e => updateApplicant('residencyStatus', e.target.value)}>
                <option value="">Select</option>
                {optionsFor(applicant.residencyStatus, RESIDENCY_STATUSES).map(x => <option key={x}>{x}</option>)}
              </select>
            </div>
            {/* WHO THESE PEOPLE ARE TO EACH OTHER. Printed on the broker notes
                that go to the lender, under "Relationship of applicants". */}
            <div>
              <label className="text-xs text-gray-500 block mb-1">Relationship status</label>
              <select className={inp} value={applicant.relationshipStatus || ''}
                onChange={e => setRelationship(e.target.value, applicant.relatedToApplicantId || '')}>
                <option value="">Select</option>
                {optionsFor(applicant.relationshipStatus, RELATIONSHIP_STATUSES).map(x => <option key={x}>{x}</option>)}
              </select>
            </div>
            {/* WHICH ROOF THEY LIVE UNDER.
                Only where it could matter: more than one applicant, and this one
                not recorded as somebody's partner. A couple never sees it, and
                everybody starts in household 1, so a normal deal is unchanged.
                Fabio, 17 Sep 2026 - two applicants who are not married or de
                facto are two households, and the living expenses in Compliance
                were being assessed as one. */}
            {d.applicants.length > 1 && !applicant.relatedToApplicantId && (
              <div>
                <label className="text-xs text-gray-500 block mb-1">Household</label>
                <select className={inp} value={householdIdFor(d, applicant, activeApplicant)}
                  onChange={e => {
                    // PIN EVERYBODY, THEN MOVE ONE. Without this, recording a
                    // choice for one person turns the derived split off and
                    // quietly puts everybody else back under one roof.
                    const v = e.target.value
                    setD(prev => ({ ...prev, applicants: pinHouseholds(prev).map(
                      (a: any, i: number) => i === activeApplicant ? { ...a, household: v } : a) }))
                  }}>
                  {HOUSEHOLD_IDS
                    .filter(id => id === householdIdFor(d, applicant, activeApplicant)
                      || id === '1'
                      || householdsOf(d).some(h => h.id === id)
                      || id === nextHouseholdId(d))
                    .map(id => <option key={id} value={id}>Household {id}</option>)}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Separate households are assessed separately &mdash; their own dependants and
                  their own living expenses.
                </p>
              </div>
            )}
            {/* Only for a status that is about somebody else, and only when
                there is somebody else on the deal to name. */}
            {needsPartner(applicant.relationshipStatus) && d.applicants.length > 1 && (
              <div>
                <label className="text-xs text-gray-500 block mb-1">
                  {applicant.relationshipStatus} to
                </label>
                <select className={inp + (applicant.relatedToApplicantId ? '' : ' border-dashed border-field-line bg-page')}
                  value={applicant.relatedToApplicantId || ''}
                  onChange={e => setRelationship(applicant.relationshipStatus, e.target.value)}>
                  <option value="">Select</option>
                  {partnerOptions(d.applicants, applicant.id).map(o => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Recorded on both of them, so you do not have to answer it twice.
                </p>
              </div>
            )}
          </div>

          <SectionHeader title="Address history" />
          {/* COPYING THE ADDRESS HISTORY ACROSS.
              This was a bare "Copy address from Applicant 1" that named nobody,
              said nothing about what it would do, and replaced whatever was
              already typed with no warning and no undo. It now names the person,
              says how many addresses are coming, asks before deleting anything,
              and can be undone. See lib/copy-history.ts. */}
          {activeApplicant > 0 && (() => {
            const primary = d.applicants?.[0]
            if (!primary) return null
            const who = primary.firstName || 'Applicant 1'
            const plan = copyPlan(primary.addresses, applicant.addresses)
            const months = totalHistoryMonths(recorded(primary.addresses) as any)
            const span = months >= 24 ? ` covering ${Math.floor(months / 12)} years`
              : months > 0 ? ` covering ${months} months` : ''
            const doCopy = () => {
              setUndoAddresses(applicant.addresses)
              updateApplicant('addresses', copyAddresses(primary.addresses, uid))
              setConfirmCopy(false)
              setCopiedCount(recorded(primary.addresses).length)
            }

            if (copiedCount > 0) return (
              <div className="border border-done-edge bg-done-bg rounded-lg px-3.5 py-2.5 mb-3 flex items-center gap-2.5 flex-wrap">
                <span className="text-[13px] text-done">
                  <b className="text-done">Copied {copiedCount} {copiedCount === 1 ? 'address' : 'addresses'} from {who}.</b>
                  {' '}Edit anything below that is different for {applicant.firstName || 'this applicant'}.
                </span>
                <button
                  onClick={() => { updateApplicant('addresses', undoAddresses); setCopiedCount(0) }}
                  className="ml-auto text-[12.5px] text-body border border-line bg-card rounded-md px-2.5 py-1">
                  Undo
                </button>
              </div>
            )

            if (plan.kind === 'nothing') return (
              <div className="border border-line bg-page rounded-lg px-3.5 py-2.5 mb-3 text-[12.5px] text-muted">
                Nothing to copy yet — {who} has no addresses recorded either. Fill in {who}&rsquo;s first
                if they live together.
              </div>
            )

            if (plan.kind === 'replace' && confirmCopy) return (
              <div className="border border-chase-edge bg-chase-bg rounded-lg px-3.5 py-3 mb-3 text-[13px] text-chase">
                <b className="text-ink">
                  {applicant.firstName || 'This applicant'} already has {plan.removing.length}
                  {' '}{plan.removing.length === 1 ? 'address' : 'addresses'} recorded.
                </b><br />
                Copying {who}&rsquo;s {plan.count} will replace {plan.removing.length === 1 ? 'it' : 'them'}.
                {' '}{plan.removing.length === 1 ? 'The address' : 'The addresses'} currently here —{' '}
                <b className="text-ink">{plan.removing.join(', ')}</b> — will be removed.
                <div className="flex gap-2 flex-wrap mt-2.5">
                  <button onClick={doCopy}
                    className="bg-chase border border-chase text-page rounded-lg px-3 py-1.5 text-[12.5px] font-semibold">
                    Replace {plan.removing.length === 1 ? 'it' : 'them'} with {who}&rsquo;s
                  </button>
                  <button onClick={() => setConfirmCopy(false)}
                    className="bg-card border border-line text-body rounded-lg px-3 py-1.5 text-[12.5px]">
                    Keep what is here
                  </button>
                </div>
              </div>
            )

            return (
              <div className="border border-info-edge bg-info-bg rounded-lg px-3.5 py-3 mb-3">
                <div className="text-[13px] text-info mb-2.5">
                  <b className="text-ink">
                    Does {applicant.firstName || 'this applicant'} live at the same addresses as {who}?
                  </b><br />
                  {who} has {plan.count} {plan.count === 1 ? 'address' : 'addresses'} recorded{span}.
                  Copying brings {plan.count === 1 ? 'it' : 'them all'} across, and you can edit
                  {plan.count === 1 ? ' it' : ' any of them'} afterwards.
                </div>
                <div className="flex gap-2 items-center flex-wrap">
                  <button onClick={() => (plan.kind === 'replace' ? setConfirmCopy(true) : doCopy())}
                    className="bg-ink border border-ink text-page rounded-lg px-3 py-1.5 text-[12.5px] font-semibold hover:bg-ink/90">
                    Copy {plan.count} {plan.count === 1 ? 'address' : 'addresses'} from {who}
                  </button>
                  <span className="text-[11.5px] text-faint">or fill them in below</span>
                </div>
              </div>
            )
          })()}
          {applicant.addresses.map((addr, i) => (
            <div key={addr.id} className="border border-gray-100 rounded-lg p-3 mb-2">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-medium text-gray-500">{addr.isCurrent ? 'Current address' : `Previous address #${i}`}</span>
                {applicant.addresses.length > 1 && (
                  <button onClick={() => removeAddress(addr.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <AddressAutocomplete className={inp + ' col-span-2'} value={addr.address} onChange={v => updateAddress(addr.id, 'address', v)} />
                <select className={inp} value={addr.residentialStatus} onChange={e => updateAddress(addr.id, 'residentialStatus', e.target.value)}>
                  <option value="">Residential status</option>
                  <option>Renting</option>
                  <option>Owner</option>
                  <option>Boarding</option>
                  <option>Living with family</option>
                </select>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">{addr.isCurrent ? 'Move-in date' : 'Start date'}</label>
                  <input type="date" className={inp} value={addr.startDate} onChange={e => updateAddress(addr.id, 'startDate', e.target.value)} />
                </div>
                {!addr.isCurrent && (
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">End date</label>
                    <input type="date" className={inp} value={addr.endDate} onChange={e => updateAddress(addr.id, 'endDate', e.target.value)} />
                  </div>
                )}
              </div>
              {addr.isCurrent && addr.residentialStatus && addr.residentialStatus !== 'Owner' && (
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">
                      {addr.residentialStatus === 'Renting' && 'Rent amount'}
                      {addr.residentialStatus === 'Boarding' && 'Board amount'}
                      {addr.residentialStatus === 'Living with family' && 'Housing expense (optional)'}
                    </label>
                    <CurrencyInput className={inp} value={addr.housingExpenseAmount} onChange={val => updateAddress(addr.id, 'housingExpenseAmount', val)} />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">Frequency</label>
                    <select className={inp} value={addr.housingExpenseFrequency} onChange={e => updateAddress(addr.id, 'housingExpenseFrequency', e.target.value)}>
                      <option>Weekly</option>
                      <option>Monthly</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          ))}
          {totalHistoryMonths(applicant.addresses) < REQUIRED_HISTORY_MONTHS && (
            <div className="bg-chase-bg border border-chase-edge rounded-lg px-3 py-2 text-xs text-chase mb-2">
              {totalHistoryMonths(applicant.addresses)} months of address history recorded — add a previous address to reach the required {REQUIRED_HISTORY_MONTHS} months.
            </div>
          )}
          {/* AND THE HOLES INSIDE IT, WHICH AN ADDITION CANNOT SEE.
              Three years of addresses with four months missing in the middle
              adds up to thirty-two and reads as "short by four". It is not the
              same problem, and only naming the months lets anybody fix it. */}
          {gapsInHistory(applicant.addresses).map(g => (
            <div key={g.from.toISOString()}
              className="bg-chase-bg border border-chase-edge rounded-lg px-3 py-2 text-xs text-chase mb-2">
              <b>Nothing recorded between {gapInWords(g)}.</b>{' '}
              Add where they were living, or the dates on the entries either side are wrong.
            </div>
          ))}
          <button onClick={addAddress} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
            + Add previous address
          </button>
        </div>
      )}

      {stage === 'employment' && applicant && (
        <div className="bg-card border border-gray-100 rounded-xl p-5 space-y-3">
          <SectionHeader title={`Employment — ${applicant.firstName || 'applicant'}`} />
          {/* IN DATE ORDER, NEWEST FIRST.
            *
            * 17 Nov 2026. These sat in the order somebody typed them, under
            * headings numbered "Previous employer #1" and "#2" - and on a file
            * where the 2023-2025 job had been entered before the 2025-2026 one,
            * #1 was the OLDER job. A person reading the fact find got the wrong
            * impression, and so did the compliance note, which took #1 and
            * called it "a previous role ending in May 2025" when the role
            * before this one ended in November 2026.
            *
            * Fabio: "the portal is not adjusting cjronoloigcally so AI notes
            * confused the previous employment supposed to be 2026", and on how
            * to fix it: "A puts itself in order".
            *
            * NOTHING IS SAVED BY THE SORT. The record keeps whatever order it
            * had; this is how it is READ, here and in the note, which is the
            * only place the order ever meant anything. See
            * lib/employment-in-order.ts. */}
          {outOfOrder(applicant.employment) && (
            <div className="rounded-xl border border-info-edge border-l-[4px] border-l-info bg-info-bg px-4 py-2.5 text-[12.5px] text-body">
              <b className="text-info">Put in date order.</b> Most recent first. Nothing was changed
              except how they are listed.
            </div>
          )}
          {inDateOrder(applicant.employment).map((emp: any, i: number, shown: any[]) => (
            <div key={emp.id} className="border border-gray-100 rounded-lg p-4 mb-2">
              <div className="flex justify-between items-center mb-3">
                {/* NAMED BY WHERE IT SITS IN THE HISTORY, which is a fact,
                  * rather than by when it was typed, which is not. */}
                <span className="text-xs font-medium text-gray-500">{emp.isCurrent ? 'Current employer'
                  : shown.filter((x: any) => !x.isCurrent).indexOf(emp) === 0 ? 'The role before this one'
                  : shown.filter((x: any) => !x.isCurrent).indexOf(emp) === 1 ? 'Before that'
                  : 'Earlier'}</span>
                {applicant.employment.length > 1 && (
                  <button onClick={() => removeEmployment(emp.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-3 mb-3">
                <select className={inp} value={emp.employmentPriority} onChange={e => updateEmployment(emp.id, 'employmentPriority', e.target.value)}>
                  <option>Primary</option><option>Secondary</option>
                </select>
                <select className={inp} value={emp.employmentType} onChange={e => updateEmployment(emp.id, 'employmentType', e.target.value)}><option value="">— select —</option>
                  <option value="PAYG">PAYG</option>
                  <option value="Self-employed">Self-employed</option>
                  <option value="Not working">Not working</option>
                </select>
                {emp.employmentType === 'PAYG' && (
                  <select className={inp} value={emp.employmentBasis} onChange={e => updateEmployment(emp.id, 'employmentBasis', e.target.value)}><option value="">— select —</option>
                    <option>Full time</option><option>Part time</option><option>Casual</option>
                  </select>
                )}
                {emp.employmentType === 'Self-employed' && (
                  <select className={inp} value={emp.selfEmployedStructure || ''}
                    onChange={e => updateEmployment(emp.id, 'selfEmployedStructure', e.target.value)}>
                    <option value="">Structure — sole trader or company?</option>
                    {optionsFor(emp.selfEmployedStructure, SELF_EMPLOYED_STRUCTURES).map(x => <option key={x}>{x}</option>)}
                  </select>
                )}
                {emp.employmentType !== 'Not working' && (
                  <input className={inp} placeholder="Occupation" value={emp.occupation} onChange={e => updateEmployment(emp.id, 'occupation', e.target.value)} />
                )}
              </div>
              {/* THE DATES BELONG TO EVERY KIND OF ENTRY, INCLUDING NOT WORKING.
                  These used to sit inside the "not Not working" branch with the
                  employer fields, so a period of not working carried no dates,
                  counted as nought months, and the 24-month warning sat at
                  "0 months of employment history recorded" with no way to
                  satisfy it. Fabio, 3 Sep 2026: "when someone is not working
                  there's no date, we need to establish 24 months of history not
                  working as well."
                  A lender wants two years of history whatever it consists of.
                  What does NOT apply to a period of not working is the employer,
                  the ABN and the probation tick - those stay hidden. */}
              <div className="grid grid-cols-3 gap-3 mb-3">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">
                    {emp.employmentType === 'Not working' ? 'Not working since' : 'Start date'}
                  </label>
                  <input type="date" className={inp + (emp.startDate ? '' : ' border-dashed border-field-line bg-page')}
                    value={emp.startDate} onChange={e => updateEmployment(emp.id, 'startDate', e.target.value)} />
                </div>
                {!emp.isCurrent && (
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">End date</label>
                    <input type="date" className={inp} value={emp.endDate} onChange={e => updateEmployment(emp.id, 'endDate', e.target.value)} />
                  </div>
                )}
                {emp.employmentType !== 'Not working' && (
                  <>
                    <input className={inp} placeholder="Employer / business name" value={emp.employerName} onChange={e => updateEmployment(emp.id, 'employerName', e.target.value)} />
                    <AbnAutocomplete
                      value={emp.employerAbn}
                      onChange={val => updateEmployment(emp.id, 'employerAbn', val)}
                      onSelect={result => {
                        updateEmployment(emp.id, 'employerAbn', result.abn)
                        updateEmployment(emp.id, 'employerName', result.businessName)
                      }}
                    />
                  </>
                )}
              </div>
              {emp.employmentType !== 'Not working' && (
                <>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    {emp.employmentType === 'PAYG' && (
                      <select className={inp} value={emp.employerType} onChange={e => updateEmployment(emp.id, 'employerType', e.target.value)}>
                        <option value="">Employer type</option><option>Public</option><option>Private</option>
                      </select>
                    )}
                    <input className={inp} placeholder="Employer address" value={emp.employerAddress} onChange={e => updateEmployment(emp.id, 'employerAddress', e.target.value)} />
                  </div>
                  <label className="flex items-center gap-2 mt-3 text-xs text-gray-500">
                    <input type="checkbox" checked={emp.onProbation} onChange={e => updateEmployment(emp.id, 'onProbation', e.target.checked)} />
                    On probation
                  </label>
                </>
              )}
            </div>
          ))}
          {/* TWO YEARS, WHATEVER IT IS MADE OF.
              A period of not working counts, and so does the job before it.
              Fabio, 3 Sep 2026, on an applicant who stopped work twelve months
              ago: "make sure you ask for previous employment, though." Twelve
              months of not working is twelve months of history and twelve months
              short - so the line says how short, and what covers the rest. */}
          {(() => {
            // 'Secondary' rather than 'Primary' so an older record with no
            // priority set still counts towards its own history.
            const primary = applicant.employment.filter(e => e.employmentPriority !== 'Secondary')
            const months = totalHistoryMonths(primary)
            if (months >= REQUIRED_HISTORY_MONTHS) return null
            const short = REQUIRED_HISTORY_MONTHS - months
            const mth = (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`
            const current = primary.find(e => e.isCurrent)
            const idle = current && current.employmentType === 'Not working' && current.startDate
              ? totalHistoryMonths([current]) : 0
            return (
              <div className="bg-chase-bg border border-chase-edge rounded-lg px-3 py-2 text-xs text-chase mb-2">
                <b>{mth(months)} of the {REQUIRED_HISTORY_MONTHS} a lender needs.</b>{' '}
                {idle > 0
                  ? <>Not working accounts for {mth(idle)} of that. Add the employment
                     before that to cover the remaining {mth(short)}.</>
                  : <>Add previous employment to cover the remaining {mth(short)}.</>}
              </div>
            )
          })()}
          {/* A GAP BETWEEN TWO JOBS. Fabio, 27 Oct 2026: "fix the gap between 2
              jobs". The months above are ADDED UP, so a hole in the middle of
              them is invisible to that sum - and a hole is the thing a lender
              actually asks about. Time not working counts as history, so the
              answer is usually a date somebody never wrote down rather than a
              job that was forgotten. */}
          {(() => {
            const primary = applicant.employment.filter(e => e.employmentPriority !== 'Secondary')
            return gapsInHistory(primary).map(g => (
              <div key={g.from.toISOString()}
                className="bg-chase-bg border border-chase-edge rounded-lg px-3 py-2 text-xs text-chase mb-2">
                <b>Nothing recorded between {gapInWords(g)}.</b>{' '}
                Add what they were doing — another job, not working, studying. A lender will ask.
              </div>
            ))
          })()}
          <div className="flex gap-2">
            <button onClick={addSecondaryEmployment} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
              + Add secondary employment
            </button>
            <button onClick={addEmployment} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
              + Add previous employment
            </button>
          </div>
        </div>
      )}

      {stage === 'income' && applicant && (
        <div className="bg-card border border-gray-100 rounded-xl p-5 space-y-3">
          <SectionHeader title={`Income — ${applicant.firstName || 'applicant'}`} />
          {applicant.income.map(inc => (
            <div key={inc.id} className="border border-gray-100 rounded-lg p-4 mb-2">
              <div className="flex justify-between items-center mb-3">
                <select className="text-xs font-medium text-gray-500 border-0" value={inc.incomeType} onChange={e => updateIncome(inc.id, 'incomeType', e.target.value)}>
                  <option value="PAYG">PAYG income</option>
                  <option value="Self-employed">Self-employed income</option>
                  <option value="Other taxable">Other taxable income</option>
                  <option value="Other non-taxable">Other non-taxable income</option>
                </select>
                {applicant.income.length > 1 && (
                  <button onClick={() => removeIncome(inc.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                )}
              </div>
              {inc.incomeType === 'PAYG' && (
                <select className={inp + ' mb-3'} value={inc.employmentId} onChange={e => updateIncome(inc.id, 'employmentId', e.target.value)}>
                  <option value="">Linked employer</option>
                  {applicant.employment.map(e => <option key={e.id} value={e.id}>{e.employerName || 'Unnamed employer'}</option>)}
                </select>
              )}
              {inc.incomeType === 'Self-employed' && (
                <div className="mb-3 space-y-3">
                  <div className="bg-gray-50 rounded-lg p-3 text-sm">
                    <div className="text-xs text-gray-500 mb-1">Business (from Employment tab)</div>
                    <div className="font-medium">
                      {applicant.employment.find(e => e.id === inc.employmentId)?.employerName || 'Not linked \u2014 set business details on the Employment tab'}
                    </div>
                    <div className="text-xs text-gray-400 mt-0.5">
                      ABN: {applicant.employment.find(e => e.id === inc.employmentId)?.employerAbn || '\u2014'}
                    </div>
                  </div>
                  {/* THE ROUTE, AND THE READER - 22 Nov 2026.
                      ==========================================================
                      Draws the question first, then the drop box, the
                      documents, the comparison and the stop bands. It writes
                      the SAME fields the dropdown below has always written, so
                      the compliance notes, the broker notes, the handover and
                      the document list carry on reading what they already read.
                      Nothing below this line changed.
                      See docs/approved-looks/self-employed-income.html and the
                      three mocks beside it, all signed off before it was built. */}
                  <SelfEmployedFromReturns
                    inc={inc}
                    me={me?.name || ''}
                    onChange={(field, value) => updateIncome(inc.id, field as any, value)}
                    onChangeMany={patch => updateIncomeFields(inc.id, patch as any)} />

                  {/* THE DROPDOWN STAYS, AND IT IS WHAT COMPLIANCE READS.
                      On the simple route the comparison above fills it in; on
                      the complex route a person chooses it, exactly as before.
                      It is hidden only while the route has not been answered,
                      because an empty method with no context is the thing that
                      was confusing people. */}
                  {!!inc.seRoute && (
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">Assessment method</label>
                    <select className={inp} value={inc.seAssessmentMethod} onChange={e => updateIncome(inc.id, 'seAssessmentMethod', e.target.value)}><option value="">— select —</option>
                      <option value="Last 2 financial years">Last 2 financial years</option>
                      <option value="One year in isolation">One year in isolation</option>
                      <option value="Director's salary">Director's salary</option>
                      {/* LOW DOC, UNDERNEATH THE THREE THAT READ TAX RETURNS.
                          The wording is exact: lib/low-doc.ts matches on these
                          strings, and a renamed option is a method that
                          silently stops being low doc. */}
                      <option value="Low doc — BAS">Low doc — BAS</option>
                      <option value="Low doc — accountant's letter">Low doc — accountant&rsquo;s letter</option>
                    </select>
                  </div>
                  )}

                  {inc.seAssessmentMethod === 'Last 2 financial years' && (
                    <div className="mb-3">
                      <label className="text-xs text-gray-500 block mb-1">Income calculation method</label>
                      <select className={inp} value={inc.seGrowthMethod} onChange={e => updateIncome(inc.id, 'seGrowthMethod', e.target.value)}><option value="">— select —</option>
                        <option value="average">Average of the Last Two Years</option>
                        <option value="latest_lower">Latest Year Because Lower Than Previous Year</option>
                        <option value="previous_plus_growth">Previous Year Plus Growth Percentage</option>
                      </select>
                      {inc.seGrowthMethod === 'previous_plus_growth' && (
                        <div className="grid grid-cols-2 gap-3 mt-2">
                          <select className={inp} value={inc.seGrowthPercentOption} onChange={e => updateIncome(inc.id, 'seGrowthPercentOption', e.target.value)}><option value="">— select —</option>
                            <option value="20">20%</option>
                            <option value="50">50%</option>
                            <option value="Other">Other</option>
                          </select>
                          {inc.seGrowthPercentOption === 'Other' && (
                            <input className={inp} type="number" placeholder="Custom %" value={inc.seGrowthPercentCustom} onChange={e => updateIncome(inc.id, 'seGrowthPercentCustom', e.target.value)} />
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* NOTHING TYPED IN IS NOT ZERO.
                      This box printed "$0 p.a." in a confident blue panel on an
                      income nobody had filled in yet, which reads as an answer
                      rather than an empty form - and $0 then travelled into the
                      BC total, the client email and the compliance notes.
                      Fabio, 8 Sep 2026: "flag if no data on income input for
                      self employed." */}
                  {!selfEmployedFacts(inc, (applicant?.employment || []).find((e: any) => e.id === inc.employmentId)).hasFigures ? (
                    <div className="bg-chase-bg border border-chase-edge rounded-lg p-3 mb-3">
                      <div className="text-sm font-semibold text-chase">No income figures recorded yet</div>
                      <div className="text-xs text-chase mt-1">
                        {isLowDoc(inc.seAssessmentMethod)
                          ? 'Enter the declared income above. Until then this income counts as nothing on the BC, the client email and the compliance notes.'
                          : inc.seAssessmentMethod === "Director's salary"
                          ? 'Enter the director\'s salary below. Until then this income counts as nothing on the BC, the client email and the compliance notes.'
                          : 'Enter the financial year figures below. Until then this income counts as nothing on the BC, the client email and the compliance notes.'}
                      </div>
                    </div>
                  ) : Number.isNaN(calculateSeAssessableIncome(inc)) ? (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-3">
                      <div className="text-sm font-semibold text-red-700">Latest year not lower</div>
                      <div className="text-xs text-red-500 mt-1">FY {inc.seYear2FY} (${Math.round(seYearTotalFF(inc, 2)).toLocaleString()}) is not lower than FY {inc.seYear1FY} (${Math.round(seYearTotalFF(inc, 1)).toLocaleString()}). Choose a different calculation method.</div>
                    </div>
                  ) : (
                    <div className="bg-info-bg border border-info-edge rounded-lg p-3 mb-3">
                      <div className="text-xs text-gray-500 mb-1">Assessable income (calculated)</div>
                      <div className="text-sm font-semibold text-gray-800">
                        ${Math.round(calculateSeAssessableIncome(inc)).toLocaleString()} p.a.
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        {inc.seAssessmentMethod === 'Last 2 financial years' && inc.seGrowthMethod === 'average' && `FY ${inc.seYear1FY}: $${Math.round(seYearTotalFF(inc, 1)).toLocaleString()} + FY ${inc.seYear2FY}: $${Math.round(seYearTotalFF(inc, 2)).toLocaleString()}, averaged`}
                        {inc.seAssessmentMethod === 'Last 2 financial years' && inc.seGrowthMethod === 'latest_lower' && `Using FY ${inc.seYear2FY}: $${Math.round(seYearTotalFF(inc, 2)).toLocaleString()}`}
                        {inc.seAssessmentMethod === 'Last 2 financial years' && inc.seGrowthMethod === 'previous_plus_growth' && `FY ${inc.seYear1FY}: $${Math.round(seYearTotalFF(inc, 1)).toLocaleString()} + ${inc.seGrowthPercentOption === 'Other' ? inc.seGrowthPercentCustom : inc.seGrowthPercentOption}% growth`}
                        {inc.seAssessmentMethod === 'One year in isolation' && `FY ${inc.seYear1FY} total, including add-backs`}
                        {inc.seAssessmentMethod === "Director's salary" && `Director's salary, annualized`}
                        {inc.seAssessmentMethod === 'Low doc — BAS' && 'Declared, supported by BAS'}
                        {inc.seAssessmentMethod === "Low doc — accountant's letter" && 'Declared, supported by accountant\u2019s letter'}
                      </div>
                    </div>
                  )}

                  {/* LOW DOC: ONE FIGURE, TYPED.
                      No years, no add-backs, no growth method - none of them
                      exist on this evidence. Fabio, 29 Oct 2026: "all they do
                      is just give you a box that you input the income." */}
                  {isLowDoc(inc.seAssessmentMethod) && (
                    <div className="mb-3">
                      <label className="text-xs text-gray-500 block mb-1">Income declared</label>
                      <CurrencyInput className={inp} value={inc.seLowDocIncome}
                        onChange={val => updateIncome(inc.id, 'seLowDocIncome', val)} />
                      <p className="text-[11px] text-faint mt-1">
                        A year, before tax.{' '}
                        {inc.seAssessmentMethod === 'Low doc — BAS'
                          ? 'As declared by the client and supported by the BAS provided.'
                          : 'As stated in the accountant\u2019s letter.'}
                        {' '}This is the figure that carries to the BC, the compliance notes and the handover.
                      </p>
                    </div>
                  )}

                  {(inc.seAssessmentMethod === 'Last 2 financial years' || inc.seAssessmentMethod === 'One year in isolation') && (
                    <div className="space-y-3">
                      <div className="bg-gray-50 rounded-lg p-3">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-medium text-gray-600">Financial year 1</span>
                          <select className="text-xs border border-gray-200 rounded px-2 py-1" value={inc.seYear1FY} onChange={e => {
                            const newYear1 = e.target.value
                            updateApplicant('income', applicant.income.map(i => i.id === inc.id ? { ...i, seYear1FY: newYear1, seYear2FY: nextFY(newYear1) } : i))
                          }}><option value="">— select —</option>
                            {/* WORKED OUT FROM TODAY, NOT TYPED. These were four
                              * <option> tags, so every 1 July the newest financial
                              * year stopped existing until somebody shipped. See
                              * lib/financial-years.ts. */}
                            {financialYears(new Date(), 5, [inc.seYear1FY]).map(fy => (
                              <option key={fy}>{fy}</option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-3 mb-2">
                          <div>
                            <label className="text-xs text-gray-500 block mb-1">Salary</label>
                            <CurrencyInput className={inp} value={inc.seYear1Salary} onChange={val => updateIncome(inc.id, 'seYear1Salary', val)} />
                          </div>
                          <div>
                            <label className="text-xs text-gray-500 block mb-1">Net profit</label>
                            <CurrencyInput className={inp} value={inc.seYear1NetProfit} onChange={val => updateIncome(inc.id, 'seYear1NetProfit', val)} />
                          </div>
                        </div>
                        <div className="text-xs text-gray-500 mb-1">Add backs</div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">Depreciation</label>
                            <CurrencyInput className={inp} value={inc.seYear1Depreciation} onChange={val => updateIncome(inc.id, 'seYear1Depreciation', val)} />
                          </div>
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">Interest on business loans</label>
                            <CurrencyInput className={inp} value={inc.seYear1Interest} onChange={val => updateIncome(inc.id, 'seYear1Interest', val)} />
                          </div>
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">Superannuation</label>
                            <CurrencyInput className={inp} value={inc.seYear1Super} onChange={val => updateIncome(inc.id, 'seYear1Super', val)} />
                          </div>
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">One-off expenses</label>
                            <CurrencyInput className={inp} value={inc.seYear1OneOff} onChange={val => updateIncome(inc.id, 'seYear1OneOff', val)} />
                          </div>
                          <div className="col-span-2">
                            <label className="text-xs text-gray-400 block mb-1">Other add backs</label>
                            <CurrencyInput className={inp} value={inc.seYear1Other} onChange={val => updateIncome(inc.id, 'seYear1Other', val)} />
                          </div>
                        </div>
                      </div>

                      {inc.seAssessmentMethod === 'Last 2 financial years' && (
                        <div className="bg-gray-50 rounded-lg p-3">
                          <div className="flex justify-between items-center mb-2">
                            <span className="text-xs font-medium text-gray-600">Financial year 2</span>
                            <select className="text-xs border border-gray-200 rounded px-2 py-1" value={inc.seYear2FY} onChange={e => updateIncome(inc.id, 'seYear2FY', e.target.value)}><option value="">— select —</option>
                              {financialYears(new Date(), 5, [inc.seYear2FY]).reverse().map(fy => (
                                <option key={fy}>{fy}</option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-3 mb-2">
                            <div>
                              <label className="text-xs text-gray-500 block mb-1">Salary</label>
                              <CurrencyInput className={inp} value={inc.seYear2Salary} onChange={val => updateIncome(inc.id, 'seYear2Salary', val)} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-500 block mb-1">Net profit</label>
                              <CurrencyInput className={inp} value={inc.seYear2NetProfit} onChange={val => updateIncome(inc.id, 'seYear2NetProfit', val)} />
                            </div>
                          </div>
                          <div className="text-xs text-gray-500 mb-1">Add backs</div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">Depreciation</label>
                              <CurrencyInput className={inp} value={inc.seYear2Depreciation} onChange={val => updateIncome(inc.id, 'seYear2Depreciation', val)} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">Interest on business loans</label>
                              <CurrencyInput className={inp} value={inc.seYear2Interest} onChange={val => updateIncome(inc.id, 'seYear2Interest', val)} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">Superannuation</label>
                              <CurrencyInput className={inp} value={inc.seYear2Super} onChange={val => updateIncome(inc.id, 'seYear2Super', val)} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-400 block mb-1">One-off expenses</label>
                              <CurrencyInput className={inp} value={inc.seYear2OneOff} onChange={val => updateIncome(inc.id, 'seYear2OneOff', val)} />
                            </div>
                            <div className="col-span-2">
                              <label className="text-xs text-gray-400 block mb-1">Other add backs</label>
                              <CurrencyInput className={inp} value={inc.seYear2Other} onChange={val => updateIncome(inc.id, 'seYear2Other', val)} />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {inc.seAssessmentMethod === "Director's salary" && (
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="text-xs text-gray-500 block mb-1">Salary amount</label>
                        <CurrencyInput className={inp} value={inc.seDirectorSalary} onChange={val => updateIncome(inc.id, 'seDirectorSalary', val)} />
                      </div>
                      <div>
                        <label className="text-xs text-gray-500 block mb-1">Frequency</label>
                        <select className={inp} value={inc.seDirectorSalaryFrequency} onChange={e => updateIncome(inc.id, 'seDirectorSalaryFrequency', e.target.value)}>
                          <option>Weekly</option><option>Fortnightly</option><option>Monthly</option><option>Annually</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-gray-500 block mb-1">Business profitable?</label>
                        <select className={inp} value={inc.seDirectorProfitable} onChange={e => updateIncome(inc.id, 'seDirectorProfitable', e.target.value)}><option value="">— select —</option>
                          <option>Yes</option><option>No</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {(inc.incomeType === 'Other taxable' || inc.incomeType === 'Other non-taxable') && (
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">Income type</label>
                    {/* Typed by hand, this could never be counted or acted on -
                        "centrelink", "Centrelink FTB" and "family tax" were three
                        different things to everything downstream. Anything already
                        typed is kept and still offered; see optionsFor(). */}
                    <select className={inp} value={inc.otherIncomeType || ''}
                      onChange={e => updateIncome(inc.id, 'otherIncomeType', e.target.value)}>
                      <option value="">Select</option>
                      {optionsFor(inc.otherIncomeType, OTHER_INCOME_TYPES).map(x => <option key={x}>{x}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 block mb-1">Annual income</label>
                    <CurrencyInput className={inp} value={inc.otherIncomeAmount} onChange={val => updateIncome(inc.id, 'otherIncomeAmount', val)} />
                  </div>
                </div>
              )}
              {inc.incomeType === 'PAYG' && (
                <>
                  <PayslipIncome
                    employerName={applicant.employment.find(e => e.id === inc.employmentId)?.employerName || ''}
                    employmentBasis={applicant.employment.find(e => e.id === inc.employmentId)?.employmentBasis || ''}
                    employmentStart={applicant.employment.find(e => e.id === inc.employmentId)?.startDate || ''}
                    onUse={(fields, note) => usePayslipFigures(inc.id, fields, note)}
                    saved={inc.payslipRead}
                    onRead={rec => updateIncomeFields(inc.id, { payslipRead: rec })}
                  />
                  <div className="grid grid-cols-3 gap-3 mb-2">
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Gross salary</label>
                      <CurrencyInput className={inp} value={inc.grossSalary} onChange={val => updateIncome(inc.id, 'grossSalary', val)} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Frequency</label>
                      <select className={inp} value={inc.grossSalaryFrequency} onChange={e => updateIncome(inc.id, 'grossSalaryFrequency', e.target.value)}>
                        <option>Weekly</option><option>Fortnightly</option><option>Monthly</option><option>Annually</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Bonus</label>
                      <CurrencyInput className={inp} value={inc.bonusAmount} onChange={val => updateIncome(inc.id, 'bonusAmount', val)} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Overtime essential</label>
                      <CurrencyInput className={inp} value={inc.overtimeEssentialAmount} onChange={val => updateIncome(inc.id, 'overtimeEssentialAmount', val)} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Overtime non-essential</label>
                      <CurrencyInput className={inp} value={inc.overtimeNonEssentialAmount} onChange={val => updateIncome(inc.id, 'overtimeNonEssentialAmount', val)} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 block mb-1">Commission</label>
                      <CurrencyInput className={inp} value={inc.commissionAmount} onChange={val => updateIncome(inc.id, 'commissionAmount', val)} />
                    </div>
                  </div>
                  <div className="mt-2 w-1/4">
                    <label className="text-xs text-gray-500 block mb-1">Allowance</label>
                    <CurrencyInput className={inp} value={inc.allowanceAmount} onChange={val => updateIncome(inc.id, 'allowanceAmount', val)} />
                  </div>
                </>
              )}
            </div>
          ))}
          <div className="relative inline-block">
            <button onClick={() => setAddIncomeMenuOpen(!addIncomeMenuOpen)} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
              + Add income source
            </button>
            {addIncomeMenuOpen && (
              <div className="absolute z-10 mt-1 bg-card border border-gray-100 rounded-lg shadow-md w-56 overflow-hidden">
                <button onClick={() => addIncome('PAYG')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50 border-b border-gray-50">PAYG income</button>
                <button onClick={() => addIncome('Self-employed')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50 border-b border-gray-50">Self-employed income</button>
                <button onClick={() => addIncome('Other taxable')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50 border-b border-gray-50">Other taxable income</button>
                <button onClick={() => addIncome('Other non-taxable')} className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50">Other non-taxable income</button>
              </div>
            )}
          </div>
        </div>
      )}

      {stage === 'assets' && (
        <div className="bg-card border border-gray-100 rounded-xl p-5 space-y-3">
          <SectionHeader title="Other assets" />
          {d.assets.map(asset => (
            <div key={asset.id} className="border border-gray-100 rounded-lg p-4 mb-2">
              <div className="flex justify-between items-center mb-3">
                <select className="text-xs font-medium text-gray-500 border-0" value={asset.assetType} onChange={e => updateAsset(asset.id, 'assetType', e.target.value)}><option value="">— select —</option>
                  {optionsFor(asset.assetType, ASSET_TYPES).map(x =><option key={x}>{x}</option>)}
                </select>
                <button onClick={() => removeAsset(asset.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-3">
                {(asset.assetType === 'Savings' || asset.assetType === 'Bank account') && (
                  <BankSelect className={inp} value={asset.description} onChange={v => updateAsset(asset.id, 'description', v)} />
                )}
                {asset.assetType === 'Super' && (
                  <input className={inp} placeholder="Fund Name" value={asset.description} onChange={e => updateAsset(asset.id, 'description', e.target.value)} />
                )}
                {asset.assetType === 'Shares' && (
                  <input className={inp} placeholder="Holding — company or fund" value={asset.description} onChange={e => updateAsset(asset.id, 'description', e.target.value)} />
                )}
                {asset.assetType === 'Vehicle' && (
                  <div className="flex gap-2 flex-wrap">
                    <input className={`${inp} flex-1 min-w-[110px]`} placeholder="Make"
                      value={asset.make || ''} onChange={e => updateAsset(asset.id, 'make', e.target.value)} />
                    <input className={`${inp} flex-1 min-w-[120px]`} placeholder="Model"
                      value={asset.model || ''} onChange={e => updateAsset(asset.id, 'model', e.target.value)} />
                    <input className={`${inp} w-[90px]`} placeholder="Year" type="number"
                      value={asset.year || ''} onChange={e => updateAsset(asset.id, 'year', e.target.value)} />
                  </div>
                )}
                {asset.assetType === 'Other' && (
                  <input className={inp} placeholder="Description" value={asset.description} onChange={e => updateAsset(asset.id, 'description', e.target.value)} />
                )}
                <CurrencyInput className={inp} placeholder="Value" value={asset.value} onChange={v => updateAsset(asset.id, 'value', v)} />
              </div>
              <OwnershipCheckboxes applicants={d.applicants} ownership={asset.ownership} onChange={v => updateAsset(asset.id, 'ownership', v)} label="Owned by" />
            </div>
          ))}
          <button onClick={addAsset} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
            + Add asset
          </button>
        </div>
      )}

      {stage === 'properties' && (
        <div className="bg-card border border-gray-100 rounded-xl p-5 space-y-3">
          <SectionHeader title="Properties" />
          {d.properties.map(prop => (
            <div key={prop.id} className="border border-gray-100 rounded-lg p-4 mb-3">
              <div className="flex justify-between items-center mb-3">
                <select className="text-xs font-medium text-gray-500 border-0" value={prop.ownershipType} onChange={e => updateProperty(prop.id, 'ownershipType', e.target.value)}><option value="">— select —</option>
                  <option>Owner occupied</option><option>Investment</option>
                </select>
                <button onClick={() => removeProperty(prop.id)} className="text-xs text-red-400 hover:text-red-600">Remove property</button>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-3">
                <AddressAutocomplete className={inp + ' col-span-2'} value={prop.address} onChange={v => updateProperty(prop.id, 'address', v)} />
                <CurrencyInput className={inp} placeholder="Value" value={prop.value} onChange={val => updateProperty(prop.id, 'value', val)} />
              </div>
              <div className="grid grid-cols-4 gap-3 mb-3">
                <select className={inp} value={prop.zoning} onChange={e => updateProperty(prop.id, 'zoning', e.target.value)}><option value="">— select —</option>
                  <option>Residential</option><option>Commercial</option><option>Rural</option>
                </select>
                <select className={inp} value={prop.propertySubtype} onChange={e => updateProperty(prop.id, 'propertySubtype', e.target.value)}>
                  <option value="">Property type</option>
                  <option>House</option>
                  <option>Unit</option>
                  <option>Townhouse</option>
                  <option>Land</option>
                  <option>Commercial</option>
                  <option>Rural</option>
                  <option>Other</option>
                </select>
                <select className={inp} value={prop.futureUse} onChange={e => updateProperty(prop.id, 'futureUse', e.target.value)}><option value="">— select —</option>
                  <option value="Ongoing">Ongoing</option>
                  <option value="Will become investment">Will become investment after settlement</option>
                  <option value="Will become owner occupied">Will become owner occupied after settlement</option>
                  <option value="To be sold">To be sold</option>
                </select>
                {prop.ownershipType !== 'Owner occupied' && (
                  <CurrencyInput className={inp} placeholder="Rental income (weekly)" value={prop.rentalIncome} onChange={val => updateProperty(prop.id, 'rentalIncome', val)} />
                )}
              </div>
              {(prop.propertySubtype === 'Unit' || prop.propertySubtype === 'Townhouse') && (
                <div className="mb-3 w-1/4">
                  <CurrencyInput className={inp} placeholder="Strata costs (quarterly)" value={prop.bodyCorpAmount} onChange={val => updateProperty(prop.id, 'bodyCorpAmount', val)} />
                </div>
              )}
              <div className="mb-3 w-1/3">
                <CurrencyInput className={inp} placeholder="Running costs (monthly)" value={prop.runningCosts} onChange={val => updateProperty(prop.id, 'runningCosts', val)} />
              </div>
              <OwnershipSplit applicants={d.applicants} ownership={prop.ownership} onChange={v => updateProperty(prop.id, 'ownership', v)} />

              <div className="mt-4 bg-line-soft rounded-lg p-3">
                <div className="text-xs font-medium text-gray-500 mb-2">Linked loans</div>
                {prop.loans.map(loan => (
                  <div key={loan.id} className="border border-gray-100 bg-card rounded-lg p-3 mb-2">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-medium text-gray-500">{loan.lenderName || 'New loan'}</span>
                      <button onClick={() => removePropertyLoan(prop.id, loan.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
                    </div>
                    <div className="grid grid-cols-4 gap-3 mb-2">
                      <BankSelect className={inp} value={loan.lenderName} onChange={v => updatePropertyLoan(prop.id, loan.id, 'lenderName', v)} />
                      {/* WHAT THIS LOAN IS FOR, PER LOAN.
                          28 Oct 2026. Two loans on one property can be for two
                          different things, and until today there was no way to
                          say so - every loan was born saying "Owner occupied"
                          and the documents printed it. Blank follows the
                          property, which is what every loan already recorded
                          does. See lib/loan-purpose.ts. */}
                      <select className={inp} aria-label="Loan purpose"
                        value={loan.purpose || ''}
                        onChange={e => updatePropertyLoan(prop.id, loan.id, 'purpose', e.target.value)}>
                        <option value="">{sameAsPropertyLabel(prop)}</option>
                        {LOAN_PURPOSES.map(x => <option key={x} value={x}>{x}</option>)}
                      </select>
                      <input className={inp} placeholder="BSB" value={loan.bsb} onChange={e => updatePropertyLoan(prop.id, loan.id, 'bsb', e.target.value)} />
                      <input className={inp} placeholder="Account number" value={loan.accountNumber} onChange={e => updatePropertyLoan(prop.id, loan.id, 'accountNumber', e.target.value)} />
                      <input className={inp} placeholder="Interest rate %" value={loan.interestRate} onChange={e => updatePropertyLoan(prop.id, loan.id, 'interestRate', e.target.value)} />
                    </div>
                    <div className="grid grid-cols-4 gap-3 mb-2">
                      <CurrencyInput className={inp} placeholder="Limit" value={loan.limitAmount} onChange={val => updatePropertyLoan(prop.id, loan.id, 'limitAmount', val)} />
                      <CurrencyInput className={inp} placeholder="Balance" value={loan.balance} onChange={val => updatePropertyLoan(prop.id, loan.id, 'balance', val)} />
                      <CurrencyInput className={inp} placeholder="Repayment" value={loan.repaymentAmount} onChange={val => updatePropertyLoan(prop.id, loan.id, 'repaymentAmount', val)} />
                      <select className={inp} value={loan.repaymentType} onChange={e => updatePropertyLoan(prop.id, loan.id, 'repaymentType', e.target.value)}><option value="">— select —</option>
                        <option>Interest only</option><option>Principal and interest</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-4 gap-3 mb-3">
                      <select className={inp} value={loan.rateType} onChange={e => updatePropertyLoan(prop.id, loan.id, 'rateType', e.target.value)}><option value="">— select —</option>
                        <option>Variable</option><option>Fixed</option>
                      </select>
                      {/* Only on a fixed loan, because on a variable one there is no
                          such date and an empty box invites somebody to invent one. */}
                      {loan.rateType === 'Fixed' && (
                        <div>
                          <label className="text-[10px] uppercase tracking-wider text-gray-400 block mb-1">Fixed rate expires</label>
                          <input type="date" className={inp} value={loan.fixedRateExpiryDate}
                            onChange={e => updatePropertyLoan(prop.id, loan.id, 'fixedRateExpiryDate', e.target.value)} />
                        </div>
                      )}
                      {/* A date input cannot show a placeholder, so this box has been
                          on screen unnamed since the form was written. */}
                      <div>
                        <label className="text-[10px] uppercase tracking-wider text-gray-400 block mb-1">Interest only expires</label>
                        <input type="date" className={inp} value={loan.interestOnlyExpiryDate} onChange={e => updatePropertyLoan(prop.id, loan.id, 'interestOnlyExpiryDate', e.target.value)} />
                      </div>
                      <select className={inp} value={loan.remainingLoanTermYears} onChange={e => updatePropertyLoan(prop.id, loan.id, 'remainingLoanTermYears', e.target.value)}><option value="">— select —</option>
                        {Array.from({ length: 40 }, (_, i) => i + 1).map(y =><option key={y} value={y}>{y} year{y > 1 ? 's' : ''}</option>)}
                      </select>
                      <select className={inp} value={loan.status} onChange={e => updatePropertyLoan(prop.id, loan.id, 'status', e.target.value)}><option value="">— select —</option>
                        <option value="Ongoing">Ongoing</option><option value="Refinance">Refinance</option><option value="To be paid out">To be paid out</option>
                      </select>
                    </div>
                    <OwnershipSplit applicants={d.applicants} ownership={loan.ownership} onChange={v => updatePropertyLoan(prop.id, loan.id, 'ownership', v)} />
                  </div>
                ))}
                <button onClick={() => addPropertyLoan(prop.id)} className="text-xs text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
                  + Add loan against this property
                </button>
              </div>
            </div>
          ))}
          <button onClick={addProperty} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
            + Add property
          </button>
        </div>
      )}

      {stage === 'liabilities' && (
        <div className="bg-card border border-gray-100 rounded-xl p-5 space-y-3">
          <SectionHeader title="Liabilities" badge="excludes property-linked loans" />
          {d.liabilities.map(liab => (
            <div key={liab.id} className="border border-gray-100 rounded-lg p-4 mb-2">
              <div className="flex justify-between items-center mb-3">
                <div className="flex items-center gap-3">
                  <select className="text-xs font-medium text-gray-500 border-0" value={liab.liabilityType} onChange={e => updateLiability(liab.id, 'liabilityType', e.target.value)}><option value="">— select —</option>
                    <option>Credit card</option><option>Buy now pay later</option><option>Car loan</option><option>Personal loan</option><option>HECS</option><option>Health Insurance</option><option>Other</option>
                  </select>
                  {/* NOBODY HAS SAID WHAT HAPPENS TO THIS DEBT.
                    * See the note at the top of this block. Said here, beside
                    * the card it is about, while the fix is one click away -
                    * rather than in the client email, where the honest thing
                    * to print is nothing at all. */}
                  {liab.liabilityType && !liab.status && (
                    <span className="text-[12px] font-bold text-chase whitespace-nowrap">
                      &#9679; Status required
                    </span>
                  )}
                </div>
                <button onClick={() => removeLiability(liab.id)} className="text-xs text-red-400 hover:text-red-600">Remove</button>
              </div>
              {liab.liabilityType === 'HECS' && (
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <CurrencyInput className={inp} placeholder="Balance" value={liab.balance} onChange={val => updateLiability(liab.id, 'balance', val)} />
                  <select className={inp} value={liab.status} onChange={e => updateLiability(liab.id, 'status', e.target.value)}><option value="">— select —</option>
                    {optionsFor(liab.status, LIABILITY_STATUSES).map(x =><option key={x} value={x}>{x}</option>)}
                  </select>
                </div>
              )}
              {liab.liabilityType === 'Health Insurance' && (
                <div className="grid grid-cols-3 gap-3 mb-3">
                  <CurrencyInput className={inp} placeholder="Value" value={liab.repaymentAmount} onChange={val => updateLiability(liab.id, 'repaymentAmount', val)} />
                  <select className={inp} value={liab.repaymentFrequency} onChange={e => updateLiability(liab.id, 'repaymentFrequency', e.target.value)}>
                    <option>Monthly</option><option>Fortnightly</option><option>Weekly</option>
                  </select>
                  <select className={inp} value={liab.status} onChange={e => updateLiability(liab.id, 'status', e.target.value)}><option value="">— select —</option>
                    {optionsFor(liab.status, LIABILITY_STATUSES).map(x =><option key={x} value={x}>{x}</option>)}
                  </select>
                </div>
              )}
              {liab.liabilityType === 'Credit card' && (
                /* THE NEW LIMIT APPEARS ONLY WHEN THE LIMIT IS COMING DOWN.
                   13 Oct 2026, asked for by Fabio. A card is assessed on its
                   limit, not its balance, so "we are reducing it to $10,000
                   before settlement" is a different deal from "it stays at
                   $30,000" - and there was no way to record it. */
                <div className={`grid ${liab.status === LIMIT_REDUCED ? 'grid-cols-5' : 'grid-cols-4'} gap-3 mb-3`}>
                  <BankSelect className={inp} value={liab.lenderName} onChange={v => updateLiability(liab.id, 'lenderName', v)} />
                  <CurrencyInput className={inp} placeholder="Credit limit" value={liab.limitAmount} onChange={val => updateLiability(liab.id, 'limitAmount', val)} />
                  <CurrencyInput className={inp} placeholder="Current balance" value={liab.balance} onChange={val => updateLiability(liab.id, 'balance', val)} />
                  <select className={inp} value={liab.status} onChange={e => updateLiability(liab.id, 'status', e.target.value)}><option value="">— select —</option>
                    {optionsFor(liab.status, LIABILITY_STATUSES).map(x =><option key={x} value={x}>{x}</option>)}
                  </select>
                  {liab.status === LIMIT_REDUCED && (
                    <CurrencyInput className={inp} placeholder="New limit" value={liab.newLimitAmount}
                      onChange={val => updateLiability(liab.id, 'newLimitAmount', val)} />
                  )}
                </div>
              )}
              {liab.liabilityType === 'Buy now pay later' && (
                /* BUY NOW PAY LATER.
                   27 Oct 2026, asked for by Catherine, Operations Manager, as
                   item 7 on a list of nine. It was being recorded as "Other",
                   which told a lender nothing and told the document list
                   nothing either.
                   SHAPED LIKE A CARD, NOT LIKE A PERSONAL LOAN. Fabio's call:
                   a lender assesses the LIMIT, the same way it does a credit
                   card, so there has to be somewhere to put it. The repayment
                   is here too because some of them are a fixed instalment and
                   a broker will be asked for it. */
                <>
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    <input className={inp} placeholder="Provider (Afterpay, Zip...)" value={liab.lenderName}
                      onChange={e => updateLiability(liab.id, 'lenderName', e.target.value)} />
                    <CurrencyInput className={inp} placeholder="Account limit" value={liab.limitAmount} onChange={val => updateLiability(liab.id, 'limitAmount', val)} />
                    <CurrencyInput className={inp} placeholder="Current balance" value={liab.balance} onChange={val => updateLiability(liab.id, 'balance', val)} />
                  </div>
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    <CurrencyInput className={inp} placeholder="Repayment" value={liab.repaymentAmount} onChange={val => updateLiability(liab.id, 'repaymentAmount', val)} />
                    <select className={inp} value={liab.repaymentFrequency} onChange={e => updateLiability(liab.id, 'repaymentFrequency', e.target.value)}>
                      <option>Monthly</option><option>Fortnightly</option><option>Weekly</option>
                    </select>
                    <select className={inp} value={liab.status} onChange={e => updateLiability(liab.id, 'status', e.target.value)}><option value="">— select —</option>
                      {optionsFor(liab.status, LIABILITY_STATUSES).map(x =><option key={x} value={x}>{x}</option>)}
                    </select>
                  </div>
                </>
              )}
              {(liab.liabilityType === 'Car loan' || liab.liabilityType === 'Personal loan' || liab.liabilityType === 'Other') && (
                <>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <BankSelect className={inp} value={liab.lenderName} onChange={v => updateLiability(liab.id, 'lenderName', v)} />
                    <CurrencyInput className={inp} placeholder="Balance" value={liab.balance} onChange={val => updateLiability(liab.id, 'balance', val)} />
                  </div>
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    <CurrencyInput className={inp} placeholder="Repayment" value={liab.repaymentAmount} onChange={val => updateLiability(liab.id, 'repaymentAmount', val)} />
                    <select className={inp} value={liab.repaymentFrequency} onChange={e => updateLiability(liab.id, 'repaymentFrequency', e.target.value)}>
                      <option>Monthly</option><option>Fortnightly</option><option>Weekly</option>
                    </select>
                    <select className={inp} value={liab.status} onChange={e => updateLiability(liab.id, 'status', e.target.value)}><option value="">— select —</option>
                      {optionsFor(liab.status, LIABILITY_STATUSES).map(x =><option key={x} value={x}>{x}</option>)}
                    </select>
                  </div>
                </>
              )}
              <OwnershipCheckboxes applicants={d.applicants} ownership={liab.ownership} onChange={v => updateLiability(liab.id, 'ownership', v)} />
            </div>
          ))}
          <button onClick={addLiability} className="text-sm text-brand-ink border border-brand rounded-lg px-3 py-1.5 hover:bg-info-bg transition">
            + Add liability
          </button>
        </div>
      )}

      
      </div>
    </div>
  )
}
