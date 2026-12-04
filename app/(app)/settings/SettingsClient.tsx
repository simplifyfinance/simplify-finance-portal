'use client'
import { everyRow } from '@/lib/the-whole-book'
import { CHARITY_FALLBACK, tally, money } from '@/lib/review-for-good'
import SettlementSettingsPane from '@/components/SettlementSettingsPane'
import { SETTINGS_PANES } from '@/lib/settings-panes'
import SomethingWrongList from '@/components/SomethingWrongList'
import { todaySoFar } from '@/lib/compliance-allocation'
import ReviewEmailCopy from '@/components/ReviewEmailCopy'
import { useState, useEffect } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import PipelineTargets from '@/components/PipelineTargets'
import BrokerProfiles from '@/components/BrokerProfiles'
import StatementRulesPane from '@/components/StatementRules'
import { removeRule, TREATMENT_LABEL, type TreatAs } from '@/lib/statement-overrides'
import CommissionLibrary from '@/components/CommissionLibrary'
import CommissionSplits from '@/components/CommissionSplits'
import AiExpenses from '@/components/AiExpenses'
import { checkedWrite, checkedWriteAllowingNone } from '@/lib/checked-write'
import DealBoardSettings from '@/components/DealBoardSettings'
import { DEFAULT_DOCS_DELAY_MINUTES, MIN_DOCS_DELAY_MINUTES, MAX_DOCS_DELAY_MINUTES } from '@/lib/docs-received'
import { useBusyWhile } from '@/components/useBusy'
import Loading from '@/components/Loading'
import { OFFICE } from '@/lib/same-date-everywhere'

const supabase = createSupabaseBrowser()

const defaultBrands = [{ id: 'simplify', name: 'Simplify Finance', isDefault: true, headerColor: '#343333', accentColor: '#2DBEFF', acl: '387025', footerAddress: 'St Leonards, Sydney', logoUrl: '' }]
type BrokerRow = {
  id: string
  name: string
  title: string
  crn: string
  email: string
  calendly: string
  brandIds: string[]
  brokerKey?: string
}

const defaultBrokers: BrokerRow[] = [
  { id: 'fabio', name: 'Fabio de Castro', title: 'Director / Mortgage Broker', crn: '483807', email: 'fabio@simplifyfinance.com.au', calendly: 'https://calendly.com/fabiobroker', brandIds: ['simplify'], brokerKey: 'fabio' },
  { id: 'mark', name: 'Mark Gallo', title: 'Mortgage Broker', crn: '496195', email: 'mark@simplifyfinance.com.au', calendly: 'https://calendly.com/markgallo/phonecall', brandIds: ['simplify'], brokerKey: 'mark' }
]

type CreditOfficer = {
  id: string
  name: string
  active: boolean
  userId: string | null
  brokers: string[] // broker slugs (first names) this officer covers
  // Printed at the top of the broker notes that go to the lender, so the bank's
  // assessor has one name and one number instead of a block of them.
  phone: string | null
  onLeaveFrom: string | null
  onLeaveUntil: string | null
}

type UserProfile = {
  id: string
  email: string
  full_name: string
  role: string
  /** YYYY-MM-DD, both inclusive. Null on everybody until somebody sets them. */
  on_leave_from?: string | null
  on_leave_until?: string | null
}

/**
 * AWAY, FROM AND UNTIL.
 *
 * Shown only once somebody is chosen in the dropdown above it - two date boxes
 * floating under "— same as whoever moves the card —" belong to nobody.
 *
 * BOTH DATES OR IT COUNTS FOR NOTHING, and the line says so rather than leaving
 * somebody to find out. See isAway in lib/compliance-allocation.ts: half a
 * range is read as "not away", so a start date typed on its own cannot quietly
 * divert work for ever.
 */
function LeaveDates({ who, onChange, label }: {
  who: UserProfile | null
  onChange: (id: string, field: 'on_leave_from' | 'on_leave_until', value: string) => void
  label: string
}) {
  if (!who) return null
  const from = who.on_leave_from || ''
  const until = who.on_leave_until || ''
  const half = Boolean(from) !== Boolean(until)
  return (
    <div className="mt-1.5">
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] font-semibold text-faint shrink-0">Away</span>
        <input type="date" value={from} aria-label={`${label} away from`}
          onChange={e => onChange(who.id, 'on_leave_from', e.target.value)}
          className="flex-1 min-w-0 text-[12px] border border-line rounded-md px-2 py-1 text-body bg-card focus:outline-none focus:border-brand" />
        <span className="text-faint text-[12px]">→</span>
        <input type="date" value={until} aria-label={`${label} away until`}
          onChange={e => onChange(who.id, 'on_leave_until', e.target.value)}
          className="flex-1 min-w-0 text-[12px] border border-line rounded-md px-2 py-1 text-body bg-card focus:outline-none focus:border-brand" />
      </div>
      {half && (
        <p className="text-[11px] text-chase mt-1">
          Both dates are needed. Until the second one is set, {who.full_name} counts as here.
        </p>
      )}
    </div>
  )
}

/**
 * WHO IS ON A LIST, WITHOUT SEVENTEEN TICK BOXES.
 *
 * 4 Dec 2026. Seventeen names in three rows of check boxes, twice on one pane.
 * Fabio: "I don't like that. Like, just do a drop-down box. Why are you doing
 * all the names like that?"
 *
 * He is right - a wall of names is a wall whether or not each one is a control,
 * and almost all of them are always unticked. So it is a drop-down that adds
 * one, and a chip each for the people actually on the list.
 *
 * STILL A LIST, NOT ONE PERSON. Both of these copy an email to however many
 * people need it, and a plain drop-down would quietly throw that away.
 */
function WhoGetsIt({ all, picked, onChange, empty }: {
  all: Array<{ id: any; full_name?: any }>
  picked: string[]
  onChange: (next: string[]) => void
  empty: string
}) {
  const byId = new Map(all.map(p => [String(p.id), String(p.full_name || '')]))
  const left = all.filter(p => !picked.includes(String(p.id)))
  return (
    <div className="rounded-lg border border-line px-3 py-2.5">
      {picked.length === 0 ? (
        <p className="mb-2 text-[12.5px] italic text-faint">{empty}</p>
      ) : (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {picked.map(id => (
            <span key={id}
              className="inline-flex items-center gap-1.5 rounded-full border border-line
                         bg-page px-2.5 py-[3px] text-[12.5px] font-semibold text-ink">
              {byId.get(id) || 'Somebody who has left'}
              <button type="button" aria-label={`Take ${byId.get(id) || 'them'} off`}
                onClick={() => onChange(picked.filter(x => x !== id))}
                className="text-[13px] leading-none text-faint hover:text-chase">&times;</button>
            </span>
          ))}
        </div>
      )}
      <select value="" aria-label="Add somebody"
        onChange={e => { if (e.target.value) onChange([...picked, e.target.value]) }}
        disabled={left.length === 0}
        className="w-full rounded-lg border border-line px-3 py-2 text-[13px] text-ink
                   focus:border-brand focus:outline-none disabled:opacity-40">
        <option value="">{left.length ? '+ add somebody' : 'everybody is on this list'}</option>
        {left.map(p => <option key={p.id} value={String(p.id)}>{p.full_name}</option>)}
      </select>
    </div>
  )
}

export default function SettingsPage() {
  const [brands, setBrands] = useState(defaultBrands)
  const [brokers, setBrokers] = useState<BrokerRow[]>(defaultBrokers)
  const [wealthDeskLink, setWealthDeskLink] = useState('')
  const [newDealNotificationUserId, setNewDealNotificationUserId] = useState('')
  // WHO HEARS ABOUT A CREDIT DAY. 3 Dec 2026 - the 10:30 "has not set her day"
  // email and the 4pm summary. A setting rather than two names in a cron,
  // because people change jobs and a name in code is a name nobody finds.
  const [creditDayWatchers, setCreditDayWatchers] = useState<string[]>([])
  // WHO IS REMINDED ON A FRIDAY to write to our referral partners. 4 Dec 2026,
  // Fabio: "add somewhere in settign where we can change the person that gets
  // that email just in case." Nobody ticked means the email does not go.
  const [partnerNoteWatchers, setPartnerNoteWatchers] = useState<string[]>([])
  // SEND IT NOW. 4 Dec 2026 - he set the list at ten past ten on a Friday,
  // ten minutes after the clock had been. Waiting a week to find out whether a
  // weekly email works is no way to build anything.
  const [fridayBusy, setFridayBusy] = useState(false)
  const [fridaySaid, setFridaySaid] = useState('')

  async function sendFridayNow() {
    setFridayBusy(true); setFridaySaid('')
    try {
      const res = await fetch('/api/friday-reminder')
      const data = await res.json()
      // IT SAYS WHAT HAPPENED, including the two quiet answers. A button that
      // reports "done" when nothing was sent is how somebody waits a week for
      // an email that was never coming.
      setFridaySaid(!data?.ok ? 'It did not send. Tell Fabio.'
        : data.sent ? `Sent to ${partnerNoteWatchers.length === 1 ? 'them' : 'them all'}.`
        : data.why === 'nothing happened for anybody this week'
          ? 'Nothing to send — no partner has anything to hear about this week.'
          : 'Not sent — save the settings first.')
    } catch {
      setFridaySaid('It did not send. Tell Fabio.')
    }
    setFridayBusy(false)
  }
  const [stageMoveNotificationUserId, setStageMoveNotificationUserId] = useState('')
  const [complianceIssuedNotificationUserId, setComplianceIssuedNotificationUserId] = useState('')
  const [complianceIssuedBackupUserId, setComplianceIssuedBackupUserId] = useState('')
  const [complianceDailyCap, setComplianceDailyCap] = useState('')
  // Every pack sent today, so the page can say who is next rather than
  // making somebody work it out. See lib/compliance-allocation.ts.
  const [packsToday, setPacksToday] = useState<Array<{ userId?: string | null; at?: string | null }>>([])
  // Documents received: who files them, who is told once they are filed, and how
  // long to leave between the two. See lib/docs-received.ts.
  const [docsFileNotificationUserId, setDocsFileNotificationUserId] = useState('')
  // WHO IS ASKED TO RAISE THE DOCUMENTS, which is not necessarily who files them
  // when they come back. It used to be one person for both. Fabio, 10 Sep 2026:
  // "I want a separate one to request documents from the portal as I want
  // flexibility." Left blank it falls back to the filer, so nothing changes for
  // anybody who does not set it.
  const [docsRequestNotificationUserId, setDocsRequestNotificationUserId] = useState('')
  const [docsDelayMinutes, setDocsDelayMinutes] = useState('30')
  const [complianceStyleNotes, setComplianceStyleNotes] = useState<string[]>([])
  const [loStyleNotes, setLoStyleNotes] = useState<string[]>([])
  const [newLoStyleNote, setNewLoStyleNote] = useState('')
  const [newStyleNote, setNewStyleNote] = useState('')
  const [statementRules, setStatementRules] = useState<any>(null)
  // Label colours and stale thresholds for the deal board. Left as null until
  // somebody actually opens that pane and changes something, so a portal whose
  // deal_board column has not been created yet can still save every other
  // setting on this page.
  const [dealBoard, setDealBoard] = useState<any>(null)
  // Standing rules set from the Audit tab. They change how EVERY client's
  // statements are read, so they have to be visible somewhere central and
  // removable by anyone, not buried on the file that created them.
  const [payerRules, setPayerRules] = useState<any[]>([])
  const [rulesMsg, setRulesMsg] = useState('')
  const [complianceFlags, setComplianceFlags] = useState<any[]>([])
  const [loadingFlags, setLoadingFlags] = useState(true)

  async function loadComplianceFlags() {
    setLoadingFlags(true)
    const { data } = await supabase.from('compliance_flags').select('*, deals(deal_name)').eq('promoted', false).order('created_at', { ascending: false })
    if (data) setComplianceFlags(data)
    setLoadingFlags(false)
  }

  async function promoteFlag(flag: any) {
    const isLo = flag.stage === 'lo'
    const updated = isLo ? [...loStyleNotes, flag.note] : [...complianceStyleNotes, flag.note]
    if (isLo) setLoStyleNotes(updated); else setComplianceStyleNotes(updated)
    const patch: any = { id: 'singleton', updated_at: new Date().toISOString() }
    if (isLo) patch.lo_style_notes = updated; else patch.compliance_style_notes = updated
    const { data: wrote, error } = await supabase.from('settings').upsert(patch).select('id')
    if (error || !wrote?.length) {
      alert('The note was not saved: ' + (error?.message || 'the database refused it.'))
      if (isLo) setLoStyleNotes(loStyleNotes); else setComplianceStyleNotes(complianceStyleNotes)
      return
    }
    const problem = await checkedWrite(
      supabase.from('compliance_flags').update({ promoted: true }).eq('id', flag.id), 'That flag')
    if (problem) { alert(problem + ' The style note was saved, but the flag will come back.'); return }
    loadComplianceFlags()
  }

  async function dismissFlag(flagId: string) {
    const problem = await checkedWrite(
      supabase.from('compliance_flags').update({ promoted: true }).eq('id', flagId), 'That flag')
    if (problem) { alert(problem); return }
    loadComplianceFlags()
  }
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)

  // Logins that carry a broker key. A key with no profile card is invisible
  // otherwise: their targets save and the Pipeline uses them, but there is
  // nowhere to open them.
  const [brokerList, setBrokerList] = useState<{ key: string; name: string }[]>([])
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('brokers').select('broker_key, name, active').order('name')
      setBrokerList((data || []).filter((r: any) => r.active !== false)
        .map((r: any) => ({ key: String(r.broker_key), name: r.name })))
    })()
  }, [])

  const [brokerLogins, setBrokerLogins] = useState<{ key: string; name: string }[]>([])
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('user_profiles')
        .select('full_name, broker_key').not('broker_key', 'is', null)
      const seen = new Set<string>()
      const out: { key: string; name: string }[] = []
      for (const r of (data || [])) {
        const key = String((r as any).broker_key || '').trim().toLowerCase()
        if (!key || seen.has(key)) continue
        seen.add(key)
        out.push({ key, name: (r as any).full_name || key })
      }
      setBrokerLogins(out.sort((a, b) => a.name.localeCompare(b.name)))
    })()
  }, [])

  const [creditOfficers, setCreditOfficers] = useState<CreditOfficer[]>([])
  const [loadingCreditTeam, setLoadingCreditTeam] = useState(true)
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([])
  const [creditTeamError, setCreditTeamError] = useState('')

  // REVIEW FOR GOOD. 3 Dec 2026. The charities and the two review sites are
  // settings rather than code, so swapping a charity or adding a brand's Google
  // listing is a Tuesday afternoon and not a ship.
  const [reviewCounterPublic, setReviewCounterPublic] = useState(false)
  const [reviewCharities, setReviewCharities] = useState<any[]>(CHARITY_FALLBACK as any[])
  const [reviewLinks, setReviewLinks] = useState<any>({})
  const [reviewTally, setReviewTally] = useState<{ people: number; cents: number } | null>(null)

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from('settings').select('*').eq('id', 'singleton').single()
      // WHERE TODAY STANDS. Counted from the deals, like everywhere else, so
      // this line cannot disagree with the deal card or the workload tab.
      try {
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })
        // See lib/the-whole-book.ts. A day of packs is small, but "small
        // today" is exactly what the deals table was before it was 1165.
        const { rows } = await everyRow<any>((from, to) => supabase.from('deals')
          .select('id, compliance_pack_user_id, compliance_pack_at')
          .gte('compliance_pack_at', `${today}T00:00:00`)
          .order('id').range(from, to))
        setPacksToday((rows || []).map((r: any) =>
          ({ userId: r.compliance_pack_user_id, at: r.compliance_pack_at })))
      } catch {
        // docs/compliance-allocation.sql has not been run. The line below just
        // does not appear.
      }
      // WHAT THE TICKBOX IS DECIDING ABOUT. The number sits next to the switch
      // so nobody has to go and find it before choosing whether to show it.
      try {
        const { rows } = await everyRow<any>((from, to) => supabase.from('reviews')
          .select('reviewed_at, donation_cents').not('reviewed_at', 'is', null)
          .order('id').range(from, to))
        const t = tally(rows as any[])
        setReviewTally({ people: t.people, cents: t.cents })
      } catch {
        // docs/review-for-good.sql has not been run. The line just does not appear.
      }
      if (data) {
        if (data.review_counter_public === true) setReviewCounterPublic(true)
        if (Array.isArray(data.review_charities) && data.review_charities.length)
          setReviewCharities(data.review_charities)
        if (data.review_links) setReviewLinks(data.review_links)
        if (data.brands?.length) setBrands(data.brands)
        if (data.brokers?.length) setBrokers(data.brokers)
        if (data.wealth_desk_link) setWealthDeskLink(data.wealth_desk_link)
        if (Array.isArray(data.credit_day_watchers)) setCreditDayWatchers(data.credit_day_watchers.map(String))
        if (Array.isArray(data.partner_note_watchers)) setPartnerNoteWatchers(data.partner_note_watchers.map(String))
        if (data.new_deal_notification_user_id) setNewDealNotificationUserId(data.new_deal_notification_user_id)
        if (data.stage_move_notification_user_id) setStageMoveNotificationUserId(data.stage_move_notification_user_id)
        if (data.compliance_issued_notification_user_id) setComplianceIssuedNotificationUserId(data.compliance_issued_notification_user_id)
        if (data.compliance_issued_backup_user_id) setComplianceIssuedBackupUserId(data.compliance_issued_backup_user_id)
        if (data.compliance_daily_cap !== null && data.compliance_daily_cap !== undefined) setComplianceDailyCap(String(data.compliance_daily_cap))
        if (data.docs_file_notification_user_id) setDocsFileNotificationUserId(data.docs_file_notification_user_id)
        if (data.docs_request_notification_user_id) setDocsRequestNotificationUserId(data.docs_request_notification_user_id)
        if (data.docs_delay_minutes !== null && data.docs_delay_minutes !== undefined) setDocsDelayMinutes(String(data.docs_delay_minutes))
        if (data.compliance_style_notes?.length) setComplianceStyleNotes(data.compliance_style_notes)
        if (data.lo_style_notes?.length) setLoStyleNotes(data.lo_style_notes)
        if (data.statement_rules) setStatementRules(data.statement_rules)
        if (data.deal_board) setDealBoard(data.deal_board)
        setPayerRules(Array.isArray(data.statement_payer_rules) ? data.statement_payer_rules : [])
      }
      setLoading(false)
    }
    load()
    loadCreditTeam()
    loadComplianceFlags()
  }, [])

  async function loadCreditTeam() {
    setLoadingCreditTeam(true)
    const { data: officers, error: officersError } = await supabase.from('credit_officers').select('*').order('created_at')
    const { data: links, error: linksError } = await supabase.from('credit_officer_brokers').select('*')
    const { data: profiles } = await supabase.from('user_profiles').select('id, email, full_name, role').eq('active', true).order('full_name')
    if (profiles) {
      // THE LEAVE DATES ARE ASKED FOR SEPARATELY, ON PURPOSE.
      //
      // Added to the select above, a database that has not had
      // docs/compliance-leave.sql run on it returns an error for the WHOLE
      // query - and the entire Settings page loses its list of people because
      // of two columns that are only used by one box on it. Asked on its own,
      // a missing column costs nothing but the dates.
      let withLeave = profiles as UserProfile[]
      try {
        const { data: leave } = await supabase.from('user_profiles')
          .select('id, on_leave_from, on_leave_until').eq('active', true)
        if (leave) {
          const by = new Map((leave as any[]).map(r => [r.id, r]))
          withLeave = withLeave.map(u => ({
            ...u,
            on_leave_from: by.get(u.id)?.on_leave_from ?? null,
            on_leave_until: by.get(u.id)?.on_leave_until ?? null,
          }))
        }
      } catch {
        // docs/compliance-leave.sql has not been run. Nobody is away, which is
        // exactly how this page behaved yesterday.
      }
      setUserProfiles(withLeave)
    }
    if (officersError) setCreditTeamError(`Load error (credit_officers): ${officersError.message}`)
    else if (linksError) setCreditTeamError(`Load error (credit_officer_brokers): ${linksError.message}`)
    if (officers) {
      const shaped: CreditOfficer[] = officers.map((o: any) => ({
        id: o.id,
        name: o.name,
        active: o.active,
        userId: o.user_id || null,
        brokers: (links || []).filter((l: any) => l.credit_officer_id === o.id).map((l: any) => l.broker_slug),
        phone: o.phone || null,
        onLeaveFrom: o.on_leave_from || null,
        onLeaveUntil: o.on_leave_until || null
      }))
      setCreditOfficers(shaped)
    }
    setLoadingCreditTeam(false)
  }

  // Kept inside the bounds the sending code uses, so a typed "300" cannot park
  // an email for five hours.
  function clampDocsDelay(v: string): number {
    const n = Number(String(v).trim())
    if (!Number.isFinite(n)) return DEFAULT_DOCS_DELAY_MINUTES
    return Math.min(MAX_DOCS_DELAY_MINUTES, Math.max(MIN_DOCS_DELAY_MINUTES, Math.round(n)))
  }

  async function handleSave() {
    // THE WEALTHDESK LINK IS NOT OPTIONAL.
    //
    // It is one static link shared with every client, and it is the only way a
    // client can send us their bank statements. Saved blank, every "what happens
    // next" email from that moment on carries a button that goes nowhere - and a
    // blank Settings box looks exactly like a filled one from the deal screen, so
    // nobody finds out until a client rings.
    //
    // Fabio, 11 Sep 2026: "that box needs to be completed at all times." So it is
    // refused here rather than degraded downstream.
    const link = (wealthDeskLink || '').trim()
    if (!link) {
      alert('The WealthDesk link cannot be blank.\n\nIt is the only way clients can send us their bank statements, and it goes in every next-steps email. Nothing has been saved.')
      setPane('connections')
      return
    }
    if (!/^https:\/\//i.test(link)) {
      alert('The WealthDesk link must start with https://\n\nNothing has been saved.')
      setPane('connections')
      return
    }

    setSaving(true)
    const patch: any = {
      id: 'singleton',
      brands,
      wealth_desk_link: link,
      new_deal_notification_user_id: newDealNotificationUserId || null,
      credit_day_watchers: creditDayWatchers,
      partner_note_watchers: partnerNoteWatchers,
      stage_move_notification_user_id: stageMoveNotificationUserId || null,
      compliance_issued_notification_user_id: complianceIssuedNotificationUserId || null,
      compliance_issued_backup_user_id: complianceIssuedBackupUserId || null,
      compliance_daily_cap: complianceDailyCap.trim() === '' ? null : Number(complianceDailyCap),
      docs_file_notification_user_id: docsFileNotificationUserId || null,
      docs_request_notification_user_id: docsRequestNotificationUserId || null,
      docs_delay_minutes: clampDocsDelay(docsDelayMinutes),
      compliance_style_notes: complianceStyleNotes,
      lo_style_notes: loStyleNotes,
      statement_rules: statementRules,
      statement_payer_rules: payerRules,
      review_counter_public: reviewCounterPublic,
      review_charities: reviewCharities,
      review_links: reviewLinks,
      updated_at: new Date().toISOString()
    }
    if (dealBoard) patch.deal_board = dealBoard
    let { error } = await supabase.from('settings').upsert(patch)

    // A NEW COLUMN THAT IS NOT THERE YET MUST NOT BREAK THE WHOLE PAGE.
    //
    // Settings is one row upserted whole, so a field the database has never
    // heard of takes every other setting down with it - brands, style notes,
    // notification routing, all of it - for anybody who has not run the
    // migration yet. The documents-received columns shipped on 2 Sep 2026
    // before the migration was run, which is exactly that situation.
    //
    // So: try it whole, and if the database rejects a column by name, save
    // everything else and say plainly which part did not go.
    const DEFERRED = ['docs_file_notification_user_id', 'docs_request_notification_user_id', 'docs_delay_minutes',
      'compliance_issued_notification_user_id', 'compliance_issued_backup_user_id', 'compliance_daily_cap',
      'review_counter_public', 'review_charities', 'review_links', 'credit_day_watchers',
      'partner_note_watchers']
    const missing = error ? DEFERRED.filter(c => (error!.message || '').includes(c)) : []
    if (missing.length) {
      const rest: any = { ...patch }
      for (const c of DEFERRED) delete rest[c]
      const retry = await supabase.from('settings').upsert(rest)
      error = retry.error
      if (!error) {
        setSaving(false)
        const FILE_FOR: Record<string, string> = {
          docs_file_notification_user_id: 'docs/docs-received-schema.sql',
          docs_request_notification_user_id: 'docs/docs-received-schema.sql',
          docs_delay_minutes: 'docs/docs-received-schema.sql',
          compliance_issued_notification_user_id: 'docs/compliance-pack-recipient.sql',
          compliance_issued_backup_user_id: 'docs/compliance-allocation.sql',
          compliance_daily_cap: 'docs/compliance-allocation.sql',
          review_counter_public: 'docs/review-for-good.sql',
          review_charities: 'docs/review-for-good.sql',
          review_links: 'docs/review-for-good.sql',
          credit_day_watchers: 'docs/a-credit-day-is-closed.sql',
          partner_note_watchers: 'docs/a-friday-note-to-the-partners.sql',
        }
        const files = [...new Set(missing.map(c => FILE_FOR[c]).filter(Boolean))]
        // A SENTENCE WITH A HOLE IN IT IS WORSE THAN NO SENTENCE.
        //
        // 3 Dec 2026. Four columns had been added to DEFERRED above and never
        // added here, so the alert read "Run , then set that part again" - an
        // empty gap where the filename belongs, on the one screen whose whole
        // job is to tell somebody what to do next. Fabio read it twice.
        //
        // The gap is filled above, and the fallback below means the next column
        // somebody forgets still produces a sentence rather than a hole.
        alert('Everything else was saved. The database is missing ' + missing.join(' and ')
          + (files.length
              ? '. Run ' + files.join(' and ') + ', then set that part again.'
              : '. Run the migration that adds it, then set that part again.'))
        setSaved(true)
        setTimeout(() => setSaved(false), 3000)
        return
      }
    }

    setSaving(false)
    if (error) { alert('Error saving settings: ' + error.message); return }
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  function brokerSlug(name: string) {
    return name.split(' ')[0]
  }

  // The one string joining a broker profile to their deals, their login and their
  // targets. It has always been the first name; it was just never shown.
  function brokerKeyOf(b: any): string {
    return String(b?.brokerKey || brokerSlug(b?.name || '') || '').trim().toLowerCase()
  }

  function toggleBrokerBrand(brokerId: string, brandId: string) {
    setBrokers(brokers.map(b => {
      if (b.id !== brokerId) return b
      const current: string[] = (b as any).brandIds || []
      const has = current.includes(brandId)
      return { ...b, brandIds: has ? current.filter(id => id !== brandId) : [...current, brandId] } as any
    }))
  }

  async function addCreditOfficer() {
    const { data, error } = await supabase.from('credit_officers').insert({ name: 'New credit officer', active: true }).select().single()
    if (error) { alert('Error adding credit officer: ' + error.message); return }
    if (data) setCreditOfficers([...creditOfficers, { id: data.id, name: data.name, active: data.active, userId: null, phone: null, brokers: [], onLeaveFrom: null, onLeaveUntil: null }])
  }

  async function linkCreditOfficerUser(officerId: string, userId: string) {
    const profile = userProfiles.find(p => p.id === userId)
    setCreditOfficers(creditOfficers.map(o => o.id === officerId ? { ...o, userId: userId || null, name: profile ? profile.full_name : o.name } : o))
    const { error } = await supabase.from('credit_officers').update({ user_id: userId || null, name: profile ? profile.full_name : undefined, updated_at: new Date().toISOString() }).eq('id', officerId)
    if (error) alert('Error linking portal account: ' + error.message)
  }

  async function updateCreditOfficerName(id: string, name: string) {
    setCreditOfficers(creditOfficers.map(o => o.id === id ? { ...o, name } : o))
    const problem = await checkedWrite(
      supabase.from('credit_officers').update({ name, updated_at: new Date().toISOString() }).eq('id', id),
      'That name')
    if (problem) alert(problem)
  }

  async function updateCreditOfficerPhone(id: string, phone: string) {
    setCreditOfficers(creditOfficers.map(o => o.id === id ? { ...o, phone } : o))
    // This number is printed in a submission to a bank. A silent failure would
    // leave the broker notes refusing to generate with no explanation.
    const problem = await checkedWrite(
      supabase.from('credit_officers').update({ phone: phone || null, updated_at: new Date().toISOString() }).eq('id', id),
      'That phone number')
    if (problem) { alert(problem); loadCreditTeam() }
  }

  async function updateCreditOfficerLeave(id: string, field: 'onLeaveFrom' | 'onLeaveUntil', value: string) {
    setCreditOfficers(creditOfficers.map(o => o.id === id ? { ...o, [field]: value || null } : o))
    // Leave dates decide who a deal is auto-allocated to. A silent failure here
    // sends work to someone who is away.
    const problem = await checkedWrite(
      supabase.from('credit_officers')
        .update({ [field === 'onLeaveFrom' ? 'on_leave_from' : 'on_leave_until']: value || null }).eq('id', id),
      'That leave date')
    if (problem) { alert(problem); loadCreditTeam() }
  }

  /**
   * LEAVE DATES FOR A TEAM MEMBER.
   *
   * The same shape as updateCreditOfficerLeave above, and for the same reason:
   * a leave date decides who work is sent to, so a write that is silently
   * refused sends a fortnight of compliance packs to somebody who is away and
   * says nothing. checkedWrite is what makes a refusal visible - see
   * lib/checked-write.ts.
   */
  async function updateProfileLeave(id: string, field: 'on_leave_from' | 'on_leave_until', value: string) {
    setUserProfiles(userProfiles.map(u => u.id === id ? { ...u, [field]: value || null } : u))
    const problem = await checkedWrite(
      supabase.from('user_profiles').update({ [field]: value || null }).eq('id', id),
      'That leave date')
    if (problem) { alert(problem); loadCreditTeam() }
  }

  async function toggleCreditOfficerActive(id: string, active: boolean) {
    setCreditOfficers(creditOfficers.map(o => o.id === id ? { ...o, active } : o))
    const problem = await checkedWrite(
      supabase.from('credit_officers').update({ active, updated_at: new Date().toISOString() }).eq('id', id),
      'That change')
    if (problem) { alert(problem); loadCreditTeam() }
  }

  async function removeCreditOfficer(id: string) {
    setCreditOfficers(creditOfficers.filter(o => o.id !== id))
    const problem = await checkedWrite(supabase.from('credit_officers').delete().eq('id', id), 'That credit officer')
    // Put them back on screen rather than leaving the list disagreeing with the
    // database until somebody reloads.
    if (problem) { alert(problem); loadCreditTeam() }
  }

  async function toggleBrokerCoverage(officerId: string, slug: string) {
    const officer = creditOfficers.find(o => o.id === officerId)
    if (!officer) return
    const covers = officer.brokers.includes(slug)
    setCreditOfficers(creditOfficers.map(o => o.id === officerId
      ? { ...o, brokers: covers ? o.brokers.filter(b => b !== slug) : [...o.brokers, slug] }
      : o))
    // Removing a cover that was never recorded deletes nothing, which is not a
    // failure. Adding one has to land, or the deal goes to nobody.
    const problem = covers
      ? await checkedWriteAllowingNone(
          supabase.from('credit_officer_brokers').delete().eq('credit_officer_id', officerId).ilike('broker_slug', slug),
          'That change')
      : await checkedWrite(
          supabase.from('credit_officer_brokers').insert({ credit_officer_id: officerId, broker_slug: slug.toLowerCase() }),
          'That change')
    if (problem) { alert(problem); loadCreditTeam() }
  }

  // Which pane is showing. Driven by the URL hash so the sidebar can steer it and a
  // link to a particular setting can be shared.
  // ONE LIST, in lib/settings-panes.ts. The sidebar reads the same one - it
  // used to keep a copy, and the copy quietly fell three pages behind.
  const PANES = SETTINGS_PANES
  const [pane, setPane] = useState('brands')
  useEffect(() => {
    const read = () => {
      const h = (window.location.hash || '#brands').slice(1)
      setPane(PANES.some(x => x.key === h) ? h : 'brands')
    }
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const activePane = PANES.find(x => x.key === pane) || PANES[0]

  // The bar at the top of the page says this screen is fetching. The shape

  // it will settle into is still to be drawn - see components/Skeleton.tsx.

  useBusyWhile(loading)

  if (loading) return <Loading what="Loading settings" />

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex justify-between items-center mb-1">
        <h1 className="text-2xl font-bold text-ink">Settings</h1>
        <button
          onClick={handleSave}
          disabled={saving}
          className="text-[13px] bg-ink text-page px-5 py-2 rounded-lg font-semibold hover:opacity-90 transition disabled:opacity-40"
        >
          {saving ? 'Saving...' : saved ? '✓ Saved' : 'Save settings'}
        </button>
      </div>
      <p className="text-[13px] text-muted mb-1">{activePane.label}</p>
      <p className="text-[11.5px] text-faint mb-8">{activePane.blurb}</p>
      {pane === 'settlements' && <SettlementSettingsPane />}
      {pane === 'brands' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Brands</h2>
        {brands.map((brand) => (
          <div key={brand.id} className="border border-[#EDE7DD] rounded-xl p-5 mb-4 bg-card">
            <div className="flex justify-between items-start mb-4">
              <div className="flex-1">
                <input className="font-semibold text-ink text-[13.5px] border border-line rounded-lg px-3 py-1.5 w-full max-w-xs mb-1 focus:outline-none focus:border-brand" value={brand.name} onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, name: e.target.value} : b))} placeholder="Brand name" />
                <p className="text-[11.5px] text-faint">{brand.isDefault ? 'Default brand' : 'Additional brand'}</p>
              </div>
              <div className="flex items-center gap-2">
                {brand.isDefault && <span className="text-[10.5px] bg-[#EAF7FE] border border-[#BFE6F9] text-[#0E8FCB] px-2.5 py-1 rounded-full font-semibold">Default</span>}
                {!brand.isDefault && <button onClick={() => setBrands(brands.filter(b => b.id !== brand.id))} className="text-[11.5px] text-faint hover:text-[#C4553B] transition">Remove</button>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-[11px] font-semibold text-faint block mb-1">Header colour</label><div className="flex items-center gap-2"><input type="color" value={brand.headerColor} className="w-8 h-8 rounded cursor-pointer border border-line flex-shrink-0" onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, headerColor: e.target.value} : b))} /><input className="text-[12.5px] font-mono text-muted border border-line rounded-lg px-2 py-1 w-24 focus:outline-none focus:border-brand" value={brand.headerColor} onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, headerColor: e.target.value} : b))} placeholder="#343333" /></div></div>
              <div><label className="text-[11px] font-semibold text-faint block mb-1">Accent colour</label><div className="flex items-center gap-2"><input type="color" value={brand.accentColor} className="w-8 h-8 rounded cursor-pointer border border-line flex-shrink-0" onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, accentColor: e.target.value} : b))} /><input className="text-[12.5px] font-mono text-muted border border-line rounded-lg px-2 py-1 w-24 focus:outline-none focus:border-brand" value={brand.accentColor} onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, accentColor: e.target.value} : b))} placeholder="#2DBEFF" /></div></div>
              <div><label className="text-[11px] font-semibold text-faint block mb-1">Logo URL</label><input className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={brand.logoUrl || ''} onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, logoUrl: e.target.value} : b))} placeholder="https://.../logo.png" /></div>
              <div><label className="text-[11px] font-semibold text-faint block mb-1">ACL number</label><input className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={brand.acl} onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, acl: e.target.value} : b))} /><div className="text-[11px] text-faint mt-1">Only for a brand that trades under our credit licence. Leave it empty and the footer carries the brand name and address alone — no company, no licence.</div></div>
              <div><label className="text-[11px] font-semibold text-faint block mb-1">Footer address</label><input className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={brand.footerAddress} onChange={(e) => setBrands(brands.map(b => b.id === brand.id ? {...b, footerAddress: e.target.value} : b))} /></div>
            </div>
          </div>
        ))}
        <button onClick={() => setBrands([...brands, {id: Date.now().toString(), name: 'New Brand', isDefault: false, headerColor: '#343333', accentColor: '#2DBEFF', acl: '', footerAddress: 'St Leonards, Sydney', logoUrl: ''}])} className="text-[12.5px] font-semibold text-[#0E8FCB] bg-card border border-[#BFE6F9] rounded-lg px-4 py-2 hover:bg-[#EAF7FE] transition">+ Add another brand</button>
      </section>
      )}
      {pane === 'brokers' && <BrokerProfiles brands={brands} />}
      {pane === 'board' && <DealBoardSettings value={dealBoard} onChange={setDealBoard} />}
      {pane === 'statements' && (
        <>
          <StatementRulesPane value={statementRules} onChange={setStatementRules} />

          <div className="bg-card border border-[#E5DED2] rounded-xl p-5 mt-4">
            <h3 className="text-[13px] font-[640] text-ink mb-1">Standing corrections</h3>
            <p className="text-[12.5px] text-[#575046] leading-[1.6] mb-3">
              Set from the Audit tab on a deal, by ticking “always treat this payer this way”.
              Each one changes how <b>every</b> client’s statements are read from the next
              re-analysis onwards. A correction made on a single file always beats these.
            </p>
            {rulesMsg && <p className="text-[12px] text-done mb-2">{rulesMsg}</p>}
            {payerRules.length === 0 ? (
              <p className="text-[12.5px] text-muted">None. Nothing is being forced on any file.</p>
            ) : (
              <div className="border border-line rounded-lg overflow-hidden">
                {payerRules.map((r: any, i: number) => (
                  <div key={r.match + i} className="flex items-start gap-3 px-3 py-2.5 border-b border-line last:border-b-0">
                    <div className="flex-1">
                      <p className="text-[12.5px] text-ink m-0">{r.label || r.match}</p>
                      <p className="text-[11px] text-muted m-0">
                        counted as <b className="text-[#575046]">{TREATMENT_LABEL[r.treat_as as TreatAs] || r.treat_as}</b>
                        {r.added_by ? ` · added by ${r.added_by}` : ''}
                        {r.added_at ? ` · ${new Date(r.added_at).toLocaleDateString('en-AU', { timeZone: OFFICE, day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => { setPayerRules(removeRule(payerRules as any, r.match) as any); setRulesMsg('Removed. Press Save, then re-analyse any file it was affecting.') }}
                      className="text-[11.5px] text-chase underline">Remove</button>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[11px] text-muted mt-2.5 leading-[1.5]">
              Removing a rule does not change a file that has already been analysed. Press Re-analyse on that deal.
            </p>
          </div>
        </>
      )}

      {pane === 'connections' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Bank Statement Collection (WealthDesk)</h2>
        <div className="border border-[#EDE7DD] rounded-xl p-5 bg-card">
          <p className="text-[11.5px] text-faint mb-3">This is the same static link shared with every client to collect bank statements. It's used on the client "ready to proceed" page and in the manual next-steps email.</p>
          <label className="text-[11px] font-semibold text-faint block mb-1">WealthDesk link</label>
          <input className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand font-mono" value={wealthDeskLink} onChange={(e) => setWealthDeskLink(e.target.value)} placeholder="https://simplify.wealthdesk.com.au/iv/tk/..." />
        </div>
      </section>
      )}
      {pane === 'notifications' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Notification Routing</h2>
        <div className="border border-[#EDE7DD] rounded-xl p-5 bg-card space-y-4">
          <p className="text-[11.5px] text-faint mb-3">Who receives internal notification emails as deals move through the pipeline. Change this anytime without needing a code change.</p>
          <div>
            <label className="text-[11px] font-semibold text-faint block mb-1">When a new deal is created — who is asked to create the SalesTrekker card</label>
            <select className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" aria-label="When a new deal is created — who is asked to create the SalesTrekker card" value={newDealNotificationUserId} onChange={(e) => setNewDealNotificationUserId(e.target.value)}>
              <option value="">— select team member —</option>
              {userProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </div>
          {/* THE CREDIT DAY. 3 Dec 2026. Two emails, one list of people: the
              10:30 nudge when somebody has not set a day, and the 4pm summary
              of how the day went. Nobody ticked means nobody is copied - the
              assessor still gets her own nudge. */}
          <div>
            <label className="text-[11px] font-semibold text-faint block mb-1">Every day at 10:30am and 4pm — who is copied on the credit day</label>
            <WhoGetsIt all={userProfiles} picked={creditDayWatchers}
              onChange={setCreditDayWatchers} empty="Nobody is copied." />
            <p className="text-[11px] text-faint mt-1">
              Nobody ticked means nobody is copied, and the 4pm summary is not sent at all. The
              assessor always gets her own 10:30 email either way.
            </p>
          </div>
          {/* THE FRIDAY REMINDER. 4 Dec 2026. Nothing is sent to a partner -
              this is the nudge to go and write to them, with who is overdue on
              it. See lib/the-friday-reminder.ts. */}
          <div>
            <label className="text-[11px] font-semibold text-faint block mb-1">Every Friday at 10am — who is reminded to write to our referral partners</label>
            <WhoGetsIt all={userProfiles} picked={partnerNoteWatchers}
              onChange={setPartnerNoteWatchers} empty="Nobody is reminded, so the email is not sent." />
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <button type="button" disabled={fridayBusy || partnerNoteWatchers.length === 0}
                onClick={() => void sendFridayNow()}
                className="rounded-lg border border-line bg-page px-3 py-1.5 text-[12.5px]
                           font-bold text-ink disabled:opacity-40">
                {fridayBusy ? 'Sending…' : 'Send it now'}
              </button>
              <span className="text-[11.5px] text-faint">{fridaySaid}</span>
            </div>
            <p className="text-[11px] text-faint mt-1.5">
              10am every Friday, and only when a partner has something to hear about. Nobody on the
              list means the email is not sent at all. No referral partner ever hears from the
              portal — this is the reminder to go and write to them yourself.
            </p>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-faint block mb-1">When a deal moves stage — who is asked to move the SalesTrekker card</label>
            <select className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" aria-label="When a deal moves stage — who is asked to move the SalesTrekker card" value={stageMoveNotificationUserId} onChange={(e) => setStageMoveNotificationUserId(e.target.value)}>
              <option value="">— select team member —</option>
              {userProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
            <p className="text-[11px] text-faint mt-1">
              Three emails, all of them a chore: move the card to BC Actioned, to LO Actioned, and to
              Compliance. No documents are attached to any of them.
            </p>
          </div>
          {/* THE PACK IS NOT A CHORE, SO IT IS NOT ON THE CHORE SETTING.
              28 Oct 2026. This used to be the same dropdown as the one above,
              and the pack for a live deal went to the wrong person with nothing
              on the page to explain why. */}
          {/* TWO PEOPLE AND A NUMBER. 28 Oct 2026. Fabio: "it goes to the
              first person until we hit the number of that particular day of
              five. Once we hit five, anything after that goes to person number
              two." The rule is lib/compliance-allocation.ts; this is the page
              that feeds it. */}
          <div className="border border-line-soft rounded-lg p-4 bg-page">
            <label className="text-[11px] font-semibold text-faint block mb-1">When compliance is issued — who receives the Fact Find, Handover and Broker Notes</label>
            <p className="text-[11px] text-faint mb-3">
              One email carrying all three PDFs, to be filed into the client&rsquo;s OneDrive folder,
              plus the link to the handover to copy from. Info@ is not copied on this one.
            </p>
            <div className="grid grid-cols-[1fr_1fr_130px] gap-3 max-[900px]:grid-cols-1">
              <div>
                <label className="text-[11px] font-semibold text-faint block mb-1">First — the day starts here</label>
                <select className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" aria-label="First — the day starts here" value={complianceIssuedNotificationUserId} onChange={(e) => setComplianceIssuedNotificationUserId(e.target.value)}>
                  <option value="">— same as whoever moves the card —</option>
                  {userProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                </select>
                <LeaveDates who={userProfiles.find(p => p.id === complianceIssuedNotificationUserId) || null}
                  onChange={updateProfileLeave} label="First person" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-faint block mb-1">Then — everything after that</label>
                <select className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" aria-label="Then — everything after that" value={complianceIssuedBackupUserId} onChange={(e) => setComplianceIssuedBackupUserId(e.target.value)}>
                  <option value="">— nobody, the first person takes them all —</option>
                  {userProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                </select>
                <LeaveDates who={userProfiles.find(p => p.id === complianceIssuedBackupUserId) || null}
                  onChange={updateProfileLeave} label="Second person" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-faint block mb-1">Packs a day, first person</label>
                <input type="number" min={1} max={99} placeholder="5"
                  className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink text-center tabular-nums focus:outline-none focus:border-brand"
                  aria-label="Packs a day, first person"
                  value={complianceDailyCap} onChange={(e) => setComplianceDailyCap(e.target.value)} />
              </div>
            </div>
            <p className="text-[11px] text-faint mt-2">
              Working days only — Monday to Friday, excluding NSW public holidays. The count starts
              again each working morning. A deal that is pushed twice keeps whoever it already had.
            </p>
            {/* WHERE TODAY STANDS, so nobody has to work out who is next. */}
            {(complianceIssuedNotificationUserId || complianceIssuedBackupUserId) && (() => {
              // THE LEAVE DATES TRAVEL WITH THE PERSON into the rule, so the
              // sentence on this page and the decision the route makes come out
              // of the same function. See lib/compliance-allocation.ts.
              const nameOf = (id: string) => {
                const found = userProfiles.find(p => p.id === id)
                return found ? {
                  id, name: found.full_name,
                  onLeaveFrom: found.on_leave_from ?? null,
                  onLeaveUntil: found.on_leave_until ?? null,
                } : null
              }
              const t = todaySoFar({
                first: nameOf(complianceIssuedNotificationUserId),
                second: nameOf(complianceIssuedBackupUserId),
                cap: complianceDailyCap,
                today: new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }),
                sent: packsToday,
              })
              // BOTH AWAY REPLACES THE ROW RATHER THAN SITTING BESIDE IT.
              // A count of today's packs is not the thing that needs saying
              // when there is nobody here to read them.
              if (t.bothAway) {
                return (
                  <div className="mt-3 rounded-lg border border-chase-edge bg-chase-bg px-3.5 py-2.5 text-[12.5px] text-chase leading-relaxed">
                    <b>Both are away today.</b> Compliance packs are still being sent, and they are going
                    to {nameOf(complianceIssuedNotificationUserId)?.name}. Set somebody else as the first
                    person, or they will be waiting for them {t.firstAwayWords}.
                  </div>
                )
              }
              return (
                <div className="mt-3 pt-3 border-t border-line-soft flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-faint uppercase tracking-wider">Today so far</span>
                  {complianceIssuedNotificationUserId && (
                    <span className={`text-[11.5px] font-bold rounded-full px-2.5 py-0.5 border ${
                      t.awayFirst ? 'bg-card text-faint border-line'
                      : t.full ? 'bg-chase-bg text-chase border-chase-edge'
                      : 'bg-info-bg text-brand-ink border-info-edge'}`}>
                      {nameOf(complianceIssuedNotificationUserId)?.name} · {
                        /* "7 of 5" is a screen printing a rule it is not
                           following. When leave has taken the choice away the
                           count still shows, without the number it is not
                           being measured against. */
                        t.awayFirst ? t.firstAwayWords
                        : t.capApplies ? `${t.firstCount} of ${t.cap}`
                        : t.firstCount}
                    </span>
                  )}
                  {complianceIssuedBackupUserId && (
                    <span className={`text-[11.5px] font-bold rounded-full px-2.5 py-0.5 border ${
                      t.awaySecond ? 'bg-card text-faint border-line'
                      : 'bg-waiting-bg text-waiting border-waiting-edge'}`}>
                      {nameOf(complianceIssuedBackupUserId)?.name} · {t.awaySecond ? t.secondAwayWords : t.secondCount}
                    </span>
                  )}
                  <span className="text-[11.5px] text-faint">{t.words}</span>
                </div>
              )
            })()}
          </div>
          <div>
            <label className="text-[11px] font-semibold text-faint block mb-1">When documents are requested — who raises them on SalesTrekker</label>
            <select className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" aria-label="When documents are requested — who raises them on SalesTrekker" value={docsRequestNotificationUserId} onChange={(e) => setDocsRequestNotificationUserId(e.target.value)}>
              <option value="">— same as the person below —</option>
              {userProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
            <p className="text-[11px] text-faint mt-1">
              Who gets the email when somebody presses Request documents. Leave it blank and it goes
              to whoever files them, which is how it worked before this was here.
            </p>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-faint block mb-1">When documents are received — who renames and files them</label>
            <select className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" aria-label="When documents are received — who renames and files them" value={docsFileNotificationUserId} onChange={(e) => setDocsFileNotificationUserId(e.target.value)}>
              <option value="">— select team member —</option>
              {userProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-faint block mb-1">How long to wait before telling the credit assessor</label>
            <div className="flex items-center gap-2">
              <input type="number" min={0} max={240} value={docsDelayMinutes}
                onChange={(e) => setDocsDelayMinutes(e.target.value)}
                className="w-[110px] text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" />
              <span className="text-[12.5px] text-faint">minutes</span>
            </div>
            <p className="text-[11px] text-faint mt-1">
              Roughly how long it takes to rename and file a set of documents. Change it whenever that stops
              being true. Zero tells both people at once. The assessor is always the credit officer allocated
              to the deal, so there is nobody to choose here.
            </p>
          </div>
        </div>
      </section>
      )}
      {pane === 'review-for-good' && (
        <>
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Review for Good</h2>
        <div className="mb-10 space-y-5">
          {/* THE RUNNING TOTAL IS OFF UNTIL IT IS WORTH SHOWING.
              Fabio, 3 Dec: "I want the donations to be meaningful enough to then
              start obviously promoting how much we have donated." The tally runs
              from day one either way, so turning it on later costs nothing - and
              the number is printed beside the switch so the decision is made
              with the fact in front of you. */}
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={reviewCounterPublic} className="mt-[3px]"
              onChange={e => setReviewCounterPublic(e.target.checked)} />
            <span>
              <span className="block text-[13px] font-semibold text-ink">
                Show the running total on the review page
              </span>
              <span className="block text-[12px] text-muted mt-0.5">
                {reviewTally
                  ? reviewTally.people === 0
                    ? 'Nothing to show yet \u2014 no reviews have come back.'
                    : `Currently ${reviewTally.people} ${reviewTally.people === 1 ? 'client' : 'clients'}, ${money(reviewTally.cents)}.`
                  : 'The count is not available right now.'}
                {' '}Off by default. Clients never see it until this is ticked.
              </span>
            </span>
          </label>

          <div>
            <p className="text-[11px] font-semibold text-muted uppercase tracking-[0.08em] mb-2">
              The charities a client chooses between
            </p>
            <div className="hidden md:grid gap-2 md:grid-cols-[1fr_1fr] mb-1">
              <span className="text-[10px] font-semibold text-faint uppercase tracking-[0.08em]">Name</span>
              <span className="text-[10px] font-semibold text-faint uppercase tracking-[0.08em]">
                Where &ldquo;Learn about them&rdquo; takes the client
              </span>
            </div>
            {reviewCharities.map((c: any, i: number) => (
              <div key={i} className="grid gap-2 mb-3 md:grid-cols-[1fr_1fr] items-start">
                <input value={c?.name || ''} placeholder="Name, as the client reads it"
                  className="w-full rounded-lg border border-field px-3 py-2 text-[12.8px] bg-card text-ink"
                  onChange={e => setReviewCharities(reviewCharities.map((x: any, j: number) =>
                    j === i ? { ...x, name: e.target.value } : x))} />
                <input value={c?.learnUrl || ''} placeholder="Link to read about them"
                  className="w-full rounded-lg border border-field px-3 py-2 text-[12.8px] bg-card text-ink"
                  onChange={e => setReviewCharities(reviewCharities.map((x: any, j: number) =>
                    j === i ? { ...x, learnUrl: e.target.value } : x))} />
                <input value={c?.line || ''} placeholder="One line about what they do"
                  className="w-full rounded-lg border border-field px-3 py-2 text-[12.8px] bg-card text-ink md:col-span-2"
                  onChange={e => setReviewCharities(reviewCharities.map((x: any, j: number) =>
                    j === i ? { ...x, line: e.target.value } : x))} />
              </div>
            ))}
            <p className="text-[11.5px] text-faint">
              One line each, not a paragraph. A page that explains a charity properly is a page
              nobody finishes. The second box is the quiet &ldquo;Learn about them&rdquo; link
              under each charity on the client&rsquo;s page &mdash; it opens in its own tab, so
              they can go and read and come back.
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-muted uppercase tracking-[0.08em] mb-2">
              Where a happy client is sent
            </p>
            {(brands || []).map((b: any) => {
              const id = String(b?.id || '').toLowerCase()
              const one = reviewLinks?.[id] || {}
              const set = (k: string, v: string) =>
                setReviewLinks({ ...reviewLinks, [id]: { ...one, [k]: v } })
              return (
                <div key={id} className="mb-3">
                  <p className="text-[12px] font-semibold text-ink mb-1.5">{b?.name || id}</p>
                  <div className="grid gap-2 md:grid-cols-2">
                    <input value={one.google || ''} placeholder="Google review link"
                      className="w-full rounded-lg border border-field px-3 py-2 text-[12.8px] bg-card text-ink"
                      onChange={e => set('google', e.target.value)} />
                    <input value={one.productreview || ''} placeholder="ProductReview write-review link"
                      className="w-full rounded-lg border border-field px-3 py-2 text-[12.8px] bg-card text-ink"
                      onChange={e => set('productreview', e.target.value)} />
                    {/* WHERE YOU GO TO REPLY, which is not where a client goes
                        to write. The write links open a review box; replying
                        happens in the business dashboard, behind our own login.
                        Blank falls back to that dashboard's front door. */}
                    <input value={one.googleReplies || ''} placeholder="Where you reply on Google (optional)"
                      className="w-full rounded-lg border border-field px-3 py-2 text-[12.8px] bg-card text-ink"
                      onChange={e => set('googleReplies', e.target.value)} />
                    <input value={one.productreviewReplies || ''} placeholder="Where you reply on ProductReview (optional)"
                      className="w-full rounded-lg border border-field px-3 py-2 text-[12.8px] bg-card text-ink"
                      onChange={e => set('productreviewReplies', e.target.value)} />
                  </div>
                </div>
              )
            })}
            {/* A BUTTON WITH NOWHERE TO GO IS NOT DRAWN. A brand with no link
                here simply does not show that button on the thank-you screen,
                rather than sending a client to a dead page. */}
            <p className="text-[11.5px] text-faint">
              The first two are where a client goes to write. A brand with no link there shows no
              button for it. The second two are where <b>you</b> go to answer a review &mdash;
              leave them blank and &ldquo;Reply on Google&rdquo; opens the dashboard front door
              instead of your own listing.
            </p>
          </div>
        </div>

        </>
      )}
      {pane === 'targets' && <PipelineTargets />}
      {pane === 'something-wrong' && <SomethingWrongList />}
      {pane === 'review-email' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Portfolio review email</h2>
        <ReviewEmailCopy />
      </section>
      )}
      {pane === 'ai' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />AI expenses</h2>
        <AiExpenses />
      </section>
      )}
      {/* WHO SHARES A DEAL - ITS OWN ENTRY IN THE MENU.
          27 Oct 2026. It shipped inside the Commission library pane, which is
          the OPPOSITE thing - that is what the banks pay US, this is money
          going out. Fabio went looking for it and could not find it: "where in
          that phots shows commission library???". Fair. It has its own name in
          the menu now, and each heading still says which direction it is. */}
      {pane === 'splits' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Commission splits &mdash; what we pay out</h2>
        <CommissionSplits />
      </section>
      )}
      {pane === 'commissions' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Commission library &mdash; what the banks pay us</h2>
        <CommissionLibrary />
      </section>
      )}
      {pane === 'compliance' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Compliance AI Style Notes</h2>
        <div className="border border-[#EDE7DD] rounded-xl p-5 bg-card">
          <p className="text-[11.5px] text-faint mb-3">Corrections and preferences you've given before, fed into every future Compliance AI generation across all deals — e.g. "Always mention offset account benefits" or "Keep the deposit comment to one sentence, no exceptions."</p>
          <div className="flex flex-col gap-2 mb-3">
            {complianceStyleNotes.map((note, i) => (
              <div key={i} className="flex items-center gap-2 text-sm bg-gray-50 rounded-lg px-3 py-2">
                <span className="flex-1">{note}</span>
                <button onClick={() => setComplianceStyleNotes(prev => prev.filter((_, idx) => idx !== i))} className="text-xs text-[#C9C1B4] hover:text-red-400">✕</button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input className="flex-1 text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={newStyleNote} onChange={e => setNewStyleNote(e.target.value)} placeholder="Add a style note..." onKeyDown={e => { if (e.key === 'Enter' && newStyleNote.trim()) { setComplianceStyleNotes(prev => [...prev, newStyleNote.trim()]); setNewStyleNote('') } }} />
            <button onClick={() => { if (newStyleNote.trim()) { setComplianceStyleNotes(prev => [...prev, newStyleNote.trim()]); setNewStyleNote('') } }} className="text-[12.5px] font-semibold text-[#0E8FCB] bg-card border border-[#BFE6F9] rounded-lg px-4 py-2 hover:bg-[#EAF7FE] transition">Add</button>
          </div>
        </div>
      </section>
      )}
      {pane === 'compliance' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Lending Options AI Style Notes</h2>
        <div className="border border-[#EDE7DD] rounded-xl p-5 bg-card">
          <p className="text-[11.5px] text-faint mb-3">The same idea for the LO recommendation paragraph. Kept apart from the Compliance notes on purpose — a correction about how a recommendation should read has no business changing a Compliance answer.</p>
          <div className="flex flex-col gap-2 mb-3">
            {loStyleNotes.map((note, i) => (
              <div key={i} className="flex items-center gap-2 text-sm bg-gray-50 rounded-lg px-3 py-2">
                <span className="flex-1">{note}</span>
                <button onClick={() => setLoStyleNotes(prev => prev.filter((_, idx) => idx !== i))} className="text-xs text-[#C9C1B4] hover:text-red-400">✕</button>
              </div>
            ))}
            {loStyleNotes.length === 0 && <p className="text-[11.5px] text-faint">None yet.</p>}
          </div>
          <div className="flex gap-2">
            <input className="flex-1 text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={newLoStyleNote} onChange={e => setNewLoStyleNote(e.target.value)} placeholder="Add a style note..." onKeyDown={e => { if (e.key === 'Enter' && newLoStyleNote.trim()) { setLoStyleNotes(prev => [...prev, newLoStyleNote.trim()]); setNewLoStyleNote('') } }} />
            <button onClick={() => { if (newLoStyleNote.trim()) { setLoStyleNotes(prev => [...prev, newLoStyleNote.trim()]); setNewLoStyleNote('') } }} className="text-[12.5px] font-semibold text-[#0E8FCB] bg-card border border-[#BFE6F9] rounded-lg px-4 py-2 hover:bg-[#EAF7FE] transition">Add</button>
          </div>
        </div>
      </section>
      )}
      {pane === 'compliance' && (
      <section className="mb-10">
        <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] mb-4 flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Open Flags {complianceFlags.length > 0 && <span className="bg-chase-bg text-chase rounded-full px-2 py-0.5 ml-1">{complianceFlags.length}</span>}</h2>
        <div className="border border-[#EDE7DD] rounded-xl p-5 bg-card">
          <p className="text-[11.5px] text-faint mb-3">Issues flagged by the team on live deals, from both Compliance and Lending Options. Promote a flag to turn it into a permanent Style Note applied to every future generation, or dismiss it if it doesn't need to become a standing rule.</p>
          {loadingFlags ? (
            <p className="text-[11.5px] text-faint">Loading...</p>
          ) : complianceFlags.length === 0 ? (
            <p className="text-[11.5px] text-faint">No open flags.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {complianceFlags.map((flag) => (
                <div key={flag.id} className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11.5px] font-medium text-muted">
                      <span className={`text-[9.5px] font-bold uppercase tracking-[.05em] rounded-full px-2 py-[1px] border mr-1.5 ${flag.stage === 'lo' ? 'bg-[#EAF7FE] border-[#BFE6F9] text-[#0E8FCB]' : 'bg-page border-line text-muted'}`}>
                        {flag.stage === 'lo' ? 'LO' : 'Compliance'}
                      </span>
                      {flag.field_label} — {flag.deals?.deal_name || 'Unknown deal'}
                    </span>
                    <span className="text-[10px] text-[#C9C1B4]">{flag.flagged_by} · {new Date(flag.created_at).toLocaleDateString('en-AU', { timeZone: OFFICE })}</span>
                  </div>
                  <p className="text-sm mb-2">{flag.note}</p>
                  <div className="flex gap-2">
                    <button onClick={() => promoteFlag(flag)} className="text-[11.5px] bg-ink text-page rounded-lg px-3 py-1.5 hover:opacity-90">
                      Promote to {flag.stage === 'lo' ? 'LO' : 'Compliance'} Style Note
                    </button>
                    <button onClick={() => dismissFlag(flag.id)} className="text-[11.5px] text-faint hover:text-ink">Dismiss</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      )}
      {pane === 'people' && (
      <section className="mb-10">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-[10px] font-semibold text-faint uppercase tracking-[0.09em] flex items-center gap-2"><span className="w-[5px] h-[5px] rounded-full bg-info inline-block shrink-0" />Credit Team</h2>
        </div>
        <p className="text-[11.5px] text-faint mb-4">Manage who's on the credit team and which brokers' deals each person covers. This drives automatic allocation when a deal is sent to the credit team.</p>
        {creditTeamError && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-600 mb-4">{creditTeamError}</div>
        )}
        {loadingCreditTeam ? (
          <div className="text-[13px] text-faint">Loading credit team...</div>
        ) : (
          <>
            {creditOfficers.map((officer) => (
              <div key={officer.id} className="border border-[#EDE7DD] rounded-xl p-5 mb-4 bg-card">
                <div className="flex justify-between items-start mb-4">
                  <input className="font-semibold text-ink flex-1 border border-line rounded-lg px-3 py-2 focus:outline-none focus:border-brand" value={officer.name} onChange={(e) => updateCreditOfficerName(officer.id, e.target.value)} placeholder="Credit officer name" />
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-[11.5px] text-muted cursor-pointer">
                      <input type="checkbox" checked={officer.active} onChange={(e) => toggleCreditOfficerActive(officer.id, e.target.checked)} />
                      Active
                    </label>
                    <button onClick={() => removeCreditOfficer(officer.id)} className="text-[11.5px] text-faint hover:text-[#C4553B] transition">Remove</button>
                  </div>
                </div>
                <div className="mb-3">
                  <label className="text-[11px] font-semibold text-faint block mb-1">Linked portal account (used for assignment notification emails)</label>
                  <select className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={officer.userId || ''} onChange={(e) => linkCreditOfficerUser(officer.id, e.target.value)}>
                    <option value="">— not linked —</option>
                    {userProfiles.map(p => <option key={p.id} value={p.id}>{p.full_name} ({p.email})</option>)}
                  </select>
                  {!officer.userId && <p className="text-xs text-chase mt-1">⚠ No portal account linked — this person won't receive assignment emails until linked.</p>}
                </div>
                <div className="mb-3">
                  <label className="text-[11px] font-semibold text-faint block mb-1">Direct phone number</label>
                  <input className={`w-full text-[13px] border rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand ${officer.phone ? 'border-line' : 'border-dashed border-field-line bg-page'}`}
                    value={officer.phone || ''} placeholder="e.g. 0412 345 678"
                    onChange={(e) => updateCreditOfficerPhone(officer.id, e.target.value)} />
                  {!officer.phone && (
                    <p className="text-xs text-chase mt-1">
                      ⚠ Needed before broker notes can be generated on this person&rsquo;s deals — it is the number
                      the lender&rsquo;s assessor is told to call.
                    </p>
                  )}
                </div>
                <div className="mb-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-faint block mb-1">On leave from</label>
                    <input type="date" className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={officer.onLeaveFrom || ''} onChange={(e) => updateCreditOfficerLeave(officer.id, 'onLeaveFrom', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-faint block mb-1">Until</label>
                    <input type="date" className="w-full text-[13px] border border-line rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-brand" value={officer.onLeaveUntil || ''} onChange={(e) => updateCreditOfficerLeave(officer.id, 'onLeaveUntil', e.target.value)} />
                  </div>
                  {officer.onLeaveFrom && officer.onLeaveUntil && (
                    <p className="text-xs text-info col-span-2">🏖 Excluded from auto-allocation between {officer.onLeaveFrom} and {officer.onLeaveUntil}</p>
                  )}
                </div>
                <label className="text-[11px] font-semibold text-faint block mb-2">Covers deals for:</label>
                <div className="flex flex-wrap gap-2">
                  {brokerList.map((b) => {
                    const slug = b.key
                    const covers = officer.brokers.some(x => String(x).toLowerCase() === slug)
                    return (
                      <button key={b.key} onClick={() => toggleBrokerCoverage(officer.id, slug)}
                        className={`px-3 py-1.5 rounded-full text-[11.5px] font-medium border transition-colors ${covers ? 'bg-ink border-ink text-page' : 'border-line text-muted hover:bg-page hover:text-ink'}`}>
                        {slug}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
            <button onClick={addCreditOfficer} className="text-[12.5px] font-semibold text-[#0E8FCB] bg-card border border-[#BFE6F9] rounded-lg px-4 py-2 hover:bg-[#EAF7FE] transition">+ Add credit officer</button>
          </>
        )}
      </section>
      )}
    </div>
  )
}
