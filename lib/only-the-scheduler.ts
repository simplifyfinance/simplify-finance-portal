// IS THIS THE CLOCK, OR SOMEBODY WITH A WEB BROWSER.
//
// A job that runs on a schedule has no signed-in user and no signed link, so
// the two questions every other route asks cannot be asked here. It still has
// to ask SOMETHING: a route that emails every client with an outstanding
// document is not a route that should answer to whoever types its address.
//
// TWO WAYS IN, AND BOTH ARE PROOF.
//   x-vercel-cron   set by Vercel on its own scheduled calls and strippable
//                   from outside - a request from the internet cannot carry it
//   CRON_SECRET     a shared secret, for running it by hand or from elsewhere
//
// WITH NO SECRET SET AND NO VERCEL HEADER, THE ANSWER IS NO. An environment
// variable that has not been filled in must never mean "let everybody in" -
// that is the shape of fault that sits unnoticed until somebody finds it.

import { NextResponse } from 'next/server'

export function onlyTheScheduler(req: { headers: { get(name: string): string | null } }):
  { refusal: NextResponse | null } {
  if (req.headers.get('x-vercel-cron')) return { refusal: null }

  const want = String(process.env.CRON_SECRET || '').trim()
  if (want && req.headers.get('authorization') === `Bearer ${want}`) return { refusal: null }

  // NOT A WORD ABOUT WHY. Somebody poking at this learns nothing about whether
  // the secret is set, or wrong, or missing.
  return { refusal: NextResponse.json({ ok: false }, { status: 401 }) }
}
