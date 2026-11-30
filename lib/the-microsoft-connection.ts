// THE PORTAL'S OWN MICROSOFT LOGIN.
//
// An app registration in Entra with three application permissions - files, and
// mail both ways. No person signs in; the portal asks Microsoft for a token
// with its own id and password and gets one back.
//
// THREE THINGS IT NEEDS, AND NONE OF THEM IS IN THIS REPOSITORY.
//   MS_TENANT_ID      which Microsoft account
//   MS_CLIENT_ID      which app
//   MS_CLIENT_SECRET  its password, 24 months
//
// THE PASSWORD EXPIRES AND MICROSOFT WILL NOT WARN ANYBODY. When it does,
// uploads stop and Pablo goes quiet. notConnected() below says which of the
// three is missing, so the answer is on the screen rather than in a log.
//
// THE TOKEN IS HELD FOR AS LONG AS MICROSOFT SAYS IT IS GOOD FOR, less a
// minute. Asking for a new one on every upload would be slow and would add a
// second thing that can fail in the middle of a client sending a payslip.

type Token = { value: string; goodUntil: number }
let held: Token | null = null

export type Connected =
  | { ok: true; token: string }
  | { ok: false; why: string }

const MISSING =
  'The portal has no Microsoft login yet, so it cannot reach OneDrive. '
  + 'Add MS_TENANT_ID, MS_CLIENT_ID and MS_CLIENT_SECRET in Vercel and redeploy.'

export function notConnected(): string {
  const missing = ['MS_TENANT_ID', 'MS_CLIENT_ID', 'MS_CLIENT_SECRET']
    .filter(k => !String(process.env[k] || '').trim())
  if (!missing.length) return ''
  return missing.length === 3 ? MISSING
    : `The portal's Microsoft login is half set up - ${missing.join(' and ')} `
      + `${missing.length === 1 ? 'is' : 'are'} missing in Vercel.`
}

export async function microsoftToken(now = Date.now()): Promise<Connected> {
  const gap = notConnected()
  if (gap) return { ok: false, why: gap }

  if (held && held.goodUntil > now) return { ok: true, token: held.value }

  const tenant = String(process.env.MS_TENANT_ID).trim()
  const body = new URLSearchParams({
    client_id: String(process.env.MS_CLIENT_ID).trim(),
    client_secret: String(process.env.MS_CLIENT_SECRET).trim(),
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  })

  try {
    const r = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    })
    const data: any = await r.json().catch(() => ({}))
    if (!r.ok || !data?.access_token) {
      // MICROSOFT'S OWN WORDS, NOT A GUESS AT THEM. An expired password and a
      // wrong tenant both arrive as 401 and read identically unless the real
      // message is carried through.
      return { ok: false, why: plainly(data) }
    }
    const seconds = Number(data.expires_in) || 3600
    held = { value: String(data.access_token), goodUntil: now + (seconds - 60) * 1000 }
    return { ok: true, token: held.value }
  } catch (e: any) {
    return { ok: false, why: `Microsoft could not be reached - ${e?.message || 'no answer'}` }
  }
}

// The three that actually happen, said in words a person can act on.
function plainly(data: any): string {
  const code = String(data?.error || '')
  const detail = String(data?.error_description || '').split('\n')[0]
  if (detail.includes('AADSTS7000215')) {
    return 'Microsoft refused the password. It is wrong, or it has expired - make a new client secret in Entra and put it in Vercel.'
  }
  if (detail.includes('AADSTS700016') || code === 'unauthorized_client') {
    return 'Microsoft does not recognise that app id. Check MS_CLIENT_ID in Vercel against the Application (client) ID in Entra.'
  }
  if (detail.includes('AADSTS90002')) {
    return 'Microsoft does not recognise that account id. Check MS_TENANT_ID in Vercel against the Directory (tenant) ID in Entra.'
  }
  return detail || code || 'Microsoft refused the login and did not say why.'
}

// Only for a test. Nothing else should ever throw the held token away.
export function forgetTheToken(): void { held = null }
