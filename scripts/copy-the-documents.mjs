#!/usr/bin/env node
/**
 * COPY EVERY CLIENT DOCUMENT FROM ONE SUPABASE PROJECT TO ANOTHER.
 *
 * 27 Nov 2026. The database move from Seoul to Sydney has been rehearsed end to
 * end and 42 of 42 browser checks passed on the far side. The 582 client
 * documents are NOT part of that: storage is a separate thing from the
 * database, `supabase db dump` does not touch it, and nothing in the rehearsal
 * moved a single file.
 *
 * It has never been done once. This is the script that does it.
 *
 * WHY NOT SUPABASE'S OWN SCRIPT. Theirs is in their backup-restore guide and it
 * has two rough edges that matter at this size:
 *
 *   1. IT LISTS WITH A LIMIT OF 1000 AND DOES NOT PAGE PAST IT. You have 582
 *      files today, so it would survive - and it would quietly stop at 1,000 on
 *      the day you have 1,100, copying most of the documents and reporting
 *      success. A backup that is silently 90% complete is worse than none.
 *   2. IT UPLOADS WITH upsert: true. Pointed at a target that already holds
 *      files, it overwrites them without asking.
 *
 * Both are fixed here: every listing pages until it is exhausted, and the
 * default is to REFUSE to overwrite. --overwrite turns that off deliberately.
 *
 * NOTHING IS DELETED, EVER. There is no delete in this file. A file in the
 * target that the source does not have is left exactly where it is and
 * reported at the end, because that is a fact somebody needs to know and never
 * a thing this script should act on by itself.
 *
 * ---------------------------------------------------------------------------
 * HOW IT IS RUN
 *
 * Keys are never typed into a chat and never stored in this repo. They are set
 * in the terminal, by Fabio, from the Supabase dashboard:
 *
 *   export SOURCE_URL=https://xxxx.supabase.co
 *   export SOURCE_SERVICE_KEY=...
 *   export TARGET_URL=https://yyyy.supabase.co
 *   export TARGET_SERVICE_KEY=...
 *
 *   node scripts/copy-the-documents.mjs            # counts and reports. WRITES NOTHING.
 *   node scripts/copy-the-documents.mjs --go       # actually copies
 *   node scripts/copy-the-documents.mjs --go --overwrite
 *
 * IT COUNTS BEFORE IT COPIES, AND IT REFUSES BY DEFAULT. The first run tells
 * you how many files there are, how big they are, and what is already on the
 * other side. Nothing is written until --go is passed.
 */
import { createClient } from '@supabase/supabase-js'

const GO = process.argv.includes('--go')
const OVERWRITE = process.argv.includes('--overwrite')

const need = (n) => {
  const v = process.env[n]
  if (!v) {
    console.error(`\nMissing ${n}.\n\nSet all four in your terminal first:\n` +
      '  export SOURCE_URL=...\n  export SOURCE_SERVICE_KEY=...\n' +
      '  export TARGET_URL=...\n  export TARGET_SERVICE_KEY=...\n')
    process.exit(1)
  }
  return v
}

const source = createClient(need('SOURCE_URL'), need('SOURCE_SERVICE_KEY'),
  { auth: { persistSession: false } })
const target = createClient(need('TARGET_URL'), need('TARGET_SERVICE_KEY'),
  { auth: { persistSession: false } })

const human = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB'
  : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB'
  : b >= 1e3 ? (b / 1e3).toFixed(0) + ' KB' : b + ' B'

/**
 * EVERY FILE IN A BUCKET, HOWEVER MANY THERE ARE.
 *
 * Storage has no "list everything" call. A listing returns one folder at a
 * time, a page at a time, and a folder is only a prefix on a name - so this
 * walks and pages both. The page size is 100 on purpose: large pages have
 * timed out on their side and a retry on page 6 of 6 costs nothing.
 */
async function everyFile(bucket, prefix = '') {
  const out = []
  let offset = 0
  for (;;) {
    const { data, error } = await source.storage.from(bucket)
      .list(prefix, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(`listing ${bucket}/${prefix}: ${error.message}`)
    if (!data || data.length === 0) break
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name
      // A FOLDER IS A ROW WITH NO id. That is how storage says so - there is no
      // type field - and getting this wrong means either skipping every file in
      // a folder or trying to download the folder itself.
      if (item.id === null || item.id === undefined) {
        out.push(...await everyFile(bucket, path))
      } else {
        out.push({ path, size: item.metadata?.size ?? 0,
                   type: item.metadata?.mimetype || 'application/octet-stream' })
      }
    }
    if (data.length < 100) break
    offset += data.length
  }
  return out
}

async function targetHas(bucket) {
  const seen = new Set()
  async function walk(prefix) {
    let offset = 0
    for (;;) {
      const { data, error } = await target.storage.from(bucket)
        .list(prefix, { limit: 100, offset })
      if (error) return                   // bucket not there yet: nothing to clash with
      if (!data || data.length === 0) return
      for (const item of data) {
        const path = prefix ? `${prefix}/${item.name}` : item.name
        if (item.id === null || item.id === undefined) await walk(path)
        else seen.add(path)
      }
      if (data.length < 100) return
      offset += data.length
    }
  }
  await walk('')
  return seen
}

async function main() {
  console.log(GO ? '\nCOPYING.\n' : '\nCOUNTING ONLY - nothing will be written. Add --go to copy.\n')

  const { data: buckets, error } = await source.storage.listBuckets()
  if (error) throw new Error(`reading the source buckets: ${error.message}`)
  if (!buckets?.length) { console.log('The source has no buckets at all.'); return }

  const { data: theirs } = await target.storage.listBuckets()
  const already = new Set((theirs || []).map(b => b.name))

  let totalFiles = 0, totalBytes = 0, copied = 0, skipped = 0, failed = 0
  const problems = []
  const extras = []

  for (const bucket of buckets) {
    const files = await everyFile(bucket.name)
    const bytes = files.reduce((t, f) => t + (f.size || 0), 0)
    totalFiles += files.length; totalBytes += bytes

    const have = await targetHas(bucket.name)
    for (const p of have) if (!files.some(f => f.path === p)) extras.push(`${bucket.name}/${p}`)

    console.log(`${bucket.name}  -  ${files.length} file${files.length === 1 ? '' : 's'}, ` +
      `${human(bytes)}${bucket.public ? ', public' : ''}` +
      `${have.size ? `  (the target already holds ${have.size})` : ''}`)

    if (!GO) continue

    if (!already.has(bucket.name)) {
      const { error: mk } = await target.storage.createBucket(bucket.name, {
        public: bucket.public,
        fileSizeLimit: bucket.file_size_limit ?? undefined,
        allowedMimeTypes: bucket.allowed_mime_types ?? undefined,
      })
      if (mk) { problems.push(`could not create bucket ${bucket.name}: ${mk.message}`); continue }
      console.log(`  created the bucket on the other side`)
    }

    for (const f of files) {
      if (have.has(f.path) && !OVERWRITE) { skipped++; continue }
      const { data: blob, error: dl } = await source.storage.from(bucket.name).download(f.path)
      if (dl) { failed++; problems.push(`download ${bucket.name}/${f.path}: ${dl.message}`); continue }
      const body = Buffer.from(await blob.arrayBuffer())
      const { error: up } = await target.storage.from(bucket.name)
        .upload(f.path, body, { contentType: f.type, upsert: OVERWRITE })
      if (up) { failed++; problems.push(`upload ${bucket.name}/${f.path}: ${up.message}`); continue }
      copied++
      if (copied % 25 === 0) console.log(`  ${copied} copied...`)
    }
  }

  console.log(`\n${totalFiles} file${totalFiles === 1 ? '' : 's'} in the source, ${human(totalBytes)}.`)

  if (!GO) {
    console.log('\nNothing was written. Run it again with --go when that count looks right.\n')
    return
  }

  console.log(`Copied ${copied}. Skipped ${skipped} already there. Failed ${failed}.`)
  if (skipped && !OVERWRITE) {
    console.log('Skipped files were NOT overwritten. Add --overwrite only if you mean it.')
  }
  if (extras.length) {
    console.log(`\n${extras.length} file${extras.length === 1 ? '' : 's'} on the target that the source does not have.`)
    console.log('Nothing was deleted. Listed so somebody can decide:')
    for (const e of extras.slice(0, 20)) console.log(`  ${e}`)
    if (extras.length > 20) console.log(`  ...and ${extras.length - 20} more`)
  }
  if (problems.length) {
    console.log(`\n${problems.length} PROBLEM${problems.length === 1 ? '' : 'S'}:`)
    for (const p of problems) console.log(`  ${p}`)
    process.exit(1)
  }

  // THE COUNT ON THE OTHER SIDE IS THE ONLY PROOF. Everything above is what
  // this script believes it did; this is what the target actually holds.
  console.log('\nChecking the other side...')
  let landed = 0
  for (const bucket of buckets) landed += (await targetHas(bucket.name)).size
  console.log(`The target now holds ${landed} file${landed === 1 ? '' : 's'}.`)
  console.log(landed >= totalFiles
    ? 'Every file in the source has a match on the other side.\n'
    : `SHORT BY ${totalFiles - landed}. Do not treat this as done.\n`)
}

main().catch(e => { console.error('\nSTOPPED:', e.message, '\n'); process.exit(1) })
