# M. Test Strategy & Acceptance Criteria

Status: **Draft v0.1**

## 1. Test pyramid

| Layer | Tool | Scope | Runs |
|---|---|---|---|
| Static | TypeScript strict, ESLint (incl. import boundaries, jsx-a11y), Prettier | All code | pre-commit (lint-staged) + CI |
| Unit | Vitest | `domain/` pure logic, Zod schemas, `lib/money`, `lib/dates`, entitlement resolution, AI tool schemas, recurrence, streaks, insights | CI every PR |
| Component | Vitest + React Testing Library + `vitest-axe` | Forms (validation, errors), shared components, state variants | CI |
| Database | pgTAP via native PostgreSQL (`pg_prove`) locally + `supabase test db` in CI (`ADR-01`) | Schema structure, constraints, triggers, RLS (5 actor classes), direct PostgREST privilege tests (`ADR-13`), SQL finance functions, `consume_usage` (first-insert + concurrency), cron functions, storage policies | Local + CI (GitHub Actions) |
| Integration | Vitest (node) against Hosted Supabase Dev / CI ephemeral Supabase | Services + repositories with real DB, server actions, BFF `httpOnly` auth/proxy flows (`ADR-03`), direct PostgREST negative tests (`ADR-13`), webhook handler, AI tools with mock model | CI (and targeted local) |
| E2E | Playwright (Chromium + WebKit mobile viewport) + `@axe-core/playwright` | Critical journeys | CI on PR (smoke) and main (full) |
| Performance | Lighthouse CI on preview deploys | LCP/CLS/TBT budgets, bundle size check | PR (non-blocking until Phase 7, then blocking) |
| Security | gitleaks, `npm audit`, Supabase advisors, header check | | CI |

## 2. Critical test matrices

### 2.1 RLS (every user-owned table)
| Actor | select | insert | update | delete |
|---|---|---|---|---|
| anon | 0 rows / denied | denied | denied | denied |
| owner | own rows | allowed with own `user_id` | allowed; cannot change `user_id` | allowed |
| other authenticated user | 0 rows | denied when `user_id` = owner | 0 rows affected | 0 rows affected |
| insert with missing/invalid `user_id` | — | default `auth.uid()` applied / denied if mismatched | — | — |
| child referencing another user's parent | — | FK violation | FK violation | — |

Implemented as a reusable pgTAP helper `rls_assert_owner_only('<table>', <fixture insert sql>)` invoked per table, plus catalog-driven guards (Security §3.4).

### 2.1b Direct PostgREST & BFF Auth Security Matrix (`ADR-03`, `ADR-13`)
- Direct PostgREST calls with an `authenticated` JWT MUST fail for: `INSERT`/`DELETE` on `public.documents`, `UPDATE` on privileged columns (`documents.size_bytes`, `documents.status`, `profiles.terms_accepted_at`, `notifications.title`), `INSERT`/`UPDATE`/`DELETE` on `subscriptions`, `payments`, `usage_records`, `audit_logs`, `note_versions`, and `EXECUTE` on `private.rate_limit_hit` / `private.refund_usage`.
- `consume_usage` MUST reject `qty <= 0`, reject `qty > limit` on the **first** insert of a period, and enforce limits atomically under concurrent requests.
- BFF auth tests MUST verify: `Set-Cookie` carries `HttpOnly`, `SameSite=Lax` (and `Secure` in prod), `document.cookie` contains no Supabase auth tokens, `src/proxy.ts` refreshes sessions, logout clears cookies, OAuth `/auth/callback` enforces `/onboarding/consent`, and unauthenticated workspace routes redirect safely.
- Storage policy tests (Phase 4) MUST test anon/owner/other-user across `vault`, `avatars`, `exports`, plus magic-byte spoofing (HTML/EXE renamed `.pdf`), SVG rejection, and quota enforcement.

### 2.2 Finance test vectors (shared JSON, run in TS and SQL)
- Balance with opening balance, income, expense, transfers in/out, as-of date before/after transfers.
- Credit-card negative balances and payoff via transfer.
- Cross-currency transfer: each side affects only its account; no FX in totals.
- Period summary excludes transfers; savings rate undefined when income = 0.
- Budget: excludes other-currency and out-of-range transactions; threshold and over states; boundary dates inclusive.
- Recurring: monthly on 31st → Feb 28/29; weekly multiple weekdays; interval > 1; end date; catch-up after missed days; idempotent re-run; user tz boundary (job at 23:30 UTC = next day in IST).
- Loans: outstanding after payments; payment split must sum; linked transaction delete.
- Savings: withdrawals; progress cap.
- Rounding: half-even display; 4-dp storage; large values (10¹⁴) no precision loss through API (string transport).
- Import: duplicate fingerprints, malformed rows, Indian number formats ("1,23,456.50"), DD/MM/YYYY vs MM/DD/YYYY selection.

### 2.3 Date/time
- `today_local` across time zones (Asia/Kolkata, America/New_York DST transitions, Pacific/Kiritimati +14).
- All-day events never shift days when viewed in another zone.
- Recurring timed events keep local wall-clock time across DST.
- Habit logs keyed by local date at 00:00–00:30 IST boundaries.

### 2.4 E2E journeys (spec-required + additions)
| ID | Journey |
|---|---|
| E2E-01 | Register (consents) → verification email (Inbucket/Mailpit in local Supabase) → confirm → onboarding |
| E2E-02 | Login / logout / bad password / reset password |
| E2E-03 | Create account → create transaction → appears in list & dashboard totals |
| E2E-04 | Update transaction → totals update; audit entry visible |
| E2E-05 | Create budget → add expense → progress & warning state |
| E2E-06 | Create task → complete → Completed view; recurring creates next |
| E2E-07 | Create habit → check in → streak 1; skip doesn't break |
| E2E-08 | Create note → autosave → reload persists; conflict dialog with two tabs |
| E2E-09 | Upload document → preview → download → delete; disallowed type rejected |
| E2E-10 | Update settings (theme, tz) → persisted after reload |
| E2E-11 | AI: consent → "Add ₹450 groceries today" (mock model) → preview → confirm → transaction exists |
| E2E-12 | Subscription: upgrade (replayed webhook fixture) → feature unlocked → cancel |
| E2E-13 | Cross-user: user B navigates to user A's transaction URL → 404 |
| E2E-14 | Mobile viewport: bottom nav, quick-add, transaction form usable |
| E2E-15 | Keyboard-only: create task and transaction without mouse |
| E2E-16 | Account deletion (`AUTH-07`): re-auth + `DELETE` → personal data erased, session cleared, cannot re-login |
| E2E-17 | Data export (`AUTH-08`) & PWA `/offline` fallback + offline banner (`SET-05`) |

## 3. Quality gates

| Gate | Required to merge to `main` |
|---|---|
| Lint + typecheck | 0 errors |
| Unit + component | 100% pass; coverage ≥ 80% lines for `src/features/*/domain` and `src/lib/{money,dates,entitlements}` |
| pgTAP | 100% pass; RLS catalog guards & direct-PostgREST privilege tests pass |
| Build | `next build` succeeds with no type or lint errors |
| E2E smoke (phase-progressive) | Phase 1: `E2E-01, 02, 10, 16` + cross-user profile isolation; Phase 2 adds `E2E-06, 07, 08`; Phase 3 adds `E2E-03, 13`; Phase 4 adds `E2E-09, 17`; Phase 5 adds `E2E-11`; Phase 6 adds `E2E-12` |
| Console | Playwright fails on any `console.error` / unhandled rejection in core flows |
| Accessibility | No serious/critical axe violations on tested pages |

Release gate (R1): all of the above + full E2E suite + PRD §7.

## 4. Definition of Done mapping
Each story in the backlog has a checklist (see [backlog-and-checklist.md](../product/backlog-and-checklist.md#definition-of-done)); a story moves to *Done* only with linked test IDs and green CI.

## 5. Test data
- Seed (`supabase/seed.sql`) creates two **clearly labeled demo users** (`demo-a@orbit.local`, `demo-b@orbit.local`) for local/dev only; never runs in staging/prod.
- Factories in `tests/fixtures/factories.ts` create data through services (not raw SQL) for integration tests.
- No production data in any test environment.

## 6. Reporting
CI publishes: test summary, coverage, Playwright HTML report + traces on failure, Lighthouse report. Phase reports record test counts and results in `docs/product/test-results.md` (created in Phase 1).
