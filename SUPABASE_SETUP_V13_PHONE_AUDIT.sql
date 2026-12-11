-- ============================================================
-- TZ-04 — Phone number audit (profiles.phone not in E.164)
-- ============================================================
-- Read-only by design. Run the SELECT below in the Supabase SQL
-- editor to see which existing profiles.phone values are not in
-- E.164 format (e.g. "+971501234567"). The UPDATE further down is
-- commented out — review its preview output first, and only run it
-- if you're happy with what it would change. Nothing here is
-- executed automatically.

-- 1) List every non-empty phone that is NOT already valid E.164.
--    (E.164: a leading "+", then 7-15 digits total, no spaces/dashes.)
select
  id,
  full_name,
  phone as current_phone,
  created_at
from public.profiles
where phone is not null
  and phone <> ''
  and phone !~ '^\+[1-9]\d{6,14}$'
order by created_at;

-- 2) Preview-only: what a one-off normalization would produce for the
--    common cases (UAE local format, or UAE without the "+"). This
--    does NOT update anything — it's a dry run so you can sanity-check
--    the proposed fix before touching real data.
select
  id,
  full_name,
  phone as current_phone,
  case
    -- "0501234567" / "050 123 4567" / "050-123-4567" -> "+9715xxxxxxxx"
    when regexp_replace(phone, '[\s-]', '', 'g') ~ '^05\d{8}$'
      then '+971' || substring(regexp_replace(phone, '[\s-]', '', 'g') from 2)
    -- "9715xxxxxxxx" (missing leading "+") -> "+9715xxxxxxxx"
    when regexp_replace(phone, '[\s-]', '', 'g') ~ '^9715\d{8}$'
      then '+' || regexp_replace(phone, '[\s-]', '', 'g')
    -- "5xxxxxxxx" (9 digits, no country/trunk prefix at all) -> "+9715xxxxxxxx"
    when regexp_replace(phone, '[\s-]', '', 'g') ~ '^5\d{8}$'
      then '+971' || regexp_replace(phone, '[\s-]', '', 'g')
    else null -- doesn't match a known UAE pattern; needs a manual look
  end as proposed_phone
from public.profiles
where phone is not null
  and phone <> ''
  and phone !~ '^\+[1-9]\d{6,14}$'
order by created_at;

-- 3) Only after reviewing (2) above and confirming every row you care
--    about got a sensible `proposed_phone`, uncomment and run this to
--    apply it. Rows where `proposed_phone` stayed null are left
--    untouched (likely a non-UAE number entered in some other format
--    -- fix those by hand with the right country code).
--
-- update public.profiles p
-- set phone = fixed.proposed_phone
-- from (
--   select
--     id,
--     case
--       when regexp_replace(phone, '[\s-]', '', 'g') ~ '^05\d{8}$'
--         then '+971' || substring(regexp_replace(phone, '[\s-]', '', 'g') from 2)
--       when regexp_replace(phone, '[\s-]', '', 'g') ~ '^9715\d{8}$'
--         then '+' || regexp_replace(phone, '[\s-]', '', 'g')
--       when regexp_replace(phone, '[\s-]', '', 'g') ~ '^5\d{8}$'
--         then '+971' || regexp_replace(phone, '[\s-]', '', 'g')
--       else null
--     end as proposed_phone
--   from public.profiles
--   where phone is not null and phone <> '' and phone !~ '^\+[1-9]\d{6,14}$'
-- ) fixed
-- where p.id = fixed.id
--   and fixed.proposed_phone is not null;
