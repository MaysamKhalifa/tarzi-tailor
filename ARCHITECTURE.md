# Tarzi — Architecture

*As of 2026-11-24. This document describes the system as it actually is — including drift, uncommitted work, and known gaps — not an idealized target.*

## 1. Big picture

Tarzi is a tailoring marketplace made of **two separate Next.js repos**, not a monorepo, sharing one Supabase backend:

- **`tarzi-app`** (GitHub: `MaysamKhalifa/Tarzi`) — the customer-facing app. Browse tailors, place orders, chat, track delivery. Domain: `tarzi.ae`.
- **`tarzi-tailor`** (GitHub: `MaysamKhalifa/tarzi-tailor`) — the tailor-facing portal (and admin dashboard). Accept/manage orders, chat with customers, manage profile/services/schedule, approve tailors (admin). Domain: `tailors.tarzi.ae`.

Both are independently built and deployed, but point at the **same Supabase project** (one Postgres database, one Auth instance, one Storage account). There is no backend server of their own — all data access is direct from the browser via the Supabase JS client, gated by Postgres Row-Level Security (RLS), with a handful of `SECURITY DEFINER` functions for the few cases RLS alone can't express safely.

**Stack (both apps):** Next.js 16 (App Router, Turbopack), React 19, TypeScript, `@supabase/supabase-js` + `@supabase/ssr`, Tailwind-free inline-style components, Vercel hosting. `tarzi-app` additionally uses Leaflet/`react-leaflet` for pickup-address map picking.

```mermaid
flowchart TB
    subgraph Customer["tarzi.ae — tarzi-app (Vercel)"]
        A[Next.js 16 / React 19]
    end
    subgraph Tailor["tailors.tarzi.ae — tarzi-tailor (Vercel)"]
        T[Next.js 16 / React 19]
    end
    subgraph Supabase["One shared Supabase project"]
        Auth[(Supabase Auth<br/>auth.users)]
        DB[(Postgres<br/>profiles · orders · reviews · ...)]
        Storage[(Storage<br/>garment-images · tailor-portfolio · tailor-permits)]
        RLS{{RLS policies +<br/>SECURITY DEFINER functions}}
    end

    A -->|anon/authenticated key<br/>direct REST + RPC| Auth
    A --> DB
    A --> Storage
    T -->|anon/authenticated key<br/>direct REST + RPC| Auth
    T --> DB
    T --> Storage
    DB -.enforced by.- RLS
    Storage -.enforced by.- RLS
```

## 2. Hosting & deployment

| | tarzi-app | tarzi-tailor |
|---|---|---|
| Vercel project deploys from | **`main`** branch of `MaysamKhalifa/Tarzi` | `main` branch of `MaysamKhalifa/tarzi-tailor` |
| Production domain | `tarzi.ae` | `tailors.tarzi.ae` |
| Other branches | `fix/password-policy-mismatch` exists on GitHub but is **not** deployed by Vercel (confirmed) | none — single branch |

**Environment variables** (names only — both apps need exactly these two, no server-side/service-role key is used anywhere):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

No `vercel.json` in either repo — deployment config is whatever Vercel's dashboard import defaults produce (not independently verified against the dashboard itself).

## 3. Branches & uncommitted work

**tarzi-tailor:** single branch, `main`. Working tree currently has uncommitted changes in:
- `app/schedule/page.tsx`, `app/services/page.tsx` — tailor availability-schedule and service-settings persistence (matching the pending `SUPABASE_SETUP_V9.sql`/`V10.sql` migration files sitting untracked at repo root — **these migrations have not been run**, so this code's DB writes will currently fail against the live schema).
- `app/completed/page.tsx`, `app/orders/page.tsx` — commission breakdown UI (gross/commission/net) added when the `commission_rate` column and trigger were built this session.
- `app/profile/page.tsx`, `app/reset-password/page.tsx` — minor i18n key usage.
- `lib/i18n/{ar,en,ur}.ts`, `types/database.ts` — matching translations/types for the above.
- Untracked: `.claude/`, and five `SUPABASE_SETUP_V*.sql` files (V7, V8, V9, V10, V13) that document migrations — **V7, V8, V13 have been run against the live DB (verified); V9 and V10 have not.**

**tarzi-app:** two branches.
- `main` — production. Has the security-hardening fix (`public_tailor_directory`/`get_order_contact` routing) cherry-picked onto it as of this session, but **not** the reviews feature, the real-notifications home-page work, or the OTP/password-policy/landing-page commits below.
- `fix/password-policy-mismatch` — ahead of `main` by 6 commits: OTP email verification, password-policy alignment, the marketing landing page, the security fix (original, less-clean version), and three follow-up i18n/missing-file fixes needed only because that branch's working tree already contained the reviews feature when those commits were made. **This branch is not deployed anywhere.**
- Uncommitted working-tree changes (present on the branch, not on `main`): the **reviews/ratings feature** (`StarRating` component, `tailor_reviews` read/write, `orders/page.tsx` leave-a-review modal, `tailors/[id]` reviews tab) — pending a schema migration that adds `tailor_reviews.order_id` and fixes its `tailor_id` FK (already reflected in the uncommitted `supabase/schema.sql`, not yet run against live and not yet committed); a **real unread-notifications indicator + `/notifications` page** (replacing a hardcoded badge) and **home-page nearby-tailors** (replacing hardcoded sample data); an `AppContext`/`LanguageContext` language-sync fix; a Leaflet map fade-animation fix.

**Net effect:** `main` on both repos is the only thing actually live. A meaningful amount of built, working feature code exists only in uncommitted working trees or an undeployed branch.

## 4. Database — live state (after Part 1a, Part 2, the commission script, and Part 1b)

### Tables

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | `id` (PK, → `auth.users`), `role` ('customer'\|'tailor'\|'admin'), `full_name`, `phone`, `city`, `area`, `avatar_url`, `shop_name`, `shop_address`, `permit_url`, `languages[]`, `availability`, `availability_schedule` jsonb, `bio`, `specialty`, `specialties[]`, `years_exp`, `preferred_language`, `onboarding_complete`, `is_approved`, `approval_status`, `approval_notes`, `notification_preferences` jsonb, `service_settings` jsonb | One row per auth user, all roles |
| `orders` | `id`, `user_id`→profiles, `tailor_id`→profiles (nullable = unclaimed pool), `tailor_name`, `service_type`, `garment_type`, `status`, `gender`, `price`, `tailor_price`, **`commission_rate`** (numeric, default **0.15**), `pickup_date/time/address`, `expected_delivery`, `order_number`, `tailor_note`, `decline_reason`, `image_urls[]`, `measurement_id`→measurements | Core transactional table |
| `measurements` | per-user saved measurement profiles | |
| `tailor_services` | `tailor_id`, `service_type`, `price_from` | per-tailor pricing |
| `tailor_portfolio` | `tailor_id`, image/work samples | |
| `tailor_reviews` | `id`, `tailor_id`→**profiles** (fixed from legacy `tailors` FK), `user_id`→profiles, `user_name`, `rating`, `comment`, `created_at` | Public read, insert-only (no update/delete policy — immutable by design) |
| `chat_messages` | `order_id`, `sender_id`, `sender_type` ('customer'\|'tailor'), `message` | |
| `notifications` | `user_id`, `order_id`, `type`, `title`, `message`, `is_read` | In Realtime publication |
| `saved_tailors` | `user_id`, `tailor_id`→profiles | customer favorites |
| `user_addresses` | saved pickup addresses | |
| `tailors` | legacy seed table | **unused** by any real app logic; vestigial from pre-profiles-based-tailor design |

### RLS policies (final, post–Part 1b)

- **`profiles`**: `SELECT` → `auth.uid() = id OR is_admin()`. `INSERT` → self, with a trigger restricting `role` to `'customer'`/`'tailor'` only. `UPDATE` → self or admin, with triggers blocking self-service changes to `role` (post-creation) and to `is_approved`/`approval_status`/`approval_notes` (always, unless admin/`service_role`/`postgres`).
- **`orders`**: `INSERT` → `auth.uid() = user_id`. `SELECT`/`UPDATE` → `auth.uid() = tailor_id` OR (`tailor_id IS NULL AND status = 'pending' AND` caller `is_approved_tailor()`) OR `auth.uid() = user_id` (select only — the old blanket customer `ALL` policy was removed since the customer app never updates orders). Both restricted `TO authenticated` (closes an anon-read/claim hole on the unclaimed pool). `UPDATE` additionally has a `WITH CHECK` limiting a claiming tailor to setting `tailor_id` to themselves only.
- **`tailor_services`**, **`tailor_portfolio`**, **`tailor_reviews`**: public `SELECT`; writes scoped to the owning tailor (or, for reviews, the reviewing user on insert only).
- **Storage**: `garment-images` (public bucket — order/garment photos, avatars); `tailor-portfolio` (public read, tailor-owned writes); **`tailor-permits`** (private — owner-or-admin read via signed URL only, replacing the old public-bucket exposure of trade-license documents).

### Functions / triggers

| Name | Kind | Purpose |
|---|---|---|
| `is_admin()` | `SECURITY DEFINER` fn | Avoids RLS self-recursion for admin checks |
| `is_approved_tailor()` | `SECURITY DEFINER` fn | Gates the unclaimed-order pool to real approved tailors |
| `get_order_contact(order_id)` | `SECURITY DEFINER` RPC | Returns `{id, full_name, phone}` for the *other* party on a shared order — the column-scoped replacement for reading `profiles` directly across users |
| `handle_new_user()` | `SECURITY DEFINER`, `auth.users AFTER INSERT` trigger | Creates the `profiles` row at signup from `raw_user_meta_data` |
| `prevent_role_self_escalation()` | trigger fn on `profiles` | role: only customer/tailor on insert; no post-creation change without admin |
| `prevent_non_admin_approval_change()` | trigger fn on `profiles` | locks `is_approved`/`approval_status`/`approval_notes` |
| `enforce_valid_order_tailor()` | trigger fn on `orders` | `tailor_id` must be NULL or an approved tailor |
| `prevent_order_price_tamper()` | trigger fn on `orders` | only the customer who placed the order can change `price` |
| `prevent_order_commission_tamper()` | trigger fn on `orders` | `commission_rate`/`order_number`/`user_id` admin-only, both insert and update |
| `generate_order_number()` | trigger fn on `orders` | auto-generates `order_number`, overriding any client value |

### Views

- **`public_tailor_directory`** — `SELECT id, full_name, shop_name, shop_address, avatar_url, city, area, specialties, languages, availability, bio, years_exp, specialty, preferred_language FROM profiles WHERE role='tailor' AND is_approved=true`, granted to `anon, authenticated`. This is how both apps' public tailor-browsing pages read tailor info without touching the now-locked-down `profiles` table directly — deliberately excludes `phone`, `permit_url`, `approval_notes`.

## 5. Auth & roles

- **Signup**: `supabase.auth.signUp()` with `full_name`/`phone`/`role` in metadata (tarzi-tailor always passes `role: 'tailor'`; tarzi-app omits it, defaulting to `'customer'`). Supabase's "Confirm email" is **enabled**; the `handle_new_user()` trigger creates the `profiles` row immediately (before confirmation), so the profile exists from the moment of signup regardless of when/whether the email is confirmed.
- **Email confirmation**: custom SMTP via Resend (`no-reply@tarzi.ae`, domain verified), after an earlier incident where it was silently failing. 6-digit OTP + email-link callback both supported (`/verify-email`, `/auth/callback`).
- **Login**: standard email/password; `email_not_confirmed` errors route to a dedicated resend/OTP screen.
- **Roles**: `customer`, `tailor`, `admin` on `profiles.role`. Only an existing admin (or the SQL editor/service key, for bootstrapping) can grant a role other than the signup-time customer/tailor default.
- **Tailor approval**: new tailors land with `is_approved=false`, `approval_status='pending'`. An admin reviews via `tailors.tailor` → `/admin` in tarzi-tailor (phone, permit document via signed URL, portfolio, pricing) and sets `approval_status` to `approved`/`rejected`/`needs_info` with optional notes — the tailor sees those notes on their own home screen. Only `is_approved=true` tailors appear in `public_tailor_directory` or can claim unclaimed orders.
- **Admin capabilities**: approve/reject tailors; implicitly, via `is_admin()`, bypass the owner-only restriction on `profiles` read/update and on the commission/order-number/role/approval locks. No separate admin UI beyond the tailor-approval dashboard exists today.

## 6. Main user flow: placing and fulfilling an order

1. **Customer browses tailors** (`tarzi-app` `/tailors`, `/tailors/[id]`) → reads `public_tailor_directory` (+ `tailor_portfolio`, `tailor_reviews`).
2. **Customer adds to bag & checks out** (`/bag`) → optionally pre-selects a specific tailor (validated against `public_tailor_directory`) → `INSERT` into `orders` (`tailor_id` nullable if "any available tailor"; `commission_rate`/`order_number` are server-assigned regardless of client input).
3. **Tailor sees it** (`tarzi-tailor` `/orders` or `/home`) → either a specific claim (`tailor_id` already set) or the shared unclaimed pool (visible only to approved tailors, per `orders_select_v9`).
4. **Accept/decline** (`/orders/[id]/respond`) → accept sets `tailor_id = self`, `status='confirmed'`, notifies the customer; decline sets `status='cancelled'` with a `decline_reason` (does **not** currently return the order to the pool for other tailors — it's cancelled outright, a product-behavior question worth revisiting).
5. **Chat** (`chat_messages`, both apps' `/chat/[orderId]`) — Realtime subscription; contact info (name/phone) between customer and tailor now goes through `get_order_contact`, not a direct cross-user profile read.
6. **Status updates** (`/active`, `/orders/[id]` in tarzi-tailor) → tailor advances `status` through `confirmed → in_progress → ready → delivered`; each transition fires a `notifications` insert, delivered to the customer in real time via the `supabase_realtime` publication (which `orders` and `notifications` were explicitly added to after an earlier incident where they were missing).
7. **Delivery tracking** (`tarzi-app` `/delivery`) — reads the same `orders.status` progression for a simple step UI; no separate logistics/courier system exists.
8. **(Uncommitted) Review** — once delivered, the customer can rate 1–5 stars + comment (`tailor_reviews`), surfaced on the tailor's public profile. Not live on `main` yet.

## 7. i18n

Three languages — English, Arabic, Urdu (`ar`/`ur` are RTL) — implemented identically in both repos: `lib/i18n/{en,ar,ur}.ts` export plain nested objects (`{ namespace: { key: string } }`); `lib/context/LanguageContext.tsx` provides a `t(section, key)` function typed against `en`'s shape only (`ar`/`ur` are runtime objects, not type-checked against each other) with a **graceful English fallback** if a key is missing from the active locale at runtime. Language preference is stored both in `localStorage` and `profiles.preferred_language`, applied via `document.documentElement`'s `lang`/`dir` attributes.

**Known fragility** (directly responsible for several build failures resolved this session): because `t()`'s type is derived solely from `en.ts`, and `ar.ts`/`ur.ts` are separate files edited in parallel, it's possible for code referencing a key to be committed while the key itself — defined across all three files in one edit — is not, with no build-time signal until a clean build of exactly the committed tree is attempted. This happened three separate times on the `fix/password-policy-mismatch` branch alone.

## 8. Drift between the repos' SQL files and the live database

The repos' own SQL files are **not** a reliable source of truth for current DB state. Known divergences, captured during this session's work:

- `tarzi-app/supabase/schema.sql`'s `commission_rate` column default is `0.10` (and isn't yet committed); the live column default is **`0.15`** (added directly via the SQL editor, never reflected in any committed schema file).
- Two `profiles` policies (`profiles_own`, `profiles_read_others`) were discovered live during Part 1b's prep with **no corresponding file anywhere in either repo** — they were added directly via the Supabase dashboard/Table Editor at some undocumented point, and only found because `pg_policies` was queried directly.
- `tarzi-tailor`'s `SUPABASE_SETUP_V9.sql`/`V10.sql` are sitting untracked in the repo, and the code that depends on them (`schedule`/`services` persistence) is itself uncommitted — so neither the migration nor the code it serves is live or in git history yet, even though both exist on disk.
- The commission-protection trigger, `is_admin()`/`is_approved_tailor()` helpers, `get_order_contact()`, the tightened `orders`/`profiles` policies, and the `tailor-permits` bucket all exist live but have no corresponding versioned migration file in either repo at all — they were authored and applied directly through this session's conversation with the Supabase SQL editor.

**Recommendation:** adopt the **Supabase CLI's migration workflow** (`supabase migration new <name>`, `supabase db diff`, `supabase db push`/`supabase migration up`) as the single source of truth going forward, with `supabase db diff --linked` run periodically against the live project to catch exactly this kind of dashboard-made, unversioned drift before it compounds further. The current pattern — hand-numbered `SUPABASE_SETUP_VN.sql` files, run manually and inconsistently committed — has already caused at least four distinct live incidents this session (the `tailor_reviews`/`saved_tailors` FK-pointed-at-the-wrong-table bugs, the orders-RLS-policy-name drift V8 had to reconcile, and the two undocumented dashboard-added `profiles` policies).

## 9. Top risks and tech debt (ranked)

1. **Two live, divergent sources of truth for "what's deployed."** `tarzi-app`'s `main` lacks reviews, real notifications, and the OTP/password-policy work that exists only on an undeployed branch; `tarzi-tailor` has code depending on unrun migrations sitting uncommitted. Until these converge, every future change risks being made against the wrong baseline.
2. **No migration tooling** — see Section 8. This is the root cause of nearly every "silent production bug" found this session.
3. **Tailor decline behavior**: declining an order cancels it outright rather than returning it to the unclaimed pool for other tailors to see — likely not the intended product behavior, worth a decision.
4. **No real payment or delivery/logistics system.** `commission_rate` exists purely as a bookkeeping figure the tailor sees; no money actually moves through the app, and "delivery" is just a status-progression UI with no courier integration. Both were raised earlier and explicitly deferred.
5. **`i18n`'s type-checking-only-against-`en.ts` design** (Section 7) will keep causing this exact class of silent build failure until either a shared-shape type is enforced across all three locale files or a lint rule/CI step diffs their key sets.
6. **The legacy `tailors` table** still exists, unused, alongside the real `profiles`-based tailor model — a continuing source of "which table is this FK actually supposed to point to" bugs (already the root cause of two separate incidents this session).
7. **Hardcoded placeholder phone number** in `tarzi-app` `main`'s chat call button (tracked in project memory as a QA item, not yet fixed).
8. **A GitHub PAT is embedded in plaintext in `tarzi-tailor`'s git remote URL** (visible via `git remote -v`) — a live, local credential-exposure risk independent of anything server-side.
