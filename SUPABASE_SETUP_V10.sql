-- ══════════════════════════════════════════════════════════════════════════════
-- SUPABASE SETUP V10 — Order price integrity + Services page persistence
-- Run in Supabase SQL Editor. Safe to re-run — idempotent.
-- ══════════════════════════════════════════════════════════════════════════════

-- ══════════════════════════════════════════════════════════════════════════════
-- PART 1 — Prevent tailors from changing the customer-agreed order price
--
-- WHY: orders_update_v8 (SUPABASE_SETUP_V8.sql) lets a tailor UPDATE any order
-- they own or are claiming, with no column-level restriction. Nothing at the
-- database layer stops `supabase.from('orders').update({ price: 1 }).eq(...)`
-- from the tailor side — the app UI (app/orders/[id]/respond/page.tsx) treats
-- order.price as fixed/read-only, but that's only a client-side convention.
-- Found during 2026-10-17 Tailor Dashboard QA pass, same class of gap as the
-- profiles.role self-escalation bug closed in V6.
--
-- Fix: a trigger that blocks any UPDATE from changing `price` unless the
-- requesting user is the order's customer (auth.uid() = user_id). Tailors and
-- anyone else can update every other order column as before.
-- ══════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.prevent_order_price_tamper()
RETURNS trigger AS $$
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price AND auth.uid() IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Only the customer who placed the order can change its price';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS enforce_order_price_integrity ON public.orders;
CREATE TRIGGER enforce_order_price_integrity
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.prevent_order_price_tamper();

-- ══════════════════════════════════════════════════════════════════════════════
-- PART 2 — Add profiles.service_settings (garment specialties + turnaround time)
--
-- WHY: the tailor app's /services page lets a tailor pick garment specialties
-- (chips like "Kandoora", "Abaya", ...) and a turnaround-time option, but both
-- were pure local component state with no backing column — "Save" never wrote
-- them anywhere, so they silently reset to the hardcoded defaults on every
-- reload. Only the per-service pricing (tailor_services table) actually
-- persisted. Found during 2026-10-17 Tailor Dashboard QA pass. Fixed in
-- app/services/page.tsx to load/save this new column; this migration adds it.
-- ══════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS service_settings jsonb;

NOTIFY pgrst, 'reload schema';

-- ══════════════════════════════════════════════════════════════════════════════
-- DONE. Verify Part 1 with (run as a non-customer tailor session or via the
-- browser console while logged in as a tailor on someone else's/their own order):
--   update orders set price = 1 where id = '<some-order-id>';
-- must raise: "Only the customer who placed the order can change its price"
--
-- Verify Part 2 with:
--   SELECT column_name FROM information_schema.columns
--     WHERE table_name = 'profiles' AND column_name = 'service_settings';
-- ══════════════════════════════════════════════════════════════════════════════
