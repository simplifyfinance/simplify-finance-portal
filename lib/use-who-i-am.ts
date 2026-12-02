'use client'
import { useEffect, useState } from 'react'
import { createSupabaseBrowser } from './supabase-browser'

// WHOSE NAME GOES AGAINST THE THING I JUST DID.
//
// 2 Dec 2026. The quick look can now clear an outstanding and write a settlement
// update, and both record who. The board it is drawn from has never needed to
// know who is signed in, and threading a name down through the deals page, the
// board and the card to reach a panel at the bottom is four files changed to
// carry one string.
//
// So it asks. One row, once per mount, and an empty name is a real answer - an
// outstanding cleared by somebody the portal could not name is still cleared.
export function useWhoIAm(): { name?: string | null } | null {
  const [me, setMe] = useState<{ name?: string | null } | null>(null)
  useEffect(() => {
    let alive = true
    const supabase = createSupabaseBrowser()
    void (async () => {
      const { data: u } = await supabase.auth.getUser()
      const id = u?.user?.id
      if (!id || !alive) return
      const { data } = await supabase.from('user_profiles')
        .select('full_name').eq('id', id).maybeSingle()
      if (alive) setMe({ name: (data as any)?.full_name || '' })
    })()
    return () => { alive = false }
  }, [])
  return me
}
