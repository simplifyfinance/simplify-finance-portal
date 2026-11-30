// MAKING, CHECKING AND RETIRING A CLIENT'S DOCUMENT LINK.
//
// The rows live in document_links, document_link_codes and
// document_link_devices. The timings are in the-upload-link.ts and are all
// settings. The secrets are in the-client-link.ts.
//
// EVERYTHING HERE RUNS ON THE SERVER AND READS WITH THE ADMIN CONNECTION.
//
// A client has no session and never will. On 23 Sep 2026 every client who
// pressed Proceed got a page saying the deal did not exist, because the page
// read the deal as the VISITOR and row level security correctly returned
// nothing. Four weeks, 22 deals, and the office doing it by hand without
// knowing there was anything to work around. The read AND the write both use
// the admin connection; fixing one and not the other gives a client a page
// that looks fine and then cannot save.
//
// AND THE FOUR TABLES HAVE ROW LEVEL SECURITY ON WITH NO POLICIES AT ALL.
// Nothing can touch them from a browser. Every way in is a server route that
// checks the token first.

import { createSupabaseAdmin } from './supabase-admin'
import { checkedWrite } from './checked-write'
import {
  makeToken, makeCode, makeDeviceKey, hashFor, sameSecret, tidyCode,
  CODE_WRONG, CODE_OLD, CODE_SPENT, TOO_MANY_CODES,
} from './the-client-link'
import {
  CODE_MINUTES, CODE_TRIES, CODES_PER_HOUR, REMEMBER_DEVICE_DAYS, LINK_DAYS,
} from './the-upload-link'

const DAY = 86_400_000

export type LinkRow = {
  id: string
  deal_id: string
  applicant_id: string
  person_name: string
  email: string
  token: string
  sent_at: string | null
  expires_at: string
  all_in_at: string | null
  closed_at: string | null
  chase_off: boolean
}

// WHY IT CANNOT BE OPENED, in a client's words. Never which of the reasons it
// actually is beyond these two, and never anything about the deal: somebody
// holding an address they should not have learns nothing from either sentence.
export const LINK_GONE =
  'This link is no longer open. Reply to the last email you had from us and we will send you a new one.'
export const LINK_UNKNOWN =
  'This link does not work. Check you have the whole address from the email, or just reply to it.'

export type LinkLookup =
  | { ok: true; link: LinkRow }
  | { ok: false; why: string }

export async function findTheLink(token: any, now = new Date()): Promise<LinkLookup> {
  const t = String(token ?? '').trim()
  // Checked before the database is asked, so a blank address is not a query.
  if (!t || t.length < 20) return { ok: false, why: LINK_UNKNOWN }

  const supabase = createSupabaseAdmin()
  const { data, error } = await supabase.from('document_links')
    .select('id, deal_id, applicant_id, person_name, email, token, sent_at, expires_at, all_in_at, closed_at, chase_off')
    .eq('token', t).maybeSingle()

  if (error || !data) return { ok: false, why: LINK_UNKNOWN }
  const link = data as LinkRow
  if (link.closed_at) return { ok: false, why: LINK_GONE }
  if (new Date(link.expires_at).getTime() <= now.getTime()) return { ok: false, why: LINK_GONE }
  return { ok: true, link }
}

// TWO DOORS, ONE ROOM.
//
// Each applicant gets their own address and their own code, so each one proves
// who they are on their own phone. What they walk into is the SAME list: every
// document the deal is waiting on, whoever it belongs to.
//
// Fabio, 30 Nov, correcting me when I wrote the opposite: "2 applicants one
// link each sharing docs so they help each other." A couple sorting out a loan
// do it together at the kitchen table. One of them finds the rates notice, the
// other photographs the licences, and neither should be told that a document
// is not theirs to send.
//
// What stays per person is only who was at the door - so "John sent the
// licence" is still a fact about John, and the record says who uploaded what.
export async function makeTheLink(args: {
  dealId: string
  applicantId: string
  personName: string
  email: string
  madeBy: string
  days?: number
  now?: Date
}): Promise<{ ok: true; link: LinkRow } | { ok: false; why: string }> {
  const now = args.now || new Date()
  const days = Number.isFinite(args.days as number) ? Number(args.days) : LINK_DAYS
  const supabase = createSupabaseAdmin()

  const { data, error } = await supabase.from('document_links').insert({
    deal_id: args.dealId,
    applicant_id: String(args.applicantId),
    person_name: args.personName,
    email: String(args.email).trim().toLowerCase(),
    token: makeToken(),
    created_by: args.madeBy,
    expires_at: new Date(now.getTime() + days * DAY).toISOString(),
  }).select('id, deal_id, applicant_id, person_name, email, token, sent_at, expires_at, all_in_at, closed_at, chase_off').single()

  if (error || !data) {
    return { ok: false, why: error?.message || 'The link could not be made.' }
  }
  return { ok: true, link: data as LinkRow }
}

// --- the code ---------------------------------------------------------------

export type NewCode = { ok: true; code: string } | { ok: false; why: string }

// Made, stored hashed, and handed back ONCE so it can be emailed. It is never
// read back out of the database, by anything, ever.
export async function makeTheCode(linkId: string, now = new Date()): Promise<NewCode> {
  const supabase = createSupabaseAdmin()

  // FIVE TRIES IS USELESS IF A NEW CODE IS FREE. Somebody who can ask for a
  // code as often as they like has unlimited guesses at six digits.
  const { count } = await supabase.from('document_link_codes')
    .select('id', { count: 'exact', head: true })
    .eq('link_id', linkId)
    .gte('made_at', new Date(now.getTime() - 3_600_000).toISOString())

  if ((count ?? 0) >= CODES_PER_HOUR) return { ok: false, why: TOO_MANY_CODES }

  const code = makeCode()
  const { error } = await supabase.from('document_link_codes')
    .insert({ link_id: linkId, code_hash: hashFor(linkId, code), made_at: now.toISOString() })
  if (error) return { ok: false, why: 'The code could not be sent. Try again in a moment.' }
  return { ok: true, code }
}

export type CodeCheck =
  | { ok: true; deviceKey: string | null }
  | { ok: false; why: string; sendAnother: boolean }

// Checked against the NEWEST code only. An older one still inside its ten
// minutes is dead the moment a new one is asked for, which is what a person
// means when they press "send a new code".
export async function checkTheCode(args: {
  linkId: string
  given: any
  remember: boolean
  now?: Date
}): Promise<CodeCheck> {
  const now = args.now || new Date()
  const given = tidyCode(args.given)
  const supabase = createSupabaseAdmin()

  const { data } = await supabase.from('document_link_codes')
    .select('id, code_hash, made_at, tries, used_at')
    .eq('link_id', args.linkId).order('made_at', { ascending: false }).limit(1)

  const row = (data || [])[0] as any
  if (!row) return { ok: false, why: CODE_OLD, sendAnother: true }

  if (now.getTime() - new Date(row.made_at).getTime() > CODE_MINUTES * 60_000) {
    return { ok: false, why: CODE_OLD, sendAnother: true }
  }
  if ((row.tries ?? 0) >= CODE_TRIES) {
    return { ok: false, why: CODE_SPENT, sendAnother: true }
  }

  if (!sameSecret(args.linkId, given, row.code_hash)) {
    // THE COUNT IS THE LIMIT. Five tries only exists if the fifth one is
    // recorded, so a write that does not land cannot be shrugged at - it would
    // leave somebody guessing six digits for as long as they liked. If it
    // cannot be recorded, the code is refused and a new one is sent, which
    // costs an honest client ten seconds and costs a guesser their run.
    const lost = await checkedWrite(
      supabase.from('document_link_codes')
        .update({ tries: (row.tries ?? 0) + 1 }).eq('id', row.id),
      'That try')
    if (lost) return { ok: false, why: CODE_SPENT, sendAnother: true }
    return { ok: false, why: CODE_WRONG, sendAnother: false }
  }

  // fire-and-forget: the time a code was used is a record, not a control. The
  // code is spent either way, because the next check reads the newest row and
  // a new one is made the moment anybody asks.
  await supabase.from('document_link_codes')
    .update({ used_at: now.toISOString() }).eq('id', row.id)

  if (!args.remember) return { ok: true, deviceKey: null }

  // AND IF THE PHONE CANNOT BE REMEMBERED, SAY SO BY NOT REMEMBERING IT.
  // Handing back a key that was never stored gives the client a page that lets
  // them in today and asks for a code tomorrow with no explanation.
  const key = makeDeviceKey()
  const notKept = await checkedWrite(
    supabase.from('document_link_devices').insert({
      link_id: args.linkId,
      device_hash: hashFor(args.linkId, key),
      made_at: now.toISOString(),
      expires_at: new Date(now.getTime() + REMEMBER_DEVICE_DAYS * DAY).toISOString(),
    }),
    'That phone')
  return { ok: true, deviceKey: notKept ? null : key }
}

// "Remember this phone for 30 days." The browser holds the key, we hold the
// hash, and an expired one is not deleted - it simply stops counting.
export async function phoneIsRemembered(linkId: string, key: any, now = new Date()): Promise<boolean> {
  const given = String(key ?? '')
  if (!given) return false
  const supabase = createSupabaseAdmin()
  const { data } = await supabase.from('document_link_devices')
    .select('device_hash, expires_at').eq('link_id', linkId)
  for (const d of (data || []) as any[]) {
    if (new Date(d.expires_at).getTime() <= now.getTime()) continue
    if (sameSecret(linkId, given, d.device_hash)) return true
  }
  return false
}
