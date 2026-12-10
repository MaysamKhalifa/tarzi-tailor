-- ══════════════════════════════════════════════════════════════════════════════
-- SUPABASE SETUP V7 — Fix saved_tailors foreign key pointing at deprecated table
-- Run this in the Supabase SQL Editor. Safe to re-run — idempotent.
--
-- Bug found during customer-app Tailors/Services QA (2026-10-12):
--   public.saved_tailors.tailor_id still has a foreign key constraint
--   referencing the OLD public.tailors table (from the original schema.sql /
--   seed data), not public.profiles — where real tailors have lived since the
--   profiles.role='tailor' + is_approved architecture was introduced.
--
--   SUPABASE_SETUP_V4.sql already defines saved_tailors correctly with
--   `tailor_id uuid REFERENCES public.profiles(id)`, but it uses
--   `CREATE TABLE IF NOT EXISTS`, which is a no-op on any environment where
--   saved_tailors already existed from the original schema.sql (which
--   referenced public.tailors). So the live table's FK was never migrated.
--
--   Effect: every attempt to save/favorite a real tailor (heart button on
--   /tailors and /tailors/[id] in the customer app) fails with a Postgres
--   foreign key violation (23503), silently swallowed by the app's try/catch.
--   This breaks the "Saved Tailors" feature entirely for all real tailors.
-- ══════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.saved_tailors
  DROP CONSTRAINT IF EXISTS saved_tailors_tailor_id_fkey;

ALTER TABLE public.saved_tailors
  ADD CONSTRAINT saved_tailors_tailor_id_fkey
  FOREIGN KEY (tailor_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- ══════════════════════════════════════════════════════════════════════════════
-- DONE. Verify: as a logged-in customer, tap the heart button on a real
-- tailor's profile (/tailors/[id]) or in the /tailors list — it should now
-- persist (stays filled after reload, appears on /saved-tailors) instead of
-- silently failing.
--
-- You can also verify directly in the SQL editor:
--   select conname, confrelid::regclass
--   from pg_constraint
--   where conname = 'saved_tailors_tailor_id_fkey';
-- → confrelid should show "profiles", not "tailors".
-- ══════════════════════════════════════════════════════════════════════════════
