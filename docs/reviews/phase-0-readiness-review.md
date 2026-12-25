# ORBIT — Phase 0 Technical & Product Readiness Review

| Field | Value |
|---|---|
| Review date | 2026-12-26 (Updated post-ADR approval) |
| Scope | All 14 Phase 0 planning documents (`01-prd.md` through `14-risk-register.md`) + 4 new companion docs + setup guide + live development environment diagnostics |
| Reviewers | Principal Software Architect · Senior Product Manager · Security Engineer · PostgreSQL Engineer · Technical Reviewer |
| Documentation Status | **PASS — All Critical & Phase-1 Documentation/Schema/RLS/Migration Defects Resolved (0 broken links)** |
| Overall Phase 0 Gate | **CONDITIONAL HOLD — PENDING HOST ENVIRONMENT EXECUTION (`BLK-01`, `BLK-02`, ADR-09 live check) & OWNER CONFIRMATION** |

> **Baseline reality check:** Zero application code, zero SQL migrations, zero tests, zero CI workflows, and zero Git commits exist today. Every architectural safeguard documented in `docs/` is **unimplemented design intent** until proven by code and automated tests.

---

## 1. Executive Summary

The 14 Phase 0 documents establish a strong, cohesive foundation for a modular monolith on Next.js App Router + Supabase PostgreSQL + Tailwind/shadcn + Vercel AI SDK + Razorpay. The financial precision rules (`NUMERIC(19,4)`, decimal-string transport, `decimal.js`), composite foreign-key isolation strategy (`(parent_id, user_id)`), non-punitive habit semantics, and human-in-the-loop AI proposal workflow show mature engineering discipline.

However, a deep technical, security, database, product, and environment audit surfaced **55 concrete findings** across all 14 review domains, the risk register, and the development workstation:

| Severity | Count | Summary |
|---|---:|---|
| **Critical** | **12** | Broken migration dependency order (`F-23`), direct PostgREST RLS/quota/DoS holes (`F-29`, `F-30`, `F-31`), `@supabase/ssr` `httpOnly` contradiction (`F-17`), `payments` cascade violating 8-year Indian tax retention (`F-24`), `handle_new_user()` breaking OAuth (`F-25`), `supabase-js` non-atomic AI confirm race (`F-41`), 4 missing companion docs (`F-01`), premature "Mitigated" risk statuses (`F-53`), and severe workstation blockers (`F-54` Docker/Supabase/RAM/disk, `F-55` `ntfs3` `windows_names` + astral-plane Unicode path). |
| **High** | **23** | R1 vs Phase 6/7 roadmap conflict (`F-06`), onboarding Phase 1/3 mismatch (`F-07`), missing AI category suggestions / Resume / `/analytics` / product analytics specs (`F-02`, `F-03`, `F-04`), missing Razorpay KYC pages (`F-12`), Server Action 1 MB upload cap & serverless ZIP/preview limits (`F-18`, `F-19`), double `getUser()` & `revalidateTag` (`F-20`), CSP nonce vs SW (`F-21`), non-FK cross-user refs & missing tables (`F-26`, `F-27`), `avatars`/account-limit bypasses (`F-32`), financial integrity triggers (`F-33`, `F-34`, `F-35`), missing Journal export (`F-39`), AI history spoofing & weekly cron/metering gaps (`F-42`, `F-43`), subscription upgrade/downgrade/overlap gaps (`F-45`), E2E phase paradox (`F-49`), Vercel `iad1`/Hobby cron/env gaps (`F-50`), and DPDP Act 2023 compliance gaps (`F-51`). |
| **Medium** | **15** | HEIC preview incompatibility (`F-05`), CSV quota/preview conflict (`F-08`), note-version gate & 1 s autosave history wipe (`F-09`, `F-28`), Step 2 prototype placement (`F-10`), Notification Center & Finance sub-nav gaps (`F-13`, `F-14`), architecture doc drift (`F-22`), missing DB indexes (`F-28`), missing `skipDueOccurrence` (`F-36`), unified ledger cursor (`F-37`), credit-card sign & negative savings floor (`F-38`), `clientId` scope (`F-40`), Razorpay `authenticated` & tz quota gaming (`F-46`), OKLCH `--text-tertiary` contrast edge (`F-47`), Indian FY & dual debit/credit CSV columns (`F-52`). |
| **Low** | **5** | Master Spec §15 doc deliverables (`F-11`), undocumented `density` setting (`F-15`, fixed), tablet 768–1023 px nav (`F-16`), AI tool naming & SDK version phrasing (`F-44`, fixed), `MoneyText` non-INR locale grouping (`F-48`). |

Several clear, non-controversial documentation inconsistencies were fixed directly (listed in §16). All product, security, schema, and infrastructure decisions requiring owner approval are isolated in [architecture-decisions.md](./architecture-decisions.md).

---

## 2. Detailed Review Across All 14 Areas

### Area 1 — Product Requirements & Feature Completeness

**Docs reviewed:** [01-prd.md](../product/01-prd.md), [02-feature-breakdown-and-user-stories.md](../product/02-feature-breakdown-and-user-stories.md), [03-user-journeys.md](../product/03-user-journeys.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-01 | **Critical** | **Four referenced companion Phase 0 documents do not exist**, leaving broken links and 16 dangling `D-*` / `OQ-*` identifiers (`D-001, D-002, D-003, D-007, D-012, D-013, D-014, D-029, D-030, D-031`; `OQ-03, OQ-04, OQ-05, OQ-06, OQ-07, OQ-09`) plus unrecorded gaps (`D-004..006`, `OQ-01..02`, `OQ-08`). | Missing: `docs/product/decisions.md`, `open-questions.md`, `backlog-and-checklist.md`, `known-issues.md` (linked from `01-prd.md:11,216,222`, `02:5`, `06:113`, `13:83`). | Create or consolidate all four companion files before Phase 1 kickoff (all dangling IDs are cataloged in [architecture-decisions.md](./architecture-decisions.md)). |
| F-02 | **High** | **AI category suggestions** is `M (via Phase 5)` in the PRD and required in the Master Spec, but is absent from User Stories (`02`), API (`09`), and AI Architecture (`10`). | `01-prd.md:111` vs `02`, `09`, `10`. | Either add a story (`AI-10` / `FIN-16`), deterministic/AI endpoint, and quota rule, or explicitly downgrade to `S`/`L` (ADR-10). |
| F-03 | **High** | **Resume storage (`M`) and `/analytics` cross-module view** lack user stories and acceptance criteria. Dashboard widgets **"Task completion"** and **"Upcoming deadlines"** from the Master Spec are also omitted from `01-prd.md:88`. | `01-prd.md:88,164`, `03-user-journeys.md:105`, `04-information-architecture.md:81` vs `02-feature-breakdown-and-user-stories.md`. | Add `CAR-07` (Resume management), `ANL-01` (Cross-module `/analytics`), and align dashboard widget list with Master Spec. |
| F-04 | **High** | **Product analytics funnel instrumentation is `S`, yet R1 Beta success metrics depend on it.** PRD §4 sets R1 beta targets (`Activation ≥ 40%`, `Multi-module WAU ≥ 35%`, `W4 retention ≥ 30%`), while PostHog is marked `S` with no event taxonomy. | `01-prd.md:55-62,198`. | Define a minimal privacy-safe activation/retention SQL metric query or promote minimal consented product analytics event schema before R1 Beta. |
| F-05 | **Medium** | **HEIC image preview is impossible natively on Chrome, Firefox, and Edge** (Linux/Windows/Android — Safari only). | `01-prd.md:152`: includes `HEIC` and promises `preview (PDF + images)`. | Mark HEIC download-only, server-transcode on finalize (`sharp`), or remove HEIC from MVP allowlist. |

---

### Area 2 — Consistency Between PRD, Feature Breakdown, User Stories & Roadmap

**Docs reviewed:** [01-prd.md](../product/01-prd.md), [02-feature-breakdown-and-user-stories.md](../product/02-feature-breakdown-and-user-stories.md), [11-subscriptions-and-entitlements.md](../architecture/11-subscriptions-and-entitlements.md), [12-roadmap.md](../product/12-roadmap.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-06 | **High** | **Release R1 Beta vs Phase 6/7 ordering contradiction.** PRD puts R1 Private Beta *before* Phase 6 Monetization (`01:76-77`); Roadmap puts `P6 --> P7` and Phase 7's exit criterion as R1 Beta (`12:18-19,37`), while Milestones (`12:62`) place M3 R1 Beta at week 24 (matching Phases 0–5 without Phase 6). | `01-prd.md:75-78` vs `12-roadmap.md:18-19,36-37,62-63`. | Approve ADR-06: split hardening into Phase 7a (pre-R1 Beta after Phase 5) and Phase 7b (pre-R2 Public Launch after Phase 6), OR move Phase 6 into R1. |
| F-07 | **High** | **Onboarding (`ONB-01`) in Phase 1 includes creating a first Finance account**, but Finance (`finance_accounts`) is not built until Phase 3. | `02:29`, `12:31,33,50`. | Split `ONB-01`: Phase 1 ships profile + module selection; Phase 3 adds the optional "First account" step. |
| F-08 | **Medium** | **CSV import limit conflicts** between `FIN-12` (`10k rows`, `02:59`) and Free plan entitlement (`500 rows/month`, `11:24`). Also `previewImport` (`09:64`) attaches the entitlement gate instead of `commitImport`, risking quota loss on cancelled previews. | `02:59`, `09:64`, `11:24`. | Update `FIN-12` to say "row limit per plan"; check quota on preview and consume quota atomically only on `commitImport`. |
| F-09 | **Medium** | **Note version history (`VLT-05`) priority/plan mismatch:** `S` in PRD (`01:151`), Plus-gated in `11:28`, yet listed as mandatory exit criterion for Phase 4 (`12:34`). | `01:151`, `11:28`, `12:34`. | Clarify whether `VLT-05` ships in Phase 4 (behind `vault.note_versions` flag) or defers to R2. |
| F-10 | **Medium** | **Step 2 ("Build realistic interactive prototypes") from Execution Instructions is unscheduled in the Roadmap.** `05-design-system.md:162` defers interactive prototypes to Step 2, while `12-roadmap.md` jumps from Phase 0 to Phase 1. | Master Spec Execution Instructions Step 2; `05:162`; `12:30-31`. | Decide (ADR-14) whether interactive prototypes live as a Phase 1.3–1.4 `/design-system` workbench or standalone pre-Phase-1 deliverable. |
| F-11 | **Low** | **Master Spec §15 documentation list incomplete in Roadmap:** `Auth & Authz Guide` and full `API Documentation` are missing from explicit phase deliverables in `12-roadmap.md`. | Master Spec §15 vs `12:55`. | Add both docs to Phase 1 / Phase 3 deliverables in `12-roadmap.md`. |

---

### Area 3 — Information Architecture & Navigation

**Docs reviewed:** [04-information-architecture.md](../product/04-information-architecture.md), [05-design-system.md](../design/05-design-system.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-12 | **High** | **Missing public compliance routes required by Razorpay KYC & DPDP:** Razorpay activation requires published Refund/Cancellation Policy, Digital Delivery statement, and Contact page (`11:111`), yet `04` only defines `/privacy` and `/terms`. | `04:21,44` vs `11:111`. | Add `/refund-policy` and `/contact` to `04-information-architecture.md` and `(marketing)/` route group. |
| F-13 | **Medium** | **Notification Center has no route/drawer spec, query, or user story**, despite being in the top bar (`04:11`), having a `notifications` table (`07:376`), and actions (`09:76`). | `04:11`, `07:376`, `09:76` vs `02`, `04` §3, `09` §5. | Add `listNotifications` query, header notification popover + `/notifications` full history view (or Settings link), and AC in Epic PLAN/SET. |
| F-14 | **Medium** | **Finance sub-navigation mismatch & missing discoverable entry for `Recurring` and `Categories`:** IA lists 9 Finance sub-routes (`04:24`), while the wireframe (`05:205`) shows 7 tabs omitting `Recurring`, `Categories`, and `Import`. | `04:24` vs `05:205`. | Group `Recurring` and `Categories` clearly in Finance tabs or a "Manage ▾" sub-menu so no route is hidden. |
| F-15 | **Low** | **Undocumented `density` setting in `/settings/appearance`** had no backing in PRD, Design System, DB, or API. | `04:83` vs `05`, `07:180-197`, `09:45`. | **Fixed directly** in `04-information-architecture.md:83`. |
| F-16 | **Low** | **Tablet (768–1023 px) uses phone bottom nav** (`04:9`), while grid switches to 2 columns at `768 px` (`05:77`). | `04:9`, `05:77`. | Confirm whether 768–1023 px uses collapsed 72 px rail (recommended) or bottom nav. |

---

### Area 4 — Frontend & Backend Architecture

**Docs reviewed:** [06-software-architecture.md](../architecture/06-software-architecture.md), [09-api-and-server-actions.md](../api/09-api-and-server-actions.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-17 | **Critical** | **`@supabase/ssr` cookie `httpOnly` contradiction.** `08:76-77` and `02:21` require `HTTP-only` auth cookies, while `06:104` plans `lib/supabase/browser.ts` (`createBrowserClient`). `@supabase/ssr` defaults to **`httpOnly: false`** because the browser client reads cookies via `document.cookie`. Enforcing `httpOnly: true` breaks `createBrowserClient()`. | `08:76-77`, `02:21` vs `06:104`. | **Blocking Phase 1 (ADR-03):** choose either (A) pure server-only BFF with `httpOnly: true` and NO browser Supabase client, or (B) standard `@supabase/ssr` (`httpOnly: false`) with strict CSP nonces and updated security docs. |
| F-18 | **High** | **Next.js Server Action 1 MB body limit breaks `previewImport` (≤ 5 MB) and `uploadAvatar` (≤ 2 MB).** Raising global `serverActions.bodySizeLimit` expands memory/DoS exposure on every action. | `02:25,59`, `09:44,64`. | Move file uploads to dedicated Route Handlers (`/api/finance/import/preview`) or signed upload URLs (`avatars` via same pattern as `vault`). |
| F-19 | **High** | **Vercel Serverless cannot reliably zip 500 MB–20 GB Vault exports (`AUTH-08`) within function RAM/timeout limits**, nor can `previewImport` rely on in-memory 30-min caching (`09:64`) across stateless serverless instances. | `02:27`, `09:64,120`, `11:26`. | Persist import previews in Postgres/private storage (not memory); design streaming/chunked or background-worker export before Phase 4 (ADR-08). |
| F-20 | **High** | **Double `auth.getUser()` latency conflicts with `< 600 ms` TTFB budget**, and **`revalidateTag` vs `React.cache` confusion**: `revalidateTag` does not invalidate `React.cache`, and caching private user data in Next.js shared Data Cache risks cross-user leaks. | `06:137-138,151,193`, `08:19`, `09:30,142`. | Standardize on asymmetric JWT signing keys + local JWKS `getClaims()` for reads (`getUser()` on sensitive mutations); use `revalidatePath` + `React.cache` (no shared Data Cache for private user data). |
| F-21 | **High** | **CSP per-request nonces vs PWA Service Worker + Turbopack/Serwist compatibility:** Caching dynamic HTML pages containing per-request CSP nonces in a Service Worker breaks script execution on reload; `@serwist/next` also has Turbopack compatibility caveats in Next.js 15/16. | `06:129`, `08:105`. | Explicitly forbid SW caching of authenticated HTML pages (cache static assets + `/offline` only); spike Next.js + Serwist/custom SW in Phase 1.10 (ADR-09). |
| F-22 | **Medium** | **Cross-doc mismatches in `06-software-architecture.md`:** duplicate `public/manifest.webmanifest` + `src/app/manifest.ts`, `lib/entitlements` `limit()` vs `remaining()`, `demo@orbit.local` vs `demo-a/b@orbit.local`, stale `api/finance/import/` tree, incomplete `admin.ts` allowlist, missing `bom1` Vercel region. | `06:10,79,89-100,168,175-178`. | **Fixed directly** in `06-software-architecture.md`. |

---

### Area 5 — Database Schema, Relationships, Constraints, Indexes & Migrations

**Docs reviewed:** [07-database-schema.md](../database/07-database-schema.md), [12-roadmap.md](../product/12-roadmap.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-23 | **Critical** | **Migration sequence will fail to compile and breaks Supabase CLI chronological migration order:** (1) `0002_identity` creates `user_settings.default_account_id → finance_accounts` AND `handle_new_user()` seeding `finance_categories`, neither of which exists until `0004_finance`; (2) `0005_planning` creates `tasks.goal_id → goals` before `0006_growth` creates `goals`; (3) Roadmap deploys `0005, 0006, part of 0007` in Phase 2 *before* `0004_finance` in Phase 3 — impossible with Supabase CLI timestamp ordering and leaves Phase 1–2 users without default categories (no backfill specified); (4) `0007` notes in Phase 2 references `documents` (Phase 4) and `transactions` (Phase 3). | `07:178,196,338,576-589` vs `12:31-34`. | **Blocking Phase 1 (ADR-02):** either deploy core schema in valid dependency order in Phase 1 OR renumber migrations strictly by phase with deferred `ALTER TABLE` FKs and an explicit backfill in Finance migration. |
| F-24 | **Critical** | **`payments` `ON DELETE CASCADE` contradicts 8-year Indian tax/GST record retention.** `08:122` requires retaining anonymized billing records for ~8 years after account deletion, while `07:501,559` cascades `auth.users → profiles → payments`, permanently erasing payment records on deletion. | `07:12,501,559` vs `08:122`. | **Blocking schema freeze (ADR-04):** decouple tax/payment records (`user_id nullable ON DELETE SET NULL` + anonymized snapshot, or immutable `billing_ledger` table). |
| F-25 | **Critical** | **`private.handle_new_user()` blocks Google OAuth (`AUTH-09`) and seed/admin signup.** `07:173-178` sets `age_confirmed_at` and `terms/privacy_accepted_at` `NOT NULL` and fails signup in the `auth.users` trigger if metadata consents are absent — Google OAuth never supplies these fields! | `07:173-178` vs `02:28` (`AUTH-09`). | **Blocking Phase 1 (ADR-05):** make consent timestamps nullable on `profiles` and enforce a server-side workspace gate redirecting to `/onboarding/consent` until attested (or gate email signup in action + OAuth in onboarding). |
| F-26 | **High** | **Cross-user reference loopholes in non-FK columns:** (1) `planning_reviews.focus_task_ids uuid[]` (`07:380`) cannot enforce FKs in Postgres; (2) `calendar_events.(source_type, source_id)` (`07:361`) polymorphic ref has no composite FK or sync mechanism for `interview_records.next_step_at`; (3) `ai_memories.source_message_id` (`07:489`) lacked a composite FK. | `07:361,380,473,489`. | `ai_memories` FK **fixed directly** in `07:489`; replace `focus_task_ids uuid[]` with join table `planning_review_tasks`; replace polymorphic `source_id` with a nullable composite FK `interview_record_id` or query union in `listEventsInRange`. |
| F-27 | **High** | **Missing tables/columns required by other docs:** (1) No `export_jobs` table for `/api/account/export/[jobId]` (`09:120`); (2) No durable store for CSV `previewImport` `batchToken` (`09:64`); (3) No `goal_reflections` table for multiple timestamped reflections (`GROW-06`, `02:89` vs single `goals.reflection` in `07:414`); (4) No content-free `ai_usage_logs` table for token cost monitoring when `ai_history_enabled = false` (`07:483` vs `10:136`); (5) Missing `billing_customers` table to prevent duplicate Razorpay/Stripe customers on resubscription; (6) Missing `subscriptions.last_provider_event_at` and `ai_messages.prompt_version` (**fixed directly** in `07`). | `02:89`, `07:414,483,499`, `09:64,120`, `10:31,136`, `11:83`. | Add `export_jobs`, `import_previews` (or `import_batches` preview status), `goal_reflections`, `ai_usage_logs`, and `billing_customers` to schema before respective phases. |
| F-28 | **Medium** | **Missing critical query indexes & PostgreSQL DDL constraints:** (1) Missing indexes on `account_transfers (user_id, from/to_account_id, transfer_date)`, `transactions (user_id, type, currency, transaction_date)`, `audit_logs (user_id, entity_table, entity_id, created_at desc)`, `documents (user_id) include (size_bytes) where status = 'ready'`, `calendar_events` date/instant/recurrence indexes, `recurring_transaction_rules (next_occurrence_date) where is_active`, `habit_logs (user_id, log_date)`, `notifications (user_id) where read_at is null`; (2) `tags` array element validation needs an `IMMUTABLE` SQL function (Postgres `CHECK` forbids subqueries); (3) `habits.reminder_time` needs `last_reminded_on` or notification dedupe key to prevent duplicate daily notifications; (4) `note_versions` trigger on every 1 s autosave wipes the 50-version history in < 5 minutes; (5) `sort_key` needs `COLLATE "C"` and `lower(name)` needs `CREATE UNIQUE INDEX` (**fixed directly** in `07`). | `07:20,249,251,374,436,507`, `02:97`. | Add listed indexes, `private.is_valid_tags(text[])`, habit reminder dedupe key, and ≥ 5-minute cooldown window on `note_versions` snapshots. |

---

### Area 6 — Multi-User Data Isolation & Supabase RLS Policies

**Docs reviewed:** [08-security-and-rls.md](../architecture/08-security-and-rls.md), [07-database-schema.md](../database/07-database-schema.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-29 | **Critical** | **Direct PostgREST `INSERT` / `DELETE` on `public.documents` bypasses storage quota and orphans S3/Storage files.** `08:58` grants `authenticated` `INSERT` (`pending_upload`) and standard `DELETE` on `documents`, while `08:90` forbids direct `vault` bucket delete and `11:53` computes storage quota as `Σ documents.size_bytes where status='ready'`. A user calling PostgREST `DELETE /rest/v1/documents` erases the DB row, resets their quota to 0, and leaves files orphaned in `vault` indefinitely; direct `INSERT` floods pending rows or crafts paths. | `08:58,90,94`, `11:53`. | **Revoke `INSERT` and `DELETE` on `public.documents` from `authenticated`**; route all document creation (`requestUpload`) and deletion (`deleteDocument`) through server services + add storage orphan reconciliation job. |
| F-30 | **Critical** | **Public `rate_limit_hit(key, window_sec, max)` enables cross-user Denial of Service.** Exposing a `SECURITY DEFINER` rate limiter in `public` that accepts an arbitrary `key` (such as `ai:<victim_uid>`) allows any authenticated user to exhaust another user's rate limit via PostgREST RPC. Similarly, `refund_usage` (`10:42`) must never be callable by `authenticated` (infinite free AI messages). | `07:546`, `10:41-42`, `08:107`. | Moved `private.rate_limit_hit` and `private.refund_usage` to `private` (service-role only) in `07` and `08`. Ensure `consume_usage` validates `qty > 0`. |
| F-31 | **Critical** | **`consume_usage()` first-insert bypass bug.** `11:55` uses `INSERT ... ON CONFLICT DO UPDATE SET quantity = quantity + qty WHERE quantity + qty <= limit`. On the **first** call of a period when `qty > limit` (e.g., Free user importing 600 CSV rows against a 500-row limit), the `INSERT` path runs and skips the `ON CONFLICT ... WHERE` check completely! | `11:55`. | Enforce `IF qty <= 0` and `IF v_limit IS NOT NULL AND qty > v_limit` before upsert (and verify post-upsert `quantity <= v_limit`) inside `consume_usage()`. |
| F-32 | **High** | **Direct PostgREST bypasses on `avatars` bucket and `finance.accounts` limit:** (1) `avatars` (`08:91`) grants direct `INSERT`/`DELETE` to `authenticated` with no object-count cap (unbounded storage outside `vault.storage_bytes`); (2) `finance.accounts = 10` on Free (`11:25`) has no DB trigger, so direct PostgREST `INSERT` bypasses it; (3) `note_versions` direct `UPDATE`/`DELETE` grants are unspecified. | `08:91`, `09:44`, `11:25`, `07:436`. | Route avatar uploads through server or lock storage policy to single fixed path `{uid}/avatar`; enforce account count limit via trigger or server-only RPC if strict enforcement desired; make `note_versions` select-only for `authenticated`. |

---

### Area 7 — Financial Calculation Accuracy & Transaction Integrity

**Docs reviewed:** [07-database-schema.md](../database/07-database-schema.md) §4 & §5.2, [01-prd.md](../product/01-prd.md), [02-feature-breakdown-and-user-stories.md](../product/02-feature-breakdown-and-user-stories.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-33 | **High** | **Forward update of `finance_accounts.opening_balance_date` breaks financial reconciliation.** Triggers reject inserting transactions dated before `opening_balance_date`, but no trigger prevents later *updating* `opening_balance_date` forward past existing transactions/transfers — causing historical rows to silently disappear from `account_balances` while remaining in transaction lists! | `07:142,208,236,257`. | Add `BEFORE UPDATE OF opening_balance_date` trigger on `finance_accounts` rejecting dates greater than `min(transaction_date)` or `min(transfer_date)`. |
| F-34 | **High** | **Archiving an account with a non-zero balance silently alters Net Worth & Liquid Position.** `07:148-149` sums only `active` accounts. Archiving a savings account with ₹50,000 or a credit card with −₹20,000 causes Net Worth to jump without any transaction. Also undefined: whether recurring rules continue auto-posting to archived accounts. | `07:148-149,211,276`, `02:48`. | Decide (ADR-07): warn/require zero balance (or explicit "exclude from net worth" checkbox separate from `is_active`), and automatically pause linked `recurring_transaction_rules` on archive. |
| F-35 | **High** | **`loan_payments` lacks currency/type enforcement on linked `transactions`, and `loans.opening_outstanding` lacks update guard.** `(transaction_id, user_id)` does not require matching currency or `type = 'expense'`; updating `opening_outstanding` downward could make computed outstanding negative; `payment_date >= tracking_start_date` is unchecked. | `07:153,310-320`. | Decide cross-currency loan payment policy (ADR-07); enforce `type = 'expense'` and trigger checks on `loans` updates & `loan_payments`. |
| F-36 | **Medium** | **Missing "Skip due occurrence" for `auto_post = false` recurring bills.** Without a `skipDueOccurrence` action or skipped-occurrence record, one skipped bill stalls `next_occurrence_date` permanently in Upcoming bills. Also add `check ((recurring_rule_id is null) = (occurrence_date is null))` or document retained `occurrence_date` on rule deletion. | `07:242-243,275`, `09:60`. | Add `skipDueOccurrence` action + `recurring_occurrence_skips` (or advance `next_occurrence_date` with audit log) and define rule-deletion behavior. |
| F-37 | **Medium** | **Unified Transactions + Transfers feed vs keyset pagination cursor.** Wireframe `05:210` shows transfers inside `/finance/transactions`, and `/finance/accounts/[id]` requires an account ledger showing both, while `09:19` defines a single-table `date|id` cursor on `transactions`. | `05:208-212`, `04:54`, `09:19`. | Decide (ADR-07) unified ledger view/RPC with `(date, entry_kind, id)` keyset cursor vs separate Transfers tab. |
| F-38 | **Medium** | **Credit-card opening-balance sign UX hazard & negative savings goal balance undefined.** Typing `15000` for an existing credit-card bill into `opening_balance` would record a +₹15,000 credit instead of −₹15,000 owed; `savings_contributions` withdrawals could also drive a goal balance negative. | `07:143,152,207,302`. | UX form for credit cards must ask "Current outstanding owed" and negate into `opening_balance`; add trigger preventing negative savings-goal balance (or explicitly allow and display `0%`). |

---

### Area 8 — API Contracts & Server Actions

**Docs reviewed:** [09-api-and-server-actions.md](../api/09-api-and-server-actions.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-39 | **High** | **Missing route handler for Journal export (`JRN-04`, Priority `M`).** `02:124` requires Markdown ZIP or JSON export for Journal, but `09` §4 has no `/api/journal/export` endpoint. | `02:124` vs `09:113-124`. | Add `GET /api/journal/export?format=json|md-zip` to `09-api-and-server-actions.md`. |
| F-40 | **Medium** | **Idempotency `clientId` scope inconsistent:** `09:20` says "create inputs accept optional `clientId` (uuid)", but only `transactions`, `account_transfers`, and `tasks` have a `client_id` column in `07`. | `09:20` vs `07:246,259,343`. | Explicitly list which entities support `client_id` idempotency (and match offline quick-add scope `SET-06`: transactions, transfers, tasks, notes, journal entries, habit logs). |

*(Also see F-18 Server Action 1 MB body limit, F-19 stateless `batchToken` & export timeout, F-20 `revalidateTag` vs `revalidatePath`, F-41 `confirmProposal` atomicity.)*

---

### Area 9 — AI Architecture, Tool Permissions & Privacy

**Docs reviewed:** [10-ai-architecture.md](../architecture/10-ai-architecture.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-41 | **Critical** | **`confirmProposal` multi-step DB transaction is impossible via `@supabase/supabase-js` HTTP calls**, creating a double-click duplicate-transaction race condition (`INSERT transactions` + `UPDATE ai_action_proposals` are separate HTTP requests). | `10:97`. | Add `executing` state to `ai_proposal_status` (atomic claim `UPDATE ... WHERE status='pending' AND expires_at > now() RETURNING *`) AND pass `client_id = proposal_id` into target creates (or execute inside a Postgres RPC). |
| F-42 | **High** | **Client-supplied `messages` array allows history/tool-output spoofing.** When `ai_history_enabled = true`, accepting `messages[]` from the browser lets a client inject forged assistant/tool messages into context. | `10:40`. | When `ai_history_enabled = true`, accept only `{ conversationId?, userMessage }` and load history from `ai_messages`; when disabled, accept only `user`/`assistant` text turns (reject `tool` role). |
| F-43 | **High** | **AI weekly review cron path unimplemented in architecture & missing `ai.document_actions` metering rules.** `10:128` schedules Monday 07:00 local AI reviews, but `pg_cron` cannot call OpenAI directly and `09` has no cron endpoint. `10` also omits when `ai.document_actions` (`11:20`) is consumed vs `ai.messages`, and vision transmission of personal images (`10:122`) lacks a distinct consent toggle/notice. | `10:42,122,128`, `11:19-20`, `06:132`. | Make AI weekly review on-demand in MVP (ADR-10); specify exact `ai.document_actions` metering rules and explicit vision consent notice. |
| F-44 | **Low** | **Tool naming mismatch (§4 vs §5.1), missing `propose_habit_log` in `growth` scope, and AI SDK v4/v5 API mix (`maxSteps` vs `maxOutputTokens`/`UIMessage`).** | `10:40,44,53-57,79-81`. | **Fixed directly** in `10-ai-architecture.md`. |

---

### Area 10 — Subscription Plans, Entitlements & Payment Architecture

**Docs reviewed:** [11-subscriptions-and-entitlements.md](../architecture/11-subscriptions-and-entitlements.md), [07-database-schema.md](../database/07-database-schema.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-45 | **High** | **Missing mid-cycle plan changes (Plus ↔ Pro, Monthly ↔ Annual), resubscribe after cancel, and refund state transitions.** In India, upgrading UPI Autopay from ₹199 to ₹399 typically exceeds the mandate cap and requires fresh e-mandate authorization. Additionally, `subscriptions` partial unique index (`07:499`) excludes `cancelled`, allowing overlapping paid periods if a cancelled user checks out again before `current_period_end`. | `11:81-101`, `07:499`. | Define upgrade/downgrade/resubscribe/refund rules in ADR-11; include `cancelled` with `current_period_end > now()` in overlap protection or handle in `startCheckout`. |
| F-46 | **Medium** | **Razorpay `subscription.authenticated` state & webhook concurrency locking + `consume_usage` timezone quota gaming.** (1) `subscription.authenticated` arrives before `activated` on UPI Autopay — must stay non-entitled until `activated`/`charged`; (2) concurrent duplicate webhook deliveries need `SELECT ... FOR UPDATE SKIP LOCKED` on `billing_events`; (3) computing `usage_records.period_start` in mutable `profiles.timezone` lets users shift month boundaries by toggling timezone on the 1st. | `11:55,83-85,89-101`. | Add `authenticated` UI state, row-level locking on webhook processing, and anchor quota period to UTC month (Free) or `current_period_start` (Paid). |

---

### Area 11 — Design System Consistency & Responsive UX

**Docs reviewed:** [05-design-system.md](../design/05-design-system.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-47 | **Medium** | **Incomplete semantic/chart OKLCH values and `--text-tertiary` light-mode contrast edge.** Status colors (`05:50`) use approximate `L≈0.55 C≈0.15` and `--chart-1..8` (`05:58`) lack exact OKLCH values. Light-mode `--text-tertiary` `oklch(0.56 0.01 260)` calculates to ~4.45:1 on `--background` (`oklch(0.985 0.002 260)`), just under WCAG AA 4.5:1! | `05:37,45,50,58`. | Tighten light `--text-tertiary` to `L ≤ 0.52`, publish exact OKLCH tokens for status & chart scales, and verify with automated contrast test in Phase 1.3. |
| F-48 | **Low** | **`MoneyText` locale grouping for non-INR currencies:** `Intl.NumberFormat('en-IN')` formats USD as `$1,23,456.00` (lakh grouping). Also document passing decimal strings directly to `Intl.NumberFormat.format()` (ES2023) to avoid float conversion. | `05:113`. | Specify currency-aware grouping (lakh/crore for INR, standard 3-digit grouping for non-INR unless user overrides). |

---

### Area 12 — Testing Strategy & Acceptance Criteria

**Docs reviewed:** [13-test-strategy.md](../architecture/13-test-strategy.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-49 | **High** | **PR E2E smoke gate (`E2E-01, 03, 06, 13`) references Phase 2 & Phase 3 journeys before they exist.** Also missing from E2E/integration matrices: storage policy & magic-byte spoofing tests, privilege-escalation tests (direct PostgREST calls to privileged columns / `documents` / `rate_limit_hit`), account deletion (`AUTH-07`), data export (`AUTH-08`), and PWA offline fallback. | `13:76`, `13:20-66`. | Define phase-progressive PR smoke gates (Phase 1: `E2E-01, 02, 10` + profile RLS isolation) and add missing security/storage/PWA test matrices. |

---

### Area 13 — Deployment, CI/CD, Backup & Recovery

**Docs reviewed:** [06-software-architecture.md](../architecture/06-software-architecture.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [09-api-and-server-actions.md](../api/09-api-and-server-actions.md), [11-subscriptions-and-entitlements.md](../architecture/11-subscriptions-and-entitlements.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-50 | **High** | **Vercel Hosting & Cron constraints unaccounted for:** (1) Default Vercel function region (`iad1`, US East) adds ~250 ms/RTT to Supabase Mumbai (`ap-south-1`), breaking the `< 600 ms` TTFB budget (**`bom1` fixed directly** in `06`); (2) Vercel Hobby limits Cron Jobs to **1×/day**, breaking 15-min billing reconciliation (`11:85`); (3) Missing env vars in `06:182-183` (`CRON_SECRET`, `ACCOUNT_DELETION_HMAC_KEY`, `OPENAI_MODEL_FAST`/`SMART`, clarify `RAZORPAY_KEY_ID` public vs secret); (4) Missing migration expand-and-contract / rollback policy and staging-first promotion gate; (5) `08:130` vault backup lacks DPDP erasure propagation policy. | `06:178,182-183,193`, `08:130`, `09:122`, `11:85`. | Confirm Vercel Pro vs Hobby (`ADR-08`), document complete env var contract in Phase 1, and define staging promotion + backup erasure policy before R1. |

---

### Area 14 — Indian Market, DPDP Privacy & International Scalability

**Docs reviewed:** [01-prd.md](../product/01-prd.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [11-subscriptions-and-entitlements.md](../architecture/11-subscriptions-and-entitlements.md)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-51 | **High** | **India DPDP Act 2023 compliance gaps:** (1) `signUp` (`09:40`) bundles terms & privacy into one boolean (`acceptTerms`), whereas DPDP requires itemized notice + unbundled consent and easy consent withdrawal; (2) **Right to Nominate (DPDP §14)** is unmentioned; (3) **Eighth Schedule language option for privacy notice (DPDP §5(3))** is unmentioned; (4) Long-term inactivity erasure policy is unmentioned; (5) Tax record retention conflicts with `payments` cascade (see F-24). | `08:114-126`, `09:40`, `07:174,501`. | Separate privacy consent checkbox from ToS at signup; log Right to Nominate, Eighth Schedule notice translation, and inactivity erasure under OQ-06 for legal counsel before R1/R2 (ADR-12). |
| F-52 | **Medium** | **Indian finance workflows & international readiness:** (1) Missing Indian Financial Year (`Apr 1 – Mar 31`) analytics preset (`profiles.fiscal_year_start_month default 4`, configurable to `1` internationally); (2) CSV import (`FIN-12`) does not explicitly support **separate Withdrawal / Deposit columns**, which are standard in HDFC/ICICI/SBI/Axis bank exports; (3) OpenAI / Sentry / PostHog US/EU cross-border processing needs explicit privacy notice disclosure. | `02:58-59`, `07:169-172`, `08:125`. | Add `fiscal_year_start_month` to `profiles` and dual debit/credit column mapping to `FIN-12` (ADR-07). |

---

## 3. Risk Register Audit (`14-risk-register.md`)

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-53 | **Critical** | **8 risks (`R-03, R-04, R-07, R-15, R-16, R-17, R-21, R-23`) were prematurely marked `Mitigated by design` / `Mitigated by process`** with zero implementation, zero tests, and active loopholes identified in this review. | Original `14-risk-register.md` lines 9–29. | **Fixed directly:** downgraded all 8 to `Open — design planned (unverified)` (and `R-23` to `Open — partially addressed`); enriched `R-01`/`R-02` with host diagnostics; added `R-24` and `R-25`. |

---

## 4. Development Environment Investigation

Full empirical diagnostics and resolution playbooks are in [implementation-blockers.md](./implementation-blockers.md).

| ID | Severity | Finding | Evidence | Recommended action |
|---|---|---|---|---|
| F-54 | **Critical** | **Missing local database/container toolchain + host RAM/disk ceiling:** `docker`, `podman`, `supabase`, `psql`, `pg_prove`, `vercel`, `gh` are all absent; RAM is `7.5 GiB` (`2.9 GiB` available) and root `ext4` (`/dev/nvme0n1p7`) has only `8.3 GiB` free (`92%` full) — a full 10-container Supabase Docker stack + Playwright will exhaust disk and RAM. | Live host diagnostics (`2026-12-26`). | Approve [ADR-01](./architecture-decisions.md): free ≥ 20 GiB on `ext4` + run lean `supabase start -x ...`, OR use Hybrid native `postgresql-16` + Hosted Supabase Dev + CI. |
| F-55 | **Critical** | **NTFS (`ntfs3`) + astral-plane Unicode workspace defects:** `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT` (`f0 9d 93 90 ...`) is mounted `ntfs3` with `windows_names` (`touch "test:colon"` fails), forces `0777` perms while `git core.filemode=true`, and incurs slow small-file I/O. | `findmnt`, `xxd`, `touch "test:colon"`, `chmod`, `git config --local --list`. | Move active repo to an ASCII `ext4` path before Phase 1 scaffold ([BLK-02](./implementation-blockers.md)). |

Summary of measured workstation state:

| Check | Measured Reality | Impact |
|---|---|---|
| Local DB / Container tools | `docker`, `podman`, `supabase`, `psql`, `pg_prove`, `vercel`, `gh` are **all NOT FOUND** | **Critical Blocker** for local Postgres, pgTAP, and Auth email testing |
| System RAM | `7.5 GiB` total, **`2.9 GiB` available** | Full 10-container Supabase stack (~2.5–4 GiB) + Next.js + Playwright will OOM/swap |
| Root `ext4` disk (`/dev/nvme0n1p7`) | `105 GiB` total, **`8.3 GiB` free (92% full)** | Pulling full Supabase Docker images (~6–10 GiB) + Playwright (~1.5 GiB) will fill `/` to 100% |
| Workspace filesystem | `ntfs3` (`/dev/nvme0n1p5`, 28 GiB free) mounted with **`windows_names`** and **`uid=1000,gid=1000`** | **Verified failure:** `touch "test:colon"` fails; every file forced to `0777` while `git core.filemode=true`; slow small-file I/O |
| Workspace path | `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT` (`f0 9d 93 90 ...`, 4-byte UTF-8 astral-plane Unicode) | High risk of native resolver / Docker mount / Playwright / Supabase CLI failures |
| Node / Git | `node v24.22.2`, `npm 11.19.1`, `bun 1.4.4`, `git 2.55.0` (0 commits, no `.gitignore`) | Pin & verify Node 24 compatibility for native deps (`sharp`, `pdf-parse`, `playwright`) |

---

## 5. Clear Documentation Inconsistencies Fixed Directly

The following objective inconsistencies were corrected directly without altering product or architectural direction:
1. [10-ai-architecture.md](../architecture/10-ai-architecture.md): Harmonized §4 and §5.1 tool names (`notes_search`, `documents_summarize`, `journal_search`, etc.), added `propose_habit_log` to `growth` scope, removed mixed AI SDK v4/v5 `maxSteps` phrasing.
2. [06-software-architecture.md](../architecture/06-software-architecture.md): Removed duplicate `public/manifest.webmanifest` (kept `src/app/manifest.ts`), aligned `lib/entitlements` `remaining()` name, aligned demo user emails (`demo-a`/`demo-b@orbit.local`), aligned `src/app/api/` paths, expanded `admin.ts` allowlist to match `08`/`09`/`10`/`11`, pinned Vercel region to `bom1` (Mumbai).
3. [07-database-schema.md](../database/07-database-schema.md): Fixed `materialize_recurring_transactions(p_now timestamptz default now())`, added `subscriptions.last_provider_event_at` and `ai_messages.prompt_version`, added `accept_terms()`, `decide_proposal()`, `private.refund_usage()`, moved `rate_limit_hit` to `private`, added composite FK on `ai_memories.source_message_id`, specified `sort_key text collate "C"` and `CREATE UNIQUE INDEX` for expression uniqueness, noted `tasks.goal_id` deferred FK in migration `0006`.
4. [08-security-and-rls.md](../architecture/08-security-and-rls.md): Updated rate limiter reference to `private.rate_limit_hit`.
5. [04-information-architecture.md](../product/04-information-architecture.md): Removed undocumented `density` from `/settings/appearance`.
6. [14-risk-register.md](../product/14-risk-register.md): Downgraded 8 prematurely marked "Mitigated" risks to `Open — design planned (unverified)`, updated `R-01`/`R-02` with measured workstation evidence, added `R-24` and `R-25`.

---

## 6. Post-Approval Resolution Status & Readiness Verdict

Following owner approval of `ADR-01`–`ADR-06`, `ADR-09`, `ADR-13`, and `ADR-14` (2026-12-26):

| Category | Resolution Status | Evidence |
|---|---|---|
| **Critical Doc, Schema, RLS & Migration Findings** (`F-01`, `F-17`, `F-23`, `F-24`, `F-25`, `F-29`, `F-30`, `F-31`, `F-53`) | **Resolved in documentation** (pending Phase 1 code + pgTAP verification) | Applied across `01`, `02`, `04`, `06`, `07`, `08`, `09`, `11`, `12`, `13`, `14`; created `decisions.md`, `open-questions.md`, `backlog-and-checklist.md`, `known-issues.md`; 0 broken links verified |
| **Phase 1 High/Medium Findings** (`F-03`, `F-06`, `F-07`, `F-08`, `F-10`, `F-12`, `F-13`, `F-20`, `F-21`, `F-22`, `F-26`, `F-28`, `F-32`, `F-33`, `F-39`, `F-49`, `F-50`) | **Resolved in documentation** | Applied to schema, security, API, roadmap, and test strategy docs |
| **Critical Host Environment Blockers** (`F-54` / `BLK-01`, `F-55` / `BLK-02`, plus `ADR-09` live `npm view`) | **OPEN — Pending host execution** | Exact setup & verification commands published in [dev-environment-setup.md](../architecture/dev-environment-setup.md) |
| **Deferred Phase 3–6 Findings** (`F-02`, `F-18`, `F-19`, `F-34`–`F-38`, `F-41`–`F-43`, `F-45`–`F-46`, `F-51`–`F-52`) | **Intentionally deferred** | Tracked in [decisions.md](../product/decisions.md) under `ADR-07`, `ADR-08`, `ADR-10`, `ADR-11`, `ADR-12` (do not implement prematurely) |

### Current Verdict (Updated 2026-12-26 Post-NTFS Audit & ADR-01 Amendment)

- **Phase 0 Documentation & Architecture Baseline:** **COMPLETE (`PASS`)**.
- **Environment Compatibility (`F-55` / `BLK-02` & `ADR-09`):** **RESOLVED & VERIFIED IN-PLACE (`PASS`)**. Per owner direction (`ADR-01` Amended), development intentionally remains in `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT` (`ntfs3`, `27 GiB` free) due to tight Ubuntu `ext4` storage (`6.8 GiB` free). Empirical audit confirmed symlinks, `chmod`, case-sensitivity, native `inotify`, Next.js `16.5.3` Turbopack dev server + `47ms–449ms` HMR (no polling required), lint, typecheck, `32/32` unit tests, and `next build` all pass cleanly; lightweight workarounds (`git core.filemode false`, no `:` in filenames, NTFS-side caches, Hosted Supabase + GitHub Actions CI, optional Playwright browsers) are documented in [dev-environment-setup.md](../architecture/dev-environment-setup.md).
- **Remaining Host Action (`BLK-01`):** Link Hosted Supabase Dev (`orbit-dev`), apply local Git NTFS settings, and push to GitHub to run CI (`database-rls` pgTAP + `e2e-smoke`) before closing Phase 1.

Track final sign-off in [phase-0-signoff-checklist.md](./phase-0-signoff-checklist.md).
