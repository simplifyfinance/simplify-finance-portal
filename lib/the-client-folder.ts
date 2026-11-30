// FINDING THE CLIENT'S FOLDER IN ONEDRIVE, AND THE ARCHIVE INSIDE IT.
//
// The team pastes the client folder address. This turns that address into
// something Microsoft understands, then LOOKS INSIDE IT for "Other file
// archive" rather than assuming the name and hoping.
//
// WHY LOOKING RATHER THAN ASSUMING. Fabio, 30 Nov: "are you sure adding that to
// the end will work?" He was right to ask. A folder that is named slightly
// differently, or is not there at all, would have meant files landing nowhere
// with nothing to say so. Looking costs one extra call and turns a silent
// wrong answer into a sentence on the screen.
//
// AND THE MATCH IGNORES CASE AND SPACING, because "Other File Archive" and
// "Other file archive" are the same folder to everybody except a computer.

import { SUBFOLDER } from './where-the-documents-land'

const GRAPH = 'https://graph.microsoft.com/v1.0'

export type FolderFound =
  | { ok: true; driveId: string; itemId: string; path: string }
  | { ok: false; why: string }

// A SharePoint or OneDrive web address, turned into the id Graph uses. Microsoft
// publish this encoding: base64url of the url, prefixed with u!
function shareId(url: string): string {
  const b64 = Buffer.from(String(url).trim(), 'utf8').toString('base64')
  return 'u!' + b64.replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-')
}

const same = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')

export async function theArchiveFolder(folderUrl: string, token: string): Promise<FolderFound> {
  const head = { Authorization: `Bearer ${token}` }

  // 1. the client folder itself
  let client: any
  try {
    const r = await fetch(`${GRAPH}/shares/${shareId(folderUrl)}/driveItem`, { headers: head })
    client = await r.json().catch(() => ({}))
    if (!r.ok) return { ok: false, why: refused(r.status, client) }
  } catch (e: any) {
    return { ok: false, why: `OneDrive could not be reached - ${e?.message || 'no answer'}` }
  }

  const driveId = String(client?.parentReference?.driveId || '')
  const itemId = String(client?.id || '')
  const clientName = String(client?.name || '')
  if (!driveId || !itemId) {
    return { ok: false, why: 'That address did not lead to a folder OneDrive recognises.' }
  }
  if (!client?.folder) {
    return { ok: false, why: `That address is a file, not a folder. Open the client's folder and copy the address from there.` }
  }

  // 2. what is inside it
  let children: any
  try {
    const r = await fetch(`${GRAPH}/drives/${driveId}/items/${itemId}/children?$select=id,name,folder&$top=200`,
      { headers: head })
    children = await r.json().catch(() => ({}))
    if (!r.ok) return { ok: false, why: refused(r.status, children) }
  } catch (e: any) {
    return { ok: false, why: `OneDrive could not be reached - ${e?.message || 'no answer'}` }
  }

  const archive = (children?.value || []).find((c: any) => c?.folder && same(String(c.name), SUBFOLDER))
  if (!archive) {
    const folders = (children?.value || []).filter((c: any) => c?.folder).map((c: any) => c.name)
    return {
      ok: false,
      why: `There is no "${SUBFOLDER}" folder inside ${clientName}. `
        + (folders.length
          ? `What is in there: ${folders.slice(0, 6).join(', ')}${folders.length > 6 ? '…' : ''}.`
          : 'It has no folders in it at all.'),
    }
  }

  return {
    ok: true,
    driveId,
    itemId: String(archive.id),
    path: `${clientName} / ${String(archive.name)}`,
  }
}

function refused(status: number, body: any): string {
  const said = String(body?.error?.message || '').split('\n')[0]
  if (status === 401) {
    return 'Microsoft refused the portal. The app password is wrong or has expired.'
  }
  if (status === 403) {
    return 'Microsoft let the portal in but will not allow it near that folder. '
      + 'Check Files.ReadWrite.All was granted admin consent in Entra.'
  }
  if (status === 404) {
    return 'OneDrive does not recognise that address. Copy it again from the address bar '
      + 'with the client folder open.'
  }
  return said || `Microsoft answered ${status}.`
}
