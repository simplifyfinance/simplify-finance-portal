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

export async function forgetThisPhone(token: string): Promise<{ ok: boolean }> {
  const found = await findTheLink(token)
  if (!found.ok) return { ok: false }
  const jar = await cookies()
  jar.delete(phoneCookie(found.link.id))
  jar.delete(thisVisitCookie(found.link.id))
  return { ok: true }
}
