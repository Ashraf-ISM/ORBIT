# ORBIT — Architecture & Product Decision Register (Phase 0 Review)

| Field | Value |
|---|---|
| Status | **Approved Baseline (Core ADRs Approved · Domain ADRs Deferred)** |
| Last updated | 2026-12-26 |
| Canonical Log | [docs/product/decisions.md](../product/decisions.md) · [docs/product/open-questions.md](../product/open-questions.md) |
| Companion | [phase-0-readiness-review.md](./phase-0-readiness-review.md) · [implementation-blockers.md](./implementation-blockers.md) |

All Phase 0 core architectural decisions (`ADR-01`–`ADR-06`, `ADR-09`, `ADR-13`, `ADR-14`) have been reviewed and approved by the project owner on 2026-12-26 and applied across the documentation suite. Phase-specific domain decisions (`ADR-07`, `ADR-08`, `ADR-10`, `ADR-11`, `ADR-12`) remain intentionally **deferred** until their respective development phases.

---

## Part 1 — Recovery Status of Historical `D-*` and `OQ-*` References

All previously dangling references from the initial Phase 0 drafts have been formally recorded and reconciled in:
- [docs/product/decisions.md](../product/decisions.md) (`D-001`, `D-002`, `D-003`, `D-007`, `D-012`, `D-013`, `D-014`, `D-029`, `D-030`, `D-031`; unused historical slots explicitly retired).
- [docs/product/open-questions.md](../product/open-questions.md) (`OQ-01` through `OQ-10` with owners and deadlines).

---

## Part 2 — Phase 0 Review ADRs (`ADR-01` – `ADR-14`)

### ADR-01 — Local Development Environment
- **Status:** **APPROVED (AMENDED 2026-12-26) — NTFS In-Place + Hosted Supabase + GitHub Actions CI**
- **Decision:**
  - **Preserve the existing repository directory** on the NTFS drive (`/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`, `ntfs3`, `27 GiB` free) due to tight Ubuntu `ext4` storage (`6.8 GiB` free, `94%` used). Do **not** require moving the repository to `ext4`.
  - Empirical audit (`2026-12-26`) confirmed `ntfs3` supports POSIX symlinks (`node_modules/.bin/*`), hardlinks, `chmod 644/755`, direct script execution, case-sensitivity, Next.js `[id]`/`(group)`/`@slot` routes, native `inotify` (`fs.watch`), and Next.js `16.5.3` Turbopack dev server + hot reload (`47ms–449ms`, no polling required).
  - Apply lightweight workarounds: `git config --local core.filemode false` + `core.autocrlf input` + `core.quotepath false`, never use `:` (or Windows-reserved chars) in filenames, redirect npm cache (`npm config set cache`) and optional Playwright browser binaries (`PLAYWRIGHT_BROWSERS_PATH`) to an external NTFS cache directory, and prune build outputs via `npm run clean`.
  - Use a dedicated **Hosted Supabase Development project** (`orbit-dev`, `ap-south-1` Mumbai) as the primary database, managed via project-local `npx supabase` (`supabase@3.8.0`).
  - Use **GitHub Actions CI (`ubuntu-latest`)** as the primary automated runner for ephemeral Supabase migrations + `supabase test db supabase/tests/*.test.sql` (pgTAP RLS), linting, typechecking, unit tests, builds, and Playwright E2E/axe tests. Local Playwright browsers and local native PostgreSQL remain optional.
  - **Do NOT install or run Docker** unless explicitly required later.
- **Documentation:** [dev-environment-setup.md](../architecture/dev-environment-setup.md), [06-software-architecture.md](../architecture/06-software-architecture.md), [12-roadmap.md](../product/12-roadmap.md), [13-test-strategy.md](../architecture/13-test-strategy.md), [14-risk-register.md](../product/14-risk-register.md).

---

### ADR-02 — Database Migration Sequencing & Cross-Module Foreign Keys
- **Status:** **APPROVED — Phase-Ordered Migrations with Deferred FKs & Finance Backfill** *(2026-12-26)*
- **Decision:** Order migrations chronologically by phase (`0001–0003` P1, `0004–0007` P2, `0008` P3, `0009–0011` P4, `0012` P5) with `growth` (`0004`) before `planning` (`0005`), deferred `ALTER TABLE` foreign keys for later-phase links, and an idempotent `finance_categories` backfill in `0008_finance` alongside updating `private.handle_new_user()`. All migrations must execute cleanly from an empty database.
- **Documentation:** Applied in [07-database-schema.md](../database/07-database-schema.md#9-migration-plan-phase-ordered--adr-02) and [12-roadmap.md](../product/12-roadmap.md).

---

### ADR-03 — Authentication Cookie Model
- **Status:** **APPROVED — Server-Only BFF with `httpOnly: true` Cookies** *(2026-12-26)*
- **Decision:** Remove `lib/supabase/browser.ts` completely. Route all auth, reads, mutations, and signed-URL issuance through Next.js server endpoints (`createServerClient` only) enforcing `httpOnly: true; Secure; SameSite=Lax`. Direct browser uploads to Storage use short-lived signed upload tokens only. Phase 1 tests must verify session refresh (`src/proxy.ts`), logout, OAuth `/auth/callback`, and protected routes.
- **Documentation:** Applied in [06-software-architecture.md](../architecture/06-software-architecture.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md#5-authentication-server-only-bff--adr-03--adr-05), [13-test-strategy.md](../architecture/13-test-strategy.md).

---

### ADR-04 — Tax Retention vs Account Erasure
- **Status:** **APPROVED AS ARCHITECTURAL DIRECTION — SUBJECT TO LEGAL REVIEW** *(2026-12-26)*
- **Decision:** Architecturally separate personal account data from legally required financial/payment records: `subscriptions.user_id` and `payments.user_id` use `ON DELETE SET NULL` with `anonymized_user_hash` stamped during account deletion (matching `private.account_deletions.user_hash`), while RLS prevents `authenticated` from seeing `user_id IS NULL` rows.
- **Mandatory condition:** **Do not claim statutory compliance** until exact retention periods, fields, and legal obligations are verified by qualified Indian legal/tax counsel (`OQ-05`).
- **Documentation:** Applied in [07-database-schema.md](../database/07-database-schema.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [open-questions.md](../product/open-questions.md).

---

### ADR-05 — OAuth Signup & Legal Consent
- **Status:** **APPROVED — Nullable Consent Columns + Mandatory Server-Side Consent Gate** *(2026-12-26)*
- **Decision:** `profiles.age_confirmed_at`, `terms_accepted_at`, and `privacy_accepted_at` are nullable initially so OAuth (`AUTH-09`) does not fail in `handle_new_user()`. Terms of Service and Privacy Policy consents are kept **separate** and versioned (`terms_version`, `privacy_version`), recorded via `accept_terms()`, and enforced by a mandatory server-side `/onboarding/consent` gate in `(workspace)/layout.tsx` and `defineAction`.
- **Documentation:** Applied in [07-database-schema.md](../database/07-database-schema.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [09-api-and-server-actions.md](../api/09-api-and-server-actions.md), [04-information-architecture.md](../product/04-information-architecture.md), [02-feature-breakdown-and-user-stories.md](../product/02-feature-breakdown-and-user-stories.md).

---

### ADR-06 — Private Beta Before Monetization
- **Status:** **APPROVED** *(2026-12-26)*
- **Decision:** Release **R1 Private Beta** (≤ 200 users) after Phase 5 + Phase 7a security hardening; implement **Phase 6 Monetization** + Phase 7b launch hardening afterwards for **R2 Public Launch**. Do not add payment complexity before core product validation.
- **Documentation:** Applied in [12-roadmap.md](../product/12-roadmap.md) and [backlog-and-checklist.md](../product/backlog-and-checklist.md).

---

### ADR-07 — Finance Domain Rules & Indian Market Enhancements
- **Status:** **RESOLVED & IMPLEMENTED IN PHASE 3** *(2026-12-26)*
- **Decision:**
  1. **Account archiving:** Archiving (`is_active = false`) is permitted even with non-zero balances; Liquid Position and Net Worth sum active accounts only, while archived ledgers remain viewable under `/finance/accounts/[id]`.
  2. **Transfers:** Stored in `public.account_transfers`, merged chronologically with transactions on account ledgers, and strictly excluded from income/expense/budget/savings-rate analytics.
  3. **Manual recurring bills:** Rules with `auto_post = false` support both idempotent `confirmDueOccurrenceAction` and `skipDueOccurrenceAction` (advancing `next_occurrence_date`).
  4. **Loan payment linked expense:** `record_loan_payment` RPC enforces matching loan and account currency via composite FK `transactions(account_id, user_id, currency)` and defaults UI selection to `Loan & EMI` (`is_debt_repayment = true`).
  5. **Indian market enhancements:** Added **Indian Financial Year (`Apr 1 – Mar 31`)** preset in `/finance/analytics` and dual **Withdrawal / Deposit (Debit / Credit)** column mapping alongside single Amount + `DD/MM/YYYY` / `DD-MM-YYYY` / `YYYY-MM-DD` / `MM/DD/YYYY` date parsing in `/finance/import`.
  6. **Credit-card sign & savings floor:** Negative credit-card balances display as `Card Outstanding = −balance`; savings goal net balance cannot drop below `0` (enforced by PostgreSQL trigger `savings_contrib_assert_nonneg`).

---

### ADR-08 — Vercel Hosting Tier, Serverless Limits & Background Jobs
- **Status:** **RESOLVED & IMPLEMENTED ACROSS PHASES 3, 4 & 6** *(2026-12-26)*
- **Phase 3 implemented decisions:** CSV uploads up to `5 MiB` are processed in dedicated Route Handler `POST /api/finance/import/preview` (avoiding the `1 MiB` Server Action body cap) and persisted durably in RLS-enforced `public.import_previews` (30-min TTL) rather than serverless process memory.
- **Phase 4 implemented decisions:** Full Account Data Export (`AUTH-08`) is handled by `POST /api/account/export` (rate-limited `3/hr`) + `GET /api/account/export/[jobId]` using our zero-dependency PKZIP builder (`src/lib/utils/zip.ts`). It bundles all structured user data (JSON), Markdown Vault notes, and Markdown Journal entries alongside a Vault binary documents manifest (`downloadPath` links) into the private `exports` Storage bucket (24h expiry, 15-minute signed download redirect).
- **Phase 6 implemented decisions:** 15-minute billing reconciliation runs via `private.expire_stale_subscriptions()` (`pg_cron` schedule in `0013_billing.sql` when available) plus constant-time `CRON_SECRET`-authenticated `POST /api/billing/reconcile` (polling Razorpay for stuck pending/overdue subscriptions), working on any hosting tier without forcing premature Vercel Pro upgrades.

---

### ADR-09 — Technology Stack Verification & PWA Strategy
- **Status:** **APPROVED & VERIFIED** *(2026-12-26)*
- **Decision:** Verified live npm registry and peer dependencies on 2026-12-26 and pinned exact mutually compatible versions in `package.json` + `package-lock.json`:
  - **Next.js:** `16.5.3` (App Router, `src/proxy.ts`, Turbopack)
  - **React:** `19.3.1` (`react` + `react-dom`)
  - **Node.js:** `24.22.2` LTS (`.nvmrc`)
  - **TypeScript:** `6.0.3` (pinned `<6.1.0` for `eslint-config-next@16.5.3` peer compatibility)
  - **Tailwind CSS:** `4.3.5` (`@tailwindcss/postcss`)
  - **Supabase:** `@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.121.0`, `supabase@3.8.0` CLI
  - **Testing:** `vitest@5.1.2`, `@testing-library/react@16.3.3`, `axe-core@4.14.1`, `@playwright/test@1.66.1`
  - **PWA:** Static assets + `/offline` Service Worker only (`public/sw.js`) — **never** cache authenticated HTML pages containing per-request CSP nonces.
- **Documentation:** Applied in [06-software-architecture.md](../architecture/06-software-architecture.md) and [dev-environment-setup.md](../architecture/dev-environment-setup.md#step-6--verify-nodejs--current-stable-stack-versions-adr-09-gate).

---

### ADR-10 — AI Scope, Metering, Cost Telemetry & Atomicity
- **Status:** **RESOLVED & IMPLEMENTED IN PHASE 5** *(2026-12-26)*
- **Decision:**
  1. **Atomic `confirmProposal` (`BLK-08`):** `ai_proposal_status` includes `'executing'`; direct `UPDATE` on `public.ai_action_proposals` is revoked from `authenticated`. `public.claim_ai_proposal(p_proposal_id)` atomically locks and transitions `pending → executing` (`already_confirmed` returned idempotently on replays), `transactions` inserts stamp `client_id = proposal_id`, and `finalize_ai_proposal` records `confirmed | failed` + `audit_logs` (`actor = 'ai'`).
  2. **Server-side conversation history:** When `ai_history_enabled = true`, prior turns (≤ 20) are loaded server-side from `public.ai_messages` rather than trusting client-supplied assistant/tool history; when `false`, transient `user`/`assistant` turns are never persisted.
  3. **Content-free `ai_usage_logs`:** Records `(feature_key, model, prompt_version, input_tokens, output_tokens, tool_calls_count, latency_ms, status)` with zero message content even when history is disabled.
  4. **On-demand AI Weekly/Monthly Reviews:** Generated on demand via `generateAiInsightAction`, gated by `ai.weekly_review` (Plus+) / `ai.monthly_report` (Pro), reading pre-computed aggregates strictly from granted scopes and persisting into `public.ai_insights`.
  5. **AI category suggestions (`F-02`):** `suggestFinanceCategory` + `finance_suggest_category` tool rank matching-kind user categories from historical transactions + Indian/English keyword rules under `ai_access_finance`.
  6. **Document AI metering (`VLT-09`):** `POST /api/ai/documents/[id]` (`summarize`, `extract_key_points`, `ask`) checks `ai_access_documents` and consumes `ai.document_actions` (refunded via `internal_refund_usage` on provider error); `clear_summary` and `draft_note` consume zero quota.
  7. **Quota period anchor:** Standardized UTC calendar month (`consume_usage()` + `private.refund_usage()`).
  8. **Provider abstraction:** Zero-dependency OpenAI-compatible HTTP provider (`src/lib/ai/provider.ts`, supports `OPENAI_API_KEY`, optional `OPENAI_BASE_URL`, `OPENAI_MODEL_{CHAT,EXTRACT,SUMMARIZE}`, 30 s timeout, mock injection for tests) + deterministic Indian/English local NL transaction parser fallback.

---

### ADR-11 — Subscription Lifecycle Completeness
- **Status:** **RESOLVED & IMPLEMENTED IN PHASE 6 (CA review still required for `OQ-04` before live commercial billing)** *(2026-12-26)*
- **Decision:**
  1. **Plus → Pro upgrades & interval switches:** Require fresh UPI Autopay / card mandate authorization via Razorpay Checkout (`requiresMandateReauth = true`) and record `replaces_subscription_id` metadata.
  2. **Pro → Plus downgrades & resubscribe overlap guard:** Active Pro users moving to Plus cancel current renewal at cycle end (`cancel_at_period_end = true`) so they keep paid access through `current_period_end` without double-charging; overlapping active/cancelled-cycle checkouts are blocked cleanly in `evaluateCheckoutEligibility()`.
  3. **`subscription.authenticated` UI state:** Tracked via `subscriptions.authenticated_at` so UPI Autopay mandate-authorized checkouts display a clear "Mandate authorized · Activating" status before first capture without granting premature entitlements.
  4. **Full refund revocation & concurrency guard:** `private.apply_billing_event()` locks `subscriptions` rows (`FOR UPDATE`), deduplicates via `billing_events(provider, provider_event_id)`, ignores stale out-of-order timestamps monotonically via `last_provider_event_at`, and expires subscriptions immediately on full `refund.processed`.
  5. **Over-limit downgrade safety:** Never deletes user data on downgrade; `evaluateOverQuotaAccess()` keeps existing files and accounts readable/downloadable/deletable while blocking only new uploads/account creation above limit.
  6. **GST display (`OQ-04`):** Displays transparent 18% GST-inclusive breakdown using `decimal.js` (`computeGstBreakdown`); final commercial prices and GST invoice configuration remain subject to CA confirmation before R2 public billing activation.

---

### ADR-12 — India DPDP Act 2023 Compliance Scope
- **Status:** **DEFERRED — Resolve With Legal Counsel Before R1/R2 (`OQ-06`)** *(Do not prematurely implement)*
- **Pending decisions:** DPDP §14 Right to Nominate field, §5(3) Eighth Schedule privacy-notice languages, inactive-account retention/erasure schedule, and off-site storage backup erasure propagation window. *(Note: separate ToS/Privacy consent checkboxes and 18+ gate are already active under `ADR-05`.)*

---

### ADR-13 — Direct PostgREST Security Hardening
- **Status:** **APPROVED** *(2026-12-26)*
- **Decision:** Revoke direct `INSERT`/`DELETE` on `public.documents` from `authenticated`; isolate `private.rate_limit_hit` and `private.refund_usage` to `service_role`; fix `consume_usage()` (`qty > 0` + pre-upsert `qty <= limit` first-insert guard); restrict `avatars` uploads (server-routed or single fixed path `{uid}/avatar`); make `note_versions` select-only for `authenticated` with ≥ 5-minute snapshot cooldown; enforce direct PostgREST negative tests in pgTAP & integration suites.
- **Documentation:** Applied in [07-database-schema.md](../database/07-database-schema.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [11-subscriptions-and-entitlements.md](../architecture/11-subscriptions-and-entitlements.md), [13-test-strategy.md](../architecture/13-test-strategy.md).

---

### ADR-14 — Companion Documentation & Step 2 Interactive Prototypes
- **Status:** **APPROVED** *(2026-12-26)*
- **Decision:** Created `docs/product/decisions.md`, `docs/product/open-questions.md`, `docs/product/backlog-and-checklist.md`, and `docs/product/known-issues.md`; verified zero broken links across all docs; scheduled Step 2 interactive prototypes as a Phase 1.3–1.4 `/design-system` workbench using real restyled shadcn/ui primitives.
- **Documentation:** Applied across `docs/product/` and [12-roadmap.md](../product/12-roadmap.md).
