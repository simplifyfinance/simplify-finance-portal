// WHO HAS YOU NOW - the handover sentence in the formal approval email.
//
// 1 Dec 2026. The picker is gone. Fabio: "why is this even there??? we dont
// talk about specific people if its not the broker". These ticks exist to stop
// a name walking back in: the only person this email names is the broker.
import { describe, it, expect } from 'vitest'
import { handoverLine, firstNameOf, NO_NEW_CREDIT } from './who-has-you-now'
import { readFileSync } from 'fs'

describe('the handover sentence', () => {
  it('introduces the team by what it does, never by name', () => {
    const line = handoverLine({ brokerName: 'Marco Ferreira' })
    expect(line).toContain('Our settlements team will look after it from here')
    expect(line).toContain('loan documents')
  })

  it('and names the broker, who is the relationship', () => {
    expect(handoverLine({ brokerName: 'Marco Ferreira' }))
      .toContain('Marco is still across the file')
  })

  it('first name only - a client does not call him Mr Ferreira', () => {
    expect(handoverLine({ brokerName: 'Marco Ferreira' })).not.toContain('Ferreira')
  })

  it('no broker on the deal is a shorter sentence, not a dangling one', () => {
    const line = handoverLine({ brokerName: '' })
    expect(line).toContain('Our settlements team')
    expect(line).not.toContain('still across the file')
    expect(line.trim().endsWith('.')).toBe(true)
  })

  it('and it is never empty, whatever it is handed', () => {
    expect(handoverLine({} as any).length).toBeGreaterThan(20)
    expect(handoverLine({ brokerName: null }).length).toBeGreaterThan(20)
  })
})

describe('the first name', () => {
  it('is the first word', () => {
    expect(firstNameOf('Marco Ferreira')).toBe('Marco')
  })
  it('and nothing is nothing', () => {
    expect(firstNameOf(null)).toBe('')
  })
})

describe('the no-new-credit warning', () => {
  it('names what actually catches people out', () => {
    expect(NO_NEW_CREDIT).toContain('car loan')
    expect(NO_NEW_CREDIT).toContain('buy now pay later')
  })
  it('and gives them a way out rather than only a rule', () => {
    expect(NO_NEW_CREDIT).toContain('call us first')
  })
})

// THE PICKER IS GONE AND STAYS GONE.
describe('nobody is named', () => {
  const ROUTE = readFileSync('app/api/send-milestone-email/route.ts', 'utf8')
  const SCREEN = readFileSync('components/MilestoneEmails.tsx', 'utf8')
  const WHO = readFileSync('lib/who-has-you-now.ts', 'utf8')

  it('the send screen has no people to tick', () => {
    expect(SCREEN).not.toContain('Who has them from here')
    expect(SCREEN).not.toContain('contactIds')
  })

  it('the route neither reads the team nor passes a pick', () => {
    expect(ROUTE).not.toContain('suggestedContacts')
    expect(ROUTE).not.toContain('pickOrder')
    expect(ROUTE).not.toContain('contactsFrom')
  })

  it('and the sentence cannot take names even if somebody tries', () => {
    expect(WHO, 'a contacts argument is how the names come back')
      .not.toMatch(/contacts/)
  })

  it('the settlements flags are not read here at all', () => {
    expect(ROUTE).not.toContain('sees_settlements')
    expect(ROUTE).not.toContain('settlements_team')
  })
})

// WHOEVER PRESSED SEND GETS A COPY - 2 Oct 2026, broken 19 Nov, fixed today.
describe('the sender is copied', () => {
  const SEND = readFileSync('lib/milestone-send.ts', 'utf8')
  const ROUTE = readFileSync('app/api/send-milestone-email/route.ts', 'utf8')

  it('off the person at the keyboard, not off the signature', () => {
    expect(SEND).toContain('const whoPressedSend = txt(input.pressedSend) || txt(input.sender.email)')
    expect(SEND).toContain('if (whoPressedSend) cc.push(whoPressedSend)')
  })

  it('and the route hands over the real sender, both times', () => {
    expect(ROUTE.match(/pressedSend: sender\.email/g)?.length).toBe(2)
  })

  it('which is NOT the signer - that one may be the team', () => {
    expect(ROUTE).toContain('sender: { name: who.name, email: who.email, phone: who.phone },')
  })
})

// MORE THAN ONE ATTACHMENT - 1 Dec 2026, asked for by settlements.
describe('attachments', () => {
  const SCREEN = readFileSync('components/MilestoneEmails.tsx', 'utf8')
  const ROUTE = readFileSync('app/api/send-milestone-email/route.ts', 'utf8')

  it('the picker takes more than one', () => {
    expect(SCREEN).toContain('multiple')
    expect(SCREEN).toContain('const [files, setFiles] = useState<File[]>([])')
  })

  it('a second pick adds rather than replaces', () => {
    expect(SCREEN, 'replacing would silently drop the letter they already chose')
      .toContain('setFiles(was => [...was, ...picked.filter(')
  })

  it('every one of them is sent', () => {
    expect(SCREEN).toContain("for (const f of files) body.append('file', f)")
    expect(ROUTE).toContain("form.getAll('file')")
  })

  it('and the letter is still compulsory where it is promised', () => {
    expect(SCREEN).toContain('if (wantsLetter && !files.length)')
    expect(SCREEN).toContain('(wantsLetter && !files.length)')
  })
})
