'use client'
import { createSupabaseBrowser } from '@/lib/supabase-browser'
import { checkedWrite } from '@/lib/checked-write'
import { loanNow } from '@/lib/the-loan-now'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { copyHtmlAndPlain } from '@/lib/rich-text'
import { USUAL_VALUATION, USUAL_TELL_US } from '@/lib/conditional-approval-email'
import { outstandingFromDeal } from '@/lib/documents-outstanding'
import { type DocRow } from '@/lib/document-progress'
import { SENT_WITH } from '@/lib/offer-accepted-email'
import { menuFor, menuToBrowse, lastSent, templateById, SENT_FROM_ITS_OWN_STEP,
  type MenuItem, type TemplateId } from '@/lib/milestone-emails'
import { useSender } from '@/app/(app)/templates/useSender'
import { SenderPanel, BrandPanel } from '@/app/(app)/templates/TemplateFields'
import MissingFigures from '@/components/MissingFigures'
import { useBackdropClose } from '@/components/useBackdropClose'
import { OFFICE } from '@/lib/same-date-everywhere'

// THE CLIENT EMAILS A DEAL CAN SEND.
//
// IN THE HEADER, BEHIND ONE WORD, AND OUTSIDE THE LOCK.
// one-inside-the-deal-v4.html: an envelope in the header opening "Send to the
// client". It was a full width row of buttons above the tabs - the widest
// thing on the page, saying nothing on most days.
//
// OUTSIDE THE LOCK, like the documents beside it. Telling a
// client their loan is approved is not a stage of the deal - it happens when the
// bank says so, whatever tab anybody is looking at, and a lodged deal is exactly
// when a formal approval goes out. The same mistake the PDFs made is not made
// twice; see components/DealDocuments.tsx.
//
// WHAT IS NOT READY IS STILL LISTED, greyed, with the reason on it. A button
// that has disappeared is a question somebody has to ask; a greyed one with
// "not formally approved yet" on it is an answer.
//
// THE BROWSER NEVER POSTS THE EMAIL. It posts the deal, the ticks, the free text
// and the bank's letter. The server loads the deal again and rebuilds the email
// from the same function this preview called - so a stale tab, a half-saved
// figure, or somebody with a developer console cannot change a dollar of what
// goes out. See app/api/send-milestone-email/route.ts.

type Block = { key: string; label: string; on: boolean; by: string; why: string }

type Preview = {
  subject: string
  html: string
  // Whether the portal's own mail provider will carry the SalesTrekker copy.
  filesItself?: boolean
  // Where to file it by hand when it will not. See lib/files-itself-in-salestrekker.ts.
  filingAddress?: string
  blocks: Block[]
  problems: string[]
  to: string[]
  cc: string[]
  copyDropped: string[]
  testDeal: boolean
  redirected: boolean
  state: string | null
  // OFF THE TEMPLATE RECORD, NOT GUESSED HERE. The screen used to assume every
  // one of these carries a bank letter and is signed by whoever is logged in.
  // Both are properties of the template, and both now arrive with the preview -
  // see lib/milestone-emails.ts and the route that reads it.
  letterRequired: boolean
  picksSender: boolean
  /** Picks the trading name only - see picksBrand in lib/milestone-emails.ts. */
  picksBrand?: boolean
  /** The brand this deal's broker is ticked for - see brandForDeal in the API route. */
  dealBrand?: string
  /** Everyone who can be introduced, settlements first. */
  /** Who is ticked right now. */
  // Empty unless the chosen broker has no login linked, and so no email or
  // mobile for the signature. Said on screen rather than discovered in a sent
  // email.
  senderNote: string
  senderName: string
}

export default function MilestoneEmails({ deal, onUpdated }: {
  deal: any
  me?: any
  onUpdated?: (patch: any) => void
}) {
  const [open, setOpen] = useState<TemplateId | null>(null)
  const [listOpen, setListOpen] = useState(false)

  // ARRIVING FROM SOMEWHERE ELSE WITH ONE ALREADY IN MIND.
  //
  // 21 Oct 2026. The offer accepted step ends with "write the offer accepted
  // email", and the honest way to do that is to open THIS menu on THAT
  // template rather than to build a second copy of the email over there.
  //
  // Read once, from the address bar, and only for a template that exists. A
  // link somebody edited by hand opens the menu and nothing else.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const want = new URLSearchParams(window.location.search).get('email')
    if (!want || !templateById(want as TemplateId)) return
    setOpen(want as TemplateId)
    // Taken out of the address so a reload does not reopen it, and so the back
    // button goes back to the deal rather than to the same email again.
    const url = new URL(window.location.href)
    url.searchParams.delete('email')
    window.history.replaceState({}, '', url.toString())
  }, [])
  const box = useRef<HTMLDivElement | null>(null)
  // THE BROWSABLE LIST, NOT THE WHOLE ONE. The offer accepted email is sent
  // from the step that asks for its figures and nowhere else - see
  // SENT_FROM_ITS_OWN_STEP in lib/milestone-emails.ts. Opening it directly,
  // which is what that step's link does, still works: this filters the menu,
  // not the screen.
  const menu = menuToBrowse(deal)

  // The menu shuts on a click anywhere else and on Escape. A menu you cannot
  // get out of without picking something is worse than no menu.
  useEffect(() => {
    if (!listOpen) return
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setListOpen(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setListOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [listOpen])

  return (
    <div ref={box} className="relative">
      {/* THE ONE FILLED BUTTON IN THE DEAL'S HEAD, and it is the blue the rest
          of that box wears - deal-page-stages.html, 16 Nov 2026. It was solid
          black, which made it the loudest thing on the page and said nothing
          about what it does. */}
      <button onClick={() => setListOpen(o => !o)} aria-expanded={listOpen} aria-haspopup="menu"
        className="bt" data-main style={{ ['--c' as any]: 'var(--color-info)' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 5L2 7" />
        </svg>
        <span className="whitespace-nowrap">Client emails</span>
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor"
             strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={listOpen ? 'M12 10L8 6l-4 4' : 'M4 6l4 4 4-4'} />
        </svg>
      </button>

      {listOpen && (
        <div role="menu"
          className="absolute right-0 top-[calc(100%+6px)] z-30 min-w-[340px] max-w-[420px]
            bg-card border border-card-line rounded-xl shadow-lg p-1.5">
          <div className="text-[9px] font-bold tracking-[.07em] uppercase text-faint px-2.5 py-1.5">
            Send to the client
          </div>
          {menu.map(item => (
            <MenuButton key={item.id} item={item}
              onOpen={() => { setListOpen(false); setOpen(item.id) }} />
          ))}
          {/* WHERE THE OTHER SIX ARE - 22 Nov 2026.
              Ellesse, after a week on the portal: "I couldn't find where the
              six client email templates are located?"
              She was looking for the six in SENT_FROM_ITS_OWN_STEP. They are
              kept out of this menu on purpose: each reads figures off the step
              it belongs to - the settlement date, the outstandings, the
              lender's own answers - and sent from a menu they would quietly
              fall back to whatever the deal happened to hold. That is how the
              offer accepted email once quoted a product nobody had typed.
              The reason was sound and nothing anywhere said it, so somebody
              spent a week hunting. It is one line and it names all six. */}
          <div className="mt-1 border-t border-line-soft bg-page rounded-b-[10px] px-2.5 py-2">
            <p className="m-0 text-[11px] leading-relaxed text-muted">
              <b className="text-body">The other six are sent from their own step.</b>{' '}
              {SENT_FROM_ITS_OWN_STEP.map(id => templateById(id)?.name)
                .filter(Boolean).join(', ')}{' '}
              each read figures off the step they belong to, so they are sent from there
              rather than from here.
            </p>
          </div>
        </div>
      )}

      {open && (
        <SendScreen deal={deal} templateId={open} onClose={() => setOpen(null)}
          onSent={(patch) => { onUpdated?.(patch); setOpen(null) }} />
      )}
    </div>
  )
}

function MenuButton({ item, onOpen }: { item: MenuItem; onOpen: () => void }) {
  // Not yet is a statement, not a button. It says what the deal is waiting for.
  if (item.state === 'not_yet') {
    return (
      <span className="block w-full px-2.5 py-2 text-[12px] text-faint" title={item.note}>
        {item.name} <span className="text-[11px]">— {item.note}</span>
      </span>
    )
  }
  const ready = item.state === 'ready'
  return (
    <button onClick={onOpen}
      className={`w-full text-left rounded-lg px-2.5 py-2 text-[12px] transition ${ready
        ? 'font-semibold text-ink bg-info-bg hover:opacity-90'
        : 'font-medium text-muted hover:bg-page hover:text-ink'}`}>
      {item.name}
      <span className={`ml-1.5 text-[11px] font-normal ${ready ? 'text-white/60' : 'text-faint'}`}>
        {item.note}
      </span>
    </button>
  )
}

// --- the send screen -------------------------------------------------------

// EXPORTED, so the Templates page opens THIS screen rather than growing its own.
//
// Fabio asked for the milestone emails on the Templates page as well as on the
// deal, and the tempting shortcut is a second screen over there. It would drift:
// the one on the deal would get the next fix and the other would keep the bug,
// which is the mistake this codebase has paid for more than once. One screen,
// two doors into it.
export function SendScreen({ deal, templateId, onClose, onSent }: {
  deal: any
  templateId: TemplateId
  onClose: () => void
  onSent: (patch: any) => void
}) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  const [extra, setExtra] = useState('')
  // True while what is on screen was built from older answers than the ones in
  // the form. See the note in load().
  const [stale, setStale] = useState(false)
  const [expiry, setExpiry] = useState('')
  const [insuranceAmount, setInsuranceAmount] = useState('')
  // THE OFFER ACCEPTED EMAIL'S OWN FOUR CHOICES. Everything else on this
  // screen comes off the deal; these are the things only a person knows.
  const [valuation, setValuation] =
    useState<'desktop' | 'full_at_price' | 'full' | 'short' | 'none'>('desktop')
  // WHAT IT CAME BACK AT, where it came back short. Only asked for, and only
  // sent, on that one answer - see the box below the buttons.
  const [valuationAmount, setValuationAmount] = useState('')
  // TICKS, NOT A SENTENCE. See SENT_WITH in lib/offer-accepted-email.ts and
  // the rule in lib/emails-survive-the-lock.test.ts: a browser must not be
  // able to put words into a client email.
  const [sentWith, setSentWith] = useState<Record<string, boolean>>({ contract: true })
  const [businessDays, setBusinessDays] = useState('2')
  const [fixedTerm, setFixedTerm] = useState('2')
  // Which of the deal's outstanding documents to chase in THIS email. Keyed by
  // the document's own key, so the list and the email cannot drift apart.
  const [chasing, setChasing] = useState<Record<string, boolean>>({})
  const isOfferAccepted = templateId === 'offer_accepted'
  // THE CONDITIONAL APPROVAL IS TWO LISTS AND TWO DATES.
  //
  // 1 Dec 2026. The email shipped on 30 November with nothing on the screen to
  // fill it and nothing in the send path to build it - so choosing it sent a
  // pre-approval. This is the screen half.
  //
  // TYPED, NOT TICKED. Fabio, 30 Nov: "make sure we can change wording on
  // conditions." A lender's conditions are whatever that lender wrote, so the
  // portal offers the sentence that is on nearly every one and then gets out of
  // the way. One line each, blank lines ignored.
  const isConditional = templateId === 'conditional_approval'
  // WHAT WE ARE STILL WAITING ON, OFF THE DOCUMENTS TAB - the same list the
  // deal is already chasing, so the email does not become a second place to
  // keep it. Edited freely from there.
  const conditionalNeeds = useMemo(() => {
    if (!isConditional) return ''
    const docs = outstandingFromDeal(deal)
      .map((d: any) => String(d.label || '').trim())
      .filter(Boolean)
    return [...docs, USUAL_TELL_US].join('\n')
  }, [deal, isConditional])
  const [conditions, setConditions] = useState('')
  const [clientNeeds, setClientNeeds] = useState('')
  const [financeDate, setFinanceDate] = useState('')
  // Filled in once, when the template is chosen, and never again - otherwise a
  // rebuild would wipe out whatever somebody had just typed over the top.
  const seeded = useRef('')
  useEffect(() => {
    if (!isConditional || seeded.current === templateId) return
    seeded.current = templateId
    setConditions(USUAL_VALUATION)
    setClientNeeds(conditionalNeeds)
  }, [isConditional, templateId, conditionalNeeds])

  const asList = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean)
  const isFormalApproval = templateId === 'formal_approval'
  // THE RATE THIS EMAIL CONFIRMS.
  //
  // 3 Nov 2026. Fabio: "the RBA increased rates and we need to change rates,
  // or we had to reprice it. I need that to be an editable field in the formal
  // approval template."
  //
  // It is editable, and it is NOT a box that only this email can see. Typing
  // here writes offer_rate on the deal - the same column the offer accepted
  // step writes - and the email is then rebuilt by the server from the record.
  // A rate that lives inside one email is a rate the next email contradicts,
  // and every figure on these screens is read off the deal for that reason.
  const [rateSaving, setRateSaving] = useState(false)
  const [rateProblem, setRateProblem] = useState('')
  const [rateNow, setRateNow] = useState<string>(String(loanNow(deal).rate || ''))
  // WHAT IS ON THE DEAL, AS FAR AS THIS SCREEN KNOWS.
  //
  // Not loanNow(deal) every time: the `deal` this screen was handed is a copy
  // from before the save, so comparing against it would make the second edit
  // in a row look unchanged and quietly skip the write.
  const [rateSaved, setRateSaved] = useState<string>(String(loanNow(deal).rate || ''))

  async function saveRate(typed: string) {
    const cleaned = String(typed ?? '').replace(/[^0-9.]/g, '')
    setRateNow(cleaned)
    // Unchanged is not a write. A blur on the way past must not touch the deal.
    if (cleaned === rateSaved) { setRateProblem(''); return }
    setRateSaving(true)
    const problem = await checkedWrite(
      createSupabaseBrowser().from('deals')
        .update({ offer_rate: cleaned || null }).eq('id', deal.id),
      'The rate')
    setRateSaving(false)
    setRateProblem(problem || '')
    if (problem) return
    setRateSaved(cleaned)
    // THE PREVIEW IS REBUILT, NOT PATCHED FROM HERE.
    //
    // The route reads the deal by id and composes the email from the record,
    // so one more build is the whole of it. onSent() is not called: that is
    // what the parent listens to in order to CLOSE this screen, and a saved
    // rate must not shut the dialog somebody is still working in.
    load()
  }
  // Read off the deal, never retyped. groupLabel is whose it is - "Margot" -
  // and detail is why we want it.
  const outstanding: DocRow[] = useMemo(
    () => isOfferAccepted ? outstandingFromDeal(deal) : [], [deal, isOfferAccepted])
  // KEYS ONLY, NEVER THE WORDS. The route reads the same outstanding list off
  // the deal and takes the wording from there - see the rule in
  // lib/emails-survive-the-lock.test.ts.
  // THE TICKS, AND NOTHING THAT CARRIES THE DEAL WITH THEM.
  //
  // 22 Nov 2026. THIS is why the preview stopped rebuilding. Camille: "Ive got
  // full val but its saying come back at purchase price. Ive got 4 days its
  // still picking 2 days. And the anything else is not populating." All three
  // were the screen's opening values, on an email she had changed three times.
  //
  // This line filtered the ticked keys through `outstanding`, which is memoised
  // on the `deal` OBJECT. The deal page hands this component a fresh deal
  // object on every one of its renders - autosave, presence, a keystroke in
  // another box - so `outstanding` was a new array each time, so `docKeys` was,
  // so `load` was, so the effect below cleared its 250ms timer and started a
  // new one. Renders come faster than 250ms while anybody is typing, so the
  // timer never reached the end and the fetch never ran.
  //
  // The FIRST preview landed, at mount. Nothing after it ever did. No error,
  // no red line, nothing to see - the email just quietly stayed as it was while
  // the form moved on without it.
  //
  // The filter was only dropping keys for documents no longer outstanding, and
  // the route already does exactly that - see offerAcceptedChoices, which reads
  // the outstanding list off the deal and keeps only the keys that match. So
  // the ticks go up on their own and the deal stays out of this chain.
  const docKeys = useMemo(
    () => Object.keys(chasing).filter(k => chasing[k]),
    [chasing])
  const sentWithKeys = useMemo(
    () => SENT_WITH.filter(x => sentWith[x.key]).map(x => x.key), [sentWith])
  // MORE THAN THE LETTER. 1 Dec 2026, from settlements: "documents the
  // customer needs to sign, or discharge forms re-sent if they haven't been
  // signed." The API has taken a list since it was written - form.getAll('file')
  // with one 3.5MB cap across the lot - and only this picker was holding it to
  // one. The lender's letter, where one is required, is simply the first of
  // them, so there is no second control and nothing new to explain.
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  // Set once the client's copy has gone, so the footer can offer the
  // filing step. 27 Oct 2026.
  const [sent, setSent] = useState(false)
  const [filed, setFiled] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  // HOW MUCH OF THE 600px EMAIL FITS. Measured rather than assumed, so the
  // preview shrinks on a laptop and sits at 100% on a wide screen - see the
  // note on the preview column below.
  const frameRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => setScale(Math.min(1, (frame.clientWidth || 600) / 600))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(frame)
    return () => ro.disconnect()
  }, [])

  // WHO IT GOES OUT AS. The same hook and the same panel the Templates page
  // forms use, so there is one Sending as box in the portal rather than two
  // that drift. It loads on every template rather than only the ones that show
  // it, because a hook cannot be called conditionally - two small selects, and
  // the alternative is lifting its state out through callbacks and a loop.
  // See app/(app)/templates/useSender.ts.
  // WHOSE DEAL IT IS, not whoever was last picked in this browser.
  // 27 Oct 2026 - see the note on useSender.
  const sender = useSender('sf_milestone_sender_v1', deal?.assigned_broker, preview?.dealBrand || '')
  const picksSender = Boolean(preview?.picksSender)
  // THE BRAND IS A SEPARATE DECISION FROM THE SENDER. Without this the brand
  // never reached the API for any template but the final check-in, so every
  // settlement email went out as the default - see picksBrand in
  // lib/milestone-emails.ts.
  const picksBrand = Boolean(preview?.picksBrand)

  const brokerKey = picksSender ? sender.brokerKey : ''
  const brandId = (picksSender || picksBrand) ? sender.brandId : ''
  const calendly = picksSender ? sender.calendlyUrl : ''

  const already = lastSent(deal, templateId)
  const isExtension = templateId === 'preapproval_extension'

  // WHETHER A LETTER IS WANTED AT ALL. Off the template record, by way of the
  // preview - true until the preview lands, so the screen can never flash a
  // Send button that is about to be refused by the server.
  const wantsLetter = preview ? preview.letterRequired !== false : true

  const load = useCallback(async () => {
    setErr('')
    const qs = new URLSearchParams({
      dealId: deal.id, template: templateId,
      overrides: JSON.stringify(overrides), extra, expiry, insuranceAmount,
      valuation, businessDays, fixedTerm, valuationAmount,
      sentWith: JSON.stringify(sentWithKeys),
      documents: JSON.stringify(docKeys),
      conditions: JSON.stringify(asList(conditions)),
      clientNeeds: JSON.stringify(asList(clientNeeds)),
      financeDate,
      // The preview cannot see the file picker's contents, so it says what the
      // send will say: a letter is attached only once one actually is.
      letterAttached: files.length > 0 ? 'yes' : 'no',
      // Ignored by the route for a template that does not pick its sender.
      brokerKey, brandId, calendly,
    })
    try {
      const res = await fetch(`/api/send-milestone-email?${qs.toString()}`)
      const json = await res.json()
      // A PREVIEW THAT FAILED TO REBUILD IS NOT THE EMAIL - 22 Nov 2026.
      //
      // Camille: "Ive got full val but its saying come back at purchase price.
      // Ive got 4 days its still picking 2 days. And the anything else is not
      // populating." Every one of those three was the screen's OPENING state -
      // desktop, 2 days, an empty box - so the email she was reading had been
      // built before she touched anything and had not been rebuilt since.
      //
      // This used to set a small error line and return, leaving the previous
      // email on screen looking exactly as current as it had a second ago.
      // Nothing said it was out of date and Send still worked, so the way to
      // send the wrong email was to have one failed refresh and not notice.
      if (!res.ok) {
        setErr(json?.error || 'The preview could not be built.')
        setStale(true)
        return
      }
      setPreview(json)
      setStale(false)
    } catch (e: any) {
      setErr(`The preview could not be built — ${e?.message || 'network error'}.`)
      setStale(true)
    }
  }, [deal.id, templateId, overrides, extra, expiry, insuranceAmount, brokerKey, brandId, calendly,
      valuation, sentWithKeys, businessDays, fixedTerm, docKeys,
      conditions, clientNeeds, financeDate, files.length,
      valuationAmount])

  // Redrawn as you tick. Typing is debounced so the free text box does not
  // rebuild the email on every keystroke.
  //
  // AND IT CANNOT BE STARVED BY A RE-RENDER - 22 Nov 2026. The debounce used to
  // restart whenever `load` changed identity, which a parent re-render could
  // cause without a single answer changing. The timer is keyed on the ANSWERS
  // now, so a page that re-renders twenty times while somebody types does not
  // postpone the rebuild twenty times. See the note on docKeys above.
  const latest = useRef(load)
  latest.current = load
  const answers = JSON.stringify([
    deal.id, templateId, overrides, extra, expiry, insuranceAmount,
    brokerKey, brandId, calendly, valuation, sentWithKeys, businessDays,
    fixedTerm, docKeys, valuationAmount, conditions, clientNeeds, financeDate, files.length,
  ])
  useEffect(() => {
    const t = setTimeout(() => { latest.current() }, 250)
    return () => clearTimeout(t)
  }, [answers])

  // ONE PASTE, AND THE CARD HAS IT.
  //
  // The same two steps the BC and the lending options take: put the email on
  // the clipboard, then hand the browser a mailto. Outlook opens already
  // addressed with the subject filled in, and the person pastes.
  //
  // The clipboard write happens FIRST. Handing the browser a mailto: can cut
  // short whatever is still in flight - lib/the-lo-marks-itself-sent.test.ts
  // exists because of exactly that, on this same pattern.
  async function fileItByHand() {
    const to = String(preview?.filingAddress || '')
    if (!to) return
    try { await copyHtmlAndPlain(preview?.html || '') } catch { /* the mailto still opens */ }
    setFiled(true)
    const subject = `${preview?.subject || ''} — ${deal.deal_name || ''}`.trim()
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}`
  }

  async function send() {
    // Only the three that say "please find attached" - see the template record.
    if (wantsLetter && !files.length) { setErr('Attach the lender’s letter first.'); return }
    setBusy(true); setErr(''); setDone('')
    try {
      const body = new FormData()
      body.set('dealId', deal.id)
      body.set('template', templateId)
      body.set('overrides', JSON.stringify(overrides))
      body.set('extra', extra)
      body.set('expiry', expiry)
      body.set('insuranceAmount', insuranceAmount)
      body.set('valuation', valuation)
      body.set('valuationAmount', valuationAmount)
      body.set('sentWith', JSON.stringify(sentWithKeys))
      body.set('businessDays', businessDays)
      body.set('fixedTerm', fixedTerm)
      body.set('documents', JSON.stringify(docKeys))
      body.set('conditions', JSON.stringify(asList(conditions)))
      body.set('clientNeeds', JSON.stringify(asList(clientNeeds)))
      body.set('financeDate', financeDate)
      body.set('brokerKey', brokerKey)
      body.set('brandId', brandId)
      body.set('calendly', calendly)
      // Appended one at a time, under the same name. The API reads them with
      // getAll, so the order here is the order they arrive attached.
      for (const f of files) body.append('file', f)
      const res = await fetch('/api/send-milestone-email', { method: 'POST', body })
      const json = await res.json()
      if (!res.ok) { setErr(json?.error || 'The send was refused.'); return }
      // The deal now has one more entry in emails_sent. The page is told rather
      // than reloaded, so the button underneath says "sent" immediately.
      onSent({
        emails_sent: [...(Array.isArray(deal.emails_sent) ? deal.emails_sent : []), {
          template: templateId, at: new Date().toISOString(), by: 'you',
          to: preview?.to || [], cc: json.cc || [], attached: files.length > 0,
        }],
      })
      setSent(true)
      setDone(json.warning || '')
    } catch (e: any) {
      setErr(`The send failed — ${e?.message || 'network error'}.`)
    } finally {
      setBusy(false)
    }
  }

  const blocks = preview?.blocks || []
  const isOn = (b: Block) => (b.key in overrides ? overrides[b.key] : b.on)

  // A DRAG THAT ENDS OUTSIDE IS NOT A CLICK OUTSIDE.
  //
  // Both ends of the click have to be on the dark backdrop. Selecting text in
  // a box and letting go a few pixels past the edge of the panel used to shut
  // this screen and throw away everything typed into it - see
  // components/useBackdropClose.ts for why the browser does that.
  const backdrop = useBackdropClose(onClose)

  return (
    <div className="fixed inset-0 z-50 bg-black/30 flex items-start justify-center p-4 overflow-auto"
         {...backdrop}>
      <div className="bg-card rounded-xl border border-[#E3E6E8] shadow-lg w-full max-w-[1180px] mt-6"
           onClick={e => e.stopPropagation()}>

        <div className="border-b border-[#EEF0F2] bg-[#FAFAF8] px-5 py-3 flex items-baseline gap-2 flex-wrap rounded-t-xl">
          <b className="text-[14px]">{titleOf(templateId)}</b>
          <span className="text-[11.5px] text-faint">{deal.deal_name || ''}</span>
          {already && (
            <span className="text-[11.5px] text-chase ml-auto">
              Already sent {new Date(already.at).toLocaleDateString('en-AU', { timeZone: OFFICE })}{already.by ? ` by ${already.by}` : ''} — this would be another one.
            </span>
          )}
        </div>

        {/* WHAT IS MISSING, AT THE TOP OF THE SCREEN.
          *
          * 9 Nov 2026. This used to be a red line at the BOTTOM, under the whole
          * preview, and Fabio scrolled a formal approval without ever reaching
          * it: "this one doesn't have the breakdown of the purchase numbers and
          * for some reason I can't add the loan amount on it." The portal had
          * told him. Nobody gets to the bottom of a preview.
          *
          * It carries the boxes as well, because naming a missing figure and
          * then leaving somebody to find which screen owns it is half a message
          * - and on a deal with no borrowing capacity there is no screen to send
          * them to. */}
        {/* load(), not onSent() - onSent is what closes this screen, and a saved
          * figure must not shut the dialog somebody is still working in. The same
          * reason saveRate() calls load() further down. */}
        <MissingFigures deal={deal} templateId={templateId} onSaved={() => load()} />

        <div className="flex flex-wrap items-stretch">
          {/* --- what goes in ------------------------------------------- */}
          <div className="flex-1 min-w-[330px] basis-[400px] p-4 border-r border-[#F2F4F5]">
            <Shout>Going to</Shout>
            <div className="border border-[#E3E6E8] rounded-lg px-2.5 py-2 text-[12.5px] flex flex-wrap gap-1.5 items-center">
              {(preview?.to || []).map(a => (
                <span key={a} className="bg-[#F2F4F5] rounded px-1.5 py-0.5 text-[11.5px] text-[#3F4650]">{a}</span>
              ))}
              {!preview?.to?.length && <span className="text-[11.5px] text-faint">nobody on file</span>}
            </div>
            {!!preview?.cc?.length && (
              <p className="mt-1.5 text-[11px] text-faint">Copied: {preview.cc.join(', ')}</p>
            )}
            {preview?.redirected && (
              <p className="mt-1.5 text-[11px] text-chase">
                This is a test deal, so it comes to you instead of the clients
                {preview.copyDropped.length ? `, and ${preview.copyDropped.join(', ')} are left off` : ''}.
              </p>
            )}

            {/* SENDING AS, FOR THE TEMPLATES THAT ARE SENT ON SOMEBODY'S BEHALF.
                The brand control is always drawn, even for a broker with one
                brand - a control that is simply absent says nothing about why. */}
            {picksSender && (
              <div className="mt-5">
                <SenderPanel {...sender} />
                {!!preview?.senderNote && (
                  <p className="mt-1.5 text-[11px] text-chase leading-snug">{preview.senderNote}</p>
                )}
              </div>
            )}

            {/* BRAND ONLY. The settlement emails are signed by whoever is
                sending them and go out under the client's brand. */}
            {!picksSender && picksBrand && (
              <div className="mt-5">
                <BrandPanel brands={sender.brands} brandId={sender.brandId}
                  setBrandId={sender.setBrandId} />
              </div>
            )}

            {/* THE LETTER, ONLY WHERE ONE IS PROMISED.
                *
                * Drawn always and required always, which is why the final
                * check-in could not be sent at all: Send was gated on a file
                * for an email that attaches nothing. The flag is on the
                * template record and the API hands it over - see
                * lib/milestone-emails.ts. */}
            {wantsLetter ? (
              <>
                <Shout className="mt-5">Attachments</Shout>
                <input ref={fileRef} type="file" accept="application/pdf" multiple className="hidden"
                  onChange={e => {
                    // ADDED, NOT REPLACED. Picking a second time in the same
                    // dialog is how somebody adds the discharge form to the
                    // letter they already chose; replacing would silently drop
                    // the first and they would find out at the client's end.
                    const picked = Array.from(e.target.files || [])
                    setFiles(was => [...was, ...picked.filter(
                      f => !was.some(w => w.name === f.name && w.size === f.size))])
                    // Cleared so choosing the SAME file again still fires.
                    e.target.value = ''
                  }} />
                {files.map((f, i) => (
                  <div key={`${f.name}-${f.size}-${i}`}
                    className="mt-1.5 flex items-center gap-2 border border-done-edge bg-done-bg text-done rounded-lg px-3 py-2.5 text-[12px]">
                    <span className="truncate">{f.name} — {Math.round(f.size / 1024)} KB</span>
                    <button onClick={() => setFiles(was => was.filter((_, n) => n !== i))}
                      aria-label={`Remove ${f.name}`}
                      className="ml-auto text-[11px] text-muted hover:text-ink">Remove</button>
                  </div>
                ))}
                <button onClick={() => fileRef.current?.click()}
                  className={files.length
                    ? 'mt-1.5 w-full border border-[#E3E6E8] text-muted rounded-lg px-3 py-2 text-[12px]'
                    : 'mt-1.5 w-full border border-dashed border-[#D8DDE2] text-faint rounded-lg px-3 py-3 text-[12px]'}>
                  {files.length
                    ? 'Attach another'
                    : 'Attach the approval letter (required)'}
                </button>
                <p className="mt-1.5 text-[11px] text-faint leading-snug">
                  The lender&rsquo;s letter first, then anything else going with it &mdash;
                  forms to sign, a discharge form being re-sent. 3.5MB across the lot.
                </p>
              </>
            ) : null}

            {isExtension && (
              <>
                <Shout className="mt-5">The new expiry the lender granted</Shout>
                <input type="date" value={expiry} onChange={e => setExpiry(e.target.value)}
                  className="border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
              </>
            )}

            {/* THE CONDITIONAL APPROVAL'S TWO LISTS.
                *
                * One line each, blank lines ignored. Typed rather than ticked
                * because a lender's conditions are a lender's words - Fabio,
                * 30 Nov 2026: "make sure we can change wording on conditions."
                *
                * Both start filled in: the valuation sentence that is on nearly
                * every conditional approval, and whatever this deal is already
                * chasing on the Documents tab. Both are then edited freely, and
                * clearing one removes its heading from the email entirely. */}
            {isConditional && (
              <>
                <Shout className="mt-5">Conditions we are working through</Shout>
                <textarea value={conditions} onChange={e => setConditions(e.target.value)}
                  rows={4} spellCheck
                  placeholder={'One condition per line.\nSatisfactory valuation of the property...'}
                  className="w-full border border-[#E3E6E8] rounded-lg px-3 py-2 text-[12.5px] leading-relaxed resize-y min-h-20" />
                <p className="mt-1 text-[11px] text-faint leading-snug">
                  The lender&rsquo;s conditions, in their words. One per line. Leave it empty and
                  the section is left out.
                </p>

                <Shout className="mt-5">What we need from you</Shout>
                <textarea value={clientNeeds} onChange={e => setClientNeeds(e.target.value)}
                  rows={4} spellCheck
                  placeholder={'One per line.\nSigned contract of sale, with all pages and annexures'}
                  className="w-full border border-[#E3E6E8] rounded-lg px-3 py-2 text-[12.5px] leading-relaxed resize-y min-h-20" />
                <p className="mt-1 text-[11px] text-faint leading-snug">
                  Started from what this deal is already waiting on. Edit it freely &mdash; this
                  is a copy, the Documents tab is not changed.
                </p>

                {/* TWO DATES THAT DO DIFFERENT WORK. The finance date is the
                    contract's and belongs to their solicitor; the expiry is the
                    lender's. Neither is on the deal, and an empty one simply
                    does not print. */}
                <Shout className="mt-5">Dates</Shout>
                <div className="flex gap-2 flex-wrap items-center">
                  <input value={financeDate} onChange={e => setFinanceDate(e.target.value)}
                    placeholder="Finance date — 12 December 2026"
                    className="flex-1 min-w-48 border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
                  <input value={expiry} onChange={e => setExpiry(e.target.value)}
                    placeholder="Approval expires — 26 February 2027"
                    className="flex-1 min-w-48 border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
                </div>
                <p className="mt-1 text-[11px] text-faint leading-snug">
                  Both optional. A refinance usually has no finance date. Left blank, the
                  paragraph is left out rather than printed empty.
                </p>
              </>
            )}

            {isOfferAccepted && (
              <>
                {/* ONE OF THREE, NOT TWO PARAGRAPHS AND A NOTE TO DELETE ONE.
                    Fabio's blank template carried both valuation paragraphs
                    wrapped in asterisks. */}
                <Shout className="mt-5">The valuation</Shout>
                <div className="flex gap-1.5 flex-wrap">
                  {/* FIVE, SINCE 22 Nov 2026. A full valuation already back
                      at price had no button, so it was being recorded as a
                      desktop one; and one that came back SHORT had no way to be
                      said at all. "Short" does not name desktop or full, which
                      is Fabio's call: once it is short, which kind it was stops
                      being the news. See lib/offer-accepted-email.ts. */}
                  {([['desktop', 'Desktop — back at price'],
                     ['full_at_price', 'Full — back at price'],
                     ['full', 'Full — awaiting inspection'],
                     ['short', 'Came in short'],
                     ['none', 'Not ordered yet']] as const).map(([k, label]) => (
                    <button key={k} onClick={() => setValuation(k)}
                      className={`text-[11.5px] rounded-full px-3 py-[5px] border transition ${
                        valuation === k ? 'bg-ink border-ink text-page font-semibold'
                                        : 'bg-card border-line text-muted hover:bg-page'}`}>
                      {label}
                    </button>
                  ))}
                </div>

                {/* THE FIGURE, ASKED FOR ONLY WHERE IT APPLIES. The email reads
                    "come in short at $X, which means we will need to rework your
                    deposit as set out below" - and the figures table under that
                    paragraph is the "below". Left blank, the sentence still goes
                    out, just without a number. */}
                {valuation === 'short' && (
                  <div className="flex gap-2 items-center mt-2">
                    <input value={valuationAmount}
                      onChange={e => setValuationAmount(e.target.value)}
                      placeholder="850,000" inputMode="decimal"
                      className="w-32 border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
                    <span className="text-[11.5px] text-faint">
                      what it came back at. Rework the deposit in the figures below.
                    </span>
                  </div>
                )}

                <Shout className="mt-5">What went with it</Shout>
                <div className="flex gap-1.5 flex-wrap">
                  {SENT_WITH.map(x => (
                    <button key={x.key}
                      onClick={() => setSentWith(v => ({ ...v, [x.key]: !v[x.key] }))}
                      className={`text-[11.5px] rounded-full px-3 py-[5px] border transition ${
                        sentWith[x.key] ? 'bg-ink border-ink text-page font-semibold'
                                        : 'bg-card border-line text-muted hover:bg-page'}`}>
                      {x.words}
                    </button>
                  ))}
                </div>

                <Shout className="mt-5">We should hear back in</Shout>
                <div className="flex gap-2 items-center">
                  <input value={businessDays} onChange={e => setBusinessDays(e.target.value)}
                    placeholder="2"
                    className="w-20 border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
                  <span className="text-[11.5px] text-faint">
                    business days. Blank leaves the sentence out.
                  </span>
                </div>

                {/* THE DEAL'S OWN OUTSTANDING DOCUMENTS, not a list somebody
                    retypes. Ticking one here only decides whether it is named
                    in this email. */}
                <Shout className="mt-5">What to chase in this email</Shout>
                {outstanding.length === 0 ? (
                  <p className="text-[11.5px] text-faint">
                    Nothing is outstanding on this deal, so the email asks for nothing.
                  </p>
                ) : outstanding.map((d: DocRow) => (
                  <div key={d.key} className="flex gap-2.5 items-start py-1.5 border-b border-[#F6F7F8] last:border-b-0">
                    <button onClick={() => setChasing(c => ({ ...c, [d.key]: !c[d.key] }))}
                      aria-label={`${chasing[d.key] ? 'Do not ask' : 'Ask'} for ${d.label}`}
                      className={`shrink-0 w-4 h-4 mt-0.5 rounded border-[1.5px] flex items-center justify-center text-[10px] font-bold ${
                        chasing[d.key] ? 'bg-[#0F7B4F] border-[#0F7B4F] text-white' : 'bg-card border-[#CBD2D8] text-transparent'}`}>
                      &#10003;
                    </button>
                    <div>
                      <div className="text-[12.5px] leading-[1.45]">{d.label}</div>
                      {(d.groupLabel || d.detail) && (
                        <div className="text-[10.5px] mt-0.5 leading-[1.45] text-faint">
                          {[d.groupLabel, d.detail].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* A heading over nothing is a screen with a piece missing. The
                final check-in has no blocks, so it has no heading. */}
            {blocks.length > 0 && <Shout className="mt-5">What goes in</Shout>}
            {blocks.map(b => (
              <div key={b.key} className="flex gap-2.5 items-start py-2 border-b border-[#F6F7F8] last:border-b-0">
                <button onClick={() => setOverrides(o => ({ ...o, [b.key]: !isOn(b) }))}
                  aria-label={`${isOn(b) ? 'Turn off' : 'Turn on'} ${b.label}`}
                  className={`shrink-0 w-4 h-4 mt-0.5 rounded border-[1.5px] flex items-center justify-center text-[10px] font-bold ${
                    isOn(b) ? 'bg-[#0F7B4F] border-[#0F7B4F] text-white' : 'bg-card border-[#CBD2D8] text-transparent'}`}>
                  &#10003;
                </button>
                <div>
                  <div className="text-[12.5px] leading-[1.45]">{b.label}</div>
                  <div className={`text-[10.5px] mt-0.5 leading-[1.45] ${
                    b.why.startsWith('Not recorded') ? 'text-chase'
                      : isOn(b) ? 'text-done' : 'text-faint'}`}>{b.why}</div>
                </div>
              </div>
            ))}

            {/* HOW MUCH, OFF THIS DEAL'S APPROVAL LETTER. Typed here and never
                remembered, because it is a different figure every time. WHO has
                to be named on the policy is the opposite - remembered per
                lender, and without it the block above is off entirely. */}
            {blocks.some(b => b.key === 'insurance_interested_party' && isOn(b)) && (
              <>
                <Shout className="mt-5">Insure for at least</Shout>
                <input value={insuranceAmount} onChange={e => setInsuranceAmount(e.target.value)}
                  placeholder="Leave blank and the email names no figure"
                  className="w-full border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
                <p className="mt-1 text-[11px] text-faint">
                  Off the lender&rsquo;s own approval letter. Never remembered.
                </p>
              </>
            )}

            {isOfferAccepted && blocks.some(b => b.key === 'fixed_rate' && isOn(b)) && (
              <>
                <Shout className="mt-5">The fixed rate term to offer</Shout>
                <div className="flex gap-2 items-center">
                  <input value={fixedTerm} onChange={e => setFixedTerm(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="2"
                    className="w-20 border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
                  <span className="text-[11.5px] text-faint">years</span>
                </div>
              </>
            )}

            {/* THE RATE GOING IN THIS EMAIL. Formal approval only: the offer
              * accepted screen has its own five boxes, and the pre-approval
              * emails confirm no rate at all. */}
            {isFormalApproval && (
              <>
                <Shout className="mt-5">The rate going in this email</Shout>
                <div className="flex gap-2 items-center">
                  <input value={rateNow}
                    onChange={e => setRateNow(e.target.value.replace(/[^0-9.]/g, ''))}
                    onBlur={e => saveRate(e.target.value)}
                    placeholder="6.74"
                    className="w-24 border border-[#E3E6E8] rounded-lg px-2.5 py-1.5 text-[12.5px]" />
                  <span className="text-[11.5px] text-faint">% p.a.</span>
                  {rateSaving && <span className="text-[11px] text-faint">saving…</span>}
                </div>
                {rateProblem
                  ? <p className="mt-1 text-[11px] text-chase">{rateProblem}</p>
                  : <p className="mt-1 text-[11px] text-faint">
                      Taken from Offer accepted. Changing it here changes it on the deal, so the
                      next email says the same thing and the file cannot contradict what the
                      client was told. The repayment is worked out from it.
                    </p>}
              </>
            )}

            <Shout className="mt-5">Anything else</Shout>
            <textarea value={extra} onChange={e => setExtra(e.target.value)} rows={2}
              placeholder="Added to this email only. Never remembered."
              className="w-full border border-[#E3E6E8] rounded-lg px-2.5 py-2 text-[12.5px]" />
          </div>

          {/* --- what they will get -------------------------------------
              *
              * THE WHOLE EMAIL, NOT THE LEFT-HAND 380px OF IT.
              *
              * 9 Oct 2026. These emails are 600px wide - every one of them, by
              * design, because that is the width mail clients handle. This
              * column was 380px, so the preview was a 600px email with its
              * right-hand third cut off and nobody could check what they were
              * about to send. Fabio, in a deal: "the screen on the left doesnt
              * sjow the full email".
              *
              * SCALED TO FIT, NEVER CLIPPED - the same answer the Templates
              * page reached: measure the column, shrink the email into it, and
              * say what percentage is on screen so the preview is not mistaken
              * for the real size. See app/(app)/templates/SimpleTemplateForm.tsx.
              *
              * STILL A SANDBOXED IFRAME. The email carries whatever was typed
              * into "anything else"; it does not go into this page's own DOM. */}
          <div className="flex-1 min-w-[320px] basis-[620px] p-4 bg-panel">
            <Shout>What they will get</Shout>
            <p className="text-[12px] text-ink font-semibold mb-2">{preview?.subject || ' '}</p>
            <div ref={frameRef} className="border border-[#EEF0F2] rounded-lg bg-card overflow-hidden">
              <div style={{ height: 1100 * scale }}>
                <iframe title="The email" sandbox="" srcDoc={preview?.html || ''}
                  style={{ width: 600, height: 1100, border: 0,
                           transform: `scale(${scale})`, transformOrigin: 'top left' }} />
              </div>
            </div>
            <p className="mt-2 text-[11px] text-faint">
              {scale < 0.995 ? `Shown at ${Math.round(scale * 100)}% to fit. The client receives it full size. ` : ''}
              Every figure comes off the deal. Nothing on this screen can be typed over a number.
            </p>
          </div>
        </div>

        {/* --- what is worth knowing before pressing it ----------------- */}
        {!!preview?.problems?.length && (
          <div className="px-5 pb-1">
            <ul className="text-[12px] text-chase list-disc pl-4 space-y-1">
              {preview.problems.filter(p => !p.startsWith('The money block is left out'))
                .map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          </div>
        )}
        {err && (
          <div className="px-5 pt-2">
            <p className="border border-chase-edge bg-chase-bg rounded-lg px-3 py-2 text-[12.5px] text-chase">{err}</p>
          </div>
        )}
        {/* AND WHAT IT MEANS FOR THE EMAIL UNDERNEATH. The error above says
            the rebuild failed; this says the thing you are reading is older
            than your answers, which is the part that matters. */}
        {stale && (
          <div className="px-5 pt-2">
            <p className="border-2 border-chase bg-chase-bg rounded-lg px-3 py-2.5 text-[12.5px] text-ink m-0">
              <b className="text-chase">This is not your email.</b> It was built before your last
              change and could not be rebuilt, so it is out of date. Sending is off until it
              redraws — change something, or close and open it again.
            </p>
          </div>
        )}
        {done && (
          <div className="px-5 pt-2">
            <p className="border border-chase-edge bg-chase-bg rounded-lg px-3 py-2 text-[12.5px] text-chase">{done}</p>
          </div>
        )}

        {/* FILING IT BY HAND, WHEN OUR MAIL PROVIDER WILL NOT.
            27 Oct 2026. Fabio: "copy the html and our outlook opnes with BCC
            inthere so we can paste and send". It is exactly what the BC and the
            lending options have always done, and it works because Outlook
            accepts the 74-character SalesTrekker address that Resend refuses.
            The client's copy has already gone from the portal with its PDF on
            it - this is the filing copy only, which is why the address goes in
            To rather than Bcc. There is nobody left to hide it from. */}
        {sent && !!preview?.filingAddress && (
          <div className="px-5 pt-2">
            <div className="border border-info-edge bg-info-bg rounded-lg px-3.5 py-3 text-[12.5px] text-body leading-relaxed">
              {filed
                ? <span><b className="text-ink">Outlook is open with it.</b> Paste the email in and send,
                    and the card has it. Nothing else to fill in.</span>
                : <span><b className="text-ink">It has not filed in SalesTrekker yet.</b> Press the button
                    below — the email is copied and Outlook opens, already addressed. Paste, and send.</span>}
            </div>
          </div>
        )}

        <div className="border-t border-[#EEF0F2] bg-[#FAFAF8] px-5 py-3 flex gap-2 items-center flex-wrap rounded-b-xl">
          <button onClick={send} disabled={busy || sent || stale || (wantsLetter && !files.length) || !preview?.to?.length}
            className="bg-ink text-page rounded-lg px-4 py-2 text-[12.5px] font-semibold disabled:opacity-40">
            {busy ? 'Sending…' : sent ? '\u2713 Sent' : 'Send'}
          </button>
          {sent && !!preview?.filingAddress && (
            <button onClick={fileItByHand}
              className="border border-[#BFE6F9] bg-card text-brand-ink rounded-lg px-4 py-2 text-[12.5px] font-bold">
              {filed ? 'Open Outlook again' : 'Copy and open Outlook to file it'}
            </button>
          )}
          <button onClick={onClose}
            className="border border-[#E3E6E8] text-muted bg-card rounded-lg px-4 py-2 text-[12.5px] font-semibold">
            Close
          </button>
          <span className="ml-auto text-[11px] text-faint">Recorded on the deal when it goes</span>
        </div>
      </div>
    </div>
  )
}

function Shout({ children, className = '' }: { children: any; className?: string }) {
  return <p className={`text-[9px] font-bold tracking-[.07em] uppercase text-faint mb-2 ${className}`}>{children}</p>
}

// ONE LIST, NOT A SECOND ONE WRITTEN BY HAND.
//
// This was a chain of three with everything else falling through to
// "Pre-approval", so the fourth template opened a screen with the wrong name on
// it and nothing anywhere said why. The names live in lib/milestone-emails.ts;
// a fifth template cannot be mis-named either now.
function titleOf(id: TemplateId): string {
  return templateById(id)?.name || 'Email'
}
