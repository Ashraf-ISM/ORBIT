# ORBIT — Test Results & Verification Log

| Field | Value |
|---|---|
| Status | **Active** |
| Last updated | 2026-12-26 |
| Related | [Test Strategy](../architecture/13-test-strategy.md) · [Backlog & Checklist](./backlog-and-checklist.md) · [Known Issues](./known-issues.md) |

This log records only **empirically executed** test runs and verification gates. Unexecuted suites are explicitly marked **Not Run** with their blocking host prerequisites.

---

## Phase 8 — Growth & Expansion Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + React 19 + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings across Phases 1–8. Enforces pure `domain/` boundaries across `automations`, `planner/ics`, `billing/stripe-webhooks`, `finance/fx`, `vault/semantic-search`, `analytics/retention`, and allowlisted `admin.ts` usage (`api/calendar/**`). |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors across all Phase 1–8 modules (including strict `src/types/database.ts` for migrations `0001–0014`). |
| **Vitest Unit & Domain Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **16/16 test files, 105/105 tests passed** (`9.16s`). Overall tracked coverage: **90.48% lines**. Includes `tests/unit/phase8-growth-expansion.test.ts` covering Smart Automations (all 5 triggers), RFC 5545 `.ics` round-trip, Stripe HMAC-SHA256 signature/replay verification & event mapping, documented FX direct/inverse conversion, TF-IDF + synonym semantic search, non-punitive retention digest, and `hi-IN`/`en-IN`/`en-US` i18n formatting. |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `5.4s`, TypeScript `13.8s`, **93 built App Router routes** (92 dynamic routes + `/manifest.webmanifest` + `ƒ Proxy`), including `/settings/automations`, `/settings/integrations`, `/settings/feedback`, `/api/calendar/ics`, `/api/calendar/export`, `/api/webhooks/stripe` — `0` errors, `0` warnings. |
| **Performance & Client Bundle Secret-Leak Gate** | `npm run check:budgets` | **PASS** | `85` JS chunks = **`593.8 KiB` gzip** (`1853.8 KiB` raw, budget ≤ `700.0 KiB`), largest JS = **`72.1 KiB` gzip** (≤ `120.0 KiB`), CSS = **`12.7 KiB` gzip** (≤ `40.0 KiB`), **`0` secret leaks** (now also guarding `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `sk_live_*`). |

#### Phase 8 Domain Coverage (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Gate (≥ 80% lines) |
|---|---|---|---|---|---|
| `src/features/analytics/domain/retention.ts` | 96.15% | 65.62% | 100% | **100%** | PASS |
| `src/features/finance/domain/fx.ts` | 97.29% | 88.46% | 100% | **100%** | PASS |
| `src/lib/i18n/index.ts` | 100% | 90.90% | 100% | **100%** | PASS |
| `src/features/planner/domain/ics.ts` | 95.28% | 72.54% | 100% | **98.98%** | PASS |
| `src/features/billing/domain/stripe-webhooks.ts` | 83.33% | 63.77% | 100% | **89.74%** | PASS |
| `src/features/vault/domain/semantic-search.ts` | 84.54% | 70.93% | 87.50% | **89.13%** | PASS |
| `src/features/automations/domain/engine.ts` | 87.14% | 68.33% | 100% | **89.06%** | PASS |

### Pending Host Push & GitHub Actions CI

| Check | Suite / Command | Status | Action Needed |
|---|---|---|---|
| **Phase 8 Migration `0014_growth_expansion.sql` & pgTAP Suite** | `supabase/migrations/0014_growth_expansion.sql`, `supabase/tests/0014_growth_expansion_rls.test.sql` (17 assertions) | **NOT RUN** | Push migrations `0009–0014` (`npx supabase db push`) and push commits to GitHub Actions CI (`database-rls` runs `0001–0014`). |
| **Playwright Phase 8 Expansion E2E Suite** | `tests/e2e/phase8-expansion.spec.ts` (CI `e2e-smoke` job) | **NOT RUN** | Runs automatically on push to GitHub Actions CI. |

---

## Phase 7 — Hardening & Launch Readiness Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + React 19 + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings across Phases 1–7 (`src/proxy.ts`, `src/lib/security/**`, `src/lib/monitoring/**`, `src/lib/offline/**`, error boundaries, `scripts/check-budgets.mjs`). |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors across all Phase 1–7 modules. |
| **Vitest Unit, CSP Nonce, Redaction & Offline Sync Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **15/15 test files, 97/97 tests passed** (`8.60s`). Overall tracked coverage: **89.73% lines**. Includes `tests/unit/phase7-hardening.test.ts` (10 tests covering cryptographic CSP nonces, production vs dev CSP policies, no-store controls, secret/JWT/PII redaction, Sentry DSN parsing, and IndexedDB outbox queue deduplication, 50-item cap, failure quarantine, retry reset, and removal). |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `1.7s` (clean incremental) / `5.7s` (cold), TypeScript `12.1s`, **73/73 routes** (100% of HTML pages `ƒ` dynamic for per-request CSP nonces + `○ /manifest.webmanifest` + `ƒ Proxy`) built with `0` errors, `0` warnings. |
| **Performance & Client Bundle Secret-Leak Budget Gate** | `npm run check:budgets` (`node scripts/check-budgets.mjs`) | **PASS** | `82` client JS chunks: total **`575.1 KiB` gzip** (`1803.0 KiB` raw, budget ≤ `700.0 KiB`), largest JS chunk **`72.1 KiB` gzip** (`229.3 KiB` raw, budget ≤ `120.0 KiB`), CSS **`12.7 KiB` gzip** (`66.0 KiB` raw, budget ≤ `40.0 KiB`), **`0` secret leaks**. Caught & resolved `P7-SEC-01` (3 server env var names previously shown in client setup banners). |
| **Documentation Integrity & NTFS Safety** | Link verifier + NTFS filename scan | **PASS** | `0` broken Markdown links across all docs; `0` NTFS-illegal filenames. |

#### Phase 7 Hardening Module Coverage (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Gate (≥ 80% lines) |
|---|---|---|---|---|---|
| `src/lib/offline/sync-logic.ts` | 100% | 93.75% | 100% | **100%** | PASS |
| `src/lib/monitoring/redaction.ts` | 95.12% | 91.66% | 100% | **97.14%** | PASS |
| `src/lib/security/csp.ts` | 94.28% | 88.88% | 100% | **96.87%** | PASS |

### Pending Host Push, GitHub Actions CI, Operational & Legal Gates

| Check | Suite / Gate | Status | Action Needed |
|---|---|---|---|
| **Playwright Phase 7 Security Headers & WCAG 2.2 AA Suite** | `tests/e2e/phase7-hardening.spec.ts` (CI `e2e-smoke` job) | **NOT RUN** | Triggered automatically on push to GitHub Actions CI (verifies live per-request CSP nonce rotation, security headers, `/api/health`, `/sw.js`, `404`, and WCAG 2.2 AA axe sweep across 11 routes). |
| **Full Migrations `0001–0013` & pgTAP RLS Suite** | `npx supabase db push` + CI `database-rls` (`supabase/tests/*.test.sql`) | **NOT RUN (0009–0013)** | Restore `.env.example` -> `.env.local`, run `npx supabase db push`, and push commits to GitHub to execute all 4 CI jobs (`quality`, `database-rls`, `e2e-smoke`, `secret-scan`). |
| **Operational & Legal Launch Gates** | Custom SMTP (`R-11`), PITR & Storage restore drill (`R-13`), Razorpay sandbox checkout, DPDP & CA legal reviews (`OQ-04`..`OQ-10`) | **NOT RUN** | Tracked in [Phase 7 Launch Readiness Audit](../reviews/phase-7-launch-readiness-audit.md). |

---

## Phase 6 — SaaS Monetization Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + React 19 + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings across Phases 1–6. Enforces pure `src/features/billing/domain/**`, `ADR-03` BFF-only boundary, `admin.ts` allowlist (`features/billing/server/**`, `api/webhooks/**`, `api/billing/**`), and React 19 Compiler purity rules. |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors across all Phase 1–6 modules (including strict `src/types/database.ts` for migrations `0001–0013`). |
| **Vitest Unit, Webhook HMAC, State-Machine & Pricing Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **14/14 test files, 87/87 tests passed** (`7.32s`). Overall tracked coverage: **89.22% lines**. Includes `tests/unit/billing-domain.test.ts` (constant-time HMAC-SHA256 webhook & checkout verification, paise→Decimal parsing, all 11 Razorpay event transitions, monotonic stale-event guard, resubscribe overlap guard, Plus→Pro mandate re-auth, Pro→Plus safe downgrade, full refund revocation, over-quota non-destructive policy, GST & annual savings calculations). |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `6.5s`, TypeScript `12.3s`, **73/73 routes** (including public `/pricing`, `/settings/billing`, `POST /api/webhooks/razorpay`, `POST /api/billing/reconcile`, `GET /api/billing/status`) + `Proxy (Middleware)` + `/manifest.webmanifest` built with `0` errors, `0` warnings. |

#### Phase 6 Billing Domain Coverage (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Gate (≥ 80% lines) |
|---|---|---|---|---|---|
| `src/features/billing/domain/pricing.ts` | 94.73% | 95.74% | 100% | **100%** | PASS |
| `src/features/billing/domain/webhooks.ts` | 87.93% | 84.28% | 100% | **92.30%** | PASS |
| `src/features/billing/domain/state-machine.ts` | 81.81% | 77.35% | 100% | **83.33%** | PASS |

### Pending Push to Supabase, Razorpay Sandbox & GitHub Actions CI

| Check | Suite / Command | Status | Action Needed |
|---|---|---|---|
| **Phase 6 Migration `0013_billing.sql` & pgTAP Suite** | `supabase/migrations/0013_billing.sql`, `supabase/tests/0013_billing_rls.test.sql` (15 assertions) (`npx supabase db push` + CI `database-rls` job) | **NOT RUN** | Push migrations `0009–0013` to linked Supabase project (`npx supabase db push`) and push commits to GitHub to run CI `supabase db reset && supabase test db supabase/tests/*.test.sql`. |
| **Playwright Phase 6 Pricing & Billing Guards** | `tests/e2e/phase6-billing-routes.spec.ts` (CI `e2e-smoke` job) | **NOT RUN** | Triggered automatically on push to GitHub Actions CI. |
| **Live Razorpay Sandbox End-to-End Checkout** | Manual test mode upgrade → signed webhook → cancel (`11-subscriptions-and-entitlements.md §8`) | **NOT RUN** | Requires provisioning Razorpay Test Mode API keys, webhook secret, and Plan IDs in `.env.local` & `plan_prices`. |

---

## Phase 5 — ORBIT AI Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + React 19 + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings across Phases 1–5. Enforces pure `src/features/ai/domain/**`, `ADR-03` BFF-only boundary, `admin.ts` allowlist, and React 19 Compiler purity rules. |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors across all Phase 1–5 modules (including strict `src/types/database.ts` for migrations `0001–0012`). |
| **Vitest Unit, 46-Prompt Red-Team Safety & 100-Phrase NL Transaction Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **13/13 test files, 80/80 tests passed** (`7.89s`). Overall tracked coverage: **89.02% lines**. Includes `tests/unit/ai-safety-and-domain.test.ts` (30 injection/SQL/secret-leak/bypass/scope-escape refusal prompts + 10 finance/medical advice disclaimer prompts + 6 benign controls, untrusted-data tag escaping, Markdown link/image sanitization, scope tool filtering, doc chunking/Q&A ranking, category suggestion, entity resolution, proposal schemas) and `tests/unit/ai-nl-transaction-eval.test.ts` (100 Indian/English/Hinglish phrases verified ≥ 90% field extraction accuracy). |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `4.9s`, TypeScript `11.1s`, **68/68 routes** (including `/ai`, `POST /api/ai/chat`, `POST /api/ai/nl-transaction`, `POST /api/ai/documents/[id]`) + `Proxy (Middleware)` + `/manifest.webmanifest` built with `0` errors, `0` warnings. |

#### Phase 5 AI Domain Coverage (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Gate (≥ 80% lines) |
|---|---|---|---|---|---|
| `src/features/ai/domain/safety.ts` | 100% | 86.66% | 100% | **100%** | PASS |
| `src/features/ai/domain/scopes.ts` | 100% | 100% | 100% | **100%** | PASS |
| `src/features/ai/domain/category-suggest.ts` | 88.09% | 66.66% | 85.71% | **94.28%** | PASS |
| `src/features/ai/domain/documents-text.ts` | 88.88% | 75.75% | 88.88% | **93.75%** | PASS |
| `src/features/ai/domain/nl-transaction.ts` | 86.95% | 70.05% | 75.00% | **90.24%** | PASS |

### Pending Push to Supabase & GitHub Actions CI

| Check | Suite / Command | Status | Action Needed |
|---|---|---|---|
| **Phase 5 Migration `0012_ai.sql` & pgTAP Suite** | `supabase/migrations/0012_ai.sql`, `supabase/tests/0012_ai_rls.test.sql` (14 assertions) (`npx supabase db push` + CI `database-rls` job) | **NOT RUN** | Push migrations `0009–0012` to linked Supabase project (`npx supabase db push`) and push commits to GitHub to run CI `supabase db reset && supabase test db supabase/tests/*.test.sql`. |
| **Playwright Phase 5 Route & API Guards** | `tests/e2e/phase5-ai-routes.spec.ts` (CI `e2e-smoke` job) | **NOT RUN** | Triggered automatically on push to GitHub Actions CI. |

---

## Phase 4 — Personal Knowledge & Career Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + React 19 + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings across Phases 1–4. Enforces pure `domain/` modules, `ADR-03` BFF-only boundary, `admin.ts` allowlist (`storage.ts`, `account-deletion.ts`, `api/account/export/**`), and React 19 Compiler purity rules. |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors across all Phase 1–4 modules (including strict `src/types/database.ts` for migrations `0001–0011`). |
| **Vitest Unit, Domain & A11y Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **11/11 test files, 68/68 tests passed** (`20.60s`). Overall tracked coverage: **88.1% lines**. Includes `tests/unit/phase4-domains.test.ts` (magic-byte sniffing rejecting spoofed HTML/SVG, storage quota state, PKZIP archive builder, Career skill gap/project progress/certification expiry/reminder scheduling, Journal 42-day calendar & Markdown ZIP builder). |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `6.4s`, TypeScript `13.4s`, **66/66 routes** (Vault Documents, Career & Skills, Private Journal, Account Export & Journal Export APIs, public draft `/refund-policy` & `/contact`) + `Proxy (Middleware)` + `/manifest.webmanifest` built with `0` errors, `0` warnings. |

#### Phase 4 Domain Coverage (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Gate (≥ 80% lines) |
|---|---|---|---|---|---|
| `src/features/vault/domain/files.ts` | 95.31% | 88.57% | 100% | **98.14%** | PASS |
| `src/features/career/domain/progress.ts` | 92.15% | 68.42% | 100% | **97.56%** | PASS |
| `src/features/journal/domain/journal.ts` | 100% | 64.28% | 100% | **100%** | PASS |

### Pending Push to `orbit-dev` & GitHub Actions CI

| Check | Suite / Command | Status | Action Needed |
|---|---|---|---|
| **Phase 4 Migrations `0009–0011` & pgTAP Suites** | `supabase/migrations/0009_documents_and_storage.sql`, `0010_career.sql`, `0011_journal.sql`; `supabase/tests/0009_documents_rls.test.sql` (12 assertions), `0010_career_rls.test.sql` (12 assertions), `0011_journal_rls.test.sql` (8 assertions) (`npx supabase db push` + CI `database-rls` job) | **NOT RUN** | Push `0009–0011` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `supabase db reset && supabase test db supabase/tests/*.test.sql`. |
| **Playwright Phase 4 Route & API Guards** | `tests/e2e/phase4-routes.spec.ts` (CI `e2e-smoke` job) | **NOT RUN** | Triggered automatically on push to GitHub Actions CI. |

---

## Phase 3 — Personal Finance Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + React 19 + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings across Phases 1–3. Enforces pure `src/features/finance/domain/**`, `ADR-03` BFF-only boundary, `admin.ts` allowlist, and React 19 Compiler purity rules. |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors across all Phase 1–3 modules (including restored strict `src/types/database.ts` for migrations `0001–0008`). |
| **Vitest Unit, Finance Golden Vectors & A11y Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **10/10 test files, 60/60 tests passed** (`3.63s`). Overall tracked coverage: **86.91% lines**. Shared golden vectors (`tests/fixtures/finance/vectors.json`) verified 100%. |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `2.9s`, TypeScript `6.5s`, **57/57 routes** (including 15 `/finance/**` routes + 2 `/api/finance/**` route handlers) + `Proxy (Middleware)` + `/manifest.webmanifest` built with `0` errors, `0` warnings. |

#### Phase 3 Finance Domain Coverage (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Gate (≥ 80% lines) |
|---|---|---|---|---|---|
| `src/features/finance/domain/calculations.ts` | 97.45% | 78.94% | 100% | **99.31%** | PASS |
| `src/features/finance/domain/csv.ts` | 83.26% | 63.78% | 89.47% | **87.39%** | PASS |

### Pending Push to `orbit-dev` & GitHub Actions CI

| Check | Suite / Command | Status | Action Needed |
|---|---|---|---|
| **Phase 3 Migration `0008_finance.sql` & pgTAP Suite** | `supabase/migrations/0008_finance.sql`, `supabase/tests/0008_finance_rls.test.sql` (20 assertions) (`npx supabase db push` + CI `database-rls` job) | **NOT RUN** | Push `0008_finance.sql` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `supabase db reset && supabase test db supabase/tests/*.test.sql`. |
| **Playwright Phase 3 Route & API Guards** | `tests/e2e/phase3-finance-routes.spec.ts` (CI `e2e-smoke` job) | **NOT RUN** | Triggered automatically on push to GitHub Actions CI. |

---

## Phase 2 — Core Workspace Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + React 19 + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings. Enforces `orbit/domain-pure`, `ADR-03` BFF-only boundary, `admin.ts` allowlist, and React 19 hooks rules. |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors across all Phase 1 + Phase 2 modules (`strict`, `noUncheckedIndexedAccess`). |
| **Vitest Unit, Domain & A11y Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **9/9 test files, 49/49 tests passed** (`2.91s`). Overall tracked coverage: **83.96% lines**. |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `2.1s`, TypeScript `4.5s`, **46/46 routes** + `Proxy (Middleware)` + `/manifest.webmanifest` built with `0` errors, `0` warnings. |

#### Phase 2 Domain Coverage (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Gate (≥ 80% lines) |
|---|---|---|---|---|---|
| `src/features/dashboard/domain/widgets.ts` | 89.65% | 65.62% | 92.30% | **97.82%** | PASS |
| `src/features/growth/domain/habits.ts` | 96.03% | 80.00% | 100% | **96.72%** | PASS |
| `src/features/planner/domain/recurrence.ts` | 89.72% | 71.72% | 100% | **92.70%** | PASS |
| `src/features/vault/domain/markdown.ts` | 79.01% | 64.39% | 100% | **82.75%** | PASS |
| `src/lib/money/index.ts` | 100% | 89.28% | 100% | **100%** | PASS |
| `src/lib/dates/index.ts` | 93.75% | 68.75% | 100% | **100%** | PASS |
| `src/lib/auth/redirects.ts` | 80.00% | 84.61% | 100% | **90.00%** | PASS |

### Pending Push to `orbit-dev` & GitHub Actions CI

| Check | Suite / Command | Status | Action Needed |
|---|---|---|---|
| **Phase 2 Migrations `0004–0007` & pgTAP RLS Suite** | `supabase/migrations/0004–0007`, `supabase/tests/0004–0007` (`npx supabase db push` + CI `database-rls` job) | **NOT RUN** | Commit & push Phase 2 to GitHub (triggers CI `supabase db reset && supabase test db supabase/tests/*.test.sql`) and push to linked `orbit-dev`. |
| **Playwright Phase 2 E2E Route & Journey Suite** | `tests/e2e/phase2-routes.spec.ts` + `phase1-smoke.spec.ts` (CI `e2e-smoke` job) | **NOT RUN** | Triggered automatically on push to GitHub Actions CI. |

---

## Phase 1 — Foundation Verification (2026-12-26)

### Executed & Passing

| Check | Command | Result | Details |
|---|---|---|---|
| **ESLint + Architecture Boundaries** | `npm run lint` (`eslint .`) | **PASS** | `0` errors, `0` warnings. Enforces `ADR-03` (forbids `lib/supabase/browser`), `lib/supabase/admin` allowlist, route→repository isolation, and pure `domain/` boundaries. |
| **TypeScript Strict Mode** | `npm run typecheck` (`tsc --noEmit`) | **PASS** | `0` errors (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`). |
| **Vitest Unit & Component A11y Suite** | `npm run test:coverage` (`vitest run --coverage`) | **PASS** | **5/5 test files, 32/32 tests passed** (`7.29s`). Zero `axe-core` violations on tested components. |
| **Production Build** | `npm run build` (`next build`) | **PASS** | Next.js `16.5.3` (Turbopack) compiled in `2.7s`, TypeScript check `6.6s`, 33/33 routes + `Proxy (Middleware)` + `/manifest.webmanifest` built with `0` errors, `0` warnings. (Requires network access on first build for `next/font/google`.) |
| **NTFS Dev Server & Live Hot Reload Audit** | `next dev --turbopack` + FS/HMR probes in `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT` | **PASS** | Symlinks, hardlinks, `chmod 644/755`, case-sensitivity, native `inotify` (`3/3` events), routes (`/`, `/api/health`, `/design-system`, `/login`, `/offline` = `200`; `/dashboard` = `307` → `/login`), and live route create/update hot reload (`47ms–449ms` without polling) all verified directly on `ntfs3`. |
| **Supabase CLI (local devDependency)** | `npx supabase --version` | **PASS** | `supabase@3.8.0` executes cleanly via `npx` directly on `ntfs3`. |
| **Dependency Security Audit (`npm install`)** | `npm install` | **PASS** | `548` packages installed, `0` vulnerabilities. |

#### Unit Test Breakdown (32/32 Passed)

| Test File | Tests | Scope Verified |
|---|---|---|
| `tests/unit/design-tokens.test.ts` | 10 | WCAG 2.2 AA contrast ratios across Light & Dark OKLCH token pairs (text, secondary text, muted text, primary buttons, semantic danger/success/warning badges). |
| `tests/unit/money.test.ts` | 5 | `decimal.js` arithmetic (`0.1 + 0.2 === 0.3000`, `10^14` magnitude, subtraction), currency mismatch refusal (`D-007`), ISO currency validation, minor-unit scales (`INR`/`JPY`/`KWD`), half-even rounding, `en-IN` lakh/crore vs `en-US` formatting. |
| `tests/unit/dates.test.ts` | 5 | Leap-year calendar validation, IANA timezone checks, `todayLocal` across IST/NYC/UTC date boundaries, local-time greetings, timezone-drift-free `formatLocalDateDisplay`. |
| `tests/unit/auth-and-security.test.ts` | 8 | Open-redirect sanitization (`sanitizeNextPath`), BFF `httpOnly` cookie policy (`ADR-03`, zero `lib/supabase/browser.ts` file), signup schema separate ToS/Privacy consent (`ADR-05`), deterministic plan/grace-period resolution (`resolveEffectivePlan`). |
| `tests/unit/components-a11y.test.tsx` | 4 | `MoneyText` tabular rendering + `axe-core`, `PasswordInput` accessible `aria-pressed` visibility toggle + `axe-core`, destructive `ConfirmDialog` requiring exact `DELETE` confirmation, `UsageMeter` progress semantics + `axe-core`. |

#### Coverage Summary (`vitest run --coverage`)

| File | Stmts | Branch | Funcs | Lines | Notes |
|---|---|---|---|---|---|
| `src/lib/money/index.ts` | 100% | 89.28% | 100% | **100%** | Meets ≥ 80% gate. |
| `src/lib/dates/index.ts` | 93.75% | 68.75% | 100% | **100%** | Meets ≥ 80% gate. |
| `src/lib/auth/redirects.ts` | 80% | 84.61% | 100% | **90%** | Meets ≥ 80% gate. |
| `src/lib/entitlements/index.ts` | 28.26% | 46.51% | 20% | 27.9% | Pure `resolveEffectivePlan` 100% covered; lines 72–142 are DB-backed Supabase RPC wrappers (`getEntitlements`, `can`, `remaining`, `consume`) pending live Postgres integration tests. |
| `src/lib/auth/session.ts` | 0% | 0% | 0% | 0% | Server Supabase session/profile wrappers pending live `orbit-dev` integration & E2E tests. |

### Not Yet Executed (Pending Hosted `orbit-dev` Link & GitHub Actions CI Push)

| Check | Suite / Command | Status | Blocking Prerequisite |
|---|---|---|---|
| **PostgreSQL Migration & pgTAP RLS Suite** | `supabase/tests/0001_helpers.test.sql`, `0002_identity_rls.test.sql`, `0003_saas_core_rls.test.sql` (`database-rls` CI job / `npm run db:test:remote`) | **NOT RUN** | `BLK-01`: Push repo to GitHub to run automated CI `database-rls` job (or link `orbit-dev` with `pgtap` enabled and run `npm run db:test:remote`). |
| **Hosted Supabase Migration Push & Type Sync** | `npx supabase db push` + `npm run db:types` | **NOT RUN** | `BLK-01`: Hosted Supabase Development project (`orbit-dev`) not yet provisioned/linked and `.env.local` not yet configured. |
| **Playwright E2E Smoke & Accessibility Suite** | `tests/e2e/phase1-smoke.spec.ts` (`e2e-smoke` CI job; local Playwright browsers intentionally kept optional) | **NOT RUN** | `BLK-01`: Push repo to GitHub to run automated `e2e-smoke` CI job; authenticated E2E flows (`E2E-01`, `E2E-02`, `E2E-10`, `E2E-16`) require `orbit-dev` credentials. |
| **GitHub Actions CI Pipeline** | `.github/workflows/ci.yml` | **NOT RUN** | `KI-03`: Apply local Git NTFS config, create initial commit, and push to GitHub remote from host terminal. |
