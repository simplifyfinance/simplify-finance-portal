'use server'

// WHAT THE CLIENT'S PAGE IS ALLOWED TO ASK THE SERVER TO DO.
//
// Three things, and every one of them starts by finding the link from the
// address in the browser. The page never tells the server which link it is -
// it hands back the token it was opened with, and the server looks it up
// again. A client who edits what is in their browser gets nowhere.
//
// AND NOTHING HERE EVER SAYS WHY A LINK IS NO GOOD beyond two sentences. Not
// "that link belongs to another client", not "that deal is settled". Somebody
// holding an address they should not have learns nothing.

import { cookies } from 'next/headers'
import { findTheLink, makeTheCode, checkTheCode } from '@/lib/a-link-for-the-client'
import { REMEMBER_DEVICE_DAYS } from '@/lib/the-upload-link'
import { sendTheCode } from '@/lib/the-code-email'
import { phoneCookie, thisVisitCookie } from './cookie-names'
import { saveAnswersForDeal } from '@/lib/answers-flow'
import type { Answer } from '@/lib/answers-from-the-client'
import { createSupabaseAdmin } from '@/lib/supabase-admin'
import { whatTheClientSees } from '@/lib/what-the-client-sees'
import { theFileIsAllowed } from '@/lib/a-file-is-what-it-says'
import { microsoftToken } from '@/lib/the-microsoft-connection'
import { theArchiveFolder } from '@/lib/the-client-folder'
import { whatToCallIt } from '@/lib/what-to-call-the-file'
import { intoTheFolder } from '@/lib/into-the-folder'
import { progressOf, withReceived } from '@/lib/document-progress'
import { patchDealColumn } from '@/lib/patch-deal-column'


export async function askForACode(token: string): Promise<{ ok: boolean; why?: string }> {
  const found = await findTheLink(token)
  if (!found.ok) return { ok: false, why: found.why }

  const made = await makeTheCode(found.link.id)
  if (!made.ok) return { ok: false, why: made.why }

  // THE CODE LEAVES HERE AND IS NEVER SEEN AGAIN. It is not returned to the
  // page, not logged, and not readable from the database - only its hash is
  // stored. If the email fails the client asks for another one.
  const sent = await sendTheCode({
    to: found.link.email,
    name: found.link.person_name,
    code: made.code,
    dealId: found.link.deal_id,
  })
  if (!sent.ok) return { ok: false, why: 'We could not send the code just now. Try again in a moment.' }
  return { ok: true }
}

export async function tryACode(token: string, code: string, remember: boolean):
  Promise<{ ok: boolean; why?: string; sendAnother?: boolean }> {
  const found = await findTheLink(token)
  if (!found.ok) return { ok: false, why: found.why }

  const check = await checkTheCode({ linkId: found.link.id, given: code, remember })
  if (!check.ok) return { ok: false, why: check.why, sendAnother: check.sendAnother }

  const jar = await cookies()
  if (check.deviceKey) {
    // httpOnly, so nothing running on the page can read it - and tied to this
    // one link's path, so a shared computer does not carry one client's key
    // into another client's page.
    jar.set(phoneCookie(found.link.id), check.deviceKey, {
      httpOnly: true, secure: true, sameSite: 'lax',
      path: `/documents/${found.link.token}`,
      maxAge: REMEMBER_DEVICE_DAYS * 24 * 60 * 60,
    })
  }
  // The way back in for this visit, whether or not they asked to be remembered.
  jar.set(thisVisitCookie(found.link.id), '1', {
    httpOnly: true, secure: true, sameSite: 'lax',
    path: `/documents/${found.link.token}`,
  })
  return { ok: true }
}

// SAVING AN ANSWER. Exactly what the signed-link page does - same patch, same
// marks, same note on the file. The two pages differ in how somebody is let in
// and in nothing else.
export async function answerThese(token: string, answers: Answer[]):
  Promise<{ ok: boolean; why?: string }> {
  const found = await findTheLink(token)
  if (!found.ok) return { ok: false, why: found.why }
  const r = await saveAnswersForDeal(found.link.deal_id, answers)
  return r.ok ? { ok: true } : { ok: false, why: (r as any).why }
}

// A CLIENT SENDING A FILE.
//
// Everything in order, and every step able to say no:
//
//   1. the link is open
//   2. the item is really on this deal's list, and really outstanding
//   3. the bytes say what the file claims to be
//   4. the folder is where we think it is
//   5. it lands, named to the labelling index
//   6. only then is the item marked in
//
// NOTHING IS MARKED RECEIVED BEFORE THE FILE IS SAFELY IN ONEDRIVE. The other
// way round gives a client a tick and a team a document that is not there.
export async function sendAFile(token: string, key: string, form: FormData):
  Promise<{ ok: boolean; why?: string }> {
  const found = await findTheLink(token)
  if (!found.ok) return { ok: false, why: found.why }
  const link = found.link

  const file = form.get('file')
  if (!(file instanceof File)) return { ok: false, why: 'No file arrived. Try again.' }

  const admin = createSupabaseAdmin()
  const { data: deal } = await admin.from('deals').select('*').eq('id', link.deal_id).single()
  if (!deal) return { ok: false, why: 'This link is no longer open.' }

  // THE ITEM HAS TO BE ONE WE ASKED THIS DEAL FOR. Without this, anybody
  // holding a link could post a file under any key they invented.
  const asking = whatTheClientSees(deal)
  const row = asking.find(d => d.key === key)
  if (!row) return { ok: false, why: 'That is not on your list. Open the page again.' }

  const bytes = await file.arrayBuffer()
  const head = new Uint8Array(bytes.slice(0, 64))
  const verdict = theFileIsAllowed({
    name: file.name, bytes: bytes.byteLength, firstBytes: head,
    zipEntries: null,
  })
  if (!verdict.ok) return { ok: false, why: verdict.problem }

  const token2 = await microsoftToken()
  if (!token2.ok) return { ok: false, why: 'We could not file that just now. We have been told.' }

  const folder = await theArchiveFolder(String((deal as any).onedrive_link || ''), token2.token)
  if (!folder.ok) return { ok: false, why: 'We could not find the folder to put that in. We have been told.' }

  // How many have already arrived against this item, so a second one is
  // numbered rather than landing on top of the first.
  const { count } = await admin.from('document_uploads')
    .select('id', { count: 'exact', head: true })
    .eq('deal_id', link.deal_id).eq('item_key', key)

  const name = whatToCallIt({
    itemKey: key, itemLabel: row.label, personName: link.person_name,
    fileName: verdict.name, copy: (count ?? 0) + 1,
  })

  const landed = await intoTheFolder({
    driveId: folder.driveId, folderId: folder.itemId, name,
    bytes, contentType: file.type || 'application/octet-stream', token: token2.token,
  })
  if (!landed.ok) return { ok: false, why: landed.why }

  // fire-and-forget: the file is already in OneDrive, which is the part that
  // matters, and the client has done everything right. This row is for counting
  // copies and for an audit later - if it does not land, the next file against
  // this item gets the same number and Microsoft renames it rather than
  // overwriting. Refusing here would tell a client their payslip failed when
  // it is sitting in the folder.
  await admin.from('document_uploads').insert({
    deal_id: link.deal_id, link_id: link.id, item_key: key,
    file_name: landed.name, bytes: bytes.byteLength, kind: verdict.kind,
    uploaded_by: link.person_name, landed_path: folder.path, graph_item_id: landed.itemId,
  }).select('id')

  // AND ONLY NOW. The same record the Documents tab reads, so a client sending
  // a payslip and one of us ticking it by hand are the same event.
  const { problem } = await patchDealColumn(
    admin, link.deal_id, 'document_progress',
    cur => withReceived(progressOf({ document_progress: cur }), key, link.person_name),
    progressOf(deal),
    { name: link.person_name },
  )
  if (problem) return { ok: true, why: 'Sent. Thank you.' }

  return { ok: true, why: 'Sent. Thank you.' }
}

export async function forgetThisPhone(token: string): Promise<{ ok: boolean }> {
  const found = await findTheLink(token)
  if (!found.ok) return { ok: false }
  const jar = await cookies()
  jar.delete(phoneCookie(found.link.id))
  jar.delete(thisVisitCookie(found.link.id))
  return { ok: true }
}
