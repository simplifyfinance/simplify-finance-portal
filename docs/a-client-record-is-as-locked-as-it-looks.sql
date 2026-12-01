-- ===========================================================================
-- A CLIENT RECORD IS AS LOCKED AS IT LOOKS
-- ===========================================================================
--
-- 1 Dec 2026. Reported as "sometimes we cannot click the replace button" when
-- marking a deal settled. Katie Amos, who is staff and does not have
-- sees_all_deals, gets:
--
--     [name]'s position was not saved - the database refused the change.
--     Nothing has been recorded.
--
-- IT WAS RECORDED. The message is wrong, and here is why.
--
-- Saving a position does two things: write the client row, then read it back
-- to prove the write landed (see lib/checked-write.ts - row level security
-- refuses by returning zero rows and no error, so "no error" is not the same
-- as "it happened").
--
-- The two halves do not agree about who may do what:
--
--   UPDATE  "Client editing via deals"    a deal links to this client. THAT IS
--                                         ALL. No role test of any kind.
--   SELECT  "Client visibility via deals" a deal links to this client AND you
--                                         are an admin, or see all deals, or
--                                         are the broker on it, or are the
--                                         credit officer on it.
--
-- So Katie writes the row, cannot read it back, and is told it failed. On her
-- own files she IS the credit officer, so it works - which is exactly why it
-- is "sometimes". Ngoc Bui 2026 is the one she got through, and she is the
-- credit officer on it. Every other position ever saved was saved by somebody
-- with sees_all_deals.
--
-- AND THE SECURITY OF IT IS BACKWARDS. Overwriting what a client owns needs no
-- permission at all, while looking at that same client needs four. Anybody
-- signed in who can reach a deal with that client on it can rewrite their
-- record.
--
-- THE FIX: a client may be written by exactly the people who may read them.
-- Updating becomes a subset of reading, so a write that lands can always be
-- read back and the false refusal cannot happen again.
--
-- WHAT WRITES TO AN EXISTING CLIENT ROW, IN THE WHOLE PORTAL. Three buttons,
-- all the same job, all at the end of a deal:
--   1. components/PositionAtSettlement.tsx - the position at settlement
--   2. components/PositionAtSettlement.tsx - address and phone changes picked
--      up during the application
--   3. app/(app)/deals/[id]/CloseDeal.tsx  - the position on a deal that did
--      not proceed
-- Nothing edits a client's name, phone or email directly. The client page only
-- reads. Creating and deleting clients are separate policies, untouched here.
--
-- WHO LOSES SOMETHING: nobody with sees_all_deals, which is all twelve of the
-- settlements team and every admin. Katie keeps her own files and gets an
-- honest refusal on other people's instead of a false one.
--
-- CHECKED ON LIVE BEFORE CHANGING ANYTHING: step 0 returned 0.

-- ---------------------------------------------------------------------------
-- 0. THE ONE THING THAT COULD LOCK SOMEBODY OUT - RUN FIRST, MUST BE 0
-- ---------------------------------------------------------------------------
--
-- Today UPDATE finds a client through the deal's fact_find_data. SELECT finds
-- them through the deal_applicants table. Those are two different lists, and a
-- client on the first but not the second would become unwritable by anybody.

select count(*) as clients_reachable_only_through_fact_find
from clients c
where exists (
        select 1 from deals d
         where (d.fact_find_data -> 'applicants')
               @> jsonb_build_array(jsonb_build_object('clientId', c.id::text)))
  and not exists (select 1 from deals d where d.client_id = c.id)
  and not exists (select 1 from deal_applicants da where da.client_id = c.id);


-- ---------------------------------------------------------------------------
-- 1. WRITING A CLIENT NEEDS WHAT READING ONE NEEDS
-- ---------------------------------------------------------------------------
--
-- Deliberately the same condition as "Client visibility via deals", word for
-- word, in both using and with check. Not similar - the same. A write that
-- lands can then always be read back, which is the whole point.

drop policy if exists "Client editing via deals" on public.clients;

create policy "Client editing via deals" on public.clients
  for update to authenticated
  using (
    (exists (
       select 1 from deals d
        where d.client_id = clients.id
          and (auth_role() = 'admin'
            or auth_sees_all_deals()
            or (auth_role() = 'broker' and lower(d.assigned_broker) = lower(auth_broker_key()))
            or (auth_role() = 'staff'  and d.assigned_credit_officer = auth_credit_officer_id()))))
    or
    (exists (
       select 1 from deal_applicants da
         join deals d on d.id = da.deal_id
        where da.client_id = clients.id
          and (auth_role() = 'admin'
            or auth_sees_all_deals()
            or (auth_role() = 'broker' and lower(d.assigned_broker) = lower(auth_broker_key()))
            or (auth_role() = 'staff'  and d.assigned_credit_officer = auth_credit_officer_id()))))
  )
  with check (
    (exists (
       select 1 from deals d
        where d.client_id = clients.id
          and (auth_role() = 'admin'
            or auth_sees_all_deals()
            or (auth_role() = 'broker' and lower(d.assigned_broker) = lower(auth_broker_key()))
            or (auth_role() = 'staff'  and d.assigned_credit_officer = auth_credit_officer_id()))))
    or
    (exists (
       select 1 from deal_applicants da
         join deals d on d.id = da.deal_id
        where da.client_id = clients.id
          and (auth_role() = 'admin'
            or auth_sees_all_deals()
            or (auth_role() = 'broker' and lower(d.assigned_broker) = lower(auth_broker_key()))
            or (auth_role() = 'staff'  and d.assigned_credit_officer = auth_credit_officer_id()))))
  );


-- ---------------------------------------------------------------------------
-- 2. PROVE IT
-- ---------------------------------------------------------------------------
--
-- Two policies on UPDATE, and the one changed here now carries a role test.
-- The old version had none, so 'auth_role' appearing in it IS the change.

select policyname,
       (qual like '%auth_role%') as checks_who_you_are
from pg_policies
where schemaname = 'public' and tablename = 'clients' and cmd = 'UPDATE'
order by policyname;
