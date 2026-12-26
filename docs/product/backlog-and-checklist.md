# ORBIT — Product Backlog, Development Checklist & Definition of Done

| Field | Value |
|---|---|
| Status | **Active — Single Source of Truth for Delivery Tracking** |
| Last updated | 2026-12-26 |
| Sources | [PRD](./01-prd.md) · [User Stories](./02-feature-breakdown-and-user-stories.md) · [Roadmap](./12-roadmap.md) · [Test Strategy](../architecture/13-test-strategy.md) |

---

## Definition of Done

A feature or story is marked **Done** only when **every** applicable criterion below is verified with evidence:

1. **UI implemented:** Responsive desktop + mobile layouts match [Design System](../design/05-design-system.md); no dead buttons, no arbitrary placeholder links, no TODOs left in completed features.
2. **End-to-end persistence:** Works cleanly against real PostgreSQL/Supabase persistence (zero fake/mocked data substituted for persistence).
3. **Validation:** Shared Zod schemas validate inputs on client and server; server is authoritative; no `user_id` accepted from clients.
4. **Authorization & RLS:** Server authorization verified via BFF `httpOnly` session (`ADR-03`); PostgreSQL RLS + composite FKs verified by pgTAP across all 5 actor classes (anon, owner, other user, invalid ownership, cross-user related record) AND direct PostgREST privilege tests (`ADR-13`).
5. **UX states:** Loading skeleton, empty state, error state, success feedback, form validation, disabled state, permission-denied/404 state, and destructive confirmation exist.
6. **Accessibility:** Keyboard navigable (including DnD alternatives), visible focus, semantic labels, WCAG 2.2 AA token contrast, zero serious/critical `axe` violations.
7. **Automated tests pass:** Linting (including ESLint layer/import boundaries), TypeScript strict check, unit/component tests (≥ 80% line coverage on `domain/` & `lib/`), pgTAP DB tests, integration tests, E2E smoke/journey tests, and production `next build` all pass with zero unhandled console errors.
8. **Documentation updated:** Schema, API, known issues, and release notes updated to match reality.

---

## Phase Progress Checklist

| Phase | Target Release | Status | Key Gate / Exit Verification |
|---|---|---|---|
| **Phase 0 — Discovery & Planning** | — | **Complete (Docs & Stack Verified)** | 14 spec docs + 4 companion docs + 4 review docs verified (`0` broken links); `ADR-09` stack verified & pinned in `package.json`; `ADR-01` amended & empirically verified in-place on NTFS (`BLK-02` closed) |
| **Phase 1 — Foundation** | R0 | **Implemented · Host Push Complete (Verify `.env.local` + CI)** | Phase 1 committed & pushed (`5e351b4`); link `.env.local` if not yet populated and confirm CI green |
| **Phase 2 — Core Workspace** | R0 | **Implemented · Pushed (`11f0efc`)** | Migrations `0004–0007` + pgTAP tests `0004–0007`; Planner, Growth, Vault Notes, Dashboard v1, Notifications, Global Search `⌘K`, `/analytics` v0 |
| **Phase 3 — Personal Finance** | R0 | **In Progress — Code, Golden Vector Tests (60/60) & 57-Route Build Verified · Migration `0008` Push & CI Pending** | Migration `0008_finance.sql` (13 RLS tables, deferred FK `user_settings.default_account_id`, 14 default categories + backfill, views/RPCs, audit triggers) + pgTAP `0008_finance_rls.test.sql` (20 assertions); Accounts, Transactions (keyset pagination, bulk actions, audit trail), Transfers, Categories, Recurring rules (Confirm/Skip), Budgets (Copy next month), Savings goals, Loans & EMIs (atomic linked expense), CSV Import (Indian bank dual Withdrawal/Deposit + 24h Undo) & Export (UTF-8 BOM + formula protection), Analytics (Indian FY `Apr–Mar`), Dashboard `DASH-02`, `/analytics` v1, Onboarding v2, Global Search transactions (`lint`/`typecheck`/`60 tests`/`next build` green; push `0008` + GitHub CI pending) |
| **Phase 4 — Knowledge & Career** | R1 | Not started | Migrations `0009–0011`; Vault documents & storage policies, Note versions, Journal (+ export), Career (Skills, Projects, Certifications, Interviews, Resumes), Full data export; start Razorpay KYC + legal review |
| **Phase 5 — ORBIT AI** | R1 | Not started | Migrations `0012–0014`; AI gateway, consent UI, read tools, atomic proposal/confirm write tools, NL transaction entry, document AI, weekly insights, usage metering |
| **Phase 7a — Beta Hardening** | **R1 Private Beta** | Not started | Security review, CSP, PITR backups, custom SMTP, DPDP privacy review (`OQ-06`), E2E full pass, ≤ 200 beta users |
| **Phase 6 — SaaS Monetization** | R2 | Not started | Pricing page, Razorpay checkout, verified idempotent webhooks, reconciliation, billing settings, upgrade/downgrade/cancel flows |
| **Phase 7b — Launch Hardening** | **R2 Public Launch** | Not started | Performance/a11y audit, storage backup & restore drill, billing E2E, full user guide & compliance pages (`/refund-policy`, `/contact`) |
| **Phase 8 — Growth & Expansion** | R3+ | Not started | Beta feedback prioritization, external integrations, Stripe, i18n, pgvector search, native evaluation |

---

## Story Backlog Matrix

Legend: `P` = Priority (`M` Must for R1, `S` Should, `M (R2)` Must for R2, `L` Later) · `Status`: `Todo` / `In Progress` / `Blocked` / `Done`.

| Phase | Stories | Priority Mix | Blocking Decisions Before Phase | Status |
|---|---|---|---|---|
| **1 — Foundation** | `AUTH-01`..`07`, `ONB-01` (v1: profile + modules), `SET-01`, `SET-03` (shell), `SET-05` | All `M` (`AUTH-09` Google OAuth `S`) | `BLK-01` (link `orbit-dev` + push GitHub CI for pgTAP & E2E) | **In Progress** |
| **2 — Core Workspace** | `DASH-01`, `DASH-03`..`07`, `PLAN-01`..`10`, `GROW-01`..`07`, `VLT-01`..`05`, `SET-02`, `SET-04`, `SET-07` | `M` + `S` | `D-013` resolved · push `0004–0007` & verify CI pgTAP/E2E | **In Progress** |
| **3 — Finance** | `FIN-01`..`14`, `DASH-02`, `ONB-01` (v2: first account), `ANL-01` (v1) | `M` + `S` | `ADR-07` & `ADR-08` (Phase 3 slice) resolved · push `0008` & verify CI pgTAP/E2E | **In Progress** |
| **4 — Knowledge & Career** | `VLT-05` (`S`), `VLT-06`..`08`, `CAR-01`..`07`, `JRN-01`..`05`, `AUTH-08` (full export) | `M` + `S` | `ADR-08` (ZIP export architecture) | Not started |
| **5 — ORBIT AI** | `AI-01`..`08` (`AI-09`, `DASH-08` `S`), `VLT-09`, `ANL-01` (full) | `M` + `S` | `ADR-10`, `OQ-03`, `OQ-09` | Not started |
| **7a — Beta Hardening** | Security review, CSP, SMTP (`R-11`), PITR, DPDP review (`OQ-06`), full R1 E2E | `M` | `ADR-12`, `OQ-06`, `OQ-07` | Not started |
| **6 — Monetization** | `BILL-01`..`04`, `/refund-policy`, `/contact` | `M (R2)` | `ADR-04` legal check (`OQ-05`), `ADR-08` (15-min cron), `ADR-11`, `OQ-04` | Not started |
| **7b — Launch Hardening** | Perf budgets, WCAG audit, storage backup & restore drill, `SET-06` (`S`), push (`S`) | `M (R2)` + `S` | `OQ-10` trademark check | Not started |
