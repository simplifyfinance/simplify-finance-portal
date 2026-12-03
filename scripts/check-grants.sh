#!/usr/bin/env bash
# A TABLE NOBODY MAY READ IS A BLANK SCREEN.
#
# 3 Dec 2026. The reviews table shipped with three row level security policies
# and no GRANT. Policies decide WHICH ROWS; a grant decides whether the table
# can be opened at all. Without one, every screen that touched it came back
# empty - including the page a client lands on from the review email - and
# nothing anywhere said why. Fabio spent an evening on it: "look at the page for
# reviews its blank".
#
# Row level security is the part everybody remembers because it is the part that
# is about security. The grant is plumbing, so it is the part that gets left
# out, and it fails silently in exactly the way that looks like a code bug.
#
# SO: a migration that CREATES a table must also GRANT on it, in the same file.
# One file, one table, one complete instruction - because the next person runs
# the file, not the conversation that went with it.
set -uo pipefail
cd "$(dirname "$0")/.."

python3 - <<'PY'
import re, io, glob, sys

CREATE = re.compile(r'create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z0-9_]+)', re.I)
GRANT  = re.compile(r'grant\s+[^;]*?\son\s+(?:table\s+)?(?:public\.)?([a-z0-9_]+)', re.I | re.S)

# A COMMENT DESCRIBING A MIGRATION IS NOT THE MIGRATION.
#
# Every guard in this folder has had to learn this the hard way - a note saying
# "create table" has tripped two of them. Line comments go before anything is
# read; the line numbers are kept so a message still points at the right place.
LINE_COMMENT = re.compile(r'^\s*--.*$', re.M)

# THE THIRTY-SIX THAT CAME BEFORE THE RULE.
#
# Turning this on found 36 migration files that create a table and never grant
# on it - and every one of those tables works today, in both databases, which
# was proved on 3 Dec by counting all 64 tables on each and diffing the lists.
#
# They work because Supabase sets default privileges on the public schema, so a
# table made in the SQL editor usually comes out readable whether the file says
# so or not. USUALLY is the whole problem: the reviews table did not, and no
# screen that touched it said why.
#
# A guard that fails the ship for 36 files nobody is touching is a guard that
# gets deleted by Friday. So the files that already exist are listed here, and
# anything NEW has to say what may read it. A file earns its way off this list
# by adding its grants, never by being added to it.
GRANDFATHERED = {
    'docs/catch-up-this-database.sql',
    'docs/deal-history.sql',
    'docs/deal-presence-schema.sql',
    'docs/deal-stage-events.sql',
    'docs/handover-notes-schema.sql',
    'docs/lender-documents-schema.sql',
    'docs/lender-policy-text-and-sections.sql',
    'docs/lender-rules-schema.sql',
    'docs/notes-alerts-schema.sql',
    'docs/paco-knowledge-schema.sql',
    'docs/paco-policy-tables-all.sql',
    'docs/portfolio-review-import.sql',
    'docs/portfolio-review-schema.sql',
    'docs/something-is-wrong.sql',
    'docs/staging-catchup.sql',
    'docs/statement-answers-schema.sql',
    'docs/statement-overrides-schema.sql',
    'docs/statements-schema.sql',
    'docs/the-days-plan.sql',
    'docs/the-directory-is-live.sql',
    'docs/two-factor-schema.sql',
    'docs/who-shares-this-deal.sql',
}

problems = []
for path in sorted(glob.glob('docs/*.sql')):
    if path in GRANDFATHERED:
        continue

    raw = io.open(path, encoding='utf-8').read()
    sql = LINE_COMMENT.sub('', raw)
    made    = {t.lower() for t in CREATE.findall(sql)}
    granted = {t.lower() for t in GRANT.findall(sql)}
    for table in sorted(made - granted):
        line = 1
        m = re.search(r'create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?' + table, sql, re.I)
        if m:
            line = sql[:m.start()].count('\n') + 1
        problems.append((path, line, table))

if problems:
    print('GRANTS CHECK FAILED - a table is created with nothing allowed to read it.')
    print()
    for path, line, table in problems:
        print(f'  {path}:{line}: creates "{table}" and never grants on it')
    print()
    print('  Row level security says WHICH ROWS. A grant says whether the table')
    print('  can be opened at all. Without one every screen comes back empty and')
    print('  nothing says why - which is how the reviews page shipped blank.')
    print()
    print('  Add to the same file, next to the create:')
    print()
    for _, _, table in problems:
        print(f'    grant select, insert, update on public.{table} to authenticated;')
        print(f'    grant select, insert, update on public.{table} to service_role;')
    print()
    print('  Trim it to what the table actually needs. A read-only table takes')
    print('  select alone. Nothing here needs delete.')
    sys.exit(1)

print('Every table a migration creates can be read by somebody.')
PY
