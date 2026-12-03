'use client'

import { useState, useTransition } from 'react'
import { submitReview, markPosted } from './actions'
import { logoFor, markFor } from '@/lib/review-for-good'
import type { Charity, ReviewLinks } from '@/lib/review-for-good'

// THE CLIENT'S OWN SCREEN.
//
// Three states and nothing else: the form, the thank you for four or five
// stars, and the thank you for three or less. The only difference between the
// last two is whether they are asked to post it anywhere - that is the whole
// gate, and the donation is identical either way.

type Props = {
  token: string
  charities: Charity[]
  links: ReviewLinks
  counter: string
  accent: string
}

const INK = '#17140F'
const BODY = '#55534e'
const FAINT = '#8f8b82'
const LINE = '#E6E0D6'

// It sits directly under the brand band the page draws, so it is the bottom
// half of one card rather than a second card with a seam across the middle.
const card: React.CSSProperties = {
  maxWidth: 460, margin: '0 auto', background: '#fff', border: `1px solid ${LINE}`,
  borderTop: 'none', borderRadius: '0 0 16px 16px', overflow: 'hidden',
}
const label: React.CSSProperties = {
  fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase',
  color: FAINT, margin: '0 0 9px',
}
const fine: React.CSSProperties = {
  fontSize: 11.5, color: FAINT, textAlign: 'center', lineHeight: 1.5, margin: '9px 0 0',
}

export default function ReviewForm(props: Props) {
  const { token, charities, links, counter, accent } = props
  const [charity, setCharity] = useState('')
  const [stars, setStars] = useState(0)
  const [words, setWords] = useState('')
  const [done, setDone] = useState<null | number>(null)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  const chosen = charities.find(c => c.key === charity)
  const ready = Boolean(charity) && stars > 0 && !pending

  function send() {
    setError('')
    start(async () => {
      const r = await submitReview(token, { charity, stars, words })
      if (r.ok) setDone(stars)
      else setError(r.error)
    })
  }

  // COPY HAPPENS ON THE TAP, NOT BEFORE IT.
  //
  // A browser only allows a page to write to the clipboard while it is handling
  // something the person did. So the one tap copies and opens, and the screen
  // says "tapping either button copies your words" rather than claiming it has
  // already happened. If the browser refuses, they still get where they are
  // going - they just type it themselves.
  function go(where: 'google' | 'productreview', url: string) {
    if (words.trim()) {
      try { void navigator.clipboard?.writeText(words.trim()) } catch { /* they can type it */ }
    }
    void markPosted(token, where)
    window.open(url, '_blank', 'noopener')
  }

  if (done !== null) {
    const high = done >= 4
    return (
      <div style={card}>
        <div style={{ padding: '24px 22px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: 38, lineHeight: 1, marginBottom: 10 }}>&#128153;</div>
          <h1 style={{ margin: '0 0 10px', fontSize: 19, fontWeight: 750, color: INK,
                       lineHeight: 1.3, letterSpacing: '-.01em' }}>
            Thank you. We are donating $25 to {chosen?.name || 'a children’s charity'}.
          </h1>

          {high ? (
            <>
              <p style={{ margin: '16px 0 0', fontSize: 13.6, lineHeight: 1.55, color: BODY }}>
                <b style={{ color: INK }}>Your review is not live yet.</b> Please follow the next
                step to finish it off.
              </p>
              {words.trim() ? (
                <p style={{ margin: '20px 0 13px', fontSize: 12.9, lineHeight: 1.5, color: '#6c6960' }}>
                  Tapping either button copies your words. On the next screen, just paste.
                </p>
              ) : <div style={{ height: 18 }} />}

              {links.google ? (
                <button onClick={() => go('google', links.google)} style={{
                  display: 'block', width: '100%', border: 'none', cursor: 'pointer',
                  borderRadius: 10, padding: 13, background: accent, color: '#08252F',
                  fontSize: 14.5, fontWeight: 750, fontFamily: 'inherit', marginBottom: 8 }}>
                  Please post it on Google
                  <span style={{ display: 'block', fontWeight: 600, fontSize: 11.6, opacity: .72,
                                 marginTop: 2 }}>if you have a Gmail account</span>
                </button>
              ) : null}

              {links.productreview ? (
                <button onClick={() => go('productreview', links.productreview)} style={{
                  display: 'block', width: '100%', cursor: 'pointer', background: '#fff',
                  border: `1px solid ${LINE}`, borderRadius: 10, padding: 11, color: INK,
                  fontSize: 13.3, fontWeight: 700, fontFamily: 'inherit' }}>
                  Please post it on ProductReview
                  <span style={{ display: 'block', fontWeight: 600, fontSize: 11.6, opacity: .7,
                                 marginTop: 2 }}>if you do not</span>
                </button>
              ) : null}

              {links.productreview ? (
                <p style={fine}>
                  If ProductReview asks whether you were offered a reward, the honest answer is
                  yes &mdash; we donate the $25 either way.
                </p>
              ) : null}
              <p style={{ ...fine, marginTop: 14 }}>Thirty seconds, and then you are done.</p>
            </>
          ) : (
            <>
              <p style={{ margin: '14px 0 0', fontSize: 13.6, lineHeight: 1.55, color: BODY }}>
                If there is anything further we could have done, please feel free to share it
                with us.
              </p>
              <p style={{ ...fine, marginTop: 16 }}>We read every one.</p>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={card}>
      <div style={{ padding: '21px 22px 4px', textAlign: 'center' }}>
        <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.14em',
                    textTransform: 'uppercase', color: accent, margin: '0 0 9px' }}>
          Review for Good
        </p>
        <h1 style={{ margin: '0 0 9px', fontSize: 20, lineHeight: 1.3, color: INK,
                     fontWeight: 750, letterSpacing: '-.015em' }}>
          Tell us how we did and we&rsquo;ll donate $25 to a children&rsquo;s charity of your choice.
        </h1>
        <p style={{ margin: 0, fontSize: 13.6, lineHeight: 1.55, color: BODY }}>
          Your feedback is really important to us, and you will help a child in need.
        </p>
      </div>

      <div style={{ padding: '15px 22px 2px' }}>
        <p style={label}>You choose where it goes</p>
        {charities
          .filter(c => !charity || c.key === charity)
          .map(c => {
            const on = c.key === charity
            return (
              <div key={c.key} onClick={() => setCharity(on ? '' : c.key)} style={{
                display: 'flex', gap: 11, alignItems: 'flex-start', cursor: 'pointer',
                border: `1px solid ${on ? accent : LINE}`, borderRadius: 11,
                padding: '10px 11px', marginBottom: 8, background: on ? '#F7FCFF' : '#fff' }}>
                {/* THEIR BEAR, NOT TWO LETTERS. 3 Dec 2026. This square has been
                    showing "BC" since the day it shipped, on the one screen a
                    client sees. Fabio: "make sure you use the bear we agreed on".
                    A cause with no file still gets its colour, so nothing here can
                    come out as a broken picture. */}
                <span style={{ width: 40, height: 40, borderRadius: 9, flex: 'none',
                               background: c.colour, display: 'grid', placeItems: 'center',
                               overflow: 'hidden', color: '#fff', fontWeight: 800, fontSize: 11 }}>
                  {logoFor(c.key)
                    ? <img src={logoFor(c.key)} alt={c.name}
                           style={{ width: '100%', height: '100%', objectFit: 'cover',
                                    display: 'block' }} />
                    : markFor(c.key, c.name)}
                </span>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 13.3, fontWeight: 700, color: INK,
                                 lineHeight: 1.3 }}>{c.name}</span>
                  <span style={{ display: 'block', fontSize: 12.2, color: '#6c6960',
                                 lineHeight: 1.45, marginTop: 2 }}>{c.line}</span>
                  {c.learnUrl ? (
                    <a href={c.learnUrl} target="_blank" rel="noopener noreferrer"
                       onClick={e => e.stopPropagation()}
                       style={{ display: 'inline-block', fontSize: 11.6, fontWeight: 650,
                                color: '#6c6960', marginTop: 5, textDecoration: 'none',
                                borderBottom: `1px solid ${LINE}`, paddingBottom: 1 }}>
                      Learn about them &rarr;
                    </a>
                  ) : null}
                </span>
                <span style={{ width: 17, height: 17, borderRadius: '50%', flex: 'none',
                               marginTop: 12, border: `2px solid ${on ? accent : '#D7D1C7'}`,
                               display: 'grid', placeItems: 'center' }}>
                  {on ? <i style={{ width: 8, height: 8, borderRadius: '50%',
                                    background: accent, display: 'block' }} /> : null}
                </span>
              </div>
            )
          })}
      </div>

      <div style={{ padding: '6px 22px 0', textAlign: 'center' }}>
        <p style={{ ...label, margin: '13px 0 0' }}>How did we do?</p>
        <div style={{ display: 'flex', gap: 9, justifyContent: 'center', margin: '9px 0 2px' }}>
          {[1, 2, 3, 4, 5].map(n => (
            <span key={n} role="button" aria-label={`${n} stars`} onClick={() => setStars(n)}
                  style={{ fontSize: 33, lineHeight: 1, cursor: 'pointer',
                           color: n <= stars ? '#C8912A' : '#E2DCD2' }}>&#9733;</span>
          ))}
        </div>
        <textarea value={words} onChange={e => setWords(e.target.value)}
          placeholder="What stood out? Anything we could have done better?"
          style={{ width: '100%', border: `1px solid ${LINE}`, borderRadius: 10,
                   padding: '10px 12px', fontSize: 13.2, minHeight: 68, background: '#fff',
                   color: INK, marginTop: 11, fontFamily: 'inherit', lineHeight: 1.5 }} />

        <button onClick={send} disabled={!ready} style={{
          display: 'block', width: '100%', border: 'none', borderRadius: 10, padding: 13,
          fontSize: 14.5, fontWeight: 750, marginTop: 11, fontFamily: 'inherit',
          cursor: ready ? 'pointer' : 'default',
          background: ready ? accent : '#E8E3DA', color: ready ? '#08252F' : '#a9a49b' }}>
          {pending ? 'Just a moment…' : 'Send it — we donate $25'}
        </button>

        {error ? (
          <p style={{ ...fine, color: '#8a3b2f' }}>{error}</p>
        ) : (
          <p style={fine}>We donate the $25 whether you rate us five stars or one. It costs you
            nothing.</p>
        )}
      </div>

      {counter ? (
        <div style={{ background: '#F6EFE4', margin: '14px 22px 0', borderRadius: 11,
                      padding: '11px 13px', fontSize: 12.5, color: '#6b5f49', lineHeight: 1.5,
                      textAlign: 'center' }}>{counter}</div>
      ) : null}

      <p style={{ ...fine, padding: '9px 22px 18px', margin: 0 }}>
        We read every one. No account, no sign-up, nothing to download.
      </p>
    </div>
  )
}

function initials(name: string): string {
  return String(name || '').split(/[\s,]+/).filter(Boolean).slice(0, 2)
    .map(w => w[0]).join('').toUpperCase() || '♥'
}
