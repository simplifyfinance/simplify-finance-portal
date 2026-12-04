'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { BUILD, CHECK_MS, FAST_CHECK_MS, reloadsItself, somebodyIsTyping, VERSION_URL, isNewer }
  from '@/lib/new-version'

// NEW VERSION READY - THE LINE IN THE SIDEBAR.
//
// docs/approved-looks/one-new-version.html, layout C, which Fabio picked on
// 6 Oct 2026: under his name, out of the way of the deal, always visible.
//
// WHY IT NEVER RELOADS BY ITSELF. Somebody mid-sentence in a fact find would
// lose the sentence. It waits for the click, every time.
//
// AND WHAT THE CLICK DOES FIRST. Every box in this portal saves when it loses
// focus, so the button takes the focus off whatever is being typed in, waits
// for that save to land, and only then reloads. Anything still unsaved after
// that is already covered by the draft that survives a dead tab - see
// components/InternalNotes.tsx.
export default function NewVersion() {
  const [ready, setReady] = useState(false)
  const [going, setGoing] = useState(false)
  // WHICH SCREEN IS IN FRONT. Today reloads itself; a fact find does not.
  const where = usePathname()
  const auto = reloadsItself(where)

  useEffect(() => {
    if (BUILD === 'dev') return   // nothing is deployed on a laptop
    let alive = true

    const ask = async () => {
      if (!alive || document.hidden) return
      try {
        const r = await fetch(VERSION_URL, { cache: 'no-store' })
        if (!r.ok) return
        const j = await r.json()
        if (alive && isNewer(BUILD, j?.build)) setReady(true)
      } catch {
        // Offline, or the network said no. Not knowing is not a new version.
      }
    }

    ask()
    // A READ-ONLY SCREEN IS ASKED MORE OFTEN, because it is the one two people
    // compare out loud. 4 Dec 2026 - Fabio and Kylie spent two hours on three
    // files against five, and the whole difference was her tab running the
    // morning's build. See reloadsItself().
    const timer = setInterval(ask, auto ? FAST_CHECK_MS : CHECK_MS)
    // Coming back to a tab that has been sitting all morning is exactly when
    // the answer has changed, so ask then too rather than waiting out the cycle.
    const look = () => { if (!document.hidden) ask() }
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
    }
  }, [auto])

  // ONE WAY OUT OF HERE, PRESSED OR NOT - 4 Dec 2026.
  //
  // The button and the automatic reload go through the same function, so the
  // blur that lets a half-typed box save can never be skipped by one of them.
  // There is one reload in this file and this is it.
  const reload = () => {
    setGoing(true)
    const typing = document.activeElement as HTMLElement | null
    try { typing?.blur() } catch { /* nothing was focused */ }
    // Long enough for the save that the blur started to reach the database.
    window.setTimeout(() => window.location.reload(), 1400)
  }

  // ON TODAY IT DOES NOT WAIT TO BE PRESSED - 4 Dec 2026.
  //
  // Fabio: "How do we make sure the screens are all live and they're all up to
  // date?" The data already was - the band re-asks every ninety seconds. What
  // never changed was the CODE, and only a real reload replaces that.
  //
  // UNLESS SOMEBODY IS TYPING. The credit band has a note box on every day, and
  // reloading mid-sentence is the reason this asked rather than acted in the
  // first place. So it waits, checks again every second, and goes the moment
  // the cursor leaves.
  useEffect(() => {
    if (!ready || !auto || going) return
    let alive = true
    const go = () => {
      if (!alive) return
      if (somebodyIsTyping(document.activeElement)) return
      alive = false
      reload()
    }
    go()
    const id = setInterval(go, 1000)
    return () => { alive = false; clearInterval(id) }
  }, [ready, auto, going])

  if (!ready) return null

  return (
    <div className="flex items-center gap-2 mb-3 rounded-[9px] px-2.5 py-2
      bg-brand/[.14] border border-brand/30">
      <span aria-hidden className="w-[7px] h-[7px] rounded-full bg-brand flex-none" />
      <span className="text-[11px] font-[650] text-brand whitespace-nowrap">
        {going ? 'Reloading…' : auto ? 'Updating…' : 'New version'}
      </span>
      {/* The button stays for the pages that do not reload themselves, and
          as the way out for somebody who has been typing on Today for a while. */}
      <button onClick={reload} disabled={going}
        aria-label="Reload to get the new version"
        className="ml-auto text-[10.5px] font-[650] text-on-brand bg-brand
          rounded-md px-2.5 py-[3px] disabled:opacity-60">
        Reload
      </button>
    </div>
  )
}
