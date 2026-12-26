# ORBIT — Test Results & Verification Log

| Field | Value |
|---|---|
| Status | **Active** |
| Last updated | 2026-12-26 |
| Related | [Test Strategy](../architecture/13-test-strategy.md) · [Backlog & Checklist](./backlog-and-checklist.md) · [Known Issues](./known-issues.md) |

This log records only **empirically executed** test runs and verification gates. Unexecuted suites are explicitly marked **Not Run** with their blocking host prerequisites.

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
