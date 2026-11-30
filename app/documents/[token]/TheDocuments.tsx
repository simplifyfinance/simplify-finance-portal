'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { sendAFile } from './actions'
import { INK, LINE, MUTED, FAINT, DONE, AGAIN, FONT } from './Shell'

// THE DOCUMENTS, ON A PHONE.
//
// Most clients do this standing in a kitchen with one hand, so it is built for
// that first and the computer second. Two buttons, both the width of the
// screen, camera first.
//
// WHAT IS ALREADY IN STAYS ON THE PAGE, green and ticked, with a way to send
// another. Taking it off the list makes people think it was lost.
//
// AND THEY ONLY EVER SEE WHAT THEY HAVE SENT. Nothing on this page can be
// downloaded. A link that lets somebody read a file back is a link that leaks
// the moment it is forwarded.

export type ClientDoc = {
  key: string
  label: string
  detail?: string
  /** 'in' - we have it. 'again' - we have it and it is not good enough. */
  state: 'out' | 'in' | 'again'
  /** The sentence under the name when something has arrived. */
  note?: string
}

export default function TheDocuments({ docs, accent, token }: {
  docs: ClientDoc[]
  /** The deal's brand accent. A Navigate client must not get Simplify's blue. */
  accent: string
  token: string
}) {
  const router = useRouter()
  const pickers = useRef<Record<string, HTMLInputElement | null>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [thanks, setThanks] = useState('')

  // IT SENDS THE MOMENT THEY PICK IT. No send button to forget, and losing
  // signal in a lift costs one file rather than the lot.
  async function picked(key: string, input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setBusy(key); setProblem(''); setThanks('')
    const form = new FormData()
    form.set('file', file)
    const r = await sendAFile(token, key, form)
    setBusy(null)
    if (r.ok) { setThanks('Sent. Thank you. We will check it, usually the same business day.'); router.refresh() }
    else setProblem(r.why || 'That did not save. Please try once more.')
  }

  if (!docs.length) return null
  const left = docs.filter(d => d.state !== 'in').length

  return (
    <div style={{ marginTop: 26 }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 11, letterSpacing: '.12em',
                   textTransform: 'uppercase', fontWeight: 800, color: FAINT }}>
        What we need
      </h2>
      <p style={{ margin: '0 0 14px', fontSize: 13.5, color: MUTED, lineHeight: 1.55 }}>
        {left === 0
          ? 'Everything is in. Thank you.'
          : `${left} to go. A photo is fine — just make sure the whole page is in it.`}
      </p>

      {docs.map(d => {
        const here = d.state !== 'out'
        return (
          <div key={d.key} style={{
            border: `1px solid ${d.state === 'again' ? '#E8C9C4' : here ? '#C9E3D6' : LINE}`,
            background: d.state === 'again' ? '#FBF1EF' : here ? '#EDF7F2' : '#fff',
            borderRadius: 12, padding: '13px 14px', marginBottom: 10,
          }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 650, color: INK }}>{d.label}</p>
            {d.detail && (
              <p style={{ margin: '3px 0 0', fontSize: 13, color: MUTED, lineHeight: 1.5 }}>{d.detail}</p>
            )}

            {d.state === 'in' && (
              <p style={{ margin: '9px 0 0', fontSize: 13.2, color: DONE, fontWeight: 650 }}>
                &#10003; Got it{d.note ? ` — ${d.note}` : ''}
              </p>
            )}
            {d.state === 'again' && (
              <p style={{ margin: '9px 0 0', fontSize: 13.2, color: AGAIN, fontWeight: 650 }}>
                {d.note || 'Could you send this one again?'}
              </p>
            )}

            <input type="file" ref={el => { pickers.current[d.key] = el }}
              accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.docx,image/*,application/pdf"
              style={{ display: 'none' }}
              onChange={e => picked(d.key, e.currentTarget)} />

            <button onClick={() => pickers.current[d.key]?.click()} disabled={busy === d.key}
              style={{ display: 'block', width: '100%', marginTop: 11, border: 'none',
                       borderRadius: 10, background: here ? 'transparent' : accent,
                       color: here ? MUTED : '#06202C', padding: here ? '4px 0' : '12px 0',
                       fontSize: here ? 13 : 15, fontWeight: here ? 500 : 750,
                       textDecoration: here ? 'underline' : 'none', fontFamily: FONT,
                       opacity: busy === d.key ? 0.5 : 1 }}>
              {busy === d.key ? 'Sending…' : here ? 'Send another' : 'Add a file'}
            </button>
          </div>
        )
      })}

      {problem && (
        <p style={{ margin: '4px 2px 0', fontSize: 13, color: AGAIN, lineHeight: 1.55 }}>{problem}</p>
      )}
      {thanks && (
        <p style={{ margin: '4px 2px 0', fontSize: 13, color: DONE, lineHeight: 1.55 }}>{thanks}</p>
      )}

      <p style={{ margin: '16px 2px 0', fontSize: 12.5, color: FAINT, lineHeight: 1.6 }}>
        You&rsquo;ll only ever see what you&rsquo;ve sent. Nothing can be downloaded from this page.
      </p>
    </div>
  )
}
