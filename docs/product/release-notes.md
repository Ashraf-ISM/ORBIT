# ORBIT — Release Notes

## `v0.8.0-phase8` (2026-12-26 — Phase 8 Growth & Expansion)

### Added
- **Database Migration & pgTAP Suite (`0014_growth_expansion.sql`, `0014_growth_expansion_rls.test.sql` — 17 assertions):**
  - `user_feedback` (RLS + `ADR-13` column-restricted `INSERT` protecting server-managed `status`), `fx_rates` (user-documented `NUMERIC(19,6)` currency conversion pairs), `automation_rules` & idempotent `automation_runs` (composite FK `(rule_id, user_id)` + `unique (user_id, rule_id, dedupe_key)`), `calendar_feed_tokens` (SHA-256 hashed tokens only), safe `emit_automation_notification()` RPC preserving `ADR-13` `notifications` `INSERT` revocation, and 4 seeded international Stripe USD `plan_prices` rows (`$4.99/mo`, `$49/yr` Plus; `$9.99/mo`, `$99/yr` Pro).
- **Pro Smart Automations Ecosystem (`/settings/automations`, `src/features/automations/**`):**
  - Entitlement-gated (`automations` on Pro) IF-THEN rule builder covering 5 templates: Large Expense Alert, Budget Utilization Warning, Gentle Habit Restart Nudge (non-punitive), Certification Renewal Task, and Upcoming Recurring Bill Checklist.
  - Pure Decimal evaluator (`engine.ts`) + idempotent **Run Rules Now** executor creating real in-app notifications or Planner tasks with auditable execution history.
- **External Integrations (`/settings/integrations`, Google OAuth `AUTH-09`, Calendar `.ics` Sync):**
  - Private RFC 5545 `.ics` subscription feed (`GET /api/calendar/ics?token=…`) compatible with Google Calendar, Apple Calendar, and Outlook with one-click rotate/revoke + authenticated `.ics` export (`GET /api/calendar/export`) + `.ics` file import (`importIcsEventsAction`).
  - Google OAuth PKCE sign-in (`signInWithGoogleAction`, conditionally surfaced on `/login` when `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true`, routing new OAuth users through `/auth/callback` → `/onboarding/consent`).
- **International Expansion (Stripe USD Billing, Documented FX Rates & i18n):**
  - Zero-dependency `StripeBillingProvider` + constant-time `Stripe-Signature` HMAC-SHA256 webhook verification with replay protection (`POST /api/webhooks/stripe`) sharing `internal_apply_billing_event('stripe', …)`.
  - Public `/pricing` upgraded with an **INR ₹ (India / Razorpay) | USD $ (Global / Stripe)** currency toggle.
  - User-documented FX rates (`src/features/finance/domain/fx.ts`, resolving `KI-06`) enabling optional consolidated multi-currency Net Worth on `/analytics` without ever guessing or silently mixing currencies.
  - Lightweight i18n & locale formatting foundation (`src/lib/i18n/index.ts`) adding **`hi-IN` (हिन्दी — भारत)** alongside `en-IN`, `en-US`, and `en-GB` in `/settings/profile`.
- **Semantic Knowledge Search (`⌘K` Smart Match), Feedback Loop & Retention Momentum:**
  - Permission-aware TF-IDF + cosine-similarity + synonym-expanded semantic search (`semanticSearchAction`, **Smart Match** mode in `⌘K` Global Search) over Notes, Document summaries/extracted text, Projects, and strictly opt-in Journal entries.
  - In-app **Feedback & Roadmap** hub (`/settings/feedback`) + non-punitive **Weekly Rhythm & Momentum** retention digest on `/analytics`.
- **Native Mobile Architecture Blueprint:** Added [docs/architecture/mobile-evaluation.md](../architecture/mobile-evaluation.md) evaluating Capacitor vs. Expo/React Native with a staged PWA → Capacitor → Native rollout plan.

### Pending Verification
- Restore `.env.example` → `.env.local` on host, push migrations `0009–0014` (`npx supabase db push`), and push commits to GitHub Actions CI (`quality`, `database-rls` pgTAP `0001–0014`, `e2e-smoke` `phase1`–`phase8`, `secret-scan`).

---

## `v0.7.0-phase7` (2026-12-26 — Phase 7 Hardening & Launch Readiness)

### Added
- **Per-Request CSP Nonces & Security Headers (`src/lib/security/csp.ts`, `src/proxy.ts`, `src/lib/supabase/proxy.ts`, `next.config.ts`):**
  - Cryptographically random 128-bit base64 CSP nonce generated on every request and forwarded via `x-nonce` and `Content-Security-Policy` into Next.js 16 Server Components (preserving refreshed Supabase auth cookies inside `setAll`).
  - Enforces `script-src 'self' 'nonce-<val>' 'strict-dynamic' https://checkout.razorpay.com` (zero `'unsafe-inline'` or `'unsafe-eval'` in production), Razorpay `frame-src` / `connect-src` allowlist, conditional HTTPS `upgrade-insecure-requests`, and `Cache-Control: private, no-store, max-age=0` on all authenticated workspace, auth, and API responses.
  - Added `Cross-Origin-Opener-Policy: same-origin-allow-popups` and `X-DNS-Prefetch-Control: off` alongside HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
  - Skipped unnecessary Supabase cookie refresh on stateless machine endpoints (`/api/health`, `/api/webhooks/*`, `/api/billing/reconcile`).
- **Redacted Error Monitoring, Next.js 16 Error Boundaries & Hardened Health Endpoint:**
  - Added `src/lib/monitoring/redaction.ts` & `src/lib/monitoring/server.ts` stripping passwords, bearer tokens, JWTs, API keys (`sb_secret_*`, `sk-*`, `rzp_*`), emails, notes, and journal content before structured `pino` error logging or optional zero-SDK Sentry HTTP Envelope dispatch; wired into `defineAction()` for `INTERNAL` errors.
  - Added root `src/app/global-error.tsx`, workspace-scoped `src/app/(workspace)/error.tsx`, and upgraded `src/app/error.tsx` to use Next.js 16's stable `retry` prop.
  - Hardened `GET /api/health` (`force-dynamic`, `no-store`, `version: "0.7.0"`, boolean capability flags, zero secret exposure).
- **Offline Quick-Add IndexedDB Outbox & Auto-Sync (`SET-06`, Master Spec §12):**
  - Pure queue logic (`src/lib/offline/sync-logic.ts`, 50-item cap, 5-attempt quarantine, oldest-first ordering) + browser IndexedDB store (`src/lib/offline/indexeddb.ts` with `localStorage` fallback).
  - Upgraded `QuickAddDialog` to queue Tasks (idempotent via `clientId`) and Notes locally while offline, while clearly informing users that Habits and Goals require an internet connection.
  - Upgraded `OfflineBanner` to display queued item counts, auto-sync once on reconnect/online load, and provide manual **Sync now** and **Discard failed** controls.
- **Automated Performance & Client Bundle Secret-Leak Budget Gate:**
  - Added `scripts/check-budgets.mjs` (`npm run check:budgets`) wired into `npm run verify` and `.github/workflows/ci.yml`.
  - Remediated `P7-SEC-01` by removing 3 internal server environment variable names from client unconfigured banners in `ai-workspace-client.tsx` and `billing-settings-client.tsx` (`0` leaks verified across 82 client JS chunks; `575.1 KiB` total gzipped JS).
- **Automated Hardening Tests & Complete Master Spec §15 Documentation:**
  - Added `tests/unit/phase7-hardening.test.ts` (10 unit tests) and `tests/e2e/phase7-hardening.spec.ts` (live CSP nonce rotation, security headers, `/api/health`, `/sw.js`, `404`, and WCAG 2.2 AA axe sweep across 11 routes).
  - Created [Security & Privacy Checklist](../architecture/security-and-privacy-checklist.md), [User Guide](./user-guide.md), and [Phase 7 Launch Readiness Audit](../reviews/phase-7-launch-readiness-audit.md); expanded [Deployment Guide](../architecture/deployment-guide.md) with PITR & Storage restore drill runbooks and synced [Environment Variables Guide](../architecture/env-vars.md).

### Pending Verification (Host, CI, Ops & Legal)
- Restore `.env.example` -> `.env.local` on host, push migrations `0009–0013` (`npx supabase db push`), push commits to GitHub Actions CI (`quality`, `database-rls` pgTAP `0001–0013`, `e2e-smoke` `phase1–phase7`, `secret-scan`), configure custom SMTP (`R-11`), run PITR/Storage restore drills (`R-13`), verify Razorpay Test Mode checkout, and complete India DPDP/GST/trademark legal reviews (`OQ-04`..`OQ-10`).

---

## `v0.6.0-phase6` (2026-12-26 — Phase 6 SaaS Monetization)

### Added
- **Database Migration & pgTAP Suite (`0013_billing.sql`, `ADR-04`, `ADR-08`, `ADR-11`):**
  - Seeded initial INR Razorpay `plan_prices` hypotheses (`Plus ₹199/mo`, `₹1,990/yr`; `Pro ₹399/mo`, `₹3,990/yr`, `tax_inclusive = true`, `OQ-04`).
  - Added lifecycle columns to `public.subscriptions` (`authenticated_at`, `pending_plan_change_price_id`, `metadata`) and automatic `actor = 'billing'` audit triggers on `subscriptions` and `payments`.
  - Implemented row-locked (`FOR UPDATE`), idempotent (`billing_events(provider, provider_event_id)`), monotonic (`last_provider_event_at`) webhook processor `private.apply_billing_event()` / `public.internal_apply_billing_event()` handling all 11 Razorpay subscription/payment/refund events including full-refund revocation (`ADR-11`), plus `private.expire_stale_subscriptions()` (+ optional 15-min `pg_cron` schedule and 400-day `billing_events` purge).
  - Added 15-assertion pgTAP suite (`supabase/tests/0013_billing_rls.test.sql`) verifying public catalog reads, zero direct writes on `subscriptions`/`billing_events`, `subscription.authenticated` → `charged` upgrade, duplicate idempotency, out-of-order stale-event rejection, cancel-at-cycle-end retention, full-refund revocation, and cross-user isolation.
- **Billing Domain Engine & Razorpay Provider (`src/features/billing/**`):**
  - Pure constant-time HMAC-SHA256 webhook & checkout verification (`webhooks.ts`) with exact `decimal.js` paise → `NUMERIC(19,4)` conversion (zero floats).
  - Pure lifecycle rules (`state-machine.ts`): resubscribe overlap guard, Plus → Pro UPI Autopay mandate re-auth flag, safe Pro → Plus downgrade guidance, monotonic event guard, and non-destructive over-quota policy (`evaluateOverQuotaAccess`).
  - Pure GST-inclusive/exclusive breakdown & annual savings math (`pricing.ts`).
  - Zero-dependency `RazorpayBillingProvider` (`provider.ts`, `Stripe` interface-ready for Phase 8) + `startCheckoutService`, `cancelSubscriptionService`, `processRazorpayWebhookService`, and `reconcileSubscriptionsService`.
- **Billing API Route Handlers:**
  - `POST /api/webhooks/razorpay` (raw-body HMAC-SHA256 verification, idempotent & monotonic apply).
  - `POST /api/billing/reconcile` (constant-time `CRON_SECRET` Bearer guard, 15-min expiry + Razorpay sync, `ADR-08`).
  - `GET /api/billing/status` (authenticated webhook-activation polling endpoint).
- **Monetization UI & App Wiring (`BILL-01`–`04`):**
  - Public `/pricing` page with Monthly/Annual toggle (~17% savings), GST transparency notice (`OQ-04`), full 13-row feature comparison matrix, and landing page navigation/footer links covering all 5 Razorpay KYC pages (`/pricing`, `/privacy`, `/terms`, `/refund-policy`, `/contact`).
  - Workspace `/settings/billing` page (added to `SETTINGS_NAV_ITEMS`): live plan/status badge (including `Mandate authorized · Activating`, `past_due` 7-day grace, and `cancelled` period-end access), 5 live `<UsageMeter>`s (`ai.messages`, `ai.document_actions`, `finance.csv_import`, `finance.accounts`, `vault.storage_bytes`), over-quota non-destructive warning banner, Razorpay Checkout JS integration + webhook status polling (never trusting client callbacks), cycle-end cancellation `ConfirmDialog`, and Payment History table.
  - Upgraded `<PlanGate>` and `/ai` quota-exhausted banner to link directly to `/settings/billing`.
- **Automated Tests:** `tests/unit/billing-domain.test.ts` (`91.40%` lines across `billing/domain`) and `tests/e2e/phase6-billing-routes.spec.ts`.

### Pending Verification
- Push migrations `0009–0013` to linked Supabase project (`npx supabase db push`), push commits to GitHub Actions CI (`database-rls` pgTAP `0001–0013` + `e2e-smoke` `phase1`–`phase6`), configure Razorpay Test Mode credentials/Plan IDs for live sandbox checkout verification, and complete CA/legal review (`OQ-04`, `OQ-05`) before enabling commercial payments.

---

## `v0.5.0-phase5` (2026-12-26 — Phase 5 ORBIT AI)

### Added
- **Database Migration & pgTAP Suite (`0012_ai.sql`, `ADR-02`, `ADR-10`, `ADR-13`):**
  - 6 RLS-enforced AI tables: `ai_conversations`, `ai_messages` (append-only, skipped when `ai_history_enabled = false`), `ai_action_proposals` (direct `UPDATE` revoked from `authenticated` per `ADR-10`/`ADR-13`), `ai_insights` (weekly/monthly reports), `ai_usage_logs` (content-free cost & token telemetry), and `ai_memories` (strictly gated by `user_settings.ai_memory_enabled`).
  - Atomic state-machine RPCs (`claim_ai_proposal` with `FOR UPDATE` + `executing` lock + idempotent `already_confirmed`, `finalize_ai_proposal` with `actor = 'ai'` audit logging, `reject_ai_proposal`), data erasure RPCs (`clear_document_ai_data`, `delete_all_ai_data` preserving underlying Vault document rows), and `private.expire_ai_proposals()` (+ optional 5-minute `pg_cron` schedule).
  - Added 14-assertion pgTAP suite (`supabase/tests/0012_ai_rls.test.sql`) testing 5-actor isolation, composite FKs, direct-`UPDATE` rejection, atomic claim/confirm/idempotency, gated memories, and full AI erasure.
- **Controlled AI Gateway, Safety & Scope-Gated Tooling (`src/lib/ai/**`, `src/features/ai/**`):**
  - Provider-agnostic OpenAI-compatible client (`src/lib/ai/provider.ts`, zero extra npm dependencies, 30 s timeout, mock provider injection for tests) + minimal profile context builder (`src/lib/ai/context.ts`) + versioned prompts (`orbit-ai-v1.0.0`).
  - Prompt-injection & safety guard (`src/features/ai/domain/safety.ts`): `<untrusted_user_data>` tag breakout escaping, refusal of raw SQL / secret exfiltration / RLS-bypass / cross-user escape, financial & medical non-advice disclaimers, and Markdown link/image sanitization.
  - **18 scope-gated tools** strictly filtered by `user_settings.ai_access_*` (Journal off by default) calling existing RLS-scoped services: 12 read tools (Finance, Planner, Growth, Career, Notes, Documents, Journal) + all 6 write proposal tools (`propose_transaction`, `propose_tasks`, `propose_event`, `propose_note`, `propose_budget_adjustment`, `propose_habit_log`).
  - Hard rate limits (`10/min`, `100/day`), monthly `consume_usage('ai.messages' | 'ai.document_actions')` with automatic `internal_refund_usage` on upstream provider failures, and content-free `ai_usage_logs`.
- **Natural-Language Transaction Workflow (`AI-03`) & Document AI (`VLT-09`):**
  - `POST /api/ai/nl-transaction` supporting LLM structured extraction + deterministic Indian/English/Hinglish local parser fallback (`₹`, `Rs.`, `450/-`, `2.5k`, `1.2L`, `"kal 200 ka petrol"`, history-aware category suggestion) routing into editable `propose_transaction` preview cards and idempotent `client_id = proposal_id` writes with `source = 'ai'`.
  - `POST /api/ai/documents/[id]` with zero-dependency server-side text extraction (`txt`/`md`/`csv`/`docx`/`pdf`), map-reduce summarization, key-fact extraction, cited Q&A passages, **"Convert summary to note"** (`propose_note` with `sourceDocumentId`), and zero-quota AI data clearing.
- **UI & Cross-Module Integration (`AI-01`–`09`, `DASH-08`, `VLT-09`):**
  - Complete `/ai` workspace (first-use consent & per-domain scope gate, conversation list/rename/delete, Delete All AI Data, `<UsageMeter>` quotas, starter prompts, NL transaction drafter, interactive `<AiProposalCard>` previews for all 6 write types, Plus+/Pro Weekly & Monthly Reviews tab).
  - Live `<ContextualAiPanel>` inside desktop `AppShell` drawer, `<DocumentAiPanel>` inside `/vault/documents/[id]`, **Delete ORBIT AI Data** card inside `/settings/data`, and latest saved AI review snippet inside `/dashboard` Weekly Insights (`DASH-08`).
- **Automated Verification Suites:**
  - `tests/unit/ai-safety-and-domain.test.ts` (46-prompt red-team + benign control matrix, scope isolation, untrusted-data escaping, Markdown sanitization, doc Q&A ranking, category suggestion, entity resolution).
  - `tests/unit/ai-nl-transaction-eval.test.ts` (100-phrase Indian & International NL transaction benchmark verified ≥ 90% field accuracy).
  - `tests/e2e/phase5-ai-routes.spec.ts` (unauthenticated `/ai` redirect & `401` API guards).

### Pending Verification
- Push Phase 4–5 migrations (`0009–0012`) to linked Supabase project (`npx supabase db push`) and push commits to GitHub to run CI `database-rls` (pgTAP `0001–0012`) and `e2e-smoke` (`phase1`–`phase5`).

---

## `v0.4.0-phase4` (2026-12-26 — Phase 4 Personal Knowledge & Career)

### Added
- **Database Migrations & pgTAP Suites (`0009–0011`, `ADR-02`, `ADR-08`, `ADR-13`):**
  - `0009_documents_and_storage.sql`: `document_folders` (depth ≤ 5 + cycle guard), `documents` (`ADR-13` direct `INSERT`/`DELETE` revoked from `authenticated`, column-restricted `UPDATE`, strict MIME allowlist forbidding SVG/HTML), `transaction_attachments` (`FIN-15`), `export_jobs` (select-only for `authenticated`), deferred FK `notes.source_document_id -> documents(id, user_id)`, `user_storage_usage()` RPC, `private.cleanup_pending_uploads()`, and conditional private Supabase Storage buckets (`vault`, `avatars`, `exports`) with read-only own-folder policies.
  - `0010_career.sql`: `skills`, `skill_logs` (trigger maintaining `skills.last_practiced_on`), `projects` (HTTPS URL check), `project_milestones`, `project_skills`, `project_attachments`, `certifications` (`expires_on >= issued_on`), `interview_records`, deferred FKs (`tasks.project_id`, `goal_milestones.skill_id`, `reminders.certification_id`), and updated `private.dispatch_reminders()` handling `certification_expiry` notifications.
  - `0011_journal.sql`: `journal_entries` (multiple entries/day, optimistic concurrency `revision`, FTS, RLS) and extended `public.search_workspace()` covering `tasks`, `goals`, `notes`, `transactions`, `documents` (`ready`), `projects`, `skills`, and strictly opt-in `journal` (enforced inside SQL via `user_settings.include_journal_in_search = true`).
  - Added 32 pgTAP assertions across `supabase/tests/0009_documents_rls.test.sql` (12), `0010_career_rls.test.sql` (12), and `0011_journal_rls.test.sql` (8).
- **Vault Documents & Private Storage (`VLT-06`..`08`, `FIN-15`):**
  - Routes `/vault/documents`, `/vault/documents/[id]`, and BFF download handler `GET /api/vault/documents/[id]/download` (RLS ownership check + 60-second signed private URL).
  - Signed-upload-token flow with server-side magic-byte sniffing (`verifyMagicBytesForMime` rejecting spoofed HTML/SVG/null-byte files), SHA-256 checksums, storage quota `<UsageMeter>`, folder hierarchy, text/Markdown inline preview, and receipt/attachment pickers on `/finance/transactions/[id]` (`FIN-15`) and `/career/projects/[id]`.
  - Updated account deletion (`src/features/auth/server/account-deletion.ts`) to purge user storage objects across `vault`, `avatars`, and `exports` before `auth.admin.deleteUser`.
- **Career & Skills (`/career/**`, `CAR-01`..`07`):**
  - Overview (`/career` with stats, expiring certification alerts, active projects, top skills, upcoming interviews, Learning Roadmap goals, and private Vault **Resumes** section), Skills (`/career/skills` with 1–5 proficiency & practice logging), Projects (`/career/projects` + `/career/projects/[id]` with milestones, Planner task linking, skill tagging, portfolio filter & Vault attachments), Certifications (`/career/certifications` with automatic 30-day expiry reminders & linked Vault credentials), and Interviews (`/career/interviews` stage pipeline synced directly onto `/planner/calendar`).
  - Linked Growth Goal milestones (`goal_milestones.skill_id`) to Career skills on `/growth/goals/[id]` (`CAR-05`).
- **Private Journal (`/journal/**`, `JRN-01`..`05`):**
  - Entries list (`/journal` with privacy status banner, search/mood/favorite filters, preview-hiding compliance), lossless Markdown editor (`/journal/[id]` reusing `<MarkdownPreview>` with Write/Split/Preview, 5-point neutral mood scale, tags, 1-second debounced autosave & revision conflict dialog), 42-day Monday-first Calendar (`/journal/calendar`), and Export (`GET /api/journal/export?format=json|md-zip` using zero-dependency PKZIP writer `src/lib/utils/zip.ts`).
- **Full Account Data Export (`AUTH-08`, `ADR-08` Phase 4 slice) & Cross-Module Integrations:**
  - `POST /api/account/export` (rate-limited `3/hr`) + `GET /api/account/export/[jobId]` (15-min signed redirect) + interactive Settings → Data & Account export UI (`/settings/data`).
  - Upgraded `/dashboard` with configurable `Career Development` and privacy-safe `Recent Journal Entries` widgets, upgraded `/analytics` with live Career & Skill metrics, updated `⌘K` Global Search across all Phase 4 entities, and added public KYC/DPDP draft pages `/refund-policy` and `/contact`.

### Pending Verification
- Push Phase 4 migrations `0009–0011` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `database-rls` (pgTAP `0001–0011`) and `e2e-smoke` (`phase1-smoke`, `phase2-routes`, `phase3-finance-routes`, `phase4-routes`).

---

## `v0.3.0-phase3` (2026-12-26 — Phase 3 Personal Finance)

### Added
- **Database Migration & pgTAP Suite (`0008_finance.sql`, `ADR-02`, `ADR-07`, `ADR-08`):**
  - 13 RLS-enforced tables (`finance_accounts`, `finance_categories`, `import_batches`, `import_previews`, `recurring_transaction_rules`, `transactions`, `account_transfers`, `budgets`, `budget_lines`, `savings_goals`, `savings_contributions`, `loans`, `loan_payments`) with composite ownership/currency/kind FKs and `NUMERIC(19,4)` money storage (`D-003`).
  - Applied deferred FK `user_settings.default_account_id -> finance_accounts(id, user_id)` (`ADR-02`), updated `private.handle_new_user()` to seed 14 default finance categories (including `Loan & EMI` marked `is_debt_repayment = true`), and backfilled existing profiles idempotently.
  - Added integrity triggers (currency/category-kind immutability, `opening_balance_date` forward-move guard `F-33`, transaction/transfer date ≥ opening date, savings net floor ≥ 0, loan outstanding floor ≥ 0), automatic `public.audit_logs` triggers on `transactions`, `account_transfers`, and `loan_payments`, authoritative `SECURITY INVOKER` views/RPCs (`account_balances`, `finance_period_summary`, `finance_category_breakdown`, `finance_monthly_trend`, `budget_status`, `savings_goal_status`, `loan_status`, `record_loan_payment`, `bulk_delete_transactions`, `bulk_recategorize_transactions`, `delete_import_batch`), hourly recurring materializer `private.materialize_recurring_transactions()`, and extended `public.search_workspace()` to search transactions.
  - Added 20-assertion pgTAP suite (`supabase/tests/0008_finance_rls.test.sql`) and shared golden calculation vectors (`tests/fixtures/finance/vectors.json`, `D-031`).
- **Pure Decimal Finance Engine (`src/features/finance/domain/**`):** Zero-float `decimal.js` calculation mirrors (`99.31%` line coverage), RFC-4180 CSV parser/exporter (`87.39%` line coverage) supporting Indian bank dual `Withdrawal`/`Deposit` columns, pure SHA-256 duplicate fingerprinting, Indian Financial Year (`Apr 1 – Mar 31`) analytics presets, and CWE-1236 Excel formula-injection neutralization.
- **Complete Finance Workspace (15 App Router routes + 2 API Route Handlers):**
  - Overview (`/finance`), Accounts (`/finance/accounts`, `/finance/accounts/[id]` unified transactions + transfers ledger, credit-card outstanding display), Transactions (`/finance/transactions` with keyset pagination, filtered per-currency totals, bulk recategorize/delete, duplicate, transfers section, `/finance/transactions/[id]` with `audit_logs` timeline), Budgets (`/finance/budgets`, `/finance/budgets/[id]`, Copy to Next Month, excluded other-currency count flag), Savings Goals (`/finance/savings`, `/finance/savings/[id]`), Loans & EMIs (`/finance/loans`, `/finance/loans/[id]` with atomic principal/interest/fees + same-currency linked expense tx), Recurring Bills (`/finance/recurring` with one-click Confirm & Skip), Categories (`/finance/categories`), CSV Import (`/finance/import` via `POST /api/finance/import/preview` + `import_previews` + monthly `finance.csv_import` quota + 24h Undo), CSV Export (`GET /api/finance/transactions/export` UTF-8 BOM), and Finance Analytics (`/finance/analytics` with Indian FY & Exclude Debt Repayment toggle).
- **Cross-Module Integration:** Live `Financial Overview` widget on `/dashboard` (`DASH-02`), live Financial Summary on `/analytics` (`ANL-01` v1), optional first finance account setup in `/onboarding` (`ONB-01` v2), transactions in `⌘K` Global Search, restored strict `src/types/database.ts` (`0001–0008`), and safer atomic `npm run db:types` script in `package.json`.

### Pending Verification
- Push Phase 3 migration `0008_finance.sql` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `database-rls` (pgTAP `0001–0008`) and `e2e-smoke` (`phase1-smoke`, `phase2-routes`, `phase3-finance-routes`).

---

## `v0.2.0-phase2` (2026-12-26 — Phase 2 Core Workspace)

### Added
- **Database Migrations & pgTAP Suites (`0004–0007`, `ADR-02`, `ADR-13`):**
  - `0004_growth.sql`: `goals`, `goal_milestones`, `habits` (with `last_reminded_on`), `habit_logs` (timezone-aware date trigger), composite FKs, and strict RLS.
  - `0005_planning.sql`: `tasks`, `subtasks`, `calendar_events`, `calendar_event_exceptions`, `reminders`, `notifications` (`ADR-13` select/delete + `read_at`-only update), `focus_sessions`, `planning_reviews`, and `planning_review_tasks` join table (`F-26`).
  - `0006_notes.sql`: `note_folders` (depth ≤ 5 + cycle trigger), `notes` (optimistic concurrency `revision`), and `note_versions` (`ADR-13` select-only + ≥ 5 min snapshot cooldown keeping newest 50).
  - `0007_search_v1_and_reminders_cron.sql`: `SECURITY INVOKER` `search_workspace` RPC + `private.dispatch_reminders()` (with optional `pg_cron` schedule).
- **Dashboard v1 (`/dashboard`) & Analytics v0 (`/analytics`):** Contextual local greeting, live summary stats, configurable/reorderable widgets persisted to `user_settings.dashboard_layout`, shared Quick-Add dialog (`+`), and rule-based Weekly Insights citing exact real numbers.
- **Planner (`/planner/**`):** Today, Upcoming (14d), Tasks (`all`/`overdue`/`completed` + search/priority filters), Task detail (subtasks, recurrence rules, goal linking, reminders), Kanban Board (drag-and-drop + keyboard Left/Right/Up/Down persisting fractional `sort_key`), Month/Week/Day Calendar (DST-safe recurrence expansion + single-occurrence exceptions), persistent Focus Timer (`PLAN-10`), and Daily Plan / Weekly Review (`PLAN-09`).
- **Growth (`/growth/**`):** Non-punitive Habits board (daily, N/week, specific weekdays, Done/Count+/Skip/Undo), Habit detail (12-week heatmap, current/best streak, 30-day consistency, neutral weekday missed-day breakdown), Goals (milestones/numeric/tasks/manual progress modes, reorderable milestones, Markdown reflections), and Growth Analytics.
- **Vault Notes (`/vault/notes/**`):** Nested folders (≤ 5 levels), full-text search with snippets, resolved `D-013` lossless Markdown editor (Write/Split/Preview, formatting toolbar, clickable checklists, zero `dangerouslySetInnerHTML`), 1-second debounced autosave with optimistic-concurrency conflict resolution dialog, and revision history restore.
- **Global Platform (`SET-02`, `SET-04`, `SET-07`):** `⌘K` / `Ctrl+K` Global Search command palette across tasks, goals, and notes; Top-bar Notification Bell popover + `/notifications` history + `/settings/notifications` preferences.

### Pending Verification
- Push Phase 2 migrations `0004–0007` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `database-rls` (pgTAP `0001–0007`) and `e2e-smoke` (`phase1-smoke` + `phase2-routes`).

---

## `v0.1.0-phase1` (2026-12-26 — Phase 1 Foundation)

### Added
- **Project & Stack (`ADR-09`):** Scaffolded Next.js `16.5.3` (App Router, `src/proxy.ts`), React `19.3.1`, TypeScript `6.0.3` strict mode, Tailwind CSS `4.3.5`, ESLint `10.17.0` with architectural layer & admin-allowlist import boundaries, Prettier, Vitest `5.1.2`, and Playwright `1.66.1`.
- **Design System & Step 2 Workbench (`ADR-14`):** Centralized OKLCH light/dark semantic tokens (`src/config/tokens.ts`, `src/app/globals.css`) with automated WCAG 2.2 AA contrast verification, zero-FOUC server-cookie + `<meta name="color-scheme">` theme switching, native `<dialog>` `ConfirmDialog`, accessible UI primitives, and interactive `/design-system` workbench.
- **Responsive App Shell:** Collapsible desktop sidebar, mobile 5-tab bottom navigation + overflow sheet, top bar, contextual AI panel slot, skip link, offline banner, and honest Phase N module shells.
- **Server-Only BFF Auth & Consent Gate (`ADR-03`, `ADR-05`):** `httpOnly: true` cookie enforcement, `src/proxy.ts` session refresh & protection, `/login`, `/signup` (separate 18+, Terms, Privacy checkboxes), `/verify-email`, `/auth/confirm`, `/auth/callback`, `/forgot-password`, `/reset-password`, `/onboarding/consent`, `/onboarding`, and `/settings/{profile,appearance,privacy,security,data}` (including password-verified account deletion).
- **Database Migrations & pgTAP Suite (`ADR-02`, `ADR-04`, `ADR-13`):** `0001_extensions_and_helpers.sql`, `0002_identity.sql`, `0003_saas_core.sql`, local native-Postgres `_local_auth_stub.sql`, dev `seed.sql`, and pgTAP RLS + direct-PostgREST + quota-overflow + non-cascading payment anonymization test suites.
- **Shared Infrastructure:** `defineAction()`, `lib/entitlements` + `<PlanGate>`, `lib/money` (`decimal.js`), `lib/dates` (`@date-fns/tz`), `pino` redacted logger, `lib/env.ts`, static-only PWA (`manifest.ts`, `public/sw.js`, `/offline`), and GitHub Actions CI (`.github/workflows/ci.yml`).

### Known Pending Host Verification
- Local NTFS environment compatibility (symlinks, `chmod`, native `inotify`, Next.js `16.5.3` Turbopack dev server + `47ms–449ms` HMR, lint, typecheck, `32/32` Vitest tests, and `next build`) is verified in-place at `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`. Remaining host steps to close Phase 1: apply local Git NTFS settings, link Hosted Supabase Dev (`orbit-dev`) + `npx supabase db push`, and push to GitHub to run CI (`database-rls` pgTAP + `e2e-smoke`) ([dev-environment-setup.md](../architecture/dev-environment-setup.md)).
