// WHICH BRAND A DEAL BELONGS TO, asked by its id alone.
//
// The deal page already knows; a client page has nothing but a token and has
// to go and look. Simplify or Navigate, from the broker on the deal - band
// colour, accent, logo, licence number and website all follow from it.
//
// Read with the admin connection, because a client has no session.

import { createSupabaseAdmin } from './supabase-admin'
import { sameBroker } from './broker-key'

export async function brandForDealId(dealId: string): Promise<string | null> {
  try {
    const supabase = createSupabaseAdmin()
    const { data } = await supabase.from('deals')
      .select('brand_id, assigned_broker').eq('id', dealId).maybeSingle()
    if (!data) return null
    if ((data as any).brand_id) return String((data as any).brand_id)

    // No brand on the deal: fall back to the broker's own, which is where the
    // deal would have got it from.
    const broker = String((data as any).assigned_broker || '').trim()
    if (!broker) return null
    // sameBroker, not a lower-cased comparison. A deal stores whatever the
    // broker was called when it was made - a key, a first name or a full name -
    // and brokerKey() is the one place that knows how to read all three.
    // lib/broker-key.ts, and scripts/check-broker-keys.sh fails the ship for
    // anybody who forgets, which is how this line got fixed.
    const { data: rows } = await supabase.from('brokers').select('broker_key, name, brand_ids')
    const row = (rows || []).find((b: any) =>
      sameBroker(b.broker_key, broker) || sameBroker(b.name, broker))
    const ids = (row as any)?.brand_ids
    return Array.isArray(ids) && ids.length ? String(ids[0]) : null
  } catch {
    return null
  }
}
