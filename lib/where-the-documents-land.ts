// WHERE A CLIENT'S DOCUMENTS LAND.
//
// The team pastes the CLIENT folder - "John Smith" - exactly as they do today.
// The portal goes one level in, to "Other file archive", which is the same
// subfolder in every client folder. Fabio, 30 Nov 2026.
//
// THE ALTERNATIVE WAS REJECTED AND IT IS WORTH SAYING WHY. Asking the team to
// paste the subfolder link instead is one line of training and silently wrong
// forever if anybody forgets - same field, same button, a different meaning,
// and every address already pasted becomes the wrong one. Nobody would know
// until a client's documents turned up somewhere else.
//
// SO THE SCREEN SHOWS WHAT IT RESOLVED TO, under the field, before a single
// file moves. Nobody has to remember the rule; they can see the answer.
//
// A SHARING LINK IS NOT A PROBLEM. IT IS A QUESTION FOR MICROSOFT.
//
// 1 Dec 2026, and I had this wrong. A SharePoint "Copy link" gives an opaque
// address - .../:f:/g/personal/..../Ab12Cd34 - with no folder name in it, so
// nothing here can read a folder out of the TEXT. I turned that into a refusal
// and told the team to copy from the address bar instead.
//
// Then Fabio counted: 104 of 115 deals have a sharing link, because "Copy link"
// is what the button in OneDrive says. So my refusal changed what the whole
// team does, which is the one thing he asked it not to do.
//
// Microsoft resolve these. /shares/{id}/driveItem takes any sharing address and
// hands back the folder - see lib/the-client-folder.ts, which already used it.
// So a sharing link is `ok` with no name yet: the screen says it will ask
// OneDrive, and once it has, it prints the folder's REAL name rather than my
// guess at it from a URL. Better than what I built, and nobody changes a habit.

export const SUBFOLDER = 'Other file archive'

const dec = (s: string): string => {
  try { return decodeURIComponent(s) } catch { return s }
}

export type Landing =
  // The address says which folder it is, so the path can be printed now.
  | { ok: true; sharing: false; folder: string; path: string }
  // A sharing link. Perfectly good - only Microsoft can say what it points at.
  | { ok: true; sharing: true; folder: null; path: null }
  | { ok: false; why: string; kind: 'none' | 'parent' | 'unreadable' }

// The last real segment of whatever was pasted, however it was pasted.
// SharePoint writes a path three different ways depending on how you got there.
function folderNameFrom(raw: string): string | null {
  const url = raw.trim()
  if (!url) return null

  let path = ''
  // onedrive.aspx?id=%2Fpersonal%2F...%2FClients%2FJohn%20Smith
  const idMatch = url.match(/[?&]id=([^&]+)/)
  if (idMatch) {
    path = dec(idMatch[1])
  } else {
    const afterHost = url.replace(/^https?:\/\/[^/]+/i, '')
    path = dec(afterHost.split('?')[0].split('#')[0])
  }

  const parts = path.split('/').map(p => p.trim()).filter(Boolean)
  if (!parts.length) return null

  // The plumbing SharePoint puts in its own paths. None of these is a client.
  const PLUMBING = new Set([
    '_layouts', '15', 'shared documents', 'documents', 'forms',
  ])
  // AND THE SEGMENT AFTER THESE IS PLUMBING TOO, which is the part that caught
  // me out: /personal/mark/Documents has no client in it at all, and without
  // this it reads "mark" - the staff member whose OneDrive it is - as the
  // client's folder name.
  const OWNS_THE_NEXT_ONE = new Set(['personal', 'sites', 'teams'])

  const real: string[] = []
  let skipNext = false
  for (const p of parts) {
    const low = p.toLowerCase()
    if (skipNext) { skipNext = false; continue }
    if (OWNS_THE_NEXT_ONE.has(low)) { skipNext = true; continue }
    if (PLUMBING.has(low) || /\.aspx$/i.test(p)) continue
    real.push(p)
  }
  if (!real.length) return null
  return real[real.length - 1]
}

// A copied sharing link. There is no folder name anywhere in it.
function isShareLink(url: string): boolean {
  return /\/:[a-z]:\//i.test(url)
}

// They pasted the folder every client sits in rather than one client's. Named
// generously, because somebody will have called it Client or CLIENTS.
function isTheParent(name: string): boolean {
  return /^(clients?|client files?|client folders?)$/i.test(name.trim())
}

export function whereTheyLand(folderUrl: any): Landing {
  const raw = String(folderUrl ?? '').trim()
  if (!raw) {
    return { ok: false, kind: 'none',
      why: 'No OneDrive folder is linked on this deal, so there is nowhere for the documents to go.' }
  }
  // Something that is not a web address at all. Treated as unreadable rather
  // than pulled apart, because "not a url" would otherwise read as a folder
  // called "not a url".
  if (!/^https?:\/\/[^/]/i.test(raw)) {
    return { ok: false, kind: 'unreadable',
      why: 'That is not a OneDrive address. Open the client folder in OneDrive and copy the address out of the address bar.' }
  }
  if (isShareLink(raw)) return { ok: true, sharing: true, folder: null, path: null }
  const name = folderNameFrom(raw)
  if (!name) {
    return { ok: false, kind: 'unreadable',
      why: 'No folder name could be read out of that address. Open the client folder in OneDrive and copy the address out of the address bar.' }
  }
  if (isTheParent(name)) {
    return { ok: false, kind: 'parent',
      why: `That looks like the folder all clients sit in, not one client's folder. Open the client's own folder and copy the address from there.` }
  }
  return { ok: true, sharing: false, folder: name, path: `${name} / ${SUBFOLDER}` }
}

// Can this deal send a client their link yet? One sentence, or nothing.
export function cannotSendTheLink(deal: any): string {
  const l = whereTheyLand(deal?.onedrive_link)
  return l.ok ? '' : l.why
}
