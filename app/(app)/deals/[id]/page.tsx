import { notFound, redirect } from 'next/navigation'
import { todayYmd } from '@/lib/periods'
import { createSupabaseServer } from '@/lib/supabase-server'
import DealNoAccess from '@/components/DealNoAccess'
import DealPageClient from './DealPageClient'


type DealWithClient = {
  id: string
  deal_name: string
  deal_type: string
  assigned_broker: string
  assigned_credit_officer?: string | null
  clients: { first_name: string; last_name: string; email?: string }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createSupabaseServer()
  const { data } = await supabase.from('deals').select('deal_name').eq('id', id).single()
  // The deal name alone. The group's template adds " · ONE", so there is one
  // place that decides how a tab is punctuated rather than twenty.
  //
  // THE MOST USEFUL TAB IN THE PORTAL. On an afternoon with five deals open
  // this is the only thing that tells them apart, and a browser cuts the title
  // from the right - so the client's name goes first and survives.
  return { title: data?.deal_name || 'Deal' }
}

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ stage?: string }> }) {
  const { id } = await params
  const { stage } = await searchParams
  const supabase = await createSupabaseServer()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // THE TWO QUERIES GO TOGETHER, NOT ONE AFTER THE OTHER.
  //
  // 22 Nov 2026. Belle and Ellesse, after a week on the settlement process:
  // "When I click on a deal, it doesn't open immediately. There's a bit delay
  // before the deal loads."
  //
  // Opening a deal was four round trips to the database in a row - the tab
  // title, who you are, what your role is, and then the deal itself - and
  // nothing is drawn until the last one answers. The role and the deal do not
  // depend on each other; they were only sequential because they were written
  // one under the other. One round trip of the four, for free.
  //
  // The other half of her complaint is that the browser sat on the old page
  // for all of it with nothing to show. See loading.tsx beside this file.
  //
  // The database is the only judge of who may see a deal. These queries run as
  // the signed-in user, so row level security has already applied the flags and
  // the broker grants. There is deliberately no second copy of those rules here
  // - a hardcoded copy is how the app and the database drift apart.
  const [{ data: profile }, { data: deal }] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single(),
    supabase
      .from('deals')
      .select('*, clients(first_name, last_name, email)')
      .eq('id', id)
      .maybeSingle(),
  ])
  const userRole = profile?.role || ''

  if (!deal) {
    // Nothing came back. Either the deal does not exist, or it does and this person
    // may not open it. Those need different answers, so ask.
    const { data: exists } = await supabase.rpc('deal_exists', { p_deal_id: id })
    if (exists) return <DealNoAccess />
    return notFound()
  }

  // A DEAL OPENS ON THE FACT FIND. ALWAYS.
  //
  // It used to open on whichever tab the deal's phase said it had reached, or on
  // whichever tab anybody last clicked. Both meant that opening a deal to read
  // it landed you in the BC - and the fact find is where the internal notes, the
  // purpose and the client's goals are. That is what somebody opening a deal
  // wants to see first, whatever stage the deal has reached.
  //
  // Fabio, 7 Sep 2026: "I wanted to open on the first tab, which is the fact find
  // tab. The fact find tab that has internal notes, the purpose and the goals of
  // the deal. That's the point of opening the deal for the first time."
  //
  // A link that names a tab still wins - the board's "open at compliance", the
  // ready-to-proceed emails, "Open BC tab" - because that is somebody asking for
  // a particular tab rather than opening the deal.
  // PASSED THROUGH AS IT ARRIVED, EMPTY AND ALL. The fallback used to be here,
  // which meant the page could not tell "no tab was asked for" from "Fact Find
  // was asked for" - and the page needs that difference to decide between the
  // tab in the link and the stage the deal is at. See DealPageClient.
  // IS THE PERSON LOOKING A CREDIT ASSESSOR, and what is today in Sydney.
  // Both only so the deal page can ask her to tick a finished piece of work off
  // her day - see components/FinishedWithIt.tsx. Nobody else is asked anything,
  // so for everybody else this is one small query that answers "no".
  const { data: auth } = await supabase.auth.getUser()
  const { data: officer } = auth?.user?.id
    ? await supabase.from('credit_officers').select('id').eq('user_id', auth.user.id).maybeSingle()
    : { data: null }

  return <DealPageClient deal={deal as DealWithClient} initialStage={stage} userRole={userRole}
    myOfficerId={(officer as any)?.id || null} serverToday={todayYmd()} />
}
