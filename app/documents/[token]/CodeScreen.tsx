'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { askForACode, tryACode } from './actions'
import { tidyCode, looksLikeACode } from '@/lib/the-client-link'
import { CODE_MINUTES, REMEMBER_DEVICE_DAYS } from '@/lib/the-upload-link'
import { INK, LINE, MUTED, FAINT, FONT } from './Shell'

// CHECK IT IS YOU.
//
// Six digits to the email the link was sent to. Ten minutes, five tries, and
// at most five codes an hour - five tries is useless if a new code is free.
//
// "REMEMBER THIS PHONE" IS THEIR CHOICE AND IT STARTS UNTICKED. Somebody on a
// library computer should not have to notice a tick box to stay safe, and the
// sentence under it says what it means in words rather than leaving them to
// guess.

export default function CodeScreen({ token, to, accent }: {
  token: string; to: string; accent: string
}) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')

  async function send() {
    setBusy(true); setProblem(''); setNote('')
    const r = await askForACode(token)
    setBusy(false)
    if (r.ok) setNote('Sent. It can take a minute to arrive.')
    else setProblem(r.why || 'That did not work.')
  }

  async function go() {
    if (!looksLikeACode(code)) { setProblem('A code is six digits.'); return }
    setBusy(true); setProblem(''); setNote('')
    const r = await tryACode(token, code, remember)
    setBusy(false)
    if (r.ok) { router.refresh(); return }
    setProblem(r.why || 'That did not work.')
    setCode('')
    if (r.sendAnother) await send()
  }

  const box: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', border: `1px solid ${LINE}`, borderRadius: 11,
    padding: '15px 14px', fontSize: 26, letterSpacing: 10, textAlign: 'center',
    fontFamily: FONT, fontWeight: 700, color: INK, background: '#fff',
  }

  return (
    <div>
      <h1 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 750, color: INK }}>
        Check it&rsquo;s you
      </h1>
      <p style={{ margin: '0 0 18px', fontSize: 15, lineHeight: 1.6, color: MUTED }}>
        We&rsquo;ve emailed a six&#8209;digit code to <b style={{ color: INK }}>{to}</b>.
        It lasts {CODE_MINUTES} minutes.
      </p>

      <input value={code} onChange={e => setCode(tidyCode(e.target.value))}
        inputMode="numeric" autoComplete="one-time-code" aria-label="Your six digit code"
        placeholder="------" style={box}
        onKeyDown={e => { if (e.key === 'Enter') go() }} />

      <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', margin: '16px 2px 0',
                      fontSize: 13.5, lineHeight: 1.55, color: MUTED }}>
        <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}
          style={{ marginTop: 3, width: 17, height: 17, flex: 'none' }} />
        <span>Remember this phone for {REMEMBER_DEVICE_DAYS} days, so I don&rsquo;t need a code
          every time. Leave it unticked on a shared computer.</span>
      </label>

      <button onClick={go} disabled={busy}
        style={{ width: '100%', marginTop: 18, border: 'none', borderRadius: 11,
                 background: accent, color: '#06202C', padding: '14px 0',
                 fontSize: 16, fontWeight: 750, fontFamily: FONT,
                 opacity: busy ? 0.5 : 1 }}>
        {busy ? 'One moment…' : 'Open my documents'}
      </button>

      <button onClick={send} disabled={busy}
        style={{ display: 'block', margin: '14px auto 0', border: 'none', background: 'none',
                 fontSize: 13.5, color: MUTED, textDecoration: 'underline', fontFamily: FONT }}>
        Send me a new code
      </button>

      {problem && <p style={{ margin: '14px 0 0', fontSize: 13.5, color: '#B03A2E', lineHeight: 1.55 }}>{problem}</p>}
      {note && <p style={{ margin: '14px 0 0', fontSize: 13.5, color: FAINT, lineHeight: 1.55 }}>{note}</p>}
    </div>
  )
}
