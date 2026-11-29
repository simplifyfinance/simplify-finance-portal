# Moving the portal to Sydney — the runbook

Written 29 November 2026, after the full dress rehearsal on the real book.
Every timing below was measured, not estimated.

**Singapore is never touched.** Everything here reads from it and writes to a
new project. If anything looks wrong at the end, you change three settings back
and you are home in two minutes.

---

## BEFORE YOU START

- [ ] **Docker Desktop is running.** The dump tool runs inside it.
- [ ] **You have production's database password.** Supabase → production →
      Settings → Database. Reset it if you do not; nothing in the portal uses it.
- [ ] **Nobody is working in the portal.** For about 22 minutes the portal is
      still live on Singapore and anything anybody does is lost.
- [ ] **A client pressing Proceed in that window disappears too.** Nothing
      breaks; the deal just does not move and you record it by hand afterwards.

The four projects, so no command ever goes to the wrong one:

| | Reference |
|---|---|
| **Live portal, Singapore** | `brjytbuirbupatjtauhx` |
| Sydney staging | `jjxelxgpvyiprsnqhgql` |
| Dress rehearsal | `ndwiqxtmizdgkurookfx` |
| **The new one** | you create it in step 1 |

---

## STEP 1 — Create the new project (3 min)

Supabase → **New project**:

- **Name:** `simplify-finance-portal-sydney`
- **Region:** Oceania (Sydney), `ap-southeast-2`
- **Compute size:** the same as production
- **Enable Data API:** ticked
- **Grant API access to new tables automatically:** UNticked
- **Enable RLS on new tables automatically:** TICKED

**Write the database password down.** Supabase shows it once.

Copy the new project's reference out of the address bar.

---

## STEP 2 — Lock it down BEFORE anything goes in (1 min)

A new Supabase project is born open. These settings do not travel with a
restore, and nothing fails if you skip this — which is exactly why it gets
skipped.

SQL editor, **the new project**:

```sql
alter default privileges in schema public
  revoke execute on functions from public, anon;
alter default privileges in schema public
  revoke all on tables from anon;
alter default privileges in schema public
  revoke all on sequences from anon;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon;
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
```

---

## STEP 3 — Point the terminal at both (2 min)

Both strings are **Session pooler**, not Direct — the dump runs inside Docker,
and Docker is IPv4-only. Supabase → Settings → Database → Connection string →
**Session pooler** tab.

```
mkdir -p ~/sydney-move && cd ~/sydney-move

export PROD_DB='postgresql://postgres.brjytbuirbupatjtauhx:PASSWORD@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres'
export NEW_DB='postgresql://postgres.NEWREF:PASSWORD@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres'
```

**Single quotes.** Check both without showing the passwords:

```
echo "$PROD_DB" | sed 's/:[^:@]*@/:***@/'
echo "$NEW_DB"  | sed 's/:[^:@]*@/:***@/'
```

The first must say `brjytbuirbupatjtauhx`. The second must say your new
reference. **If either is wrong, stop.**

---

## STEP 4 — Dump Singapore (2 min, measured 69 s)

```
time supabase db dump --db-url "$PROD_DB" -f roles.sql --role-only

time supabase db dump --db-url "$PROD_DB" -f schema.sql

time supabase db dump --db-url "$PROD_DB" -f data.sql --use-copy --data-only \
  -x "storage.buckets_vectors" -x "storage.vector_indexes" \
  -x "storage.objects"
```

**`-x storage.objects` is the one we learned the hard way.** Without it the
file RECORDS arrive without the FILES: every deal shows a full document list
and every download fails. Excluded here, the file copy in step 7 creates the
records as it uploads, so the record and the file always arrive together.

**Do not exclude `auth`.** It is not excluded by default, whatever the docs
say, and that is how your 18 staff and their passwords travel.

Check the security rules came with it:

```
grep -c "CREATE POLICY" schema.sql
grep -c "ENABLE ROW LEVEL SECURITY" schema.sql
```

**The first must be about 115. If it is 0, STOP** — the dump is not carrying
the rules and nothing else matters.

---

## STEP 5 — Load it into Sydney (1 min, measured 34 s)

```
time psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql \
  --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql \
  --dbname "$NEW_DB"
```

One transaction. If it fails, nothing is left behind and you run it again.

On the rehearsal this ran clean with **no errors at all**.

---

## STEP 6 — Close the door (1 min)

SQL editor, **the new project**:

```sql
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
```

Then prove it matches Singapore. Run this on **both** projects — the numbers
must be identical:

```sql
select
  (select count(*) from pg_policies where schemaname = 'public') as security_rules,
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE') as tables,
  (select count(*) from deals) as deals,
  (select count(*) from clients) as clients,
  (select count(*) from auth.users) as staff_logins;
```

---

## STEP 7 — Copy the documents (20 min, measured 19 min 55 s)

**This is 90% of the whole job.** Keys are Supabase → Settings → API Keys →
**View legacy API keys** → `service_role`. They start with `eyJ`. The new-style
`sb_secret_` keys do not work with the installed library.

```
cd /Users/simplifyfinance/simplify-finance-portal

export SOURCE_URL=https://brjytbuirbupatjtauhx.supabase.co
export SOURCE_SERVICE_KEY='production legacy service_role'
export TARGET_URL=https://NEWREF.supabase.co
export TARGET_SERVICE_KEY='new project legacy service_role'

node scripts/copy-the-documents.mjs
```

That counts and writes nothing. **Expect about 635 files, 158 MB.** When the
count looks right:

```
time node scripts/copy-the-documents.mjs --go
```

No `--overwrite` needed — the records were excluded in step 4, so there is
nothing in the way.

It counts the far side itself at the end and tells you whether every file
landed.

---

## STEP 8 — Switch Vercel over (15 min, and this is the step that bites)

This is the only step that was never rehearsed, and it is the only step that
went wrong on the day. Read all of it before you start.

**First, open the new project's keys page by typing the address, with the new
reference in it:**

```
https://supabase.com/dashboard/project/NEWREF/settings/api-keys
```

Then click **View legacy API keys**. You need the `anon` and the `service_role`
ones, both starting `eyJ`. The newer `sb_secret_…` keys do not work with the
portal's version of the Supabase library.

**Do not copy a key out of a tab you already had open.** That is exactly how the
wrong key got pasted on 30 November. Every tab looks identical and nothing on
the page tells you which project you are on.

Vercel → **simplify-finance-portal** → **Settings → Environment Variables**.

Change these three, **Production**, one at a time:

| Name | New value | Type |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://NEWREF.supabase.co` | **Config** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | new project legacy **anon** key | **Config** |
| `SUPABASE_SERVICE_ROLE_KEY` | new project legacy **service_role** key | **Secret** |

Three things Vercel will do to you:

- Anything starting `NEXT_PUBLIC_` **cannot be type Secret**, and Vercel will
  not let you convert an existing Secret to Config. You have to **delete the
  Production row and add it again** as Config.
- The re-add fails with *"a variable with that name already exists"* if you have
  not actually deleted the old row first. Delete, then add.
- Deleting is safe. The live site runs on values baked in at the last build and
  nothing changes until you redeploy.

**Write the three old values down first.** They are your way back.

Everything else stays exactly as it is. `READY_LINK_SECRET` is already set — do
not touch it, or every client link you have ever sent stops working.

Then **Deployments → the latest one → Redeploy**, and **untick "Use existing
Build Cache"**. The address is baked in at build time, so a cached build can
quietly keep the old one.

Measured on the day: **1 min 15 s** to build, from scratch, no cache.

---

## STEP 9 — Check it, and not with a count (10 min)

A count told us everything was fine while every document was missing. So:

- [ ] Sign in with your own password
- [ ] Open a deal and look at it
- [ ] **Open a document and read it**
- [ ] Open a client profile
- [ ] Open the deal board and see the columns fill
- [ ] Open Settings and save something
- [ ] Have one other person sign in

---

## IF ANYTHING LOOKS WRONG

**Put the three Vercel settings back and redeploy.** Singapore has not been
touched and is still running. You are back in two minutes.

Nothing is lost except whatever was typed after the switch, and the new project
is still sitting there to look at.

---

## AFTERWARDS

- [ ] Delete the dress rehearsal project `ndwiqxtmizdgkurookfx` — it holds a
      full copy of the book
- [ ] `rm -rf ~/sydney-rehearsal ~/sydney-move` — so do these
- [ ] Update `.env.local` if you want your laptop on the new one
- [ ] Leave Singapore running for a week before deleting anything

---

## WHAT ACTUALLY HAPPENED — Monday 30 November 2026

The move ran from 6:02am to 7:00am. Nobody was signed in and nothing was lost.

Measured, not estimated:

| | |
|---|---|
| Roles, schema and data dumped | 8.3 s + 24.4 s + 32.7 s |
| Restored into Sydney | 36.8 s, no errors |
| Both sides identical | 115 policies / 52 tables with RLS / 325 / 1,932 / 18 logins |
| 635 client documents copied | 9 min 26 s, 0 failed |
| Vercel build | 1 min 15 s |

Everything that had been rehearsed worked first time. The one fault was in the
one step that had not been.

**The fault: the portal said "Invalid email or password" for everybody.**

It was not the password. The `anon` key pasted into Vercel had been copied from
the old Singapore tab, not the new Sydney one.

**How it was found, in order — worth copying, because each step ruled something
out instead of guessing:**

1. Checked the passwords had actually arrived. All 18 rows present, all proper
   `$2a$` hashes, all confirmed, none deleted. So the data was fine.
2. Looked at **Logs → Auth Logs** on the new project. Only the service starting
   up. No sign-in attempts — which was misleading, see below.
3. Looked at **Logs → API Gateway**. There they were: five
   `POST /auth/v1/token` answered **401**.
4. Opened one of those rows. `error_code: UNAUTHORIZED_INVALID_API_KEY`, and
   the address in the message was the new Sydney one.

**The thing to remember:** a wrong password comes back **400**. A **401** is the
key being rejected, not the password. If sign-in fails after a move, that number
tells you which of the two it is in one look.

**And it happened a second time the same morning**, in `.env.local` on the Mac,
which stopped the test robot signing in and cost another hour. Anywhere a key is
written down, check it starts `eyJ`. The new-style `sb_publishable_` and
`sb_secret_` keys look modern and are the ones the dashboard shows first, and
nothing in this portal can use either of them.

Fix was to delete and re-add `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the correct
project and redeploy. Four minutes.

**Afterwards, confirm nothing was stranded in the old project.** Run this
against the OLD reference, with the cutoff set to when the switch started:

```sql
select
  (select count(*) from auth.users
     where last_sign_in_at  > '2026-11-29 19:00:00+00') as sign_ins_since_6am,
  (select count(*) from deals
     where last_touched_at  > '2026-11-29 19:00:00+00') as deals_touched_since_6am,
  (select count(*) from deal_notes
     where created_at       > '2026-11-29 19:00:00+00') as notes_since_6am,
  (select count(*) from clients
     where created_at       > '2026-11-29 19:00:00+00') as clients_added_since_6am;
```

All four were zero. Note `deals` has no `updated_at`; the column is
`last_touched_at`.
