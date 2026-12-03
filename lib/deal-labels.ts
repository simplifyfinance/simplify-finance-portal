import { isSellAndBuild } from './sale-build'

// What a deal IS, worked out from the deal rather than typed onto it.
//
// Fabio, 1 Sep 2026: "find a way to prepopulate labels based on BC and LO". A
// label somebody types is a label that drifts — the deal changes from a purchase
// to a refinance and the chip still says purchase forever. These are derived, so
// they cannot be wrong for long.
//
// Two chips, not one, because a deal has two independent facts about it: what
// kind of transaction it is, and what the property is for. "Purchase" and
// "Owner occupied" are both true at once, and squashing them into one label
// loses whichever one you drop.

export type TypeId = 'purchase' | 'refinance' | 'equity_release' | 'construction' | 'unknown'
export type UseId = 'owner_occupied' | 'investment' | 'smsf' | 'unknown'

export const TYPE_LABEL: Record<TypeId, string> = {
  purchase: 'Purchase',
  refinance: 'Refinance',
  equity_release: 'Equity release',
  construction: 'Construction',
  unknown: '',
}

export const USE_LABEL: Record<UseId, string> = {
  owner_occupied: 'Owner occupied',
  investment: 'Investment',
  smsf: 'SMSF',
  unknown: '',
}

// Defaults. Every one is overridable from Settings — these are only the starting
// point, and nothing on a card is colour alone: the word is always in the chip,
// so a colourblind reader, a printout or a phone in sunlight loses nothing.
export const TYPE_COLOUR: Record<TypeId, string> = {
  purchase:       '#0E6FA0',
  refinance:      '#1E7A4A',
  equity_release: '#0F6E6E',
  construction:   '#946017',
  unknown:        '#7A7266',
}

export const USE_COLOUR: Record<UseId, string> = {
  owner_occupied: '#5B4B8A',
  investment:     '#A3376B',
  smsf:           '#B25A33',
  unknown:        '#7A7266',
}

// BC templates carry both facts. Mapped once, here, rather than guessed at by
// every screen that wants to show a chip.
const FROM_TEMPLATE: Record<string, { type?: TypeId; use?: UseId }> = {
  refinance_equity:    { type: 'equity_release', use: 'owner_occupied' },
  refinance_only:      { type: 'refinance' },
  oo_purchase:         { type: 'purchase', use: 'owner_occupied' },
  oo_lvr_compare:      { type: 'purchase', use: 'owner_occupied' },
  investment_purchase: { type: 'purchase', use: 'investment' },
  investment_equity:   { type: 'equity_release', use: 'investment' },
  buy_sell:            { type: 'purchase' },
  fhb:                 { type: 'purchase', use: 'owner_occupied' },
  bridging:            { type: 'purchase' },
  family_pledge:       { type: 'purchase', use: 'owner_occupied' },
  smsf:                { type: 'purchase', use: 'smsf' },
  construction:        { type: 'construction' },
  // 20 Oct 2026. Neither of these was here, so a top up wore an "unknown" chip
  // on every board - and this map is also what sets a deal's transaction type,
  // which the settlements board uses to tell refinances from purchases.
  //
  // A top up releases money against a property they already own without the
  // loan moving. Of the four types this portal has, equity release is the one
  // that is true; refinance would be a lie about a discharge that is not
  // happening. The use is deliberately left off both - it follows the property,
  // and a deal can top up an investment to buy a home.
  top_up:              { type: 'equity_release' },
  top_up_purchase:     { type: 'purchase' },
}

const TYPE_WORDS: [RegExp, TypeId][] = [
  [/equity\s*release/i, 'equity_release'],
  [/refinanc/i,         'refinance'],
  [/construct/i,        'construction'],
  [/purchase|buy/i,     'purchase'],
]
const USE_WORDS: [RegExp, UseId][] = [
  [/smsf|super/i,                    'smsf'],
  [/invest/i,                        'investment'],
  [/owner.?occupied|\boo\b|\bppor\b/i, 'owner_occupied'],
]

// The settlement fields win when they exist: they were set at lodgement, which is
// later and more certain than anything chosen at BC. Then the BC template. Then
// whatever words are on the deal itself.
/**
 * WHAT THE TEMPLATE ALREADY SAYS THE PROPERTY IS FOR.
 *
 * 29 Oct 2026, Fabio, on an Investment purchase: "Property type preloads INV".
 * It does, and it should - but it was ALSO still asking, which is how one fact
 * ends up in two boxes that can disagree. The form now asks only where this
 * returns nothing.
 *
 * In the dropdown's own words, so the value that reaches the broker notes and
 * the compliance wording is the same string a person would have picked.
 *
 * EMPTY WHERE THE TEMPLATE GENUINELY DOES NOT KNOW. A top up, a refinance or a
 * buy-and-sell can be either, and FROM_TEMPLATE deliberately leaves the use off
 * those - "it follows the property, and a deal can top up an investment to buy
 * a home". Those templates keep the question, because for them it is a real one.
 *
 * SMSF is not one of the two words the dropdown offers, so it is left for a
 * person to answer rather than forced into the nearest box.
 */
export function useFromTemplate(template: any): string {
  const use = FROM_TEMPLATE[String(template ?? '').trim()]?.use
  if (use === 'investment') return 'Investment'
  if (use === 'owner_occupied') return 'Owner-occupied'
  return ''
}

export function typeOf(deal: any): TypeId {
  const txn = String(deal?.transaction_type || '')
  if (txn === 'purchase') return 'purchase'
  if (txn === 'refinance') return 'refinance'
  if (txn === 'equity_release') return 'equity_release'
  if (txn === 'construction') return 'construction'

  // A BUY AND SELL FUNDING A BUILD IS A CONSTRUCTION DEAL. The table below
  // maps buy_sell to 'purchase', which is right until the proceeds go into a
  // build - and then every chip, card colour and filter in the portal has it
  // filed under the wrong thing. See lib/sale-build.ts.
  if (isSellAndBuild(deal?.bc_data)) return 'construction'

  const tpl = FROM_TEMPLATE[String(deal?.bc_data?.template || '')]
  if (tpl?.type) return tpl.type

  const hay = `${deal?.deal_type || ''} ${deal?.deal_name || ''}`
  for (const [re, id] of TYPE_WORDS) if (re.test(hay)) return id
  return 'unknown'
}

export function useOf(deal: any): UseId {
  const use = String(deal?.property_use || '')
  if (use === 'owner_occupied' || use === 'investment' || use === 'smsf') return use as UseId

  const tpl = FROM_TEMPLATE[String(deal?.bc_data?.template || '')]
  if (tpl?.use) return tpl.use

  const hay = `${deal?.deal_type || ''} ${deal?.deal_name || ''}`
  for (const [re, id] of USE_WORDS) if (re.test(hay)) return id
  return 'unknown'
}

export type Chip = { id: string; label: string; colour: string }

// What goes on the card. An empty array is honest — a brand new deal genuinely is
// not any of these yet, and a chip reading "Unknown" is noise.
export function chipsFor(deal: any, overrides?: { type?: Partial<Record<TypeId, string>>; use?: Partial<Record<UseId, string>> }): Chip[] {
  const out: Chip[] = []
  const t = typeOf(deal)
  if (t !== 'unknown') out.push({ id: t, label: TYPE_LABEL[t], colour: overrides?.type?.[t] || TYPE_COLOUR[t] })
  const u = useOf(deal)
  if (u !== 'unknown') out.push({ id: u, label: USE_LABEL[u], colour: overrides?.use?.[u] || USE_COLOUR[u] })
  return out
}

// A broker's colour comes from Settings when someone has picked one. Until then a
// stable one derived from their key, so the board is readable on day one and
// nobody has to set nine colours before it is useful. Same key, same colour,
// every time — never random, or the board would repaint on each load.
const FALLBACK = ['#3B5BA5', '#B25A33', '#1E7A4A', '#5B4B8A', '#0F6E6E', '#A3376B', '#946017', '#0E6FA0']
export function brokerColour(key: string, overrides?: Record<string, string>): string {
  const k = String(key || '').trim().toLowerCase()
  if (!k) return '#7A7266'
  if (overrides?.[k]) return overrides[k]
  let h = 0
  for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0
  return FALLBACK[h % FALLBACK.length]
}

// INITIALS, FOR THE TILE ON A BROKER'S HEADING - 3 Dec 2026.
//
// Fabio, on the weekly lodging list: "the brokers its not very clear so without
// more colour suggest a way to stand out between fabio mark and kylie and
// justin and keanen its too blended." Five headings in the same small grey
// uppercase read as one wall.
//
// A SHAPE IS READ BEFORE A WORD IS. So the heading gets a dark tile with two
// letters in it, and after a week nobody reads "Mark Gallo" - they see MG.
//
// FIRST AND LAST, not the first two words: "Haidee-Jane Pressley" is HP, and a
// middle name never changes what somebody's tile says.
export function initialsOf(name: string): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0] || ''
  const last = parts.length > 1 ? (parts[parts.length - 1][0] || '') : (parts[0][1] || '')
  return (first + last).toUpperCase()
}

// A chip needs three colours from one: the text, a wash behind it, and a border.
// Derived so Settings only ever has to store one value per label.
export function chipStyle(colour: string, onWash = false): { color: string; background: string; borderColor: string } {
  // A CHIP INSIDE A WASHED CARD GOES WHITE, OR IT VANISHES INTO THE CARD.
  //
  // The 8% tint behind a chip is calculated to sit on white. Laid over a card
  // that is itself a tint, the two mix into a muddy band and the chip stops
  // reading as a separate thing. On a washed card it takes the card colour
  // instead - a name rather than a hex, so dark mode gets it for free.
  // A NAME WORKS HERE AS WELL AS A HEX, as of 7 Oct 2026.
  //
  // This used to glue '14' and '38' onto the end of the string - hex alpha, 8%
  // and 22% - which only works on a 6-digit hex. So every caller had to hand it
  // one, and a hex is the same colour in both themes. var(--color-...) goes
  // through color-mix instead and gets dark mode for free.
  const tint = (pct: number, hexAlpha: string) =>
    colour.startsWith('var(')
      ? `color-mix(in srgb, ${colour} ${pct}%, transparent)`
      : colour + hexAlpha
  return {
    color: colour,
    background: onWash ? 'var(--color-card)' : tint(8, '14'),
    borderColor: tint(22, '38'),
  }
}

// THE DEAL NAME. NOT A VERSION OF IT.
//
// This used to tidy the name for the card - it took the year off, and for a
// while it took the deal type off as well, on the reasoning that the type was
// already shown as a chip beside it. Nobody asked for either. What it produced
// was two of Alexis Janes's three deals reading the same on the board, on a
// screen where somebody picks a card and starts typing into it.
//
// Fabio, 7 Sep 2026: "whatever the deal name is on the deal card, that's the
// name on the board."
//
// So it is the name. Whatever it was saved as, character for character, the same
// on the board as at the top of the deal. If a name reads badly the answer is to
// rename the deal, which is a thing a person does on purpose - not to have the
// board quietly show something else.
export function dealTitle(name: string): string {
  return String(name || '').trim()
}
