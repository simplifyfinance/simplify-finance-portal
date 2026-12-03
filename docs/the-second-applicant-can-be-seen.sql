-- THE SECOND APPLICANT ON A DEAL CAN BE SEEN. 27 Nov 2026.
--
-- Run on production 27 Nov 2026, and on Sydney staging 3 Dec 2026 - 5 links
-- there against 410 on live. Both databases now carry it and the trigger keeps
-- it current, so the second applicant cannot go invisible again.
--
-- WHAT WAS WRONG. The first person on a deal has a proper link - deals.client_id
-- - so looking them up is instant. The second person had no link at all. They
-- were only named inside fact_find_data, so "which deals is this person on"
-- meant opening every deal and reading through the text: 324 deals x 1,930
-- clients. Measured at 10,385 ms, and 17,873 ms once the role checks were
-- wrapped around it. Everything that shows a client name went with it, which is
-- how a credit officer lost her whole deal list for twenty minutes.
--
-- WHAT THIS DOES. Gives the second applicant the same kind of link the first
-- one has, kept up to date by a trigger. Then the rule is an indexed join.
--
-- MEASURED, AS A REAL ROLE, BEFORE IT WAS APPLIED:
--   as admin  24.6 ms
--   as staff  39.3 ms
--   (the rule it replaced: 14 ms, and it could not see second applicants at all)
--
-- The GIN index is from an earlier attempt that did not work. It is harmless
-- and left in place.

create table if not exists public.deal_applicants (
  deal_id   uuid not null references public.deals(id) on delete cascade,
  client_id uuid not null,
  primary key (deal_id, client_id)
);
create index if not exists deal_applicants_client on public.deal_applicants (client_id);
alter table public.deal_applicants enable row level security;

drop policy if exists "deal applicants are readable" on public.deal_applicants;
create policy "deal applicants are readable" on public.deal_applicants
for select to authenticated using (true);
grant select on public.deal_applicants to authenticated;

-- Backfill. 400 links on 27 Nov 2026.
insert into public.deal_applicants (deal_id, client_id)
select d.id, (a->>'clientId')::uuid
  from public.deals d
  cross join lateral jsonb_array_elements(
       case when jsonb_typeof(d.fact_find_data->'applicants') = 'array'
            then d.fact_find_data->'applicants' else '[]'::jsonb end) a
 where nullif(trim(a->>'clientId'), '') is not null
   and (a->>'clientId') ~ '^[0-9a-fA-F-]{36}$'
on conflict do nothing;

-- Kept current by the fact find itself, so nothing in the portal has to
-- remember to maintain it.
create or replace function public.keep_deal_applicants() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.deal_applicants where deal_id = new.id;
  insert into public.deal_applicants (deal_id, client_id)
  select new.id, (a->>'clientId')::uuid
    from jsonb_array_elements(
         case when jsonb_typeof(new.fact_find_data->'applicants') = 'array'
              then new.fact_find_data->'applicants' else '[]'::jsonb end) a
   where nullif(trim(a->>'clientId'), '') is not null
     and (a->>'clientId') ~ '^[0-9a-fA-F-]{36}$'
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists deal_applicants_follow_the_fact_find on public.deals;
create trigger deal_applicants_follow_the_fact_find
after insert or update of fact_find_data on public.deals
for each row execute function public.keep_deal_applicants();

-- The rule itself. The role tests are UNCHANGED from what they have always
-- been - admin and sees-all see everything, a broker sees their own, a credit
-- officer sees the deals assigned to them. The only thing added is the second
-- half: a client reached through deal_applicants rather than deals.client_id.
begin;

-- IF EXISTS, BECAUSE THIS HAS TO RUN ON A DATABASE THAT NEVER HAD IT.
--
-- 3 Dec 2026. Staging was the only table missing from staging, and running this
-- there failed on this line: a bare drop of a policy that was not there takes
-- the whole transaction with it. Live had the policy, so the day it was written
-- it worked, and the one database it still needed to run on was the one it
-- could not run on.
drop policy if exists "Client visibility via deals" on public.clients;

create policy "Client visibility via deals" on public.clients
for select using (
  exists (
    select 1 from deals d
     where d.client_id = clients.id
       and ( auth_role() = 'admin' or auth_sees_all_deals()
          or (auth_role() = 'broker' and lower(d.assigned_broker) = lower(auth_broker_key()))
          or (auth_role() = 'staff'  and d.assigned_credit_officer = auth_credit_officer_id()) )
  )
  or exists (
    select 1 from public.deal_applicants da
      join public.deals d on d.id = da.deal_id
     where da.client_id = clients.id
       and ( auth_role() = 'admin' or auth_sees_all_deals()
          or (auth_role() = 'broker' and lower(d.assigned_broker) = lower(auth_broker_key()))
          or (auth_role() = 'staff'  and d.assigned_credit_officer = auth_credit_officer_id()) )
  )
);

commit;

-- THE PROOF. Must return 1 and 1. Before this, the second applicant was 0.
-- begin;
-- select set_config('request.jwt.claims',
--        json_build_object('sub', (select id from user_profiles where role='admin' limit 1),
--                          'role','authenticated')::text, true);
-- set local role authenticated;
-- select count(*) from clients where id = '<a deal''s second applicant>';
-- rollback;
