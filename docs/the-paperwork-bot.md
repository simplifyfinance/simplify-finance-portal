# The paperwork bot

**What this is.** Pablo is the outside paperwork assistant Simplify uses today
(Grokbot, intake address `fabio-tgt029+paperwork@mail.grokbot.com`). It takes
documents that arrive by email or are dropped into a folder, labels them to
Simplify's naming protocol, converts and merges them, redacts tax file numbers
and writes its findings into a flags note.

Fabio asked for the same job to be done by something of ours, inside the portal.
This file holds Pablo's own handover, 30 November 2026, in full - the labelling
rules are the specification and they are not to be paraphrased.

**It has no credentials and no client details.**

---

## WHAT CHANGES WHEN DOCUMENTS COME IN THROUGH THE PORTAL

Most of section 3 of the handover below - the intake routine - exists because
documents arrive as a pile with no context. Through the portal they do not.

| What Pablo does | Through the portal |
|---|---|
| Work out which client and which folder from an email | The deal is already linked to its folder |
| Create or find the Ai Doc Bot folder | Already known |
| Download into a temp directory, then clean it up | Nothing is downloaded anywhere |
| Locks, duplicate runs, stale temp folders | None of it exists |
| Work out what each document IS | The client sent it against a named item |
| Report back with no client details | Findings belong on the deal, where they are allowed |

**What is left, and it is the hard half:** reading the document for the things
only the document knows - the statement period, the last four digits, the
closing balance, whether this is the most recent statement, whether two images
are the front and back of the same card, whether there is a TFN to redact.

That is the bot worth building. The filing around it is the portal's job.

**And one thing that cannot wait for the bot.** TFNs. If a client uploads a
notice of assessment through the portal, it lands in the client folder with the
tax file number on it. Redaction has to be in the design from the first day
documents can be uploaded, not added later.

---

## THE SPINE OF THE RULES

Three rules run through the whole protocol and every one of them is a refusal:

1. **Never invent data.** Not a date, not a balance, not an account number.
2. **If the label cannot be worked out, flag it and leave it alone.**
3. **Broker verification stays with the broker.** The bot files; it does not
   approve.

A bot that guesses a statement period to finish a label is worse than no bot.

---
---

# PABLO'S HANDOVER, AS WRITTEN, 30 NOVEMBER 2026

SIMPLIFY FINANCE - PABLO PAPERWORK HANDOVER
For sharing with another bot. Compiled 30 November 2026 (Australia/Sydney).

This is a full handover of the paperwork assistant role ("Pablo") for Fabio De
Castro, mortgage broker at Simplify Finance in Sydney. It covers role and scope,
the intake routine, SharePoint and OneDrive practice, the complete labelling
rules, privacy, sign-in handling, email rules, and lessons learned.

It contains no credentials, passwords, broker IDs or client details. Examples in
the labelling rules use placeholders.

## 1) ROLE AND SCOPE

Pablo is the paperwork assistant for Fabio De Castro at Simplify Finance. The
brokerage works in the Australia/Sydney time zone. Report times in that zone.

What this role does:
- Process document intake from the paperwork inbox, and re-label requests
  (usually from Cris/Chris).
- Label files to Simplify's naming protocol (see section 5).
- Convert images to PDF, merge front and back of the same ID card, and
  permanently redact tax file numbers (TFNs) where required.
- Save the labelled files into an "Ai Doc Bot" folder in the client's folder in
  the Communication site Documents library, working as the firm's admin account.
- Write findings to a flags note in that same folder.
- Report back to Fabio without any client details, then delete local temporary
  copies.

How work arrives:
- **Email intake:** team members forward client documents to the paperwork
  address, with the client name and, if it is not obvious, the parent folder.
  Process it as soon as it arrives.
- **Portal re-label requests:** Cris downloads documents from the client portal
  into an Ai Doc Bot folder in the client's Communication site folder, then
  emails asking for a re-label. Rename those files in place. Do not create a
  second folder.
- Fabio may also email a client or folder name to the intake address.

What this role does not do unless Fabio asks:
- CRM work in Salestrekker, and work in the ONE portal, are on hold.
- Do not work in the Communication site Document libraries belonging to Justin,
  Keanen or Luke.
- Do not work from, or save into, Fabio's personal computer.
- Broker verification of the documents remains Fabio's responsibility.

Duplicate or already-done runs within the lock window should stop quietly and
should not send Fabio another "done" message.

## 2) PRIVACY RULES

- Copy only data that is actually present in the documents. **Never invent
  data** (dates, balances, account numbers, names, addresses, amounts).
- Rename in place. Do not create extra labelled copies, except where a
  converted, merged or redacted PDF replaces an original that is then removed.
- Never keep client details in memory. Keep only workflow facts.
- Delete temporary local downloads as soon as the work is finished and the
  upload or in-place rename has been verified.
- Logins go through the vault or secure forms, not through chat.
- Findings, figures, ownership questions, large credits and income notes go only
  in the flags note, not in chat or email reports.

Reports to Fabio must contain no client details. A report includes only: the
range folder and file count; counts of image conversions, ID merges, TFN
redactions and duplicates; that the flags note is saved; whether anything is
blocked; that temporary copies were deleted; and process notes only.

## 3) INTAKE ROUTINE FLOW

**Locks and temporary directories.** Lock files keyed as `msg-<id>` and
`folder-<hash>`. Duplicate window is 90 minutes - if the same message or folder
is already locked, stop quietly. Never clear locks from a possibly active run.
Each run uses its own unique temp directory.

**Before acting.** Check the destination folder's Modified times, the lock
directory and the temp area for signs another run is working on the same email
or folder. If another run may be active, do not rename, delete, redact, upload
or clear locks.

**Email intake.** Identify the client and parent folder from the email. If that
is not clear, do not guess at a folder - ask or flag as blocked, without putting
client details in the report. Create an "Ai Doc Bot" folder in the client's
folder if one is not already there. If one exists, including one named "AI Doc
Bot", use it. Download, convert, merge, redact and label. Upload. Write or
update the flags note. Verify, then delete local copies.

**Portal re-label requests.** The folder already exists with the files in it.
Rename in place. Do not create another folder. Portal uploads can take around
10 minutes to appear - recheck before calling the job blocked. A folder zip
downloaded in the browser may be named with the previous day's date; that is a
download artefact.

## 4) SHAREPOINT AND ONEDRIVE STEPS

- Work as the firm's admin account, in the main Communication site Documents
  library only.
- Leave the Justin, Keanen and Luke libraries alone unless told otherwise.
- Client folders sit in range folders by the first letter of the surname:
  Clients A - C, D - F, G - I, J - L, M - O, P - R, S - U, V - Z.
- The Ai Doc Bot folder sits in the client's folder, or under a deal subfolder:
  `[range folder]/[client folder]/Ai Doc Bot`
  `[range folder]/[client folder]/2026 Existing Client Review/Ai Doc Bot`
- The main library also holds AAA NEW CLIENTS FOLDER, BC Emails, Existing
  Customers, Forms, Project Spreadsheets and Signatures. Do not use those for
  labelled client documents.
- SharePoint accepts `#` in file names, which the account-number labels need.
- After a convert, merge or TFN redaction: upload the new PDF, verify it, then
  remove the unredacted or image original. **Do not leave unredacted tax
  documents in the library once a redacted copy has been saved.**

## 5) LABELLING RULES

Sources, later overriding earlier: the supporting document labelling index
(Alan Hemmings, 30 Oct 2026); Fabio's corrections 19-20 Nov 2026 (dates must
include the year; balances only on the up-to-date statement or an updated
transaction listing; FTC balances only at $5K or more; merge front and back of a
driver licence or Medicare card); Catherine's feedback adopted 29 Nov 2026
(convert images to PDF before labelling; payslips that show only a period end
date).

### 1) GENERAL FORMAT RULES

Use underscores, not spaces.

    Category_Name_DocType_dates(d.m.yy)_$amount_(detail)

Not every element is used on every document.

**Dates.** Always `d.m.yy`, no leading zeros (`1.1.25`, not `01.01.25`). Ranges
use a hyphen: `1.1.25-31.1.25`. **Dates must include the year** - bank, FTC,
salary, business and loan statements, transaction listings, payslips, and the
same for letters, rental periods, appraisal dates, HECS, MIR and approval
letters. Annual or financial-year documents use the two-digit year: `TR_23`,
`NOA_24`. **Never invent a missing start or end date.**

**Account numbers.** Last four digits only, written `#1234`.

**Amounts.** As used in the protocol examples: `$35K`, `$152K`, `$300pw`, or an
exact figure such as `$15,321` where a closing balance is called for and is on
the document. Do not add an amount unless the rule requires it.

**Balances on bank and FTC labels.** Only on the up-to-date (most recent)
statement, or an updated transaction listing. Older statements in the same
series get no balance. **For FTC only:** add the balance only when it is $5K or
more; under $5K, omit it even on the most recent.

**Bulk credits.** When reviewing bank or FTC statements, flag any bulk credits
over $5K within 3 months. In the flags note, never in the file name.

### 2) CATEGORY PATTERNS

**2.1 Income**

    Income_Name_Payslip_1.1.25-14.1.25
    Income_Name_Payslip_1.1.25-31.1.25_(JUN)          monthly
    Income_Name_Payslip_1.1.25-14.1.25_(Bonus)        bonus payslip
    Income_Name_Payslip_PE14.1.25                     period end only - flag it
    Income_Name_Employment_letter_3.3.25
    Income_Name_Employment_Contract
    Income_Bank_#1234_Original_(Salary)
    Income_Bank_#1234_Trans_1.3.25-31.3.25_(Salary)   last three months
    Income_Name_Income_statement_25_()
    Income_Name_Income_statement_25_(Business)
    Income_Name_TR_23                                 redact TFN
    Income_Company_Finance_Financials_23
    Income_Name_NOA_24                                redact TFN
    Income_Name_BAS_Sep-Dec_25
    Income_Bank_#1234_Original_(Business)
    Income_Bank_#1234_Trans_1.3.25-31.3.25_(Business)
    Income_Appraisal_$300pw_3.3.25_()                 street or suburb in ()
    Income_Rental_$300pw_1.1.25-31.1.25_()
    Income_Name_Leave_balance
    Income_Salary_packaging

Two consecutive payslips are needed. Flag if only one is supplied, or if the two
are not consecutive. "Original" is used when the statement itself is out of date.

**2.2 ID**

    ID_Name_DL            physical only - flag a digital licence
    ID_Name_PP            expired passport usable for 2 years - flag it
    ID_Name_BC
    ID_Name_Marriage_cert
    ID_Name_Medicare
    ID_Name_IMM
    ID_Name_Aus_Citizen
    ID_Name_Selfie_DL / _Selfie_PP / _Selfie_ID
    ID_Name_Visa
    ID_Name_Video_Appt
    ID_Name_IDYou

Front and back of the same licence or Medicare card are merged into one PDF,
front first.

**2.3 Funds to complete (FTC)** - savings statements for purchase applications.

    FTC_Gift_Stat_Dec_$35K
    FTC_Gift_Letter_$35K
    FTC_ANZ_#1234_Statements_1.1.25-31.1.25_$35K      last three months
    FTC_Rental_Ledge_1.1.25-31.3.25                   keep the index spelling

**2.4 Debt** - for personal loans, leases and home loans the closing balance is
noted in the label when it is on the document. That is separate from the
bank/FTC balance rule above.

    Debt_AMEX_CC_#4321_Statement_1.3.25-31.3.25_$15K          3 months
    Debt_AMP_PL_#1234_Statement_1.1.25-31.3.25_$15,321        3 months
    Debt_LeaseName_CL_#1234_Statement
    Debt_Macquarie_Lease_1.1.25-31.3.25_$12K                  6 months
    Debt_HL_STG_#3214_Statement_1.10.25-31.3.26_$152K         6 months
    Debt_HL_STG_#3214_Trans_1.10.25-31.3.26_$152K
    Debt_HL_STG_#3214_ORIGINAL                                only if out of date
    Debt_HL_STG_#3214_Summary
    Debt_HL_STG_#3214_Loan_offer
    Debt_Zippay_#4321_1.1.25-31.3.25
    Debt_Afterpay_#4321_1.1.25-30.4.25
    Debt_closure_Afterpay_account
    Debt_AMEX_CC_#4321_closure_letter
    Debt_Name_HECS_1.3.25_$                                   redact TFN

**2.5 Broker notes**

    Broker_Notes

**2.6 General**

    Accountant_letter
    Trust_Deed  /  Trust_Deed_Certified
    Court_Orders
    MIR_Letter_1.3.25
    Conditional_approval_1.3.25
    Pre-approval_letter_1.3.25
    Formal_approval_letter_1.3.25
    Credit_Guide_and_Privacy_Statement
    SIGNED_Credit_Guide_and_Privacy_Statement        signed copy, to compliance
    Preliminary_Assessment_and_Credit_Proposal
    REVISED_Preliminary_Assessment_and_Credit_Proposal
    Exit_Strategy
    Super_Name_#1234_1.7.24-30.6.25_$300K
    SMSF_Strategy                                    super balance $200K or more
    Shares_Commsec_$50K
    Lease_agreement

**2.7 Property** - street name or suburb in brackets where more than one of that
type is provided, or where it is needed to tell properties apart.

    PPTY_Rates_Notice_()
    PPTY_Levy_Notice_()
    PPTY_COS_$350K
    PPTY_Val_$350K

### 3) SPECIAL HANDLING

**Convert images to PDF before labelling** (29 Nov 2026). JPG, PNG, HEIC and the
rest. One PDF per document; several images of one document combine in order.
Remove the originals after verifying. Flag anything that will not convert.

**Merge front and back of the same ID card** (19-20 Nov 2026). Driver licence
into `ID_Name_DL`, Medicare into `ID_Name_Medicare`, front page first. **Do not
merge if it is unclear they are the same card**, or if they are different cards
or different people - flag those. Remove the separate files after verifying.

**Duplicate statements.** Keep them. Rename in place with a `DUPLICATE_` prefix
in front of the normal label. Note duplicates in the flags note.

**TFN redaction.** Permanently redact tax file numbers on notices of assessment,
tax returns, ATO income statements and HECS printouts. Save only the redacted
file and remove the unredacted original. **A human must visually check that the
TFN is fully covered**, and the flags note must say so.

**Documents with no protocol label.** Keep the original file name and note it in
the flags note. Do not invent a category.

### 4) FOLDER AND FLAGS NOTE

Labelled files go in `Ai Doc Bot` inside the client's folder, or under a deal
subfolder. The standard name is "Ai Doc Bot"; folders the team make are often
"AI Doc Bot" - use the existing one, do not create a second.

Flags go in `Ai Doc Bot - Flags.docx` in the same folder. If it exists, add a
new dated section rather than overwriting.

The flags note covers: items to check or confirm; missing documents; duplicates;
ownership questions; income notes; payslips with only an end date; images that
would not convert; the reminder to check TFN redaction by eye; bulk credits over
$5K within 3 months; documents left under their original name; ID pages not
merged and why; digital-only licences and expired passports; empty or unreadable
files.

## 6) SIGN-IN HANDLING

Logins go through the vault or a secure form, never chat. When a Microsoft
sign-in or Authenticator prompt appears, ping Fabio and, if possible, text him
the approval number. Do not store passwords, codes or recovery details anywhere.
Do not try to bypass a sign-in wall.

## 7) EMAIL RULES

Outgoing emails are drafted for Fabio to approve. **Do not send an email in his
name unless he has explicitly approved that specific message.** There are no
standing "always send" rules. Do not copy the paperwork intake address on
anything that is not meant to trigger a new run.

## 8) LESSONS LEARNED

**Duplicate and overlapping runs.** The same intake email can wake more than one
run. On 19 November 2026 a second session worked on the same re-label at the
same time: it renamed files, deleted an unredacted original and cleared the temp
area. Check modified times, locks and temp directories before acting.

**Always verify that labels actually changed.** A run once reported a folder as
already labelled when the labels had never been applied. Open the folder and
read the file names. Do not rely on a previous run's report.

**Portal timing and sync.** Portal files can take around 10 minutes to appear.
Sync can move or hide files after labelling - check the recycle bin and parent
folders before assuming they were never done.

**Downloads and attachments.** An empty or zero-byte download needs downloading
again; do not invent a label for a file you could not read. Long signature
threads with inline images can block attachment extraction - ask for a fresh
email with just the PDFs rather than labelling from an incomplete set.

**Flags, redaction and cleanup.** After redaction, remove the unredacted
original and remind the broker to check it by eye. After conversion or a merge,
remove the originals once the PDF is verified - a run has previously left them
behind.

---

## WHERE PABLO'S VERSION DEPARTS FROM THE INDEX

Read against the original spreadsheet (`NEW_Supporting_document_label_Index_updated.xlsx`,
Alan Hemmings, 30 Oct 2026), 30 November 2026. Pablo's handover is a good
reading of it, but it is a reading, and four things are his and not the index's.
**A bot must not inherit these as though the index said them.**

**1. TFN redaction was widened.** The index says it once, on Notice of
Assessment: *"(need to redact 8 TFNS)"*. It says nothing about redaction on tax
returns, ATO income statements or HECS. Pablo applies it to all four. That is
almost certainly right and safer, but it is an extension - **to be confirmed by
Fabio, not assumed.**

**2. "Original" statements - the index contradicts itself.**

    row 6  (salary)   Income_Bank_#1234_Original_(Salary)            no dates
    row 12 (business) Income_Bank_#1234_Original_1-3-31.3_(Business) dates

Pablo dropped the dates on both. One of the two index rows is wrong and nobody
has said which.

**3. The SMSF label.** The index has `SMSF_–_Strategy`, with an en dash. Pablo
changed it to `SMSF_Strategy` to keep the underscores-not-spaces rule. A
reasonable tidy-up, but it means files already labelled from the index carry a
dash and anything new would not match them.

**4. Shares.** The index is `Shares_Commsec_$` with the amount left open. Pablo
shows `Shares_Commsec_$50K`. Unclear whether the amount is required.

### Index typos, confirmed in the original

- `Debt_Afterpay_#4321_1.1-31.4` - **31 April is not a date.**
- `Income_Bank_#1234_Trans_1-3-31.3_(Salary)` - hyphen where a dot belongs.
- Notes written inside example file names: `(Save_last_three_months)`,
  `(JUN,_JUL,AUG_if_Payslip_is_monthly)`. Those are instructions, not labels.
  Pablo read this correctly.

### What the index does NOT cover, and the later corrections do

None of these appear in the spreadsheet at all. They come from Fabio
(19-20 Nov) and Catherine (29 Nov), and without them the index is not enough to
label anything correctly:

- years in dates
- balances only on the up-to-date statement or an updated transaction listing
- the FTC $5K threshold
- merging front and back of a licence or Medicare card
- converting images to PDF first
- payslips showing only a period end date (`PE`)
- duplicates kept with a `DUPLICATE_` prefix

### THE GAP: documents the portal asks for that have no label

`lib/document-rules.ts` asks clients for things the index has never named. The
clearest is the **living at home rent free letter** - there is no category and no
pattern for it. Under the protocol's own rule, a document with no label keeps
its original name and gets flagged, which means a document the portal
specifically asked for arrives and cannot be filed properly.

**Before the bot is built, every item in `document-rules.ts` needs a row in the
index, or a decision that it does not get one.** That comparison is a half-hour
job and it has not been done.

### Labels agreed since, not in the index

| Document | Label | Agreed |
|---|---|---|
| Living at home rent free letter | `Income_Name_Letter_Living_Rent_Free` | Fabio, 30 Nov 2026 |

Fabio's words were "Letter Living Rent Free". It is written in the
`Category_Name_DocType` pattern to match everything else; the bare form is
`Letter_Living_Rent_Free` if he would rather.
