-- ══════════════════════════════════════════════════════════════════════════════
-- SUPABASE SETUP V8 — Fix orders RLS policy drift (run in Supabase SQL Editor)
--
-- WHY: SUPABASE_SETUP.sql (V1) originally created orders policies named
-- "orders_customer_own" / "orders_tailor_see_pending_and_own" / "orders_tailor_update",
-- which correctly let ANY tailor see+claim an unclaimed pending order
-- (tailor_id IS NULL AND status = 'pending'). SUPABASE_SETUP_V4.sql later created
-- a SECOND, differently-named set ("Order participants can view" / "Order
-- participants can update") that only covers auth.uid() = user_id OR tailor_id —
-- it does NOT cover the unclaimed-pending case, and V4 never dropped V1's policies
-- (different names, so `DROP POLICY IF EXISTS` on V4's names was a no-op against V1's).
--
-- Postgres OR's multiple permissive policies together, so if V1's policies are
-- still live, there's no bug — just duplicate/confusing policies. But if V1 was
-- ever skipped or its policies were dropped/renamed on this project, tailors can
-- never see or claim "Any Available Tailor" orders (tailor_id IS NULL), which
-- would silently break the unclaimed-order pool that app/orders/page.tsx's
-- `.or('tailor_id.eq...,and(tailor_id.is.null,status.eq.pending)')` query and the
-- QuickAcceptForm/respond-page claim flow both assume works.
--
-- This migration is idempotent and safe to run regardless of current state: it
-- drops every known name variant and recreates ONE unambiguous, correct set.
-- ══════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Drop all known prior policy names (V1 and V4 generations) on orders
DROP POLICY IF EXISTS "orders_customer_own"                  ON public.orders;
DROP POLICY IF EXISTS "orders_tailor_see_pending_and_own"     ON public.orders;
DROP POLICY IF EXISTS "orders_tailor_update"                  ON public.orders;
DROP POLICY IF EXISTS "Order participants can view"           ON public.orders;
DROP POLICY IF EXISTS "Customers insert orders"                ON public.orders;
DROP POLICY IF EXISTS "Order participants can update"          ON public.orders;

-- SELECT: customer sees own orders, tailor sees own + any unclaimed pending order
CREATE POLICY "orders_select_v8"
  ON public.orders FOR SELECT
  USING (
    auth.uid() = user_id
    OR auth.uid() = tailor_id
    OR (tailor_id IS NULL AND status = 'pending')
  );

-- INSERT: only the customer placing the order can insert it
CREATE POLICY "orders_insert_v8"
  ON public.orders FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- UPDATE: customer can update own order, tailor can update own order or claim
-- an unclaimed pending order (accept/decline/quick-accept flows rely on this)
CREATE POLICY "orders_update_v8"
  ON public.orders FOR UPDATE
  USING (
    auth.uid() = user_id
    OR auth.uid() = tailor_id
    OR (tailor_id IS NULL AND status = 'pending')
  );

-- ══════════════════════════════════════════════════════════════════════════════
-- PART 2 — Fix chat_messages.sender_type check constraint drift
--
-- WHY: tarzi-app's original supabase/schema.sql created chat_messages with
-- `sender_type text NOT NULL CHECK (sender_type IN ('user', 'tailor'))`. Both
-- SUPABASE_SETUP.sql (V1) and SUPABASE_SETUP_V4.sql later tried to (re)create this
-- table with `CREATE TABLE IF NOT EXISTS` using the CORRECT values ('customer',
-- 'tailor') — but since the table already existed from schema.sql, those
-- statements were silent no-ops (same class of bug as the saved_tailors FK drift
-- fixed in V7). The live constraint still only allows 'user'/'tailor'.
--
-- CONFIRMED LIVE BUG (2026-10-12, QA session): every customer chat_messages
-- insert uses sender_type: 'customer' (see src/app/chat/[orderId]/page.tsx) and
-- fails with Postgres error 23514 "violates check constraint
-- chat_messages_sender_type_check" — customers can never send a single chat
-- message to their tailor. Confirmed via live insert attempt returning 400.
-- ══════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.chat_messages
  DROP CONSTRAINT IF EXISTS chat_messages_sender_type_check;

ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_sender_type_check
  CHECK (sender_type IN ('customer', 'tailor'));

-- ══════════════════════════════════════════════════════════════════════════════
-- DONE. After running, verify with:
--   SELECT policyname, cmd FROM pg_policies WHERE tablename = 'orders';
-- Expect exactly 3 rows: orders_select_v8, orders_insert_v8, orders_update_v8.
--   SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
--     WHERE conrelid = 'public.chat_messages'::regclass AND contype = 'c';
-- Expect chat_messages_sender_type_check to show CHECK (sender_type = ANY
-- (ARRAY['customer'::text, 'tailor'::text])).
-- ══════════════════════════════════════════════════════════════════════════════
