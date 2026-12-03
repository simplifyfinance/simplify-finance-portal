// THE MORNING LIST.
//
// 17 Nov 2026, from the 6 November spec: "One screen with everything that needs
// somebody, across every deal. You should not have to open a file to find out
// it has gone quiet." Belle, asked what else it needed: "All good with the
// morning list screen, no need to add anything on my end."
//
// THREE KINDS OF THING, AND THEY ARE NOT THE SAME KIND OF THING.
//
//   A CHASE is a deal that has sat on one step longer than it should. Nobody
//   decided it was late; a clock did. It is the only one of the three that can
//   be cleared by somebody simply touching the deal.
//
//   DATED WORK falls due on a day, whatever anybody has or has not done. The
//   settlement numbers go a week out. The contribution is checked three days
//   out and again on the day. A date does not care that the file was opened
//   yesterday.
//
//   A CHECK-IN is owed a month after settlement. The deal is finished and the
//   relationship is not.
//
// NOTHING HERE IS A REVIEW REQUEST. Reviews are their own project - the single
// ask lives in the settled email until that exists. See docs/backlog.md.
//
// IT COUNTS NOTHING IT CANNOT NAME. Every row says which deal, what is wanted
// and how long it has been - because a list of counts is a list somebody has
// to go and investigate, which is the screen this one replaces.
import { stepOf, isOverdue, daysOnStep, STEP_LABEL, type Step } from './the-seven-steps'
import { settlementDate, isPurchase } from './settlement'
import { isRefinance } from './document-rules'
import { isEquityRelease } from './a-rounding-is-not-an-equity-release'
import { amountOf } from './deal-phase'

// THE SYDNEY MONTH OF A DATE, "2026-12". Written here rather than imported
// because the two files that export one are both about the settlements MONTH
// screen, and this list is about a morning.
const monthOf = (v: any): string => {
  const raw = txt(v)
  if (!raw) return ''
  const m = raw.match(/^(\d{4})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}`
  const d = new Date(raw)
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 7)
}
import { lastSent } from './milestone-emails'
import { type SettlementSettings } from './settlement-settings'
import { OFFICE } from './same-date-everywhere'

const txt = (v: any) => String(v ?? '').trim()

const DAY = 86400000

/**
 * A CALENDAR DATE IN SYDNEY, whatever the server thinks the time is.
 *
 * 17 Nov 2026. The first version did `new Date(raw + 'T00:00:00')` and
 * subtracted milliseconds, which reads the date in the MACHINE'S timezone. The
 * tests passed on a UTC container and failed on Fabio's Mac in Sydney: the same
 * deal was "settling today" for one and "settlement was 1 days ago" for the
 * other.
 *
 * That is not a test problem. Vercel runs UTC, so on a live deal between 11am
 * and midnight Sydney time the morning list would have had the day wrong -
 * including, on settlement day, the row that is supposed to lead the screen.
 *
 * A settlement date is a calendar date, not a moment. 28 November is 28
 * November in Sydney whoever is looking, so the comparison is done on calendar
 * dates and never on clock arithmetic.
 */
function sydneyYmd(v: any): string {
  const raw = txt(v)
  if (!raw) return ''
  // ALREADY A CALENDAR DATE. confirmed_settlement_date and
  // expected_settlement_date are date columns - putting them through a timezone
  // is what breaks them.
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ''
  // en-CA gives YYYY-MM-DD, which is the one common locale that does.
  return new Intl.DateTimeFormat('en-CA', { timeZone: OFFICE }).format(d)
}

/** Whole days between two calendar dates, read as plain dates. */
function between(fromYmd: string, toYmd: string): number | null {
  if (!fromYmd || !toYmd) return null
  const a = Date.parse(fromYmd + 'T00:00:00Z')
  const b = Date.parse(toYmd + 'T00:00:00Z')
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.round((b - a) / DAY)
}

/** Whole days from a date to today. Negative where it is still ahead. */
function daysSince(iso: any, today: Date): number | null {
  return between(sydneyYmd(iso), sydneyYmd(today))
}

/** Whole days from today to an ISO date. Negative where it has passed. */
function daysUntil(iso: any, today: Date): number | null {
  const n = daysSince(iso, today)
  return n === null ? null : -n
}

export type MorningKind = 'chase' | 'dated' | 'could' | 'checkin' | 'nodate'

export type MorningItem = {
  kind: MorningKind
  dealId: string
  dealName: string
  /** What is wanted, in the words somebody would use to ask for it. */
  words: string
  /** How long it has been, or when it is due. */
  since: string
  /**
   * Bigger is more urgent. Within a kind this is days late, so the oldest
   * leads - the spec says "deals past their chase time, oldest first".
   */
  sort: number
}

/** On the day itself, a shortfall leads everything on the screen. */
const ON_THE_DAY = 10000

/**
 * ONE DEAL, AND EVERYTHING IT OWES.
 *
 * A deal can appear more than once and should: a file that is both late on its
 * step AND owes a shortfall check is two jobs, and rolling them into one row
 * would mean doing one and losing the other.
 */
export function whatThisDealOwes(
  deal: any, s: SettlementSettings, today: Date = new Date(),
): MorningItem[] {
  const out: MorningItem[] = []
  const dealId = txt(deal?.id)
  const dealName = txt(deal?.deal_name) || 'Unnamed deal'
  const add = (kind: MorningKind, words: string, since: string, sort: number) =>
    out.push({ kind, dealId, dealName, words, since, sort })

  const step = stepOf(deal)
  const settled = txt(deal?.settled_at)

  if (step && !settled && isOverdue(deal, s.chase, today)) {
    const days = daysOnStep(deal, today)
    add('chase', `Nothing recorded on ${STEP_LABEL[step as Step]}`,
      `${days} business day${days === 1 ? '' : 's'} on this step`, days)
  }

  const on = settlementDate(deal)
  const until = daysUntil(on, today)

  if (!settled && until !== null) {
    // EVERYTHING SETTLING THIS WEEK, NOT ONLY WHAT IS OWED ON IT.
    //
    // 3 Dec 2026. Fabio: "settling in days should be anything within a week
    // that has a settlement date." It used to list a deal only where something
    // was outstanding on it, so a settlement three days away with everything
    // done was invisible - and "what is settling this week" is the first
    // question anybody asks on a Monday.
    //
    // What is outstanding is still what the row SAYS. A deal with nothing owing
    // says so rather than inventing a job.
    if (until <= s.numbersDaysBefore
        && lastSent(deal, 'settlement_numbers')
        && !(isPurchase(deal) && !txt(deal?.funds_to_complete_checked))) {
      add('dated', 'Nothing outstanding',
        until < 0 ? `settlement was ${-until} days ago`
          : until === 0 ? 'settling today' : `settling in ${until} days`,
        s.numbersDaysBefore - until)
    }
    // THE NUMBERS, A WEEK OUT. Only where they have not already gone - this is
    // a list of what is owed, not a list of what exists.
    if (until <= s.numbersDaysBefore && !lastSent(deal, 'settlement_numbers')) {
      add('dated', 'Settlement numbers have not gone out',
        until < 0 ? `settlement was ${-until} days ago`
          : until === 0 ? 'settling today' : `settling in ${until} days`,
        s.numbersDaysBefore - until)
    }

    // THE CONTRIBUTION, THREE DAYS OUT AND AGAIN ON THE DAY. A purchase only:
    // there is nothing for a refinancing client to bring.
    if (isPurchase(deal) && until <= s.shortfallDaysBefore && !txt(deal?.funds_to_complete_checked)) {
      add('dated', 'Funds to complete have not been checked',
        until === 0 ? 'settling today'
          : until < 0 ? `settlement was ${-until} days ago` : `settling in ${until} days`,
        // A SHORTFALL FOUND AT 3PM ON SETTLEMENT DAY is the worst phone call in
        // this business, so on the day it leads everything.
        until <= 0 ? ON_THE_DAY : s.shortfallDaysBefore - until)
    }
  }

  // --- could still land this month -----------------------------------------
  //
  // 3 Dec 2026. Julian, on what settlements needs to see: "if ONE can show us a
  // list of the following types of deals we can work from this and check in
  // with the broker" - lodged refinances and cash outs, and offers accepted
  // whose contract settles inside the month.
  //
  // THESE ARE THE ONES NO NUMBER KNOWS ABOUT. Booked is a confirmed date,
  // Expected is a date nobody has confirmed. A lodged refinance has neither,
  // because a refinance has no contract date to carry - so until somebody rings
  // the broker, the month simply does not know it exists.
  //
  // Fabio, asked whether to cut it by size: there is no size rule. Everything
  // that qualifies is listed, biggest first, so the ones that move the month
  // are at the top and nothing is hidden under a line.
  if (!settled && !on) {
    const lodged = txt(deal?.lodged_at)
    if (lodged && monthOf(lodged) === monthOf(today.toISOString())
        && (isRefinance(deal) || isEquityRelease(deal))) {
      add('could', 'Lodged this month, nothing booked yet',
        'a call to the broker decides whether it lands', amountOf(deal) || 0)
    }
  }
  // A PURCHASE CARRIES ITS OWN DATE - the contract says it. If that date is in
  // this month and nothing is booked, it belongs here however far along it is.
  if (!settled && on && monthOf(on) === monthOf(today.toISOString())
      && !txt(deal?.confirmed_settlement_date)) {
    add('could', 'Contract settles this month, not booked',
      `settling ${on.slice(8, 10)}/${on.slice(5, 7)}`, amountOf(deal) || 0)
  }

  // --- approved, and in no month at all -----------------------------------
  //
  // 17 Nov 2026. The settlements band showed $2.2m for November against a
  // spreadsheet saying $24.2m. Nothing was broken: twelve deals were formally
  // approved, unsettled, and carried no settlement date of any kind - and a
  // deal with no date belongs to no month, so every one of them was invisible
  // to the total.
  //
  // Three of them had a date sitting in a spreadsheet cell and nowhere else.
  //
  // IT IS THE QUIETEST WAY TO LOSE MONEY ON A SCREEN. Nothing looks wrong. The
  // month is simply smaller than the business, and the only way anybody found
  // out was adding the spreadsheet up by hand. So it is named, every morning,
  // until somebody puts a date on it.
  if (!settled && txt(deal?.formal_approval_at) && !on) {
    add('nodate', 'Approved, but no settlement date',
      'it is in no month until there is one', 1)
  }

  if (settled) {
    const sinceSettled = daysSince(settled, today)
    if (sinceSettled !== null && sinceSettled >= s.checkInDaysAfter && !lastSent(deal, 'month_in')) {
      add('checkin', 'One month in call and email are owed',
        `settled ${sinceSettled} days ago`, sinceSettled)
    }
  }

  return out
}

/**
 * THE WHOLE LIST, IN THE ORDER IT IS WORKED.
 *
 * Dated work first, because a date cannot be moved. Then chases, oldest first.
 * Then the check-ins, which are the only ones that can wait a day without
 * costing anything.
 */
const KIND_ORDER: Record<MorningKind, number> = { dated: 0, could: 1, nodate: 2, chase: 3, checkin: 4 }

export function morningList(
  deals: any[], s: SettlementSettings, today: Date = new Date(),
): MorningItem[] {
  const all = (deals || []).flatMap(d => whatThisDealOwes(d, s, today))
  return all.sort((a, b) =>
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.sort - a.sort
    || a.dealName.localeCompare(b.dealName))
}

/** "4 things need you this morning" / "Nothing needs you this morning". */
export function morningWords(items: MorningItem[]): string {
  const n = (items || []).length
  if (n === 0) return 'Nothing needs you this morning'
  return `${n} thing${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you this morning`
}

export const KIND_HEADING: Record<MorningKind, string> = {
  dated: 'Settling in days',
  could: 'Could settle this month',
  nodate: 'Approved, no date booked',
  // 3 Dec 2026. It was "Gone quiet", which reads as a client who has given up.
  // Fabio: "gone quiet, it looks like the client gave up... it should be
  // anything outside normal follow-up time. Change the name."
  chase: 'Overdue a follow-up',
  checkin: 'A month on',
}

/** The one line under each heading, so nobody has to be told what is in it. */
export const KIND_RULE: Record<MorningKind, string> = {
  dated: 'A settlement date inside the next 7 days.',
  could: 'Nothing booked yet, but it could land this month. Biggest first.',
  nodate: 'The bank said yes. Until a date goes on, it counts in no month at all.',
  chase: 'Nothing recorded on these for longer than we allow.',
  checkin: 'Settled 30 days ago and the one-month call and email have not gone.',
}

/** The three groups, for a screen that draws them under their own headings. */
export function byKind(items: MorningItem[]): Record<MorningKind, MorningItem[]> {
  return {
    dated: items.filter(i => i.kind === 'dated'),
    could: items.filter(i => i.kind === 'could'),
    nodate: items.filter(i => i.kind === 'nodate'),
    chase: items.filter(i => i.kind === 'chase'),
    checkin: items.filter(i => i.kind === 'checkin'),
  }
}
