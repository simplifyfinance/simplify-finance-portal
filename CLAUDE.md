# Simplify Finance portal — working rules

Read this before doing anything. These are not preferences; each one exists because
ignoring it caused a real incident.

## Confidentiality

All code, business logic, credentials, workflows, API integrations and implementation
details here are confidential intellectual property of Simplify Finance (Mortgage
Specialists Pty Ltd, ACL 387025). Nothing is shared, published, or referenced outside
the private repo `simplifyfinance/simplify-finance-portal` and the working chat.

## Shipping

- **Deploy only with `./scripts/ship.sh "message"`.** It builds, refuses to commit if
  the build fails, and pushes. Never hand-write a build-and-push chain: piping
  `npm run build` into `tail` returns tail's exit code, so a broken build reads as a
  success and gets pushed. That happened.
- **There are four databases. Know which one a command is pointing at before you
  run it.** Every project page looks identical and nothing on it says which is which.
  A key copied from the wrong tab is what broke the switch on 30 November.

  | | Reference | Where |
  |---|---|---|
  | **Live portal** | `owcbeqwaaflhqiylzvou` | Sydney, `ap-southeast-2` |
  | Staging, what ships test against | `jjxelxgpvyiprsnqhgql` | Sydney |

  The old Singapore (`brjytbuirbupatjtauhx`) and Seoul (`jfgsyotmvwxeaohwdejv`)
  projects were **deleted on 3 Dec 2026**, four days early. Nothing referenced
  them - not the repo, not Vercel. All client data is in Sydney and nowhere else.

- Staging is a real separate project as of 25 November, but it is **thin** - four
  deals against production's 325. A test that passes on it may be passing because
  the boxes are empty. That has already happened once. Test on **cloned** deals,
  never live client files.

## Never claim something worked without checking it

This is the single most repeated failure in this codebase. Four separate times a
success message was displayed by code that never verified anything:

- **Postgres returns zero rows and no error when a policy blocks a write.** Every
  write must `.select()` and check `rows.length`, not just `error`.
- Every `fetch` must check `res.ok` before reporting success, and surface the body.
- Never `.catch(() => {})` on anything a person is told succeeded.
- Autosave indicators must reflect a verified write, not an attempted one.

## One source of truth, always

- **The database decides who sees what.** No allowlists, role checks or team lists in
  the app. A hardcoded `TEAM_VIEW_BROKERS` silently overrode the database's grants and
  locked a broker out of deals she had been given.
- **The team is not a list in code.** Broker names, titles, CRNs, emails and Calendly
  links come from Settings → Broker profiles. Notification recipients come from
  Settings. A hardcoded map with `|| brokers['Fabio']` put the wrong broker's credit
  representative number on client-facing emails.
- **A form's fields belong to one list.** Two hand-written field lists drift, and did:
  thirteen fields reached the database but never the client email.
- If a value can't be resolved, **refuse and say so**. Never fall back to a named
  person, a zero, or an estimate. "Rate not confirmed" beats a plausible number.

## The clock is Sydney's

The database stores UTC and that is correct. What is not correct is a date
reaching a human without being turned back into the office's day first.

- **Before saying anything about when something happened, work out the local
  time.** 13 Nov 2026: a card saved at 10:02am Sydney is recorded as 23:02 the
  previous day. It was read as "last night", a member of staff was nearly
  challenged about working at eleven at night, and an hour went into an
  investigation pointed the wrong way.
- Every date shown to anybody goes through `lib/same-date-everywhere.ts`, which
  resolves in `Australia/Sydney` on both the server and the browser.
- `scripts/check-one-clock.sh` counts the places still asking the machine. The
  number only goes down.
- **Never a fixed offset.** Sydney is UTC+11 in November and UTC+10 in June, so
  a hardcoded +10 is wrong for half the year — and only shows up in one season.

## A typed string is never an identity

The same fault, three times in two days:

- A loan split filed under its typed **label**, so two splits named after the
  house read as one loan and a client's $192,000 looked missing.
- Compliance answers filed under an applicant's **name**, which orphans the
  moment anyone corrects a spelling.
- Security decided from a scenario **template** in two files that each worked it
  out alone, so a wrong LVR reached a lender and a compliance pack by two routes.

Use ids. A name is something a person types and retypes; it is a label to print,
never a key to look up by.

## A step that can fail silently is the worst kind

13 Nov 2026, Jayver Varghese. The push to SalesTrekker was pressed, no email
went, and the portal wrote nothing — so a deal somebody had pushed and a deal
nobody had touched were identical in the database. It took three SQL queries and
the Supabase request logs, at midnight, and it came close to being a conversation
with a member of staff about whether she was telling the truth.

- **Any step that matters leaves a mark on the record**: attempted at, by whom,
  worked or failed. Written *before* the thing is tried, so a failure in the
  middle leaves the attempt behind.
- **A popup is not a record.** It vanishes when it is clicked.
- Nobody should have to interview their staff to find out whether a button worked.

## Working is not the same as clicking

13 Nov 2026. A credit officer saved a compliance card at 3:11pm and the portal
signed her out for inactivity at 3:14pm. Her tab carried on talking to the
database with no credentials for an hour, every read came back empty, and the
screen looked completely normal.

- **A save counts as being at the desk.** It cannot happen without a person.
- Reading, writing notes on paper and doing sums at a desk is working. A timeout
  that can fire on a working person must lose nothing and must say so at once.
- **The idle rule is 60 full minutes with nothing touched, typed or saved.**
  Nothing may make it shorter.
- When the portal signs somebody out, the tab says so within a minute and their
  work is already written to their own browser before the message draws.

## When the data and a person's account disagree

Assume the software failed. Say what the record shows and what it cannot show,
and never phrase a finding so it reads as an accusation. "The email was never
sent" is a fact. "She did not press the button" is not the same sentence, and
the second one costs a relationship.

## Never state a cause you have not proved

Say "I don't know yet" and name the one check that would settle it. Reproduce
rather than argue. Check your own test fixtures before blaming the system — an
empty result from a fixture you built proves nothing about production.

## A FINDING THAT IS NOT WRITTEN DOWN DID NOT HAPPEN

25 Nov 2026, after a day of rehearsing the Sydney move. Fabio, for the fourth
time:

> "do not rely on memory... we're building a plan in the background so we can
> fucking rely on it."

And then:

> "I hate that I keep reminding you... why me, the human, have to remind you to
> remember things?"

He is right and the reason is worth naming rather than apologising for: the
default is to answer the question in front of you and move on. That is how the
address fix went into one file and not the other three, and it is how five
things learned in a rehearsal end up in a chat log instead of the document
somebody will follow at midnight.

**THE RULE. When work teaches something that was not known before, the document
is updated IN THE SAME TURN, before moving on. Not at the end, not when asked.**

That includes all of these:

- a command in a plan that turns out to be wrong
- an error hit and the fix that cleared it
- a question answered that a document still lists as open
- a prerequisite nobody knew about (Docker, a setting, an account)
- a number in a document that measurement contradicts
- a step that had to be done in a different order, and why

**And the stale half matters as much as the new half.** A plan that still says
"nothing is being done yet" three steps in, or still lists a question that was
answered this morning, is worse than one that says nothing - somebody will
follow it.

Where things go: the migration goes in `docs/moving-the-database-to-sydney.md`,
security in `docs/the-security-audit.md`, anything outstanding in
`docs/OUTSTANDING.md`, and a fault that can come back gets a test that fails
the build - see `lib/one-house-one-answer.test.ts` and
`lib/no-silent-thousand.test.ts`.

## The Documents tab is never locked

Not at any stage. Not ever. 30 November 2026, Fabio, after finding it inside the
lock: *"never lock. Remember, we're going to add documents all the way to
settlement. That documents tab is to stay open at all times. Always and
always."*

The reason it matters more than it sounds: `TabLock` works by wrapping a tab in
a real `<fieldset disabled>`, which switches off every tick box and every button
inside it once a deal is lodged. The fourth lane of documents — SFG compliance —
is chased by the settlements team **after** lodgement, and documents keep
arriving right up to settlement. A locked Documents tab makes that lane
impossible to finish, and a client sending a settlement document would have it
land with nobody able to mark it in.

It is rendered outside `TabLock` on the deal page, not inside it with an
exception, because an exception inside TabLock is one tidy-up away from being
lost. `lib/documents-is-never-locked.test.ts` fails the ship if it moves back.

## Where a client's documents land

The team pastes the **client folder** address into the Links panel, exactly as
they do today. Nothing about what they do changes.

The portal goes one level in by itself, to **Other file archive**, which is the
same subfolder in every client folder. Documents land there, never in the client
folder above it.

Asking the team to paste the subfolder link instead was considered and rejected
on 30 November: same field, same button, a different meaning, and every address
already pasted would silently become the wrong one. A link nobody can see is
wrong is worse than no link.

So the screen shows what it resolved to — "documents will land in John Smith /
Other file archive" — under the field, before anything is sent. Nobody has to
remember; they can see it.

**And the client's link cannot be sent until that folder is linked.** Request
stays off and says why. A client uploading five documents with nowhere to put
them is a mess unpicked by hand.

## Working style

- One terminal command per message. A fenced block is always a runnable command and
  nothing else — never paste field lists, SQL or notes into one.
- SQL for Supabase is labelled as such, because it goes in the SQL editor, not the
  terminal.
- Prefer full file rewrites, or Python heredoc patches with `assert` on every anchor.
- **Never ask for passwords, connection strings or service role keys in chat.** Those
  are entered directly in Supabase or Vercel.
- Show design work before building it. Mockups use the real palette and real data.

## Decisions

`docs/decisions.md` is the record. Read it before proposing anything — a decision
already made is not reopened, and the user should never be asked the same question
twice.

Write a decision there **the moment it is made**, in the same commit as the work.
Chat history is compacted and summarised as sessions grow; a decision that lives only
in the conversation will be lost, and asking again wastes the user's time and erodes
trust.

`docs/backlog.md` is the current state of the work. Keep it current.

## Domain facts

- Australian financial year: 1 July to 30 June. Quarters align to it — Q1 is Jul-Sep.
  Jul 2026 is FY27.
- A part-finished period is never compared against complete ones. Compare the same
  months of earlier years, or say the period is still running.
- Loan amounts differ at lodgement, formal approval and settlement. Each stage keeps
  its own snapshot; commission is calculated on the settled amount.
- The ten years of history is a **business** total — only Fabio was a broker. Brokers
  are measured against their own targets, never against that history.
