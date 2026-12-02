-- ===========================================================================
-- OUTSTANDINGS ARE THINGS, NOT A SENTENCE
-- ===========================================================================
--
-- 2 Dec 2026. The Outstandings box on the settlement panel is one line of
-- typed text - "PEXA TOL, pending OFI" - and two things are in it that the
-- portal cannot tell apart. It cannot count them, cannot say which one was
-- cleared or by whom, and clearing one means retyping the line without it.
--
-- Fabio: "the actual outstandings box is a line we type things, can we make
-- that more of a checklist".
--
-- THE TEXT COLUMN IS NOT TOUCHED, AND STAYS CORRECT.
--
-- Four things read deals.outstandings today, including the client settlement
-- email. So the list becomes the truth and the text column is kept as the
-- things still OPEN, rewritten every time the list changes - see summaryText()
-- in lib/outstandings.ts.
--
-- That has a second effect worth having: a cleared item leaves the client
-- email by itself, because the email reads the text and the text is only what
-- is left.
--
-- NOTHING IS MIGRATED IN BULK. A deal with only text reads its items from that
-- text every time it is drawn, and the list is written the first time somebody
-- touches the box. No backfill to get wrong, and no deal looks empty tomorrow.
--
-- RUN ON STAGING FIRST, then live. One column with a default. Nothing existing
-- is changed or dropped.

alter table public.deals
  add column if not exists outstandings_list jsonb;

comment on column public.deals.outstandings_list is
  'What this settlement is waiting on, as items: [{id, what, addedBy, addedAt, doneBy, doneAt}]. The truth. deals.outstandings is kept as the comma-joined list of the ones still open, so every existing reader - the client settlement email, the quick look - carries on unchanged. See lib/outstandings.ts.';


-- ---------------------------------------------------------------------------
-- PROVE IT
-- ---------------------------------------------------------------------------

select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'deals'
  and column_name in ('outstandings', 'outstandings_list')
order by column_name;
