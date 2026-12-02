// THE CREDIT ASSESSOR ON A DEAL, AND HOW TO REACH THEM.
//
// 2 Dec 2026. Two places needed this and both wrote their own version: the
// move-back route, and now the email that tells a broker their client has
// picked a bank. A third copy is how one of them quietly stops working the day
// somebody changes how an officer is linked to a login.
//
// TWO HOPS, BECAUSE AN OFFICER IS NOT A LOGIN. credit_officers holds the name
// the business uses; user_profiles holds the address. An officer whose login
// was never linked has a name and no email, and that is a thing to SAY rather
// than a thing to fail on - see the callers, which carry on without them.
const txt = (v: any) => String(v ?? '').trim()

export type OnCredit = { name: string; email: string }

export async function whoIsOnCredit(supabase: any, deal: any): Promise<OnCredit | null> {
  const id = txt(deal?.assigned_credit_officer)
  if (!id) return null
  try {
    const { data: officer } = await supabase.from('credit_officers')
      .select('name, user_id').eq('id', id).maybeSingle()
    if (!officer) return null
    let name = txt(officer.name)
    let email = ''
    if (txt(officer.user_id)) {
      const { data: p } = await supabase.from('user_profiles')
        .select('email, full_name').eq('id', officer.user_id).maybeSingle()
      email = txt(p?.email)
      name = txt(p?.full_name) || name
    }
    return { name, email }
  } catch {
    // A notification is never worth failing a deal over. No officer found is
    // the same answer as no officer allocated: nobody is copied.
    return null
  }
}
