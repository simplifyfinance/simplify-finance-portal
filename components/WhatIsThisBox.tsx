'use client'
import { useState } from 'react'

// THE QUESTION MARK, ON EVERY BOX.
//
// 3 Dec 2026, on the settlements page: "we built this, but we never really
// explained to people what the things actually do." And again on 4 Dec, when
// the broker's Today shipped without them: "the question marks explaining
// everything not therE!!!"
//
// ONE LINE. My first attempt was four paragraphs a box - what it is, how a deal
// gets in, how it leaves, what to do. Fabio: "the ? are too long too much just
// say what sits on that box dont overcomplicate."
//
// So it says what sits in the box, and stops. If a sentence needs a second
// sentence, the box is wrong and a tooltip cannot fix it.
//
// IT HANGS OVER THE ROWS rather than pushing them down, so opening it does not
// move the thing somebody was about to press.
export default function WhatIsThisBox({ says, align = 'left' }: {
  says: string
  /**
   * WHICH WAY IT OPENS - 4 Dec 2026.
   *
   * The panel is 300px wide and the right-hand column is 330px, so one opened
   * from a box in that column ran straight off the edge of the screen. Fabio:
   * "when I press, it goes out of the screen. I can't read what it is."
   *
   * Anything in the right-hand column passes 'right'.
   */
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  return (
    <span className="relative inline-flex">
      <button type="button" onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Hide what is in this box' : 'What is in this box'}
        className={`grid h-[18px] w-[18px] flex-none place-items-center rounded-full border
                    text-[10.5px] font-extrabold ${open
                      ? 'border-brand bg-info-bg text-brand-ink'
                      : 'border-field-line bg-card text-faint hover:border-ink hover:text-ink'}`}>
        ?
      </button>
      {open && (
        <span className={`absolute top-[24px] z-30 w-[300px] max-w-[78vw] rounded-[10px]
                          border-[1.5px] border-info-edge bg-card px-3.5 py-2.5 text-[12.5px]
                          leading-relaxed text-body shadow-[0_10px_24px_rgba(0,0,0,.10)]
                          ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {says}
        </span>
      )}
    </span>
  )
}
