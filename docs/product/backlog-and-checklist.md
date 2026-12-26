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
| **Phase 3 — Personal Finance** | R0 | **Implemented · Pushed (`e2cfbbb`)** | Migration `0008_finance.sql` + pgTAP `0008_finance_rls.test.sql`; multi-currency Accounts, Transactions, Transfers, Categories, Recurring rules, Budgets, Savings, Loans, CSV Import/Export, Analytics (Indian FY), Dashboard `DASH-02`, `/analytics` v1, Onboarding v2 |
| **Phase 4 — Knowledge & Career** | R1 | **In Progress — Code, Domain Tests (68/68) & 66-Route Build Verified · Migrations `0009–0011` Push & CI Pending** | Migrations `0009_documents_and_storage.sql`, `0010_career.sql`, `0011_journal.sql` + pgTAP `0009–0011` (32 assertions); Vault Documents (private signed upload/download, magic-byte validation, `ADR-13` direct-insert revocation, storage quota, tx/project attachments `FIN-15`), Career & Skills (`CAR-01`..`07`: Skills & practice logs, Projects & portfolio, Certifications & 30d expiry reminders, Interviews synced to Planner Calendar, Learning Roadmap milestone-skill link, Resumes), Private Journal (`JRN-01`..`05`: Markdown editor + optimistic concurrency, 5-point neutral moods, 42-day Calendar, JSON + Markdown ZIP export, strict AI/search opt-in & preview hiding), Full Data Export (`AUTH-08`, `ADR-08` Phase 4 slice), Dashboard/Analytics/Search v2, public draft `/refund-policy` & `/contact` (`lint`/`typecheck`/`68 tests`/`next build` green; push `0009–0011` + GitHub CI pending) |
| **Phase 5 — ORBIT AI** | R1 | **In Progress — Code, Red-Team & 100-Phrase NL Benchmark (80/80) & 68-Route Build Verified · Migration `0012` Push & CI Pending** | Migration `0012_ai.sql` (`ai_conversations`, `ai_messages`, `ai_action_proposals` with revoked direct `UPDATE` + atomic `claim_ai_proposal`/`finalize_ai_proposal`/`reject_ai_proposal` RPCs, `ai_insights`, content-free `ai_usage_logs`, gated `ai_memories`, `clear_document_ai_data`, `delete_all_ai_data`, `private.expire_ai_proposals`) + pgTAP `0012_ai_rls.test.sql` (14 assertions); `ADR-10` resolved; OpenAI-compatible provider abstraction + zero-dep PDF/DOCX extractor + 18 scope-gated tools (12 read + 6 write proposals); `/ai` workspace (first-use consent/scopes gate, conversations, usage meters, interactive proposal preview/edit/confirm cards, NL transaction drafter, Plus+/Pro weekly/monthly reviews), desktop `<ContextualAiPanel>`, Vault `<DocumentAiPanel>` (`VLT-09`), Settings Delete All AI Data, Dashboard `DASH-08` (`lint`/`typecheck`/`80 tests`/`next build` green; push `0009–0012` + GitHub CI pending) |
| **Phase 7a — Beta Hardening** | **R1 Private Beta** | **Engineering Complete · Host/CI/Ops/Legal Gates Pending** | Per-request CSP nonces + hardened security headers, redacted server error monitoring + Sentry HTTP envelope, root & workspace error boundaries, hardened `/api/health`, compiled bundle secret-leak gate (`0` leaks), Security & Privacy Checklist, Deployment/PITR/SMTP Runbook, Launch Readiness Audit (`lint`/`typecheck`/`97 tests`/`73-route build`/`check:budgets` green; pending host push `0009–0013`, CI green, custom SMTP `R-11`, PITR drill `R-13`, DPDP review `OQ-06`) |
| **Phase 6 — SaaS Monetization** | R2 | **In Progress — Code, Billing/Webhook Tests (87/87) & 73-Route Build Verified · Migration `0013` Push, Razorpay Sandbox & CI Pending** | Migration `0013_billing.sql` (seeded INR `plan_prices` hypotheses, `authenticated_at`/`pending_plan_change_price_id`/`metadata`, billing `audit_logs` triggers, row-locked idempotent monotonic `internal_apply_billing_event`, `internal_expire_stale_subscriptions` + 15-min cron) + pgTAP `0013_billing_rls.test.sql` (15 assertions); `ADR-08` & `ADR-11` resolved; `RazorpayProvider` abstraction, constant-time HMAC-SHA256 webhook verification (`POST /api/webhooks/razorpay`), `POST /api/billing/reconcile` (`CRON_SECRET`), `GET /api/billing/status`, public `/pricing` (Monthly/Annual toggle, GST note, feature matrix), `/settings/billing` (current plan, 5 live `<UsageMeter>`s, over-quota non-destructive banner, checkout modal + webhook polling, cancel-at-cycle-end `ConfirmDialog`, payment history), `PlanGate` & landing page KYC links (`lint`/`typecheck`/`87 tests`/`next build` green; push `0009–0013`, CI & live Razorpay sandbox pending) |
| **Phase 7b — Launch Hardening** | **R2 Public Launch** | **Engineering Complete · Host/CI/Ops/Legal Gates Pending** | Performance budget gate (`575.1 KiB` gzip total JS ≤ `700 KiB`, largest chunk `72.1 KiB` ≤ `120 KiB`), WCAG 2.2 AA + Security E2E suite (`phase7-hardening.spec.ts`), Offline Quick-Add Tasks & Notes IndexedDB outbox + auto-sync (`SET-06`), complete Master Spec §15 docs (`User Guide`, `Security Checklist`, `Deployment/Restore Runbook`); pending CI E2E pass, Storage off-site backup drill, Razorpay live KYC/sandbox, CA/legal & trademark sign-off (`OQ-04`, `OQ-05`, `OQ-10`) |
| **Phase 8 — Growth & Expansion** | R3+ | **Engineering Complete (`105/105` tests, `90.48%` coverage, `93` routes, `0` leaks) · Migration `0014` Push & CI Pending** | Migration `0014_growth_expansion.sql` + pgTAP `0014` (17 assertions); Pro Smart Automations (`/settings/automations`), Calendar `.ics` private feed/export/import + Google OAuth `AUTH-09` (`/settings/integrations`), Stripe International USD provider/webhook + multi-currency `/pricing`, user-documented FX rates (`KI-06` resolved) + consolidated Net Worth, Semantic Knowledge Search (`⌘K` Smart Match), Feedback Loop (`/settings/feedback`), Personal Retention Digest (`/analytics`), `hi-IN` i18n foundation, and Native Mobile Evaluation (`mobile-evaluation.md`) |

---

## Story Backlog Matrix

Legend: `P` = Priority (`M` Must for R1, `S` Should, `M (R2)` Must for R2, `L` Later) · `Status`: `Todo` / `In Progress` / `Blocked` / `Done`.

| Phase | Stories | Priority Mix | Blocking Decisions Before Phase | Status |
|---|---|---|---|---|
| **1 — Foundation** | `AUTH-01`..`07`, `ONB-01` (v1: profile + modules), `SET-01`, `SET-03` (shell), `SET-05` | All `M` (`AUTH-09` Google OAuth `S`) | `BLK-01` (link `orbit-dev` + push GitHub CI for pgTAP & E2E) | **In Progress** |
| **2 — Core Workspace** | `DASH-01`, `DASH-03`..`07`, `PLAN-01`..`10`, `GROW-01`..`07`, `VLT-01`..`05`, `SET-02`, `SET-04`, `SET-07` | `M` + `S` | `D-013` resolved · push `0004–0007` & verify CI pgTAP/E2E | **In Progress** |
| **3 — Finance** | `FIN-01`..`14`, `DASH-02`, `ONB-01` (v2: first account), `ANL-01` (v1) | `M` + `S` | `ADR-07` & `ADR-08` (Phase 3 slice) resolved · push `0008` & verify CI pgTAP/E2E | **In Progress** |
| **4 — Knowledge & Career** | `VLT-05` (`S`), `VLT-06`..`08`, `FIN-15`, `CAR-01`..`07`, `JRN-01`..`05`, `AUTH-08` (full export) | `M` + `S` | `ADR-08` (Phase 4 ZIP export slice) resolved · push `0009–0011` & verify CI pgTAP/E2E | **In Progress** |
| **5 — ORBIT AI** | `AI-01`..`09`, `VLT-09`, `DASH-08`, `ANL-01` (full) | `M` + `S` | `ADR-10` resolved · push `0012` & verify CI pgTAP/E2E (`OQ-03` cost calibration & `OQ-09` ZDR during beta) | **In Progress** |
| **7a — Beta Hardening** | Security review, per-request CSP nonces, redacted monitoring, error boundaries, SMTP (`R-11`), PITR, DPDP review (`OQ-06`), full R1 E2E | `M` | Engineering complete; host push/CI, SMTP, PITR drill & `ADR-12`/`OQ-06`/`OQ-07` legal review pending | **In Progress** |
| **6 — Monetization** | `BILL-01`..`04`, `/pricing`, `/settings/billing`, `/refund-policy`, `/contact` | `M (R2)` | `ADR-08` & `ADR-11` resolved · push `0013`, CI, Razorpay sandbox & legal/CA review (`OQ-04`, `OQ-05`) pending | **In Progress** |
| **7b — Launch Hardening** | Perf & bundle secret-leak budgets, WCAG 2.2 AA E2E audit, `SET-06` offline quick-add outbox, User Guide, storage backup & restore drill | `M (R2)` + `S` | Engineering complete; CI E2E pass, Storage backup drill & `OQ-10` trademark check pending | **In Progress** |
