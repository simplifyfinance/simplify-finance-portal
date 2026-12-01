// WHO HAS YOU NOW.
//
// 17 Nov 2026. The formal approval email is also the welcome - the spec makes
// them one email - so it has to say who the client deals with from here.
//
// IT IS A CHOICE, NOT A LOOKUP, AND IT TOOK FOUR GOES TO GET THERE.
//
// 1. Named the broker, the credit officer and the compliance owner off the
//    deal. Fabio: "we dont need to introduce the credit person where did you
//    get that from?" The credit officer's work is finished before this email
//    exists, and the client has no idea what compliance is.
//
// 2. Introduced whoever was sending it, by name. Fabio: "do they intorduce the
//    perosnal by name???" No - the email is SIGNED by them. A third-person
//    introduction above a first-person signature reads as though somebody else
//    wrote it about them.
//
// 3. Worked the settlements people out from the sees_settlements flag and used
//    those. Fabio: "cant broker choose to introduce people could be belle could
//    julian". A broker sending a formal approval knows who is picking the file
//    up; the record does not.
//
// 4. The sender picked, from the whole team, with the settlements people
//    pre-ticked. Lasted a fortnight.
//
// 5. THIS ONE: NOBODY IS NAMED. 1 Dec 2026, Fabio on the picker: "why is this
//    even there??? we dont talk about specific people if its not the broker".
//
//    He is right, and attempt 4 could not answer it. Nobody ever edited the
//    picker, so it was not a choice - it was two names hardcoded into every
//    formal approval behind a control that implied otherwise. Replies already
//    go to the broker, so a name bought the client nothing but a second person
//    to chase. And a name outlives the job: somebody leaves, and the email in
//    that client's inbox still introduces them two years later.
//
//    So the email says the team and names the broker, which is the one person
//    whose relationship this is. True on the day it is sent and true forever.
//
// WHY THIS MATTERS MORE THAN IT LOOKS. The sentence said "I'll be looking after
// your settlement from here". True when settlements send it. False when Kylie
// or the broker does - and a client who believes it replies to the wrong person
// for three weeks, which nobody here would see.
const txt = (v: any) => String(v ?? '').trim()

/** Just the first name - how a client thinks of their broker. */
export function firstNameOf(full: any): string {
  return txt(full).split(/\s+/)[0] || ''
}

export type Handover = {
  /** The broker on the deal, for the closing clause. */
  brokerName?: any
}

/**
 * THE HANDOVER, IN ONE SENTENCE.
 *
 * ONE SENTENCE, NO NAMES, NO BRANCHES. The team is introduced by what it does
 * and the broker by name, because he is the only person on it whose name a
 * client already knows and the only one who outlasts a roster.
 */
export function handoverLine(h: Handover): string {
  const broker = firstNameOf(h?.brokerName)
  return 'Our settlements team will look after it from here and will be in touch shortly with your '
    + 'loan documents.' + (broker ? ` ${broker} is still across the file if you need them.` : '')
}

/**
 * THE ONE WARNING THIS EMAIL CARRIES.
 *
 * From the spec: "a reminder not to take new credit before settlement". Last in
 * the email on purpose - a client who reads nothing else reads the last thing -
 * and it names the three things that actually catch people out rather than
 * saying "any new credit", which sounds like it means a mortgage.
 *
 * NOT A SCARE. A bank re-checks the file before settlement and a new liability
 * can change what was approved. Said plainly, with a way out: ring us first.
 */
export const NO_NEW_CREDIT =
  'Please don’t take on any new credit before settlement — a new card, a car loan, '
  + 'even a buy now pay later account. Your lender re-checks everything before the money moves, '
  + 'and a new debt can change what has been approved. If something is unavoidable, call us first '
  + 'and we will work out where it leaves us.'
