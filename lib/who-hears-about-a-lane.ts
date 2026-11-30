// WHO THE LANE EMAIL GOES TO, AND WHEN IT IS HELD BACK INSTEAD.
//
// The credit assessor allocated to the deal, with the broker copied. Never the
// broker alone: the email says credit can start, and a broker reading that with
// nobody in credit holding it is a message about work that is not going to
// happen.
//
// HELD, NOT FAILED, AND THIS IS THE WHOLE POINT OF THE FILE.
//
// The old "docs received" button refused outright when no credit assessor was
// allocated, and that was right - a person had pressed it, a person could read
// the refusal and go and allocate somebody. Nothing presses this. A refusal
// here would be read by nobody, the deal would sit there with every document
// in, and the first anyone would know is a client asking why it has been three
// weeks. Fabio's settings mock says it in one line: hold it and send the moment
// somebody is allocated.
//
// So a hold is a normal outcome, not an error. It is tried again on the next
// tick, and on the next, and it goes out by itself the moment a credit officer
// is put on the deal.

export type WhoHears =
  | { send: false; why: string }
  | { send: true; to: string; cc: string | null }

export function whoHears(opts: {
  assessorEmail?: string | null
  brokerEmail?: string | null
  assessorName?: string | null
}): WhoHears {
  const to = String(opts.assessorEmail ?? '').trim()
  const cc = String(opts.brokerEmail ?? '').trim()

  if (!to) {
    const who = String(opts.assessorName ?? '').trim()
    return {
      send: false,
      why: who
        ? `${who} is allocated to this deal but has no email address on their profile, so nobody can be told. It will send itself once that is fixed.`
        : 'No credit assessor is allocated yet, so there is nobody to tell. It will send itself the moment one is.',
    }
  }
  // A broker copied on their own email is noise, not a courtesy.
  return { send: true, to, cc: cc && cc.toLowerCase() !== to.toLowerCase() ? cc : null }
}
