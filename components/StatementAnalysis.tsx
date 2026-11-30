'use client'
import WhatTheStatementsSay from '@/components/WhatTheStatementsSay'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import DropZone from '@/components/DropZone'
import { rulesChanged } from '@/lib/statement-rules'
import { buildAudit, auditSummary, type AuditRow } from '@/lib/statement-audit'
import { reasonsFor, describeAnswer, answerFor, openCount, type Answer } from '@/lib/statement-answers'
import { TREATMENTS, signatureOf, upsertRule, type TreatAs, type PayerRule } from '@/lib/statement-overrides'
import { combine, personOf, peopleByAccount, removalCost } from '@/lib/statement-combine'
import { analyse } from '@/lib/statement-analysis'
import { useBusyWhile } from '@/components/useBusy'
import Loading from '@/components/Loading'
import { OFFICE } from '@/lib/same-date-everywhere'

// The Statements tab. Everything on screen comes from ONE analysis over ONE
// ledger, so a card and the transactions behind it can never drift.
//
// EVERY SET OF STATEMENTS, NOT THE NEWEST. 17 Sep 2026, Fabio: "we can only drop
// 1 set of statements, we need multiple."
//
// Nothing was ever lost. Each workbook has always been stored as its own row
// with its own transactions; this screen asked for the newest one and showed
// only that, so a second set was invisible rather than missing. It now reads
// every set on the deal and hands the lot to analyse() as a single ledger - one
// score, one coverage check, one set of findings, exactly as Fabio asked for on
// a deal with siblings rather than a couple.
//
// WHY THE ANALYSIS IS WORKED OUT HERE RATHER THAN READ FROM A ROW. Each upload
// carries the analysis of ITSELF, which is the right thing to keep and the wrong
// thing to show: it describes one workbook. The combined one is computed from
// the stored transactions every time this loads, so it is always the whole deal
// under the rules as they are now. Nothing new is stored and nothing is
// migrated. See lib/statement-combine.ts.

type Txn = {
  id: string; external_id: string; txn_date: string; description: string; merchant: string
  account_number: string; account_name: string; institution: string
  category: string; summary_category: string; category_type: string; amount: number
}
type Upload = {
  id: string; file_name: string; uploaded_at: string; uploaded_by_email: string | null
  client_name: string | null; period_from: string; period_to: string; days: number
  txn_count: number; institutions: string[]; score: number; analysis: any
  rules: any; parsed_meta: any; reanalysed_at: string | null
}

const INK = 'var(--color-ink)', BODY = 'var(--color-body)', LABEL = 'var(--color-muted)', LINE = 'var(--color-line)'
// The middle of a scale was amber. It is the blue now, the same as the middle
// of every other scale in the portal - see the Compliance toggles.
const POS = 'var(--color-done)', WARN = 'var(--color-info)', NEG = 'var(--color-chase)', ACCENT = 'var(--color-brand-ink)'

const flagInk = (f: string) => f === 'action' ? NEG : f === 'query' ? WARN : (f === 'ok' || f === 'favourable') ? POS : LABEL
const flagChip = (f: string) =>
  f === 'action' ? 'text-chase bg-chase-bg border-chase-edge'
  : f === 'query' ? 'text-info bg-info-bg border-info-edge'
  : 'text-done bg-done-bg border-done-edge'

const money = (n: number, dp = 2) =>
  (n < 0 ? '−' : '') + '$' + Math.abs(Number(n) || 0).toLocaleString('en-AU', { minimumFractionDigits: dp, maximumFractionDigits: dp })
const dateAu = (s: string) =>
  s ? new Date(s + 'T00:00:00Z').toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''

const SECTIONS: { title: string; keys: string[] }[] = [
  { title: 'Income — salary', keys: ['salary', 'gross', 'declaredSalary', 'salaryVariance'] },
  { title: 'Income — rental and stability', keys: ['rent', 'declaredRent', 'rentVariance', 'stability'] },
  { title: 'Income — other sources', keys: ['other', 'govt', 'declaredOther', 'incomeNotDeclared'] },
  { title: 'Commitments against the fact find', keys: ['commitments', 'declaredCommitments', 'undisclosed', 'bnpl'] },
  { title: 'Conduct', keys: ['overdrawn', 'dishonours', 'gambling', 'cash'] },
  { title: 'Savings and housing', keys: ['genuineSavings', 'savingsTrend', 'rentPaid', 'lowestBalance'] },
]

const DRILL_LABEL: Record<string, string> = {
  transactions: 'Transactions', working: 'Working', compare: 'Compare', balances: 'Balances', source: 'Source', none: '',
}

// What each card means, and what it does not mean. This is the part that makes
// the number usable by someone who did not write the calculation.
const COPY: Record<string, { intro: string; why: string }> = {
  salary: {
    intro: 'Every credit matched to an employer, grouped by payer. Only money arriving on a regular cycle is counted — an irregular pattern is not safe to annualise.',
    why: 'The monthly figure is the total over the period scaled to a month, not the size of one pay. If the period does not hold a whole number of cycles the two differ slightly, and the total is the honest one.',
  },
  gross: {
    intro: 'What gross salary would leave these credits in the bank after tax. The calculation steps up through the resident rate scale until the net matches.',
    why: 'It assumes a resident with no HELP debt, no salary sacrifice and no other deduction taken before the money lands. Any of those means the real gross is HIGHER than this — the gross-up can only understate, never overstate. It is never written to the fact find.',
  },
  declaredSalary: { intro: 'This is a figure the client gave us, not something found in the statements, so there are no transactions behind it.', why: 'Verifying it against a payslip is the next step. Anything attached lives on the Documents tab.' },
  declaredRent: { intro: 'This is a figure the client gave us, not something found in the statements, so there are no transactions behind it.', why: 'A rental statement or lease would confirm it.' },
  declaredOther: { intro: 'This is a figure the client gave us, not something found in the statements, so there are no transactions behind it.', why: 'Where the analysis found recurring income and this reads nil, this is the field to go back and complete.' },
  declaredCommitments: { intro: 'These are the liabilities on the fact find, not what the accounts show.', why: 'A commitment counts as declared when the fact find names the same lender. A loan declared at one amount and debiting another still counts as declared — it is a value difference, not a hidden liability.' },
  salaryVariance: {
    intro: 'A gap here is usually ordinary. These are the explanations in roughly the order they turn out to be the answer.',
    why: 'Nothing is changed automatically. The fact find still says what it said. This card exists so the file carries the question and your answer to it before an assessor asks the same thing.',
  },
  rent: { intro: 'Rental credits, grouped by who paid them.', why: 'Agent-managed rent arrives net: management fees, letting fees, water and repairs come out before the disbursement, so this sits below the lease rent by design.' },
  rentVariance: {
    intro: 'The declared figure is gross rent. The credits are what survives the agent, so a gap is expected.',
    why: 'Up to about a quarter is fees. Past that, or a month with no disbursement at all, or an amount that changes every month, points at vacancy or arrears instead.',
  },
  stability: {
    intro: 'Stability is what carries a casual or contract client and what sinks one. The test is whether pay arrives on a predictable cycle, from the same payer, in a steady amount.',
    why: 'A missed cycle, a payer name that changes mid-period, or an amount swinging more than about a fifth means the annualised figure stops being safe — and the gross-up above carries the same warning.',
  },
  other: {
    intro: 'Everything credited that is not salary or rent, grouped by payer. Only money that repeats is counted as income.',
    why: 'One credit in the period says nothing about a year, so single credits are listed separately and never multiplied up. Money between the client’s own accounts, credits carrying their own name, and refunds or rebates are all set aside rather than counted — each is shown here so you can disagree.',
  },
  govt: {
    intro: 'Government payments, grouped by benefit rather than lumped together.',
    why: 'Read the benefit type, not just the amount. Family Tax Benefit is widely accepted and often shaded; child support usually needs the assessment or court order; JobSeeker and most allowances are not accepted at all.',
  },
  incomeNotDeclared: {
    intro: 'Recurring income being credited that is not on the fact find. Unlike an undisclosed liability, this one is usually in the client’s favour.',
    why: 'It is not a figure to type into a servicing calculator. Family payments generally need a current Centrelink income statement and are often only counted while the children are under a set age; child support needs its own evidence. Treat this as a prompt to go and get it.',
  },
  commitments: { intro: 'Every repeating debit that looks like credit. Living expenses are excluded — this is credit only.', why: 'Matching to the fact find is by lender name, not by amount, so a loan debiting more than declared still counts as declared. A single debit to a lender is a one-off payment until it happens twice, and is listed rather than counted.' },
  undisclosed: {
    intro: 'Recurring credit obligations debiting the accounts that do not appear on the fact find.',
    why: 'Re-run servicing before the conversation rather than after — and net it against any income found above, which may more than cover it. Buy now pay later is the most common miss, because clients very often do not think of it as credit at all.',
  },
  bnpl: { intro: 'Detected by provider name, then grouped so you can see which services are in use rather than one lump sum.', why: 'The provider list is a setting, not something buried in code. New names get added as they turn up.' },
  dishonours: {
    intro: 'Returned items with the fee that came with them. A fee and its item on the same day are one event.',
    why: 'A dishonour represented and paid within a fortnight is a timing accident. One that never clears is a missed obligation, and that is the part an assessor reads.',
  },
  gambling: { intro: 'Wagering debits, with the share of total credits they represent.', why: 'Most lenders read the trend and the share of income rather than the total. Rising month on month, or above roughly five per cent of credits, is where it starts costing the deal.' },
  cash: {
    intro: 'Cash in and cash out above the threshold, because both raise a question — one about where money is going, the other about where it came from.',
    why: 'A cash deposit with no matching withdrawal behind it needs an answer: family help toward a deposit needs a gift letter, undeclared income changes the application. The threshold is a setting.',
  },
  overdrawn: { intro: 'Every day of the period walked, with the closing balance on each account.', why: 'Conduct is read before income. One overdrawn day is usually forgivable; a pattern of dipping under before payday says the household is running on empty whatever the income figure says.' },
  genuineSavings: { intro: 'Genuine savings is not the balance — it is the part that has stayed put. The test takes the lowest the combined balance reached.', why: 'Read it as an indication, not a decision. Lenders define genuine savings differently: some accept rent paid instead, some count shares or term deposits, some want a percentage of purchase price.' },
  savingsTrend: { intro: 'Closing balance across the accounts, month by month.', why: 'The direction matters more than the amount. Accumulation per month is the client’s demonstrated surplus — if the proposed repayment sits well above it, raise that before an assessor does.' },
  rentPaid: { intro: 'Rent going out, matched to an agent and checked against the day of the month.', why: 'A clean rental ledger is rental history in its own right, and substitutes for genuine savings with some lenders. Where the client is buying to live in, this amount disappears at settlement.' },
  lowestBalance: { intro: 'Every transaction on the day the balance bottomed out.', why: 'A dip caused by money moving into savings is not money lost. Reading the accounts together rather than one at a time is what tells those apart.' },
}

function Num({ card }: { card: any }) {
  return (
    <p className="text-[26px] leading-[1.12] font-[650] tracking-[-0.025em] mb-1.5" style={{ color: flagInk(card.flag) === LABEL ? INK : flagInk(card.flag) }}>
      {card.value}
    </p>
  )
}

function Bar({ pct, ink }: { pct: number; ink: string }) {
  return (
    <div className="h-[6px] rounded bg-[var(--color-line)] overflow-hidden">
      <div className="h-[6px] rounded" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: ink }} />
    </div>
  )
}

function TxnTable({ rows }: { rows: Txn[] }) {
  if (rows.length === 0) return <p className="text-[12px] text-muted py-3">No transactions to show.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-line">
            {['Date', 'Description', 'Account', 'Category', 'Amount'].map((h, i) => (
              <th key={h} className={`text-[9.5px] font-bold tracking-[0.07em] uppercase text-muted pb-1.5 pr-2 whitespace-nowrap ${i === 4 ? 'text-right pr-0' : 'text-left'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(t => (
            <tr key={t.id} className="border-b border-line">
              <td className="py-1.5 pr-2 whitespace-nowrap text-body">{dateAu(t.txn_date)}</td>
              <td className="py-1.5 pr-2 text-ink">{t.description || t.merchant}</td>
              <td className="py-1.5 pr-2 whitespace-nowrap text-[11px] text-muted">{t.institution} {t.account_number?.slice(-4)}</td>
              <td className="py-1.5 pr-2 whitespace-nowrap text-[11px] text-muted">{t.category}</td>
              <td className="py-1.5 text-right tabular-nums font-semibold text-ink whitespace-nowrap">{money(t.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The audit table. Three columns side by side — the bank line, what CashDeck
// called it, and what our figures did with it — because that comparison is the
// whole point and it is what was being done by hand in a spreadsheet.
function AuditTable({ rows, txns, corrections, onCorrect, correcting }: {
  rows: AuditRow[]; txns: Txn[]
  corrections: Record<string, { label: string; source: string }>
  onCorrect: (t: Txn, treat: TreatAs, always: boolean) => void
  correcting: string
}) {
  const [menu, setMenu] = useState('')
  const [always, setAlways] = useState(false)
  const txnBy = useMemo(() => {
    const m: Record<string, Txn> = {}
    for (const t of txns) m[t.external_id] = t
    return m
  }, [txns])
  if (rows.length === 0) return (
    <p className="text-[12px] text-muted py-3">
      Nothing here. Every line agrees with CashDeck and every credit is used by a figure above.
    </p>
  )
  const chip = (f: string) =>
    f === 'differ' ? { t: 'Disagrees', c: 'text-chase bg-chase-bg border-chase-edge' }
    : f === 'uncounted' ? { t: 'Not counted', c: 'text-info bg-info-bg border-info-edge' }
    : f === 'agree' ? { t: 'Agrees', c: 'text-done bg-done-bg border-done-edge' }
    : { t: 'Spending', c: 'text-muted bg-[var(--color-page)] border-line' }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12px] min-w-[820px]">
        <thead>
          <tr className="border-b border-line">
            {['', 'Date', 'Line on the statement', 'Account', 'CashDeck called it', 'We counted it as', 'Amount'].map((h, i) => (
              <th key={h + i} className={`text-[9.5px] font-bold tracking-[0.07em] uppercase text-muted pb-1.5 pr-2 whitespace-nowrap ${i === 6 ? 'text-right pr-0' : 'text-left'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const k = chip(r.flag)
            const fixed = corrections[r.externalId]
            return (
              <tr key={r.externalId} className="border-b border-line align-top">
                <td className="py-1.5 pr-2 whitespace-nowrap">
                  <span className={`text-[9px] font-bold tracking-wide uppercase rounded-full px-1.5 py-0.5 border ${k.c}`}>{k.t}</span>
                </td>
                <td className="py-1.5 pr-2 whitespace-nowrap text-body">{dateAu(r.date)}</td>
                <td className="py-1.5 pr-2 text-ink">
                  {r.description || r.merchant || '—'}
                  {r.why && <span className="block text-[11px] text-muted leading-[1.45] mt-0.5">{r.why}</span>}
                </td>
                <td className="py-1.5 pr-2 whitespace-nowrap text-[11px] text-muted">{r.account}</td>
                <td className="py-1.5 pr-2 whitespace-nowrap text-[11px] text-muted">{r.cashdeck}</td>
                <td className="py-1.5 pr-2 text-[11px] text-body min-w-[210px]">
                  {fixed ? (
                    <span className="text-done">
                      ✓ {fixed.label}
                      <span className="text-muted"> · {fixed.source === 'always' ? 'standing rule' : 'set on this file'}</span>
                    </span>
                  ) : r.ours.length ? r.ours.join(', ') : <span className="text-[var(--color-faint)]">nothing uses it</span>}

                  {/* Reading it is only half a tool. This is where a person who
                      can see the answer tells us, and the figures move. */}
                  <button onClick={() => { setMenu(menu === r.externalId ? '' : r.externalId); setAlways(false) }}
                    disabled={!txnBy[r.externalId] || !!correcting}
                    className="block mt-1 text-[11px] text-info underline disabled:opacity-40">
                    {correcting === r.externalId ? 'Saving…' : fixed ? 'Change this' : 'Count this as…'}
                  </button>

                  {menu === r.externalId && (
                    <div className="mt-1.5 rounded-lg border border-line bg-card p-2 shadow-[0_3px_12px_rgba(60,48,30,0.10)] w-[268px]">
                      {TREATMENTS.map(tr => (
                        <button key={tr.id}
                          onClick={() => { onCorrect(txnBy[r.externalId], tr.id, always); setMenu('') }}
                          className="block w-full text-left px-2 py-1.5 rounded-md hover:bg-[var(--color-page)]">
                          <span className="text-[12px] text-ink font-[560]">{tr.label}</span>
                          <span className="block text-[10.5px] text-muted leading-[1.4]">{tr.help}</span>
                        </button>
                      ))}
                      <label className="flex gap-1.5 items-start mt-1.5 pt-1.5 border-t border-line px-2 cursor-pointer">
                        <input type="checkbox" checked={always} onChange={e => setAlways(e.target.checked)} className="mt-[3px]" />
                        <span className="text-[10.5px] text-body leading-[1.45]">
                          Always treat this payer this way, on every client.
                          <span className="block text-info">Changes how other people’s statements are read — removable in Settings.</span>
                        </span>
                      </label>
                    </div>
                  )}
                </td>
                <td className="py-1.5 text-right tabular-nums font-semibold text-ink whitespace-nowrap">{money(r.amount)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function downloadAudit(rows: AuditRow[]) {
  const head = ['Status', 'Date', 'Line on the statement', 'Merchant', 'Account', 'Institution', 'CashDeck called it', 'We counted it as', 'Why', 'Amount']
  const esc = (v: any) => {
    const t = String(v ?? '')
    return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
  }
  const body = rows.map(r => [
    r.flag === 'differ' ? 'Disagrees' : r.flag === 'uncounted' ? 'Not counted' : r.flag === 'agree' ? 'Agrees' : 'Spending',
    r.date, r.description, r.merchant, r.account, r.institution, r.cashdeck,
    r.ours.join(' / '), r.why, r.amount,
  ])
  const csv = [head, ...body].map(row => row.map(esc).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `statement-audit-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function Rows({ head, body }: { head: string[]; body: (string | number | React.ReactNode)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-line">
            {head.map((h, i) => (
              <th key={i} className={`text-[9.5px] font-bold tracking-[0.07em] uppercase text-muted pb-1.5 pr-2 whitespace-nowrap ${i === head.length - 1 && head.length > 1 ? 'text-right pr-0' : 'text-left'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i} className="border-b border-line">
              {r.map((c, j) => (
                <td key={j} className={`py-1.5 pr-2 align-top ${j === r.length - 1 && r.length > 1 ? 'text-right pr-0 tabular-nums font-semibold text-ink whitespace-nowrap' : 'text-body'}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The body of a drill-down, chosen by which card was clicked.
function Detail({ card, txns }: { card: any; txns: Txn[] }) {
  const d = card.detail || {}
  const rows = useMemo(() => {
    const want = new Set<string>(card.txnIds || [])
    return txns.filter(t => want.has(t.external_id)).sort((a, b) => a.txn_date < b.txn_date ? -1 : 1)
  }, [card, txns])
  const copy = COPY[card.key] || { intro: '', why: '' }
  const H = ({ children }: { children: React.ReactNode }) =>
    <p className="text-[10px] font-bold tracking-[0.08em] uppercase text-muted mt-4 mb-2">{children}</p>

  let summary: React.ReactNode = null

  if (card.key === 'gross' && d.byFy?.length) {
    const head = d.byFy.find((f: any) => f.headline) || d.byFy[0]
    summary = <>
      <Rows head={['Component', 'Rate', 'Amount']} body={[
        ['Gross salary (solved)', '', money(head.gross, 0)],
        ...head.lines.map((l: any) => [l.label, l.rate, money(l.amount)]),
        ['Income tax', '', money(head.incomeTax)],
        ['Medicare levy', '', money(head.medicare)],
        ['Low income tax offset', '', money(-head.offset)],
        ['Net in hand', '', money(head.net)],
      ]} />
      {d.byFy.length > 1 && <>
        <H>Both financial years the period touches</H>
        <Rows head={['Financial year', 'Gross salary']} body={d.byFy.map((f: any) => [f.label + (f.headline ? ' — used' : ''), money(f.gross, 0)])} />
      </>}
      {d.caveats?.length > 0 && <p className="text-[12px] text-info mt-3">{d.caveats.join(' ')}</p>}
    </>
  } else if (card.drill === 'source') {
    summary = <Rows head={['Line', 'Per year']} body={[
      ...(d.components || []).map((c: any) => [c.label, money(c.amount, 0)]),
      ['Total', money(d.total || 0, 0)],
    ]} />
  } else if (card.key === 'salaryVariance') {
    summary = <>
      <Rows head={['Figure', 'Amount']} body={[
        ['Grossed up from the credits', money(d.grossedUp || 0, 0)],
        ['Declared on the fact find', money(d.declared || 0, 0)],
        ['Difference', money(d.variance || 0, 0)],
      ]} />
      <H>Why the two differ, in order of likelihood</H>
      <Rows head={['Explanation', 'What it looks like']} body={[
        ['HELP / HECS repayment', 'Deducted before the credit lands, so the credits look smaller than the salary'],
        ['Salary sacrifice', 'Extra super, a novated lease or a packaged car never appears in the account'],
        ['A second account', 'Part of the pay is split somewhere we were not given'],
        ['A recent pay rise', 'The declared figure is current, the statements are historical'],
        ['Bonus or overtime', 'Declared as part of gross but not paid inside this window'],
        ['The fact find is wrong', 'The declared figure needs correcting'],
      ]} />
    </>
  } else if (card.key === 'rentVariance') {
    summary = <Rows head={['Figure', 'Amount']} body={[
      ['Received in the account, annualised', money(d.received || 0, 0)],
      ['Declared gross rent', money(d.declared || 0, 0)],
      ['Difference', money(d.variance || 0, 0)],
    ]} />
  } else if (card.key === 'stability') {
    summary = <Rows head={['Test', 'Result', '']} body={(d.tests || []).map((t: any) => [
      t.test, t.result,
      <span key={t.test} className={`inline-block text-[9.5px] font-bold tracking-wide uppercase rounded-full px-2 py-0.5 border ${flagChip(t.pass ? 'ok' : 'query')}`}>{t.pass ? 'Pass' : 'Check'}</span>,
    ])} />
  } else if (card.key === 'salary') {
    summary = <Rows head={['Employer', 'Cycle', 'Credits', 'Total']} body={(d.sources || []).map((s: any) => [
      s.payer, `${s.cadence}, about ${s.meanDays} days apart`, s.count, money(s.total),
    ])} />
  } else if (card.key === 'other') {
    summary = <>
      <Rows head={['Payer', 'Pattern', 'Per month', 'Per year']} body={(d.recurring || []).map((g: any) => [
        g.payer, `${g.cadence} · ${g.count} credits`, money(g.monthly), money(g.annual, 0),
      ])} />
      {d.oneOff?.length > 0 && <>
        <H>One-off credits — listed, never annualised</H>
        <Rows head={['Payer', 'Credits', 'Total']} body={d.oneOff.map((g: any) => [g.payer, g.count, money(g.total)])} />
      </>}
      <H>Set aside, not counted as income</H>
      <Rows head={['What', 'Count', 'Total']} body={[
        ['Between the client’s own accounts', d.internalTransfers?.count ?? 0, ''],
        ['Credits carrying the client’s own name', d.ownTransfers?.count ?? 0, money(d.ownTransfers?.total || 0)],
        ['Refunds, rebates and Medicare benefits', d.rebates?.count ?? 0, money(d.rebates?.total || 0)],
        ['Interest earned', '', money(d.interest || 0)],
      ]} />
    </>
  } else if (card.key === 'govt') {
    summary = <Rows head={['Benefit', 'Pattern', 'Usable for servicing', 'Per month']} body={(d.types || []).map((g: any) => [
      g.name, `${g.cadence} · ${g.count} credits`, g.servicingUse, money(g.monthly),
    ])} />
  } else if (card.key === 'incomeNotDeclared') {
    summary = <Rows head={['Source', 'Usable for servicing', 'Per month', 'Per year']} body={(d.sources || []).map((s: any) => [
      s.name, s.servicingUse, money(s.monthly), money(s.annual, 0),
    ])} />
  } else if (card.key === 'commitments' || card.key === 'undisclosed') {
    summary = <>
      <Rows head={['Provider', 'Type', 'Pattern', 'Declared', 'Per month']} body={(d.providers || []).map((p: any) => [
        p.provider, p.kind || '', `${p.cadence} · ${p.count}`,
        card.key === 'undisclosed' ? 'No'
          : <span key={p.provider} className={`inline-block text-[9.5px] font-bold tracking-wide uppercase rounded-full px-2 py-0.5 border ${flagChip(p.declared ? 'ok' : 'action')}`}>{p.declared ? 'Declared' : 'Not declared'}</span>,
        money(p.monthly),
      ])} />
      {d.oneOff?.length > 0 && <>
        <H>Single payments — not counted as commitments</H>
        <Rows head={['Payer', 'Date', 'Amount']} body={d.oneOff.map((g: any) => [g.payer, dateAu(g.date), money(g.total)])} />
      </>}
    </>
  } else if (card.key === 'bnpl') {
    summary = <>
      <Rows head={['Provider', 'Pattern', 'Declared', 'Returns', 'Per month']} body={(d.providers || []).map((p: any) => [
        p.provider, `${p.cadence} · ${p.count} instalments`, p.declared ? 'Yes' : 'No', p.returns || 0, money(p.monthly),
      ])} />
      <p className="text-[12px] text-body mt-3"><b className="text-ink">On the watchlist:</b> {(d.watchlist || []).join(', ')}.</p>
    </>
  } else if (card.key === 'dishonours') {
    summary = <Rows head={['Date', 'Payer', 'Repaid within a fortnight', 'Amount']} body={(d.events || []).map((e: any) => [
      dateAu(e.date), e.payer,
      <span key={e.date} className={`inline-block text-[9.5px] font-bold tracking-wide uppercase rounded-full px-2 py-0.5 border ${flagChip(e.repaid ? 'ok' : 'action')}`}>{e.repaid ? 'Repaid' : 'Not found'}</span>,
      money(e.amount),
    ])} />
  } else if (card.key === 'gambling') {
    summary = <Rows head={['Month', 'Spend']} body={(d.byMonth || []).map((m: any) => [m.month, money(m.amount)])} />
  } else if (card.key === 'cash') {
    summary = d.unexplainedDeposits?.length
      ? <Rows head={['Date', 'Deposit with nothing behind it', 'Amount']} body={d.unexplainedDeposits.map((t: any) => [dateAu(t.date), t.description, money(t.amount)])} />
      : <p className="text-[12px] text-body">Every cash deposit has a withdrawal of similar size behind it.</p>
  } else if (card.drill === 'balances') {
    const b = d.balances || d
    summary = <>
      <p className="text-[12px] text-info mb-3">{b.reason || d.reason}</p>
      {(b.monthEnds || d.monthEnds || []).length > 0 &&
        <Rows head={['Month end', 'Combined balance']} body={(b.monthEnds || d.monthEnds).map((p: any) => [dateAu(p.date), money(p.balance)])} />}
      {card.key === 'genuineSavings' && d.genuine !== null && d.genuine !== undefined &&
        <Rows head={['Line', 'Amount']} body={[
          ['Held across every account today', money(d.closingTotal || 0)],
          [`Lowest the combined balance reached since ${dateAu(d.seasonFrom)}`, money(d.genuine)],
        ]} />}
    </>
  }

  return (
    <div>
      {copy.intro && <p className="text-[12.5px] leading-[1.62] text-body mb-3">{copy.intro}</p>}
      {summary}
      {rows.length > 0 && <><H>{rows.length} transaction{rows.length === 1 ? '' : 's'} behind this</H><TxnTable rows={rows} /></>}
      {card.drill === 'source' && <p className="text-[12px] text-muted mt-3">From {d.field}.</p>}
      {copy.why && <div className="mt-4 rounded-[10px] border border-info-edge bg-info-bg px-3.5 py-3 text-[12px] leading-[1.62] text-body">{copy.why}</div>}
    </div>
  )
}

function Ledger({ txns, cards, corrections, onCorrect, correcting }: {
  txns: Txn[]; cards: any[]
  corrections: Record<string, { label: string; source: string }>
  onCorrect: (t: Txn, treat: TreatAs, always: boolean) => void
  correcting: string
}) {
  const [tab, setTab] = useState<'all' | 'cat' | 'audit'>('all')
  const [q, setQ] = useState('')
  const [acct, setAcct] = useState('')
  const [cat, setCat] = useState('')

  const accounts = useMemo(() => [...new Set(txns.map(t => `${t.institution} ${t.account_number}`))].sort(), [txns])
  const cats = useMemo(() => [...new Set(txns.map(t => t.category).filter(Boolean))].sort(), [txns])
  const filtered = useMemo(() => txns.filter(t =>
    (!q || `${t.description} ${t.merchant}`.toLowerCase().includes(q.toLowerCase())) &&
    (!acct || `${t.institution} ${t.account_number}` === acct) &&
    (!cat || t.category === cat)
  ).sort((a, b) => a.txn_date < b.txn_date ? 1 : -1), [txns, q, acct, cat])

  // The audit is built from the cards, so it can never disagree with the figures
  // it is auditing: if a transaction is not in a card's txnIds then nothing on
  // the screen used it, whatever we might think it should have been.
  const [auditView, setAuditView] = useState<'attention' | 'everything'>('attention')
  const audit = useMemo(
    () => buildAudit(txns.map(t => ({
      externalId: t.external_id, date: t.txn_date, description: t.description || '',
      merchant: t.merchant || '', accountNumber: t.account_number, accountName: t.account_name || '',
      institution: t.institution || '', category: t.category || '', summaryCategory: t.summary_category || '',
      categoryType: t.category_type || '', amount: Number(t.amount),
    })), (cards || []).map((c: any) => ({ key: c.key, title: c.title, txnIds: c.txnIds || [] }))),
    [txns, cards])
  const auditSum = useMemo(() => auditSummary(audit), [audit])
  const auditRows = useMemo(() => {
    const base = auditView === 'attention'
      ? audit.filter(r => r.flag === 'differ' || r.flag === 'uncounted')
      : audit
    return base.filter(r =>
      (!q || `${r.description} ${r.merchant} ${r.cashdeck} ${r.ours.join(' ')}`.toLowerCase().includes(q.toLowerCase())) &&
      (!acct || `${r.institution} ${r.account}`.includes(acct.split(' ').slice(1).join(' '))) &&
      (!cat || r.cashdeck === cat))
  }, [audit, auditView, q, acct, cat])

  const byCat = useMemo(() => {
    const g: Record<string, { n: number; i: number; o: number }> = {}
    for (const t of txns) {
      const k = t.category || 'Uncategorised'
      g[k] = g[k] || { n: 0, i: 0, o: 0 }
      g[k].n++
      if (Number(t.amount) > 0) g[k].i += Number(t.amount); else g[k].o += Math.abs(Number(t.amount))
    }
    return Object.entries(g).sort((a, b) => (b[1].i + b[1].o) - (a[1].i + a[1].o))
  }, [txns])

  const sel = 'text-[12.5px] border border-line rounded-lg px-2 py-1 bg-card text-ink'
  return (
    <div className="border border-line rounded-xl bg-card overflow-hidden mt-6">
      <div className="flex gap-0.5 border-b border-line px-3 bg-[var(--color-page)] flex-wrap">
        {([['all', 'All transactions'], ['cat', 'By category'], ['audit', 'Audit']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`text-[12.5px] px-3 py-2 border-b-2 ${tab === k ? 'text-ink font-[640] border-[var(--color-info)]' : 'text-body border-transparent'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'all' ? (
        <>
          <div className="flex gap-2 items-center flex-wrap px-3.5 py-2.5 border-b border-line">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search description…"
              className={`${sel} flex-1 min-w-[170px]`} />
            <select value={acct} onChange={e => setAcct(e.target.value)} className={sel}>
              <option value="">All accounts</option>{accounts.map(a => <option key={a}>{a}</option>)}
            </select>
            <select value={cat} onChange={e => setCat(e.target.value)} className={sel}>
              <option value="">All categories</option>{cats.map(c => <option key={c}>{c}</option>)}
            </select>
            <span className="text-[11.5px] text-muted ml-auto whitespace-nowrap">
              Showing {filtered.length} of {txns.length} stored
            </span>
          </div>
          <div className="max-h-[430px] overflow-auto px-3.5 py-2"><TxnTable rows={filtered} /></div>
        </>
      ) : tab === 'cat' ? (
        <div className="max-h-[430px] overflow-auto px-3.5 py-3">
          <Rows head={['Category', 'Count', 'Money in', 'Money out', 'Net']} body={byCat.map(([k, v]) => [
            k, v.n, v.i ? money(v.i) : '—', v.o ? money(-v.o) : '—', money(v.i - v.o),
          ])} />
        </div>
      ) : (
        <>
          <div className="px-4 py-3 border-b border-line text-[12.5px] leading-[1.6] text-body">
            <b className="text-ink">Every line, what CashDeck called it, and what we counted it as.</b>{' '}
            {auditSum.differ === 0 && auditSum.uncounted === 0
              ? 'Nothing disagrees and every credit is accounted for.'
              : <>
                  <b className="text-chase">{auditSum.differ}</b> {auditSum.differ === 1 ? 'line where we disagree' : 'lines where we disagree'} with
                  CashDeck ({money(auditSum.differValue)}), and <b className="text-info">{auditSum.uncounted}</b>{' '}
                  {auditSum.uncounted === 1 ? 'credit' : 'credits'} no income figure uses ({money(auditSum.uncountedValue)}).
                  A disagreement is not automatically our mistake — CashDeck files savings interest as wages often enough to matter.
                </>}
          </div>
          <div className="flex gap-2 items-center flex-wrap px-3.5 py-2.5 border-b border-line">
            <div className="flex gap-0.5 border border-line rounded-lg overflow-hidden">
              {([['attention', `Needs a look (${auditSum.differ + auditSum.uncounted})`], ['everything', `Everything (${auditSum.total})`]] as const).map(([k, label]) => (
                <button key={k} onClick={() => setAuditView(k)}
                  className={`text-[12px] px-2.5 py-1 ${auditView === k ? 'bg-info text-white font-[600]' : 'bg-card text-body'}`}>
                  {label}
                </button>
              ))}
            </div>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search line, category or figure…"
              className={`${sel} flex-1 min-w-[180px]`} />
            <select value={cat} onChange={e => setCat(e.target.value)} className={sel}>
              <option value="">All categories</option>{cats.map(c => <option key={c}>{c}</option>)}
            </select>
            <button onClick={() => downloadAudit(auditRows)}
              className="text-[11.5px] border border-line rounded-md px-2.5 py-1 bg-card text-muted">
              Export {auditRows.length} to Excel
            </button>
          </div>
          <div className="max-h-[470px] overflow-auto px-3.5 py-2">
            <AuditTable rows={auditRows} txns={txns}
              corrections={corrections} onCorrect={onCorrect} correcting={correcting} />
          </div>
        </>
      )}
    </div>
  )
}

export default function StatementAnalysis({ deal }: { deal: any }) {
  const supabase = useMemo(() => createSupabaseBrowser(), [])
  const [upload, setUpload] = useState<Upload | null>(null)
  // Every set on the deal, newest first. `upload` above is the newest of these
  // and is what the re-analyse and rules-changed banners still speak about.
  const [uploads, setUploads] = useState<Upload[]>([])
  const [txns, setTxns] = useState<Txn[]>([])
  // The analysis across all of them, worked out on load.
  const [combined, setCombined] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<any>(null)
  const [liveRules, setLiveRules] = useState<any>(null)
  // Answers to the worklist. File notes for the credit team — never sent to the
  // AI, never written into an LO or a compliance document.
  const [answers, setAnswers] = useState<Answer[]>([])
  const [asking, setAsking] = useState<string | null>(null)   // item awaiting free text
  const [askNote, setAskNote] = useState('')
  const [saving, setSaving] = useState('')
  const [answerErr, setAnswerErr] = useState('')
  const [correcting, setCorrecting] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    // The rules as they are now, so the tab can say when a stored analysis was
    // run under different ones rather than quietly showing stale findings.
    const { data: st } = await supabase.from('settings').select('statement_rules').eq('id', 'singleton').maybeSingle()
    setLiveRules((st as any)?.statement_rules ?? {})

    // EVERY SET. This asked for one - see the note at the top of this file.
    const { data: ups, error: upErr } = await supabase
      .from('deal_statement_uploads').select('*')
      .eq('deal_id', deal.id).order('uploaded_at', { ascending: false })
    if (upErr) { setError(`Could not load the statement analysis: ${upErr.message}`); setLoading(false); return }
    const list = (ups || []) as Upload[]
    const u = list[0]
    setUploads(list)
    setUpload(u || null)
    if (!u) { setTxns([]); setCombined(null); setLoading(false); return }

    // Read the whole ledger. Supabase caps a request, so it is paged rather than
    // silently truncated - a partial ledger would make the drill-downs wrong.
    const all: Txn[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error: txErr } = await supabase
        .from('deal_statement_transactions').select('*')
        .eq('deal_id', deal.id).order('txn_date', { ascending: true }).range(from, from + 999)
      if (txErr) { setError(`Could not load the transactions: ${txErr.message}`); break }
      all.push(...((data || []) as Txn[]))
      if (!data || data.length < 1000) break
    }
    setTxns(all)

    // ONE ANALYSIS, OVER THE LOT. The corrections a person has made on this deal
    // and the payer rules in Settings are read here too, so what is worked out
    // now is what the stored analysis would have been if every set had arrived
    // in one workbook.
    const [{ data: ovs }, { data: payer }] = await Promise.all([
      supabase.from('deal_statement_overrides')
        .select('external_id, signature, treat_as, note, created_by, created_at').eq('deal_id', deal.id),
      supabase.from('settings').select('statement_payer_rules').eq('id', 'singleton').maybeSingle(),
    ])
    try {
      setCombined(analyse(
        combine(list as any, all as any),
        deal.fact_find_data || {},
        (st as any)?.statement_rules ?? {},
        { overrides: (ovs || []) as any, payerRules: ((payer as any)?.statement_payer_rules || []) as any },
      ))
    } catch (e: any) {
      // A stored analysis is still better than a blank tab, so the newest one is
      // left on screen and the failure is said out loud rather than swallowed.
      setCombined(null)
      setError(`The combined analysis could not be worked out: ${e?.message || 'unknown error'}. `
             + `Showing the most recent set on its own.`)
    }

    const { data: ans } = await supabase
      .from('deal_statement_answers').select('*')
      .eq('deal_id', deal.id).order('answered_at', { ascending: false })
    setAnswers((ans || []) as Answer[])
    setLoading(false)
  }, [supabase, deal.id])

  async function saveAnswer(itemKey: string, reasonId: string, reasonLabel: string, note: string) {
    setSaving(itemKey); setAnswerErr('')
    let who: string | null = null
    try {
      const { data: auth } = await supabase.auth.getUser()
      if (auth?.user?.id) {
        const { data: prof } = await supabase.from('user_profiles')
          .select('full_name').eq('id', auth.user.id).maybeSingle()
        who = (prof as any)?.full_name || auth.user.email || null
      }
    } catch { /* not knowing the name is survivable; the answer still counts */ }

    const row = {
      deal_id: deal.id, upload_id: upload?.id ?? null,
      item_key: itemKey, reason_id: reasonId, reason_label: reasonLabel,
      note: note.trim() || null, answered_by: who, answered_at: new Date().toISOString(),
    }
    // RLS refuses a write by returning no rows and no error. An answer that
    // looked saved and was not would put the query back on the list tomorrow
    // with nobody expecting it.
    const { data, error: err } = await supabase.from('deal_statement_answers').insert(row).select('id')
    if (err || !data || data.length === 0) {
      setAnswerErr(err?.message || 'That would not save. Nothing was recorded — try again.')
      setSaving(''); return
    }
    setAnswers(prev => [{ ...row } as Answer, ...prev])
    setAsking(null); setAskNote(''); setSaving('')
  }

  // Overruling the machine on one line. Saved, then the whole file is
  // re-analysed, because a correction that does not move the figures above it is
  // just a note nobody reads.
  async function correctLine(t: Txn, treat: TreatAs, always: boolean) {
    if (!t || !upload) return
    setCorrecting(t.external_id); setError('')
    let who: string | null = null
    try {
      const { data: auth } = await supabase.auth.getUser()
      if (auth?.user?.id) {
        const { data: prof } = await supabase.from('user_profiles').select('full_name').eq('id', auth.user.id).maybeSingle()
        who = (prof as any)?.full_name || auth.user.email || null
      }
    } catch { /* the correction still stands without a name on it */ }

    const signature = signatureOf({
      date: t.txn_date, description: t.description || '', merchant: t.merchant || '', amount: Number(t.amount),
    })
    // One correction per line. Replacing it outright avoids two rows for the
    // same transaction with no way to tell which one won.
    //
    // fire-and-forget: a delete that removes nothing and a delete that was
    // refused look identical - both come back with zero rows and no error - so
    // there is nothing here that could be checked. Most of the time there is no
    // earlier correction to remove. If the policy did block it, the insert on
    // the very next line hits the same table under the same policy and IS
    // checked, so the failure surfaces there rather than being lost.
    await supabase.from('deal_statement_overrides').delete()
      .eq('deal_id', deal.id).eq('external_id', t.external_id)
    const { data: wrote, error: ovErr } = await supabase.from('deal_statement_overrides').insert({
      deal_id: deal.id, upload_id: upload.id, external_id: t.external_id, signature,
      treat_as: treat, created_by: who, created_at: new Date().toISOString(),
    }).select('id')
    if (ovErr || !wrote || wrote.length === 0) {
      setError(ovErr?.message || 'That correction would not save. Nothing was changed.')
      setCorrecting(''); return
    }

    if (always) {
      const { data: st } = await supabase.from('settings').select('statement_payer_rules').eq('id', 'singleton').maybeSingle()
      const existing = (((st as any)?.statement_payer_rules) || []) as PayerRule[]
      const label = (t.merchant || t.description || '').slice(0, 80)
      const next = upsertRule(existing, {
        match: `${t.merchant || ''} ${t.description || ''}`.trim(), label,
        treat_as: treat, added_by: who, added_at: new Date().toISOString(), from_deal: deal.id,
      })
      const { data: sw, error: sErr } = await supabase.from('settings')
        .update({ statement_payer_rules: next }).eq('id', 'singleton').select('id')
      if (sErr || !sw || sw.length === 0) {
        setError('The correction was saved on this file, but the "always" rule was not. Set it again from Settings if you need it.')
      }
    }

    await reanalyse()
    setCorrecting('')
  }

  async function clearAnswer(itemKey: string) {
    setSaving(itemKey); setAnswerErr('')
    const { error: err } = await supabase.from('deal_statement_answers')
      .delete().eq('deal_id', deal.id).eq('item_key', itemKey)
    if (err) { setAnswerErr(err.message); setSaving(''); return }
    setAnswers(prev => prev.filter(a => a.item_key !== itemKey))
    setAsking(itemKey); setAskNote(''); setSaving('')
  }

  useEffect(() => { load() }, [load])

  // AS MANY WORKBOOKS AS THEY LIKE, and dropping one never replaces what is
  // already on the deal. One at a time rather than all at once: each is parsed,
  // analysed and has every transaction written, and firing five of those at one
  // server is how you get four of them half done.
  async function upFiles(files: File[]) {
    if (!files.length) return
    setBusy(true); setError('')
    const failed: string[] = []
    try {
      for (const file of files) {
        try {
          const fd = new FormData()
          fd.append('file', file)
          fd.append('dealId', deal.id)
          const res = await fetch('/api/statement-analysis', { method: 'POST', body: fd })
          const body = await res.json().catch(() => ({}))
          if (!res.ok) failed.push(`${file.name}: ${body.error || `upload failed (${res.status})`}`)
        } catch (e: any) {
          failed.push(`${file.name}: ${e?.message || 'unknown error'}`)
        }
      }
      // Whatever landed, lands. A file that failed is named; the ones that
      // worked are not thrown away because one of them did not.
      await load()
      if (failed.length) {
        setError(failed.length === files.length
          ? failed.join(' · ')
          : `${files.length - failed.length} of ${files.length} loaded. ${failed.join(' · ')}`)
      }
    } finally { setBusy(false) }
  }

  async function reanalyse() {
    if (!upload) return
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/statement-analysis', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId: upload.id, dealId: deal.id }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { setError(body.error || `Could not re-analyse (${res.status}).`); return }
      await load()
    } catch (e: any) {
      setError(`Could not re-analyse: ${e?.message || 'unknown error'}`)
    } finally { setBusy(false) }
  }

  // WHAT GOES, AND WHAT IT COSTS, BEFORE IT GOES.
  //
  // This used to ask "are you sure" and name neither the transactions nor the
  // hole it would leave in the period being assessed. Both are knowable, so both
  // are said. See removalCost in lib/statement-combine.ts.
  async function remove(uploadId?: string) {
    const id = uploadId || upload?.id
    if (!id) return
    const cost = removalCost(uploads as any, txns as any, id)
    const lines = [
      `Remove ${cost.person}'s statements?`,
      '',
      `${cost.transactions.toLocaleString('en-AU')} transaction${cost.transactions === 1 ? '' : 's'} stored `
        + `with this workbook will be deleted. This cannot be undone.`,
    ]
    if (cost.leavesGap) {
      lines.push('', 'This set is the only one covering part of the period. Removing it leaves a gap '
        + 'in what is being assessed.')
    }
    if (cost.keptSets > 0) {
      lines.push('', `The analysis will be run again across the ${cost.keptSets} set`
        + `${cost.keptSets === 1 ? '' : 's'} that are left.`)
    }
    if (!confirm(lines.join('\n'))) return
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/statement-analysis?uploadId=${id}&dealId=${deal.id}`, { method: 'DELETE' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { setError(body.error || `Could not remove it (${res.status}).`); return }
      await load()
    } finally { setBusy(false) }
  }

  // The whole deal, or - if the combine failed - the newest set on its own, which
  // the banner above will have said.
  const a = combined ?? upload?.analysis
  // Which person each account belongs to, so a finding can name them.
  const whoseAccount = useMemo(() => peopleByAccount(uploads as any, txns as any), [uploads, txns])
  const correctionMap: Record<string, { label: string; source: string }> = useMemo(() => {
    const m: Record<string, { label: string; source: string }> = {}
    for (const c of (a?.corrections || [])) m[c.externalId] = { label: c.label, source: c.source }
    return m
  }, [a])
  // What is still unanswered. The count on the banner has to fall as answers go
  // in, or the list stops meaning anything and people stop reading it.
  const stillOpen = openCount((a?.worklist || []).map((w: any) => ({ key: w.key || w.card })), answers)
  const cardBy = (k: string) => (a?.cards || []).find((c: any) => c.key === k)
  // What has moved in Settings since this analysis ran. Empty means the findings
  // on screen are what the current rules would produce.
  const stale = upload && liveRules !== null ? rulesChanged(upload.rules, liveRules) : []

  // The bar at the top of the page says this screen is fetching. The shape

  // it will settle into is still to be drawn - see components/Skeleton.tsx.

  useBusyWhile(loading)

  if (loading) return <Loading what="Loading statements…" />

  return (
    <div>
      {error && (
        <div className="mb-3 rounded-xl border border-chase-edge bg-chase-bg px-4 py-3 text-[13px] text-chase">{error}</div>
      )}

      {/* WHAT THE STATEMENTS SAY. Moved here from the middle of the document
          list on 1 Dec 2026 - they are about statements, and this is where
          somebody looking at statements is standing. The one that earns its
          place is the second: a bank nobody declared, found in the client's own
          statements, before the file reaches a lender. */}
      <WhatTheStatementsSay deal={deal} />

      {!upload ? (
        <>
          <DropZone onFiles={upFiles} busy={busy} accept=".xlsm,.xlsx"
            title="Drop the CashDeck workbooks here"
            hint="The income verification exports (.xlsm or .xlsx). As many as you like — one applicant's bank, then the other's." />
          <p className="text-[12px] text-muted mt-3 max-w-[86ch]">
            The analysis reads the statements against this deal&rsquo;s fact find and flags the differences.
            It never changes the fact find.
          </p>
        </>
      ) : (
        <>
          {/* ONE ROW PER SET, so a missing second bank is obvious here rather
              than something a lender tells you about. */}
          <div className="text-[10px] font-bold tracking-[.08em] uppercase text-faint mb-2">
            {uploads.length === 1 ? 'Statements loaded'
              : `Statements loaded — ${uploads.length} sets, `
                + `${new Set(uploads.map(u => personOf(u as any))).size} `
                + `${new Set(uploads.map(u => personOf(u as any))).size === 1 ? 'person' : 'people'}`}
          </div>
          {uploads.map(u => {
            const meta = (u as any).parsed_meta || {}
            const n = txns.filter(t => (t as any).upload_id === u.id).length
            return (
              <div key={u.id} className="flex items-center gap-3 border border-line rounded-xl px-3.5 py-2.5 bg-card mb-2 flex-wrap">
                <span className="w-[25px] h-[31px] rounded bg-[var(--color-done)] text-white text-[7.5px] font-bold flex items-center justify-center flex-none">XLSM</span>
                <span className="min-w-0">
                  {uploads.length > 1 && (
                    <span className="inline-block text-[10px] font-bold tracking-[.04em] rounded-full px-2 py-[1px] border border-info-edge text-info bg-info-bg mr-1.5">
                      {personOf(u as any)}
                    </span>
                  )}
                  <span className="text-[13px] text-ink font-[560]">{u.file_name}</span><br />
                  <span className="text-[11.5px] text-muted">
                    {(meta.institutions || []).join(', ')}
                    {meta.periodFrom ? ` · ${dateAu(meta.periodFrom)} → ${dateAu(meta.periodTo)}` : ''}
                    {meta.days ? ` · ${meta.days} days` : ''}
                    {(meta.accounts || []).length ? ` · ${(meta.accounts || []).length} account${(meta.accounts || []).length === 1 ? '' : 's'}` : ''}
                    {n ? ` · ${n.toLocaleString('en-AU')} transactions` : ''}
                  </span><br />
                  <span className="text-[11px] text-faint">
                    uploaded {new Date(u.uploaded_at).toLocaleString('en-AU', { timeZone: OFFICE, day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    {u.uploaded_by_email ? ` by ${u.uploaded_by_email}` : ''}
                  </span>
                </span>
                <span className="ml-auto flex gap-2 flex-none">
                  <button onClick={() => remove(u.id)} disabled={busy}
                    className="text-[11.5px] text-muted border border-line rounded-lg px-2.5 py-1 bg-card hover:text-ink disabled:opacity-40">
                    Remove
                  </button>
                </span>
              </div>
            )
          })}

          {/* Another set, any time. Nothing here is replaced by it. */}
          <div className="mb-3">
            <DropZone onFiles={upFiles} busy={busy} accept=".xlsm,.xlsx" compact
              title="Drop another workbook here, or click to choose"
              hint="As many as you like. Nothing already loaded is replaced." />
          </div>

          <div className="flex items-center gap-3 mb-3 flex-wrap">
            <button onClick={reanalyse} disabled={busy}
              className="text-[11.5px] font-semibold text-info border border-[var(--color-info-edge)] rounded-lg px-2.5 py-1 bg-info-bg hover:bg-[var(--color-info-bg)] disabled:opacity-40">
              {busy ? 'Working…' : 'Re-analyse'}
            </button>
            <span className="text-[11.5px] text-muted">
              {uploads.length > 1
                ? `One analysis across all ${uploads.length} sets.`
                : 'The analysis reads the statements against this deal\u2019s fact find.'}
              {upload.reanalysed_at ? ` Last re-run ${new Date(upload.reanalysed_at).toLocaleString('en-AU', { timeZone: OFFICE, day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : ''}
            </span>
          </div>

          {stale.length > 0 && (
            <div className="rounded-xl border border-info-edge bg-info-bg px-3.5 py-2.5 text-[12.5px] text-body mb-3 flex items-center gap-2.5 flex-wrap leading-[1.55]">
              <span>
                <b className="text-ink">The rules have changed since this was analysed.</b>{' '}
                {stale.join(', ')}{stale.length === 1 ? ' has' : ' have'} moved in Settings. These findings
                still show what you saw
                {upload.reanalysed_at
                  ? ` on ${new Date(upload.reanalysed_at).toLocaleDateString('en-AU', { timeZone: OFFICE, day: '2-digit', month: 'short', year: 'numeric' })}`
                  : ` on ${new Date(upload.uploaded_at).toLocaleDateString('en-AU', { timeZone: OFFICE, day: '2-digit', month: 'short', year: 'numeric' })}`}.
              </span>
              <button onClick={reanalyse} disabled={busy}
                className="ml-auto text-[11.5px] font-semibold text-white bg-info border border-[var(--color-info)] rounded-lg px-3 py-1.5 disabled:opacity-40">
                {busy ? 'Working…' : 'Re-analyse now'}
              </button>
            </div>
          )}

          {/* period and accounts */}
          <div className="border border-line rounded-xl bg-card overflow-hidden mb-3">
            <div className="px-3.5 py-2 border-b border-line bg-[var(--color-page)] text-[10px] font-bold tracking-[0.08em] uppercase text-muted flex gap-2.5 flex-wrap items-center">
              Period and accounts analysed
              <span className={a?.coverage?.complete ? 'text-done tracking-normal' : 'text-info tracking-normal'}>
                · {a?.coverage?.complete ? 'Coverage complete' : 'Coverage partial'}
              </span>
            </div>
            <div className="flex gap-6 px-3.5 py-3 border-b border-line flex-wrap">
              {[
                ['Period analysed', `${dateAu(upload.period_from)} → ${dateAu(upload.period_to)} · ${upload.days} days`],
                ['Financial years covered', (a?.period?.fys || []).map((f: string) => `FY ${f}`).join(' and ')],
                ['Institutions', `${(upload.institutions || []).length} · ${(upload.institutions || []).join(', ')}`],
                ['Accounts', String((a?.coverage?.accounts || []).length)],
                ['Transactions', String(upload.txn_count)],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <div className="text-[9.5px] font-bold tracking-[0.07em] uppercase text-muted mb-0.5">{k}</div>
                  <div className="text-[12.5px] text-ink font-[560]">{v}</div>
                </div>
              ))}
            </div>
            {(a?.coverage?.accounts || []).map((acc: any) => (
              <div key={acc.accountNumber} className="flex items-center gap-2.5 px-3.5 py-2 border-b border-line last:border-b-0 text-[12.5px] flex-wrap">
                <span className="text-ink font-[560]">{acc.institution}</span>
                <span className="text-[11.5px] text-muted">· {acc.name} {acc.accountNumber}</span>
                <span className={`ml-auto text-[11.5px] whitespace-nowrap ${acc.pct >= 90 ? 'text-body' : 'text-info'}`}>
                  {dateAu(acc.from)} → {dateAu(acc.to)} · {acc.txnCount} transactions · {acc.pct}% of the period
                </span>
              </div>
            ))}
          </div>

          {/* score */}
          {a?.score && (
            <div className="border border-line rounded-xl bg-card px-4 py-4 mb-3 flex gap-5 items-center flex-wrap">
              <div className="flex-none min-w-[150px]">
                <p className="text-[10px] font-bold tracking-[0.08em] uppercase text-muted mb-1">File verification score</p>
                <p className="text-[38px] leading-none font-[650] tracking-[-0.03em]"
                  style={{ color: a.score.total >= 85 ? POS : a.score.total >= 60 ? WARN : NEG }}>
                  {a.score.total}<span className="text-[15px] text-muted font-medium tracking-normal">/100</span>
                </p>
                <p className="text-[11.5px] text-muted mt-1.5">
                  {a.score.openItems === 0 ? 'Nothing outstanding' : `${a.score.openItems} item${a.score.openItems === 1 ? '' : 's'} need an answer`}<br />before this goes to a lender
                </p>
              </div>
              <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-4 min-w-0">
                {a.score.components.map((c: any) => (
                  <div key={c.key}>
                    <div className="flex justify-between gap-2 text-[10px] font-bold tracking-[0.06em] uppercase text-muted mb-1.5">
                      <span>{c.label}</span><span className="text-ink tracking-normal">{c.score}</span>
                    </div>
                    <Bar pct={c.score} ink={c.score >= 85 ? POS : c.score >= 60 ? WARN : NEG} />
                    <p className="text-[11px] text-muted mt-1.5 leading-[1.4]">{c.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* worklist */}
          {a?.worklist?.length > 0 && (
            <div className="rounded-xl border border-[var(--color-info-edge)] bg-info-bg overflow-hidden mb-5">
              <div className="px-4 py-3 border-b border-[var(--color-info-edge)] text-[13.5px] leading-[1.55] text-ink">
                {stillOpen === 0
                  ? `Every question on this file has been answered. ${a.worklist.length} ${a.worklist.length === 1 ? 'item is' : 'items are'} on the record below.`
                  : `${stillOpen} thing${stillOpen === 1 ? '' : 's'} to look at before this goes to a lender.`}
              </div>
              {answerErr && (
                <div className="px-4 py-2 text-[12px] text-chase bg-chase-bg border-b border-chase-edge">{answerErr}</div>
              )}
              {a.worklist.map((w: any, i: number) => {
                const key = w.key || w.card
                const answered = answerFor(answers, key)
                // An answer given before the current analysis was run may have been
                // about different numbers. Said out loud rather than assumed fine.
                const stale = answered && upload?.reanalysed_at
                  && answered.answered_at < String(upload.reanalysed_at)
                return (
                  <div key={key || i} className="border-b border-[var(--color-info-bg)] last:border-b-0">
                    <div className="flex items-start gap-2.5 px-4 py-2.5 text-[12.5px] text-body leading-[1.5]">
                      <span className={`text-[9.5px] font-bold tracking-wide uppercase rounded-full px-2 py-0.5 border flex-none mt-0.5 ${
                        answered ? 'text-done bg-done-bg border-done-edge' : flagChip(w.flag)}`}>
                        {answered ? 'Answered' : w.label}
                      </span>
                      <div className="flex-1">
                        <span>{w.text}</span>

                        {answered ? (
                          <div className="mt-1.5 text-[12px] text-done">
                            ✓ {describeAnswer(answered)}
                            <span className="text-[11px] text-muted">
                              {' '}· {answered.answered_by || 'recorded'} · {new Date(answered.answered_at).toLocaleDateString('en-AU', { timeZone: OFFICE, day: 'numeric', month: 'short', year: 'numeric' })}
                              {' '}· <button onClick={() => clearAnswer(key)} disabled={saving === key}
                                        className="underline text-info disabled:opacity-50">Change</button>
                            </span>
                            {stale && (
                              <span className="block text-[11px] text-info mt-0.5">
                                Answered before the statements were last re-analysed — worth confirming it still holds.
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="mt-2 flex gap-1.5 flex-wrap items-center">
                            <span className="text-[11px] text-muted mr-0.5">Reason:</span>
                            {reasonsFor(key).map(r => (
                              <button key={r.id} disabled={saving === key}
                                onClick={() => r.id === 'other'
                                  ? (setAsking(asking === key ? null : key), setAskNote(''))
                                  : saveAnswer(key, r.id, r.label, '')}
                                className={`text-[11.5px] rounded-lg px-2.5 py-[3px] border bg-card text-ink hover:bg-[var(--color-page)] disabled:opacity-50 ${
                                  asking === key && r.id === 'other' ? 'border-[var(--color-info)] text-info font-[600]' : 'border-line'}`}>
                                {r.label}
                              </button>
                            ))}
                          </div>
                        )}

                        {asking === key && !answered && (
                          <div className="mt-2 flex gap-1.5 items-start">
                            <textarea value={askNote} onChange={e => setAskNote(e.target.value)} autoFocus
                              placeholder="What did the client say?"
                              className="flex-1 text-[12.5px] leading-[1.5] rounded-lg border border-info-edge bg-info-bg px-2.5 py-2 text-body min-h-[54px]" />
                            <button disabled={!askNote.trim() || saving === key}
                              onClick={() => saveAnswer(key, 'other', 'Other', askNote)}
                              className="text-[11.5px] rounded-lg px-3 py-[5px] bg-info text-white font-[600] disabled:opacity-40">
                              {saving === key ? 'Saving…' : 'Save'}
                            </button>
                          </div>
                        )}
                      </div>
                      <button onClick={() => setOpen(cardBy(w.card))}
                        className="ml-auto text-[11.5px] font-semibold text-info whitespace-nowrap mt-0.5">Open ›</button>
                    </div>
                  </div>
                )
              })}
              <div className="px-4 py-2 text-[11px] text-muted border-t border-[var(--color-info-bg)]">
                Answers appear under Internal notes on the Fact Find, so a broker opening the deal sees them without coming here. They are not given to the AI and do not appear in the lending options or compliance write-up.
              </div>
            </div>
          )}

          {/* cards */}
          {SECTIONS.map(sec => (
            <div key={sec.title}>
              <h3 className="text-[11px] font-bold tracking-[0.1em] uppercase text-faint mt-6 mb-2.5 flex items-center gap-2.5">
                <span className="w-[5px] h-[5px] rounded-full bg-info flex-none" />{sec.title}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {sec.keys.map(k => {
                  const c = cardBy(k)
                  if (!c) return null
                  return (
                    <button key={k} onClick={() => setOpen(c)}
                      className="relative text-left bg-card border border-line rounded-xl px-4 pt-3.5 pb-4 hover:border-[var(--color-line)] hover:shadow-[0_2px_9px_rgba(60,48,30,0.07)] transition">
                      <span className="absolute top-3 right-3.5 text-[9px] font-bold tracking-[0.06em] uppercase text-[var(--color-faint)]">{DRILL_LABEL[c.drill]}</span>
                      <p className="text-[10px] font-bold tracking-[0.08em] uppercase text-faint mb-2 pr-9 leading-[1.35]">{c.title}</p>
                      {c.flagLabel && (
                        <span className={`inline-block text-[9.5px] font-bold tracking-wide uppercase rounded-full px-2 py-0.5 border mb-1.5 ${flagChip(c.flag)}`}>{c.flagLabel}</span>
                      )}
                      <Num card={c} />
                      <p className="text-[11.5px] text-faint leading-[1.45]">{c.sub}</p>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          <Ledger txns={txns} cards={a?.cards || []}
            corrections={correctionMap} onCorrect={correctLine} correcting={correcting} />

          {a?.warnings?.length > 0 && (
            <div className="mt-3 rounded-xl border border-info-edge bg-info-bg px-4 py-3 text-[12.5px] text-body leading-[1.65]">
              <b className="text-ink">Worth knowing about this file.</b> {a.warnings.join(' ')}
            </div>
          )}
          <div className="mt-3 rounded-xl border border-[var(--color-info-edge)] bg-info-bg px-4 py-3 text-[12.5px] text-body leading-[1.65]">
            <b className="text-ink">The score reads the file, not the client.</b> It measures how much of what was
            declared the statements confirm and how many questions are still open. Nothing in it is an opinion about
            creditworthiness, it is never shown to the client, and it never goes to a lender. Every transaction is stored
            against this deal behind the same access as the rest of the file, and is deleted with it.
          </div>
        </>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-[rgba(34,31,27,0.45)] overflow-auto p-4 sm:p-8" onClick={e => { if (e.target === e.currentTarget) setOpen(null) }}>
          <div className="max-w-[840px] mx-auto bg-card border border-line rounded-2xl overflow-hidden shadow-[0_18px_50px_rgba(34,31,27,0.24)]">
            <div className="px-5 py-3 border-b border-line bg-[var(--color-page)] flex items-start justify-between gap-4">
              <div>
                <h3 className="text-[15px] font-[640] tracking-[-0.01em] m-0">{open.title}</h3>
                <p className="text-[12px] text-muted m-0">{open.sub}</p>
              </div>
              <button onClick={() => setOpen(null)} aria-label="Close"
                className="border border-line bg-card w-7 h-7 rounded-lg text-muted hover:bg-[var(--color-page)] hover:text-ink flex-none">×</button>
            </div>
            <div className="px-5 py-4 max-h-[66vh] overflow-auto"><Detail card={open} txns={txns} /></div>
            <div className="px-5 py-2.5 border-t border-line bg-[var(--color-page)] flex items-center gap-2">
              <span className="text-[11.5px] text-muted mr-auto">
                {open.txnIds?.length ? `${open.txnIds.length} transaction${open.txnIds.length === 1 ? '' : 's'}` : 'No transactions behind this figure'}
              </span>
              <button onClick={() => setOpen(null)} className="text-[11.5px] border border-[var(--color-info)] bg-info text-white rounded-lg px-3 py-1.5">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
