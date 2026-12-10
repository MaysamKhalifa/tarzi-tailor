-- ══════════════════════════════════════════════════════════════════════════════
-- SUPABASE SETUP V9 — Add profiles.availability_schedule (run in Supabase SQL Editor)
--
-- WHY: The tailor app's /schedule page (working-days + working-hours picker) had
-- a "Save Schedule" button that never wrote to Supabase at all — it only flipped
-- local component state to show a fake "Saved!" confirmation. There was no column
-- to persist a structured {days, startHour, endHour} schedule (the existing
-- `profiles.availability` column is a free-text field filled in during onboarding,
-- a different, unrelated feature). Found during 2026-10-14 tailor-onboarding QA
-- pass. Fixed in app/schedule/page.tsx to load/save this new column; this
-- migration adds the column it needs.
-- ══════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS availability_schedule jsonb;

NOTIFY pgrst, 'reload schema';
