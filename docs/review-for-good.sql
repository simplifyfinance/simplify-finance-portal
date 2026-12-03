-- ===========================================================================
-- REVIEW FOR GOOD
-- ===========================================================================
--
-- 3 Dec 2026. A client is asked how we did. Whatever they say, we donate $25
-- to a children's charity they pick. If they liked us, we then ask them to
-- post it on Google, or on ProductReview if they have no Gmail.
--
-- Fabio, 2 Dec: "the donation happens regardless. I just want them to, if it's
-- a 4 or more, to give us a shout out."
--
-- RUN ON STAGING FIRST, THEN LIVE, AND BEFORE THE CODE SHIPS.
--
-- This morning the Today page went blank for everybody because outstandings_list
-- was added to the column list and never created on live. A select that names a
-- column that is not there does not return a few rows - it returns none, and
-- every number on the screen reads zero. Nothing here touches deals, so that
-- exact failure cannot repeat, but the order still matters: table first, code
-- second.
--
-- ONE ROW PER ASK, NOT PER PERSON.
--
-- Fabio, 3 Dec: "per review so joint application email both applicants the same
-- time". A couple asked at formal and again at settlement is four rows and four
-- lots of $25. repeat_of points back at the earlier row by the same person, so
-- a broker's conversion rate can count that person once while the money counts
-- every ask.
--
-- NOBODY ANONYMOUS CAN WRITE HERE.
--
-- There is no insert policy for anon. The client's page posts to a server route
-- that verifies the signed link first and then writes with the service role, the
-- same shape as /ready. A link that was not signed by us cannot reach this table.

create table if not exists public.reviews (
  id               uuid primary key default gen_random_uuid(),
  deal_id          uuid not null references public.deals(id) on delete cascade,
  client_id        uuid,
  applicant_name   text not null,
  applicant_email  text not null,
  brand            text,
  broker_key       text,
  stage            text not null check (stage in ('formal','settlement')),

  asked_at         timestamptz not null default now(),
  asked_by         uuid,

  reviewed_at      timestamptz,
  stars            int check (stars between 1 and 5),
  words            text,
  charity          text,
  posted_to        text check (posted_to in ('google','productreview')),

  donation_cents   int not null default 2500,
  donated_at       timestamptz,
  donation_ref     text,

  repeat_of        uuid references public.reviews(id)
);

comment on table public.reviews is
  'Review for Good. One row per ask: a person, a deal, a stage. The $25 is owed from the moment the row is reviewed and is cleared in a monthly run - donated_at and donation_ref. See lib/review-for-good.ts.';

create index if not exists reviews_deal     on public.reviews (deal_id);
create index if not exists reviews_broker   on public.reviews (broker_key);
create index if not exists reviews_owed     on public.reviews (reviewed_at) where donated_at is null;
create index if not exists reviews_email    on public.reviews (lower(applicant_email));

alter table public.reviews enable row level security;

-- WHO CAN SEE THEM. Fabio, 3 Dec: "admin settlement staff see all - brokers
-- Justin and Keanen see their only". auth_sees_all_deals() is already the test
-- for "this person sees the whole book", which is exactly the settlements seat.
drop policy if exists "Reviews are read by staff" on public.reviews;
create policy "Reviews are read by staff" on public.reviews
  for select to authenticated
  using (
    auth_role() = 'admin'
    or auth_sees_all_deals()
    or broker_key = auth_broker_key()
  );

-- WHO CAN ASK. Pressing the button writes the row. A broker may ask on their
-- own file; admin and settlements may ask on any.
drop policy if exists "Staff ask for reviews" on public.reviews;
create policy "Staff ask for reviews" on public.reviews
  for insert to authenticated
  with check (
    auth_role() = 'admin'
    or auth_sees_all_deals()
    or broker_key = auth_broker_key()
  );

-- WHO CAN MARK ONE DONATED. Only the people who can see the whole book, because
-- that is who writes the cheque.
drop policy if exists "The donation run is admin work" on public.reviews;
create policy "The donation run is admin work" on public.reviews
  for update to authenticated
  using (auth_role() = 'admin' or auth_sees_all_deals())
  with check (auth_role() = 'admin' or auth_sees_all_deals());

-- NOTHING DELETES A REVIEW. There is no delete policy on purpose. What a client
-- said is the record, and the donation against it is money that was promised.


-- ---------------------------------------------------------------------------
-- WHAT THE SETTINGS ROW HOLDS
-- ---------------------------------------------------------------------------
--
-- review_counter_public - Fabio, 3 Dec: the running total stays off the client
-- page until the number is worth showing. Off by default; the tally runs from
-- day one either way, so turning it on later costs nothing.
--
-- review_charities - the two causes, as data, so swapping one is a settings
-- change and not a ship.
--
-- review_links - per brand, because Navigate has its own Google listing and its
-- own ProductReview page. { simplify: { google: '...', productreview: '...' } }

alter table public.settings
  add column if not exists review_counter_public boolean not null default false,
  add column if not exists review_charities      jsonb,
  add column if not exists review_links          jsonb;


-- ---------------------------------------------------------------------------
-- PROVE IT
-- ---------------------------------------------------------------------------

select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'reviews'
order by ordinal_position;

select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'settings'
  and column_name like 'review%'
order by column_name;

select polname from pg_policy
where polrelid = 'public.reviews'::regclass order by polname;


-- ---------------------------------------------------------------------------
-- THE GRANTS. 3 Dec 2026, AND THE REASON THIS IS HERE AT ALL
-- ---------------------------------------------------------------------------
--
-- The Reviews tab came back empty on the first load after the ship. Row level
-- security decides WHICH ROWS a person sees; it does not decide whether the
-- table may be read at all. That is a table grant, and PostgREST returns
-- "permission denied for table reviews" without one.
--
-- Supabase usually hands these out by default privilege to anything created in
-- public. Usually is not a word this portal should rely on, so they are written
-- down. Harmless to run twice.
--
-- NOT A WAY ROUND THE POLICIES. A grant says the door exists; the policies
-- still decide who gets through it, and there is still no policy for anon and
-- no delete policy for anybody.

grant select, insert, update on public.reviews to authenticated;

-- AND THE SERVICE ROLE, which is the half that was actually missing.
--
-- Checked on live: the default privileges had handed authenticated and
-- service_role only REFERENCES, TRIGGER and TRUNCATE - not one of the three
-- that matter. The Reviews tab was the visible failure; the invisible ones were
-- worse, because the client's own review page reads and writes with this key.
-- A client would have opened their link to a page that does not exist, and
-- nothing anywhere would have said so.
--
-- anon gets nothing, deliberately. The client's page reaches this table through
-- a route that checks the signed link first, never directly.
grant select, insert, update on public.reviews to service_role;

select grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'reviews'
group by grantee
order by grantee;
