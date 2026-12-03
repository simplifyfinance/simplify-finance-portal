-- ===========================================================================
-- A CREDIT DAY IS CLOSED, NOT JUST OPENED
-- ===========================================================================
--
-- 3 Dec 2026. Fabio: "we are still struggling to manage the workflow using
-- this page, for example Katie and Mel are not completing certain deals and
-- not communicating that back to us."
--
-- THE FAULT IS NOT THE LAYOUT. A day is only ever added to. Nothing in the
-- portal ever asks how it went, so an unfinished deal silently evaporates and
-- reappears, and nobody has said a word about it. There is no moment where
-- somebody is asked, and no cost to saying nothing.
--
-- So two columns, and everything else is arithmetic on rows that already exist.
--
--   tracking    one word per deal - 'done', 'still' or 'notime'. Written the
--               moment a box is ticked, and again at the 3:30 check-in.
--   tracked_at  when she closed the day. NULL means she has not, which is the
--               fact that is invisible today and the whole point of this.
--
-- WHY NOT A done_ids ARRAY. Because "done" and "still on it" and "no time" are
-- three answers to one question, and splitting them across two columns is how
-- they come to disagree. One map, one answer per deal.
--
-- NOTHING COUNTS MOVES. "Moved 3 times" is not stored: it is how many earlier
-- days carried that deal without it being ticked off, read back off these same
-- rows. A number nobody writes is a number nobody can massage.
--
-- THE THREE DAYS NEED NO MIGRATION EITHER. daily_plans is already keyed by
-- (officer_id, plan_date) - the screen just reads three dates instead of one.
--
-- RUN ON STAGING FIRST, THEN LIVE, AND BEFORE THE CODE SHIPS.

alter table public.daily_plans
  add column if not exists tracking   jsonb,
  add column if not exists tracked_at timestamptz;

comment on column public.daily_plans.tracking is
  'One word per deal on this day: done, still or notime. Written when a box is ticked and at the 3:30 check-in. See lib/the-credit-day.ts.';
comment on column public.daily_plans.tracked_at is
  'When she closed the day off. NULL means she has not - which is what the band says, and what the 4pm email reports.';

-- THE GRANTS, BECAUSE WE LEARNED THIS THE HARD WAY TONIGHT.
--
-- Row level security decides which rows; a grant decides whether the table can
-- be read at all. The reviews table shipped without them and every screen that
-- touched it came back empty. Harmless to run twice.
grant select, insert, update on public.daily_plans to authenticated;
grant select, insert, update on public.daily_plans to service_role;


-- ---------------------------------------------------------------------------
-- PROVE IT
-- ---------------------------------------------------------------------------

select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'daily_plans'
  and column_name in ('tracking', 'tracked_at')
order by column_name;

select grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'daily_plans'
group by grantee
order by grantee;


-- ---------------------------------------------------------------------------
-- WHO HEARS ABOUT THE DAY
-- ---------------------------------------------------------------------------
--
-- Fabio, 3 Dec: "an email is sent to them and Catherine and Alan if they
-- haven't allocated their day in the morning", and the same two see the 4pm
-- summary.
--
-- A SETTING, NOT TWO NAMES IN A FILE. People change jobs and a name typed into
-- a cron is a name nobody finds when they do. This is a list of user ids, set
-- on the Settings page, and an empty one sends to nobody rather than guessing.

alter table public.settings
  add column if not exists credit_day_watchers uuid[];

comment on column public.settings.credit_day_watchers is
  'Who is copied on the 10:30 "has not set her day" email and the 4pm end-of-day summary. Empty means nobody is copied - the assessor still gets her own. See lib/the-credit-day-emails.ts.';

select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'settings'
  and column_name = 'credit_day_watchers';
