// PUTTING A FILE INTO THE CLIENT'S ONEDRIVE FOLDER.
//
// The last step of a client sending something. By the time anything gets here
// the bytes have already been looked at - see lib/a-file-is-what-it-says.ts,
// which reads what a file actually IS rather than what it is called - and the
// name has been built from the labelling index.
//
// TWO WAYS UP, AND MICROSOFT DECIDE WHICH. Anything under four megabytes goes
// in one go. Anything larger needs an upload session, because Graph refuses a
// single PUT above that. Most of these are photographs from a phone and go the
// first way.
//
// IT NEVER OVERWRITES. A second payslip sent against the same item must not
// replace the first - the client thinks they are adding, and a lender needs
// both. Microsoft's "rename" behaviour is asked for explicitly, so a clash
// becomes Income_Sarah_Payslip 1.pdf rather than a document quietly gone.

const GRAPH = 'https://graph.microsoft.com/v1.0'
const SIMPLE_LIMIT = 4 * 1024 * 1024

export type Landed =
  | { ok: true; itemId: string; name: string; webUrl: string }
  | { ok: false; why: string }

export async function intoTheFolder(args: {
  driveId: string
  folderId: string
  name: string
  bytes: ArrayBuffer
  contentType: string
  token: string
}): Promise<Landed> {
  const head = { Authorization: `Bearer ${args.token}` }
  const safe = encodeURIComponent(args.name)

  try {
    if (args.bytes.byteLength <= SIMPLE_LIMIT) {
      const r = await fetch(
        `${GRAPH}/drives/${args.driveId}/items/${args.folderId}:/${safe}:/content?@microsoft.graph.conflictBehavior=rename`,
        { method: 'PUT', headers: { ...head, 'Content-Type': args.contentType }, body: args.bytes })
      const d: any = await r.json().catch(() => ({}))
      if (!r.ok) return { ok: false, why: refused(r.status, d) }
      return { ok: true, itemId: String(d?.id || ''), name: String(d?.name || args.name), webUrl: String(d?.webUrl || '') }
    }

    // --- larger than four megabytes ----------------------------------------
    const start = await fetch(
      `${GRAPH}/drives/${args.driveId}/items/${args.folderId}:/${safe}:/createUploadSession`,
      {
        method: 'POST',
        headers: { ...head, 'Content-Type': 'application/json' },
        body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'rename' } }),
      })
    const session: any = await start.json().catch(() => ({}))
    if (!start.ok || !session?.uploadUrl) return { ok: false, why: refused(start.status, session) }

    // ONE SLICE, BECAUSE WE ALREADY HOLD THE WHOLE FILE. Chunking matters when
    // streaming from a phone over a bad connection; here the bytes are in hand
    // and Graph accepts the lot in a single range.
    const total = args.bytes.byteLength
    const r = await fetch(session.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Length': String(total),
        'Content-Range': `bytes 0-${total - 1}/${total}`,
      },
      body: args.bytes,
    })
    const d: any = await r.json().catch(() => ({}))
    if (!r.ok) return { ok: false, why: refused(r.status, d) }
    return { ok: true, itemId: String(d?.id || ''), name: String(d?.name || args.name), webUrl: String(d?.webUrl || '') }
  } catch (e: any) {
    return { ok: false, why: `OneDrive could not be reached - ${e?.message || 'no answer'}` }
  }
}

// WHAT A CLIENT IS TOLD, not what Microsoft said. A borrower standing in a
// kitchen cannot act on "403 Forbidden", and none of this is their fault.
function refused(status: number, body: any): string {
  if (status === 401 || status === 403) {
    return 'We could not file that just now. Nothing is wrong at your end - we have been told and will sort it out.'
  }
  if (status === 404) {
    return 'We could not find the folder to put that in. We have been told.'
  }
  if (status === 507) {
    return 'There is no room to store that right now. We have been told.'
  }
  const said = String(body?.error?.message || '')
  return said
    ? 'That did not save. Please try once more.'
    : `That did not save (${status}). Please try once more.`
}
