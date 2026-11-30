# Collecting documents in the portal

**Designed 30 November 2026 with Fabio, over an afternoon of mockups. Nothing in
here was built on that day — this is the record of what was decided, so it is
not re-argued in February.**

The job: stop collecting client documents through SalesTrekker, and collect them
in the portal instead. Today the portal works out what is needed, emails a
member of staff, and a person asks the client somewhere else, the client uploads
somewhere else, and somebody carries the files back by hand. **Three of the
seven steps are a person moving information between two systems.**

---

## WHAT THE CLIENT GETS

**One secure link per applicant.** Not one per deal. Jamielee and Michael each
get their own, each with their own six-digit code to their own address.

- A single link means the code goes to one address and the other forwards it,
  which kills the point of the code.
- Separate links mean each is chased on their own clock. Today both would keep
  getting the same email because one of them has not sent a payslip.
- Each page shows **the whole list** — their own items first, the other
  applicant's below, then the shared ones either can send. One deal, one list,
  two ways in. A payslip Michael sends shows on Jamielee's page as sent, which
  is also what stops it being sent twice.
- **A switch on the deal for whether they see each other's items.** On for a
  couple. **Off by default for a guarantor**, a business partner, or a separated
  couple.

**Questions come before documents.** The gap questions that go out in emails
today, and that clients do not answer, move onto this page as items.

- They cost nothing — no paperwork, no drawer. A client who opens the page and
  sees "payslips" first has to go and find a payslip, and that is where most of
  them stop. Then the questions never get answered either, which is what happens
  now.
- Documents at least get chased by a person. A question in the middle of an
  email gets skimmed past and nobody ever knows.
- **Every question carries its reason.** "We have 23 months of the 3 years
  lenders ask for." The portal already works that reason out for every gap; it
  is on the broker's screen today and the client, who is being asked, never sees
  it.
- **"I don't know this one" is a real answer.** It records that they looked and
  could not answer, stops that one being chased, and tells the team to ask a
  different way. Without it people abandon the whole page.

**"That's everything" never appears while a question is unanswered** — but
nothing blocks uploading. Stopping somebody sending a payslip because they have
not answered a question about a car would be its own kind of stupid.

**It is built for a phone first.** Two buttons the width of the screen, camera
first. No drag and drop, no Send button — a file goes the moment it is chosen,
because a Send button is the thing testers missed on the other portal.

**They can stop and come back.** The same link, in the first email and every
reminder. It opens where they left off — "Three left" — with the first
outstanding item at the top. A part-finished item reads **"1 of 2 sent"** rather
than looking untouched. **Remember this phone for 30 days** is their choice on
the code screen.

---

## WHERE THE FILES LIVE

**OneDrive, from the moment they arrive. Supabase never holds a file at all.**

That is the opposite of the guide this started from, and it is better:

- The archive routine disappears entirely — no download-all, no mark-as-saved,
  no delete, no 30-day hold, no weekly nagging email about deals that have not
  been archived.
- Microsoft is scanning from minute one instead of month three.
- Nothing accumulates in Supabase, which was Fabio's own concern.

**The folder structure is the one that already exists** in the communications
site, which is business-owned and not anyone's personal OneDrive:

    Clients S - U / Smith, John & Jones, Mary / Smith Jones Purchase / Other File Archive

- Surname, first name — applicant 1 then applicant 2.
- **AAA NEW CLIENTS FOLDER is the template**, copied to make a new client.
- **The deal stores the folder's ID, never its name or path.** A name changes
  the moment somebody corrects a spelling; a path changes the moment somebody
  tidies it. The ID survives both.
- **Linked when the deal is created**, not by a button somebody has to remember.
- When it cannot be done — two clients with similar names, OneDrive unreachable
  — **the deal is still created** and carries "No documents folder" where it
  cannot be missed. Documents cannot be requested until it is sorted. Blocking
  deal creation because OneDrive is having a moment is worse.

---

## THE TROJAN QUESTION

Asked by Fabio's IT team: can somebody drop a malicious file in and get into the
portal?

**Not that way, and the reason bounds the whole problem.** The file goes from
the client's browser straight into storage. It does not pass through the
portal's server. Storage holds bytes and runs nothing. There is no step from
"uploaded a bad file" to "inside the database". Nothing is ever attached to any
email either — every email carries a link.

The real risk is somebody on the team opening the file. Five layers:

1. **Only some kinds of file get in.** PDF, photographs, and `.docx`.
   **Excel is blocked entirely** — Simplify does not accept them anyway.
   **The old `.doc` format is blocked too**, because that is the one that can
   carry a macro. `.docx` cannot.
2. **The file has to be what it says it is.** The browser can lie about a file's
   type, and the guide's "re-read the real type from storage" reads back the
   claim, not the file. So the portal reads the **first few hundred bytes**. A
   mismatch is deleted and the client is asked again. The filename is rebuilt at
   the same time, which closes the right-to-left override trick that makes
   `something.exe` display as `something.png`.
3. **Microsoft scans it.** Simplify has **Defender for Office 365 Plan 1**, so
   Safe Attachments for SharePoint, OneDrive and Teams is available: a flagged
   file cannot be opened, moved, copied or shared. Plus the tenant setting
   `DisallowInfectedFileDownload`, because by default Microsoft lets somebody
   download an infected file anyway with a warning. **Both worth turning on
   today regardless of this project.**
4. **How the team opens it.** PDFs and photographs display; anything else is
   handed over as a download and never rendered. Every open is logged.
5. **And if all of that failed** — a file on one person's machine, never the
   portal.

**No third party.** Client IDs, payslips and bank statements do not leave the
business to be examined by a scanning vendor. Microsoft already holds these
documents; a vendor would be a genuinely new party holding client identity
documents. **VirusTotal in particular is out** — submitted files can be shared
with the wider security community.

---

## LABELLING, AND THE BOT

**Files are labelled on arrival**, by Simplify's own naming protocol — see
`docs/the-paperwork-bot.md`, which holds the rules in full.

**Then the bot checks the folder, comments, and relabels the wrong ones.** A
client who drops their licence into the payslips slot is the normal case, not
the exception.

**And when the bot relabels something, the item it was sent against goes back to
outstanding**, the client is asked again, and the bot's note lands **on the deal
card** rather than in a Word file in the folder. Without that, the bot quietly
fixes the filing and the deal still shows a green tick for a payslip that does
not exist — the exact fault this portal keeps hitting, the screen saying one
thing while the record says another.

**Nobody accepts anything.** An earlier version had the team accept each file
before it was named. Fabio: that is extra work. The bot has already checked it;
the team is **told**, not given a job.

**Emailing the bot stays.** A mailbox on Simplify's own domain, watched the same
way the folders are reached. Team members forward what a client emailed them, or
send a correction. Three rules, because that inbox can rename and delete client
files:

- it only listens to the staff list in Settings, and an email from anywhere else
  is ignored **and shown**, so you can see it was
- it only does what it already does — label, convert, merge, redact, flag — and
  takes no other instruction however an email is worded
- everything it did lands on the deal

**Our own bot eventually, not Pablo.** Most of Pablo's job disappears when
documents arrive through the portal: no working out which client, which folder,
or what a document is. What is left is the hard half — reading the document for
the statement period, the last four digits, the closing balance, whether two
images are the front and back of one card, whether there is a tax file number to
cover. That is its own project, after this one.

**TFN redaction cannot wait for the bot.** The moment a client can upload a
notice of assessment, it lands in the client folder with their tax file number
on it.

---

## CHASING

**Every 7 days while anything is outstanding, and it stops by itself.** The
email says how many, never which — a list in an email is wrong the moment
something is sent, and it tells anyone who sees it what the client owes.

**Four things switch it off, and nobody has to remember any of them:**

- everything is in
- the client said they cannot get one yet — that one is left alone until the
  date they gave
- **a person marked it off at this end** — it came by email, or was found — so
  it is not outstanding and is not chased
- reminders turned off on the deal, for a client who needs handling differently

**Five business days before the link closes**, with something still missing, the
client's reminder says so and the broker gets an email naming what is out. Once,
not daily. To the office inbox when there is no broker on the deal — a parked
deal often has none, and that is exactly when it falls into a gap.

**The interval is a setting.** Fabio, 30 Nov: "add settings section so we can
change rule of 7 days chasing a client". Seven days is the default, not a law.

- **It is read when the reminder falls due, never kept on the deal.** Change it
  to five and every open deal moves to five, including links sent last month.
  That is what Fabio expects and the opposite of baking it in when the link was
  made.
- **Floor of 2 days.** Daily is not chasing, it is spam, and a client who stops
  opening the email costs you the thing the setting exists for.
- **Ceiling of 14.** Beyond a fortnight it is not a reminder.
- **An empty settings row gives the defaults**, and `theTimings()` is the one
  place that decides what is allowed. The first version of that function read
  `Number(null)` as 0 and dragged it up to the floor, so a blank Settings page
  would have chased every client every **two** days and nobody would have found
  it for a fortnight. Caught by its own test before it ever ran.

Everything else with a number in it moves to the same place: how long the link
lives, how long after everything is in it closes, what Extend adds, the warning
window, how long a phone is remembered, how long a code lasts.

---

## WHO GETS TOLD, AND WHEN

**The credit officer on the deal is emailed when lodgement hits 100%** — not at
half of everything.

Half of twenty is a number, not a moment. **All the lodgement documents in** is
the moment the answer to "can I lodge?" changes, and it is the only one worth an
email. It also stops a deal looking ready because compliance documents arrived
while an ID is still missing.

- By name, read off the deal. Not a shared inbox.
- **If nobody is assigned yet it holds and sends the moment somebody is**,
  rather than going nowhere — that is the version that costs a week.
- One more when everything is in. Nothing in between, so neither gets ignored.
- "Checked, labelled and saved" is written only when all three happened. A file
  that arrived and could not be labelled is listed as **still out**, because to
  credit it is.

---

## WHERE IT SITS IN THE PORTAL

**Documents is the seventh tab, after Compliance, before File notes.**

This reverses an earlier position. The 3 September rule — "it's always the same
button" — was never "it lives in the sidebar"; it was **always in the same
place, never hunted for**. Twenty rows, a request history and nineteen chips do
not fit in a 340-pixel column, which is why it ran two metres down the page.

- **The card carries the number**: "2 of 13 to lodge". The number that decides
  whether the deal can move, not the total.
- **A one-line strip on every other tab** carries a number, not a list — so
  there is nothing in it that can drift from the tab.
- **Off the right-hand sidebar entirely.**
- **The purple "questions going out with this email" band goes**, because those
  questions are no longer something that rides along with an email.

**Four lanes, each with its own count — "2 of 13", with a bar:**

1. **Questions** — first, same as the client's page
2. **Needed to lodge**
3. **Needed for compliance**
4. **Comes back by itself** — no count and no bar, because nothing in it is
   anybody's job. The discharge of mortgage sits in the list today looking
   exactly like work.

**A fifth lane, "needed to settle", stays hidden until it has something in it.**
No client is asked for a certificate of currency in October for a February
settlement. When formal approval lands and those rows appear, **the link reopens
by itself for 30 days** and the client gets the same link.

No checkboxes. Documents arrive on their own now; twenty empty boxes nobody
ticks were furniture. Every row the same height. "Still waiting · 0 days" became
"waiting", because nought days is not news.

---

## BANK STATEMENTS

**CashDeck stays the first ask.** It is already through the portal — parsing,
categorising and auditing against the portal's own figures. Clients are never
asked to photograph a bank statement, and nothing on the Documents tab pretends
they were. The row sits in the list saying it was requested, and ticks itself
when the statements land.

**One button for the client who will not use it:** *ask for them by hand
instead*. That turns one row into the real accounts, **built from the fact find,
not typed**:

- **the salary credit account, always**
- **savings, where it is a different account**
- **every liability**
- six months each

The client's page says a printout from internet banking is fine, a posted
statement is fine, and **they can mix the two** — because that is what they ring
and ask.

**Excel is refused, not discouraged.** A spreadsheet sent against a statement
never arrives: *"That is a spreadsheet. Lenders need the statement itself."*
Nobody on the team has to send it back.

The fallback is pressed by staff when a client digs in. It is **not offered to
every client up front**, which would halve the number who use the easy route.

---

## EMAILS

Five to the client, two to the team.

| | |
|---|---|
| The upload link | no list of documents in it, ever |
| The code | six digits, 10 minutes, 5 tries |
| The reminder, every 7 days | how many, never which |
| One needs sending again | **does** name the document, in the team's own words |
| The link is closing | once, five business days out |
| Lodgement complete | to the credit officer, by name |
| Link closing, documents missing | to the broker on the deal |

**Every client email wears the brand on the deal**, which follows the broker by
the rule written after Catherine found Navigate switching itself back to
Simplify. Band colour, logo, button colour, licence holder and number, address
and website all come off the brand record. **Nothing is typed into any of these
emails.**

- The licence number goes in the **footer**, never the header. At the top right
  it reads like a reference number.
- **The code email is branded too.** A client who gets a Navigate email and then
  a Simplify code email will think one of them is a scam.
- **So are the pages**: the upload page, the code page, the closed page.
- **The internal two are deliberately plain**, from the portal. Dressing them as
  Simplify Finance makes it harder to tell at a glance whether something went to
  a client.

The brands as recorded, 30 Nov 2026:

| Brand | Header | Accent | Licence |
|---|---|---|---|
| Simplify Finance | `#343333` | `#2DBEFF` | 387025 |
| Navigate | `#074975` | `#2596be` | 387025 |
| SimplifyBA | `#FFFFFF` | `#ffcf6c` | none — and prints no licence line |

**One trap to build around.** `shellButton` writes its label in white, always.
SimplifyBA's accent is pale amber, so a white label on it is unreadable. Fabio,
30 Nov: **SimplifyBA never collects lending documents**, so it is theoretical
today — but the fix is a rule rather than a special case: work out whether the
accent is light or dark and set the label to suit. Then the next brand somebody
adds in Settings is safe too, and nobody will think about that one either.

**The address stays `one.simplifyfinance.com.au`.** Fabio, 30 Nov: the Navigate
branding on the page is enough. Considered and declined: a neutral domain, and a
domain per brand. Worth knowing that **Navigate has no website recorded at all**,
so its emails currently print no web address.

---

## THE BOT IS AN EMAIL CORRESPONDENT, NOT A SCREEN

Fabio, 30 Nov, after seeing a version with buttons on it: **"I don't want
buttons. I email it, the bot acknowledges it and we are done. No buttons, the
team never uses it."**

That is the single most useful thing he said about it. The team lives in email.
So the bot lives in email, and **there is nothing to open, nothing to press and
no screen to visit.**

It works from **admin@simplifyfinance.com.au** — the account Pablo already signs
in as, so nothing new to set up.

### Its three jobs, not one

1. **Is this file what it claims to be.**
2. **Is it good enough** — six months and not three, two consecutive payslips,
   a licence that has not expired, not page 2 of 4.
3. **Given everything on this deal, what would a careful person ask for next.**

The third is worth the most and nothing does it today. In the worked example it
spotted a second CBA account on the fact find that nobody had asked for a
statement on, and a salary sacrifice on a payslip that needed the super
statement to make sense.

### The shape of a conversation

- Documents land → it emails **the broker or credit officer on that deal**, by
  name. Not a shared inbox that everybody assumes somebody else is reading.
- They reply in **plain English**. "yes", "ask for both", "that's fine, leave
  it", "wrong client". No syntax, nothing to learn, nothing to get wrong.
- It does it and says so.

**And it argues, once, politely.** In the worked example Kylie said CBA when she
meant Angle Finance — the ordinary mistake somebody makes at 9:34 in the
morning. A bot that only does as it is told would have passed a three-month home
loan statement as acceptable, and nobody would have found out until credit did.

### Teaching it

A correction is **taken on that deal straight away**, so nobody is blocked. Then
the bot emails **Fabio, and nobody else**, asking whether to remember it for
every deal.

- One word back. **Ignore it and nothing changes** — it stays a one-off. The
  version that nags three times is the version people start filtering.
- **A bot that learns from whoever spoke last learns one person's bad Tuesday.**
  That is the whole reason it waits.
- Email it **"what have you been taught"** and it lists everything: the rule, who
  taught it, when, and **how many times it has been used**. One used nought times
  in three months is one somebody invented for a one-off.
- Email it **"forget"** and a name, and it goes.

### One email per event, never a digest

Documents landed. A rule needs deciding. That is all. No daily summary and no
weekly roundup — those are the ones people filter, and the one that mattered
goes with them.

### Using admin@ cuts both ways

That mailbox already gets other post, and it would now be one the bot **watches**
as well as sends from. So it works the opposite way round to a dedicated inbox:

**It only acts on a reply to one of its own emails, or on an email that names a
client or deal it can find.** Everything else it leaves completely alone — no
reply, not even "I did not understand that". An invoice, a lender notice or a
newsletter landing in admin@ must never get an answer from a bot.

If that ever feels wrong, `admin+paperwork@` separates the two without a new
account — which is exactly what Grokbot does today.

### What is underneath, so none of it is magic

- **The reading is Claude**, which this portal already does in eight places —
  `read-payslip`, `read-tax-document`, `read-loan-contract`,
  `read-settlement-document`, `extract-fact-find` and others. This is a ninth,
  pointed at labelling.
- **The deciding is code.** The model is asked only for what is on the page.
  Our code composes the label and refuses a date that is not a date or a period
  that runs backwards. The note at the top of `read-payslip` already says why,
  in Fabio's own terms: a model reading a smudged PDF wrongly produces a figure
  somebody argues with; a model **deciding** something produces a plausible
  wrong answer nobody questions.
- **The teaching is data.** A rule is a row, not a code change. That is why it
  can be taught at 4pm and taken back at 5.
- **The judgement stays with the broker.** It never decides a document is
  acceptable to a lender. It says what it sees and what it would ask for.

### And the spine does not bend

**It never invents a date, a balance or an account number.** If it cannot work a
label out, it leaves the file alone and says so. Pablo's own first rule, and the
one thing no amount of teaching is allowed to change.

---

## WHAT IS STILL OPEN

- **The list of what counts as "needed to lodge".** Fabio is sending it. It
  decides when credit gets told. The portal already splits every item into
  lodgement or compliance; his list is what that split should be.
- **The settlement list**, for the fifth lane.
- **Turning on Safe Attachments and `DisallowInfectedFileDownload`** — worth
  doing today, independent of this project.
- **Every item in `lib/document-rules.ts` needs a row in the labelling index.**
  The living at home rent free letter had none, and now does
  (`Income_Name_Letter_Living_Rent_Free`). There may be others. That comparison
  is half an hour and has not been done.

---

## BUILD ORDER

Each step is usable before the next one starts, and the first two have no screen
at all — which is where the faults would otherwise hide.

1. **The rules, pure and tested.** The life of the link, the closing rules, the
   chase cycle, what a file is allowed to be, how a filename is rebuilt, how a
   label is composed. No database, no screen.
2. **Per-item state** against the list the portal already derives. Keyed to the
   existing keys, so no second list exists anywhere.
3. **The link, the code, and the folder in OneDrive.**
4. **The upload path and every check in layers 1, 2 and 4** — before a single
   client can send anything.
5. **The client's page.**
6. **The Documents tab.**
7. **Reminders, closing, and who gets told.**
8. **The bot.**

**This is not a ship.** It is the largest single piece of work in the portal —
a client-facing page, two-factor, a Microsoft integration, a bot and seven
emails. Weeks, not days.
