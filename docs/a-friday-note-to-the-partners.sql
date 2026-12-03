-- FRIDAY: WHO HAS NOT HEARD FROM US.
--
-- 4 Dec 2026. Fabio: "build a weekly reminder to remind Alan to send an email
-- to our referral partners", and then, on hard-coding his address the way
-- every other job in this portal hard-codes its inbox: "add somewhere in
-- settign where we can change the person that gets that email just in case".
--
-- He is right, and the reason is the one written on credit_day_watchers three
-- weeks ago: people change jobs, and a name in code is a name nobody finds.
--
-- EMPTY MEANS NOBODY, AND NOBODY MEANS THE EMAIL DOES NOT GO. It never
-- guesses, and it never falls back to an address typed into a file.

alter table public.settings
  add column if not exists partner_note_watchers uuid[];

comment on column public.settings.partner_note_watchers is
  'Who gets the Friday reminder to write to our referral partners. Empty means nobody, and the email is not sent at all. Set on the Settings page. See lib/the-friday-reminder.ts and app/api/friday-reminder/route.ts.';

select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'settings'
  and column_name = 'partner_note_watchers';
