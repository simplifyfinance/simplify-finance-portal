'use client'
import { useEffect, useState } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { banksSeen, accountsPerBank, coveredRows, salaryAccounts, expensesAccount,
         undeclaredBanks, type BanksSeen, type NamedAccount } from '@/lib/statement-cover'
import { documentsFor } from '@/lib/document-rules'


// WHAT THE STATEMENTS SAY, ON THE TAB WHERE THE STATEMENTS ARE.
//
// Three notices. What arrived and what it covers; statements from a bank the
// fact find has never heard of; and statements under a code the lender library
// does not know.
//
// THEY USED TO SIT IN THE MIDDLE OF THE DOCUMENT LIST. 1 Dec 2026, Fabio:
// "look how much in one single area... statement warnings sit inside the
// Statements tab." Three boxes about bank statements, in the middle of a list
// of payslips and licences, on a screen already carrying four counts, a purple
// block and a red banner.
//
// The second and third are the ones that matter: a bank nobody declared, found
// in the client's own statements, before the file reaches a lender.

type Cover = {
  seen: BanksSeen
  perBank: Record<string, number>
  salary: NamedAccount[]
  expenses: NamedAccount | null
  undeclared: string[]
  coveredCount: number
}

// The same two-line date the documents box printed. Kept here rather than
// imported, because it was a private helper there and this is now its only use.
function shortDate(d: string): string {
  return new Date(d + 'T00:00:00Z').toLocaleDateString('en-AU',
    { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export default function WhatTheStatementsSay({ deal }: { deal: any }) {
  const [cover, setCover] = useState<Cover | null>(null)

  useEffect(() => {
    if (!deal?.id) return
    let alive = true
    const supabase = createSupabaseBrowser()
    ;(async () => {
      const [{ data: uploads }, { data: txns }, { data: lenders }] = await Promise.all([
        supabase.from('deal_statement_uploads')
          .select('institutions, period_from, period_to, days').eq('deal_id', deal.id),
        supabase.from('deal_statement_transactions')
          .select('institution, account_name, account_number, amount, description')
          .eq('deal_id', deal.id),
        supabase.from('lenders').select('name, statement_codes'),
      ])
      if (!alive) return
      const ls = lenders || []
      const seen = banksSeen(uploads || [], ls)
      const items = documentsFor(deal).items
      setCover({
        seen,
        perBank: accountsPerBank(txns || [], ls),
        salary: salaryAccounts(txns || [], ls),
        expenses: expensesAccount(txns || [], ls),
        undeclared: undeclaredBanks(seen, deal, ls),
        coveredCount: coveredRows(items as any, seen).length,
      })
    })()
    return () => { alive = false }
  }, [deal?.id])

  if (!cover) return null
  const covered = { size: cover.coveredCount }

  return (
    <div className="mb-3">
          {cover && cover.seen.known.length > 0 && (
            <div className="m-4 mb-0 border border-info-edge bg-info-bg rounded-[10px] px-4 py-3 text-[12.5px] text-info">
              <b className="text-ink">
                Statements received — {cover.seen.known.join(' and ')}
                {cover.seen.from && cover.seen.to ? `, ${cover.seen.days} days to ${shortDate(cover.seen.to)}` : ''}.
              </b>
              {Object.keys(cover.perBank).length > 0 && (
                <span> {Object.entries(cover.perBank)
                  .map(([b, n]) => `${b} · ${n} ${n === 1 ? 'account' : 'accounts'}`).join('  ·  ')}</span>
              )}
              {(cover.salary.length > 0 || cover.expenses) && (
                <p className="m-0 mt-2">
                  {cover.salary.map((a, i) => (
                    <span key={a.bank + a.account}>
                      {i > 0 ? ', ' : ''}salary credited to <b className="text-ink">{a.bank}{a.account ? ` ${a.account}` : ''}</b>
                    </span>
                  ))}
                  {cover.expenses && (
                    <span>{cover.salary.length > 0 ? '; ' : ''}most spending runs through
                      {' '}<b className="text-ink">{cover.expenses.bank}{cover.expenses.account ? ` ${cover.expenses.account}` : ''}</b>
                      {' '}<span className="text-faint">(a best guess — there is no “expenses” label on a statement)</span>
                    </span>
                  )}
                </p>
              )}
              {covered.size > 0 && (
                <p className="m-0 mt-2">{covered.size} {covered.size === 1 ? 'row has' : 'rows have'} crossed
                  {covered.size === 1 ? ' itself' : ' themselves'} off below. Tick any of them back on if you still want it.</p>
              )}
            </div>
          )}

          {cover && cover.undeclared.length > 0 && (
            <div className="m-4 mb-0 border border-[var(--color-chase-edge)] bg-[var(--color-chase-bg)] rounded-[10px] px-4 py-3 text-[12.5px] text-chase">
              <b className="text-ink">
                Statements arrived from {cover.undeclared.join(' and ')}, and there
                {cover.undeclared.length === 1 ? ' is no such account' : ' are no such accounts'} on the fact find.
              </b>
              <p className="m-0 mt-1">Either it is on there under a different name, or it was not declared. Worth one question
                before this goes to a lender.</p>
            </div>
          )}

          {cover && cover.seen.unrecognised.length > 0 && (
            <div className="m-4 mb-0 border border-chase-edge bg-chase-bg rounded-[10px] px-4 py-3 text-[12.5px] text-chase">
              <b className="text-ink">
                Statements arrived from {cover.seen.unrecognised.map(c => `"${c}"`).join(' and ')}, which
                {cover.seen.unrecognised.length === 1 ? ' is not a code' : ' are not codes'} the lender library knows.
              </b>
              <p className="m-0 mt-1">Nothing has been crossed off for
                {cover.seen.unrecognised.length === 1 ? ' it' : ' them'}. Add the code against the right bank in the
                lender library and it will be recognised from then on.</p>
            </div>
          )}

    </div>
  )
}
