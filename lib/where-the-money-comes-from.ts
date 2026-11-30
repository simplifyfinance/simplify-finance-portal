// WHERE THE CONTRIBUTION COMES FROM. ONE ANSWER, NOT THREE.
//
// 30 Nov 2026, Stuart Hooper & Lauren Hooper. A buy-and-sell deal told its
// clients that $439,000 was "coming from your savings". It was coming from the
// sale of their house.
//
// The lending options email has had this right since 7 Oct - see the note at
// the top of lib/lo-purchase-block.ts, written after Fabio found the same
// thing there. The milestone emails and the offer accepted panel each wrote
// the word 'savings' into the code instead of asking. One fact, three places,
// two of them guessing, so EVERY buy and sell that has had a preapproval or a
// formal approval email has said the wrong thing.
//
// A BUY AND SELL PAYS OUT OF THE SALE, WHATEVER THE BC's DEPOSIT SOURCE SAYS.
// On the Hooper deal that box reads "Savings", because the BC asks it on every
// template and nothing stops somebody answering. So this does not read it on a
// buy and sell - there, it is not a free choice.

const txt = (v: any): string => String(v ?? '').trim()
const num = (v: any): number => Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0

/** The three fields this depends on, whatever record they arrive on. */
export type MoneySource = { template?: any; additionalSavings?: any; depositSource?: any }

/**
 * The worked-out answer, in the BC's own words.
 *
 * An empty string is a real answer: purchaseRows then prints "Your
 * contribution required" and names no source, which is better than guessing.
 */
export function sourceFromTheBc(bc: MoneySource | null | undefined): string {
  if (!bc) return ''
  if (txt(bc.template) === 'buy_sell') {
    return num(bc.additionalSavings) > 0 ? 'sale proceeds and savings' : 'sale proceeds'
  }
  return txt(bc.depositSource)
}

/**
 * What goes on this deal's money block, from the offer accepted stage on.
 *
 * NULL ON THE DEAL MEANS NOBODY HAS TOUCHED IT, so the worked-out answer is
 * used and a deal nobody edits is still right. An EMPTY STRING is a person
 * choosing to say nothing at all, and it is kept - the rule does not get to
 * overrule somebody who looked at the deal.
 */
export function contributionWords(deal: any): string {
  const chosen = deal?.contribution_source
  if (chosen !== null && chosen !== undefined) return txt(chosen)
  return sourceFromTheBc(deal?.bc_data)
}

/** The common answers, offered as buttons. The box still takes anything. */
export const USUAL_SOURCES = [
  'sale proceeds',
  'sale proceeds and savings',
  'savings',
  'a gift',
  'equity release',
]
