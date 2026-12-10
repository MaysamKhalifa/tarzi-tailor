-- ══════════════════════════════════════════════════════════════════════════════
-- SUPABASE SETUP V13 — Fix: admin approval never actually persists (run in SQL Editor)
--
-- BUG FOUND DURING FINAL E2E TEST:
-- The admin dashboard (/admin) lets an admin click "Approve" on a tailor, shows
-- a "✅ Tailor approved" success toast, and updates the local UI counts — but
-- the database was NEVER actually updated. Verified directly: after approving
-- a tailor via the UI, querying public.profiles for that tailor still showed
-- approval_status='pending', is_approved=false.
--
-- ROOT CAUSE: the only RLS policy on public.profiles for UPDATE is
-- "profiles_own" (FOR ALL USING (auth.uid() = id)) — i.e. a user may only
-- modify their OWN row. SUPABASE_SETUP_V5.sql added a trigger
-- (enforce_admin_only_approval) that checks the CALLER is an admin before
-- allowing approval_status/is_approved/approval_notes to change, but that
-- trigger only restricts WHO is allowed to make the change IF the row is
-- reached — it does not grant admins permission to reach another user's row
-- in the first place. RLS silently filters the UPDATE to 0 matching rows
-- and Supabase's client returns no error for a 0-row update, so the admin
-- page's `if (error) ... else { showToast(success) }` logic always took the
-- success path even though nothing was written.
--
-- This has silently broken approval for every tailor ever "approved" through
-- the admin dashboard — none of them were actually marked is_approved=true
-- in the database unless fixed some other way (e.g. direct SQL).
--
-- FIX: add an RLS policy allowing users with role='admin' to UPDATE any
-- profiles row. The existing V5 trigger still restricts this to only the
-- approval-related columns changing without being an admin, so this is safe
-- in combination with it (defense in depth: RLS grants admins row access,
-- the trigger still blocks non-admins from touching approval columns even
-- on their own row).
-- ══════════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "profiles_admin_update" ON public.profiles;
CREATE POLICY "profiles_admin_update" ON public.profiles
  FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

NOTIFY pgrst, 'reload schema';
