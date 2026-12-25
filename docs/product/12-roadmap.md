# L. Development Roadmap & Dependencies

Status: **Draft v0.1** · Estimates assume one senior full-stack developer working with an AI agent; adjust after Phase 1 velocity is known.

## 1. Phase dependency graph

```mermaid
flowchart LR
  P0[Phase 0<br/>Discovery & docs] --> P1[Phase 1<br/>Foundation]
  P1 --> P2[Phase 2<br/>Core workspace]
  P2 --> P3[Phase 3<br/>Finance]
  P3 --> P4[Phase 4<br/>Vault docs, Journal, Career]
  P4 --> P5[Phase 5<br/>AI]
  P5 --> P7A[Phase 7a<br/>Beta hardening → R1 Beta]
  P7A --> P6[Phase 6<br/>Monetization]
  P6 --> P7B[Phase 7b<br/>Launch hardening → R2]
  P7B --> P8[Phase 8<br/>Growth]
  P4 -. Razorpay KYC & legal review start in P4 .-> P6
```

Per **ADR-02** (phase-ordered migrations) and **ADR-06** (R1 Private Beta before Phase 6 Monetization):
- Entitlement *schema and service* land in Phase 1 (`0003_saas_core`) so quotas (storage, AI) are enforced from first use; *payments* land in Phase 6 after R1 Private Beta validates core product retention and AI unit economics.
- Migrations follow strict chronological phase order (`0001–0003` P1 → `0004–0007` P2 → `0008` P3 → `0009–0011` P4 → `0012` P5).

## 2. Phases, deliverables, exit criteria

| Phase | Scope | Exit criteria (verified, not claimed) | Est. |
|---|---|---|---|
| **0 Discovery** | Docs A–N, companion docs (`decisions`, `open-questions`, `backlog-and-checklist`, `known-issues`), readiness review, env compatibility audit (`ADR-01` Amended) | Docs reviewed & approved; zero broken doc links; NTFS in-place environment verified (`BLK-02` closed); Phase 0 baseline approved | 1 wk |
| **1 Foundation** | Verify & pin stack (`ADR-09`), Next.js + TS strict + Tailwind v4 + shadcn, tokens + **Step 2 `/design-system` interactive workbench (`ADR-14`)**, app shell (desktop/mobile), theme, BFF `httpOnly` auth (`ADR-03`) + `/onboarding/consent` (`ADR-05`), onboarding v1 (profile + modules), settings shell, migrations `0001–0003` (`ADR-02`, `ADR-04`, `ADR-13`) + pgTAP, entitlement service, `defineAction`, logger, env validation, Sentry, static-only PWA manifest + `/offline`, Vitest/RTL/Playwright, GitHub Actions CI, Env/Deploy/Auth guides | CI green (lint, typecheck, unit, pgTAP RLS + direct-PostgREST tests, build, Phase 1 E2E auth/BFF flow); RLS suite covers `0001–0003`; signup→verify→consent→login→logout E2E passes; Lighthouse installable; a11y scan clean | 2–3 wk |
| **2 Core workspace** | Migrations `0004–0007` (`growth`, `planning`, `notes`, `search_v1_and_reminders_cron`); Planner (all views, kanban, calendar, recurrence, reminders → in-app notifications, `/notifications`), Habits, Goals, Notes (editor spike `D-013`, folders, autosave, search), Dashboard v1 (non-finance widgets + layout config), global search v1 | Stories `PLAN-01..08`, `GROW-01..07`, `VLT-01..04`, `DASH-01,03..07`, `SET-02,04,07` meet DoD; recurrence + streak test vectors pass | 4–5 wk |
| **3 Finance** | Resolve `ADR-07` first; Migration `0008_finance` (+ deferred `user_settings.default_account_id` FK + default category backfill); Accounts, Transactions, Transfers, Categories, Recurring (`pg_cron`), Budgets, Savings, Loans, Analytics, Import/Export, Audit, Dashboard finance widgets, Onboarding v2 (optional first account), `/analytics` v1 | `FIN-01..14`, `DASH-02`, `ANL-01` (v1) meet DoD; finance test vectors pass in TS **and** SQL; reconciliation tests (dashboard = analytics = list totals) | 4–5 wk |
| **4 Knowledge & career** | Resolve `ADR-08` (export); Migrations `0009–0011` (`documents_and_storage`, `career`, `journal`); Documents (upload pipeline, revoked direct `INSERT`/`DELETE`, previews, quotas), Note versions (`S`), Journal (+ `/api/journal/export`), Career (Skills, Projects, Certifications, Interviews, Resumes `CAR-07`, roadmap), Full data export (`AUTH-08`), draft `/refund-policy` & `/contact`; **start Razorpay KYC + legal review** | `VLT-06..08`, `JRN-*`, `CAR-01..07`, `AUTH-08` meet DoD; storage policy & direct-PostgREST tests pass | 3–4 wk |
| **5 AI** | Resolve `ADR-10` first; Migration `0012_ai`; AI gateway, provider abstraction, consent UI, read tools, atomic proposal/confirm write tools, NL transaction entry, document AI, weekly insights, usage tracking | `AI-01..08`, `VLT-09` meet DoD; tool RLS tests; injection test set passes; NL eval ≥ 90% field accuracy | 3–4 wk |
| **7a Beta hardening (R1)** | Resolve `ADR-12` beta items (`OQ-06`, `OQ-07`); Security review, CSP nonces, PITR backups, custom SMTP (`R-11`), full R1 E2E suite, monitoring/alerts, beta user docs | R1 acceptance criteria (`PRD §7`) met; **R1 Private Beta** deployed to ≤ 200 invited users (no payments yet, `ADR-06`) | 2 wk |
| **6 Monetization** | Resolve `ADR-11` & `ADR-04` legal check (`OQ-04`, `OQ-05`) & `ADR-08` cron; Pricing page, plan catalog, Razorpay provider, checkout, verified idempotent webhooks, reconciliation, billing settings, upgrade/downgrade/cancel gates | `BILL-*` meet DoD; webhook idempotency/out-of-order/concurrency tests; sandbox end-to-end upgrade & cancel | 2–3 wk |
| **7b Launch hardening (R2)** | Performance budget enforcement, WCAG 2.2 AA audit, storage off-site backup & restore drill, final legal/compliance pages (`/refund-policy`, `/contact`, DPDP public launch items), offline quick-add (`S`), web push (`S`), full API & User Guides | All R2 gates green; **R2 Public Launch (India)** | 1–2 wk |
| **8 Growth** | Feedback loop, retention work, Google OAuth/Calendar, Stripe, i18n, pgvector search, automations, native evaluation | Prioritized roadmap from beta & launch data | ongoing |

## 3. Phase 1 work breakdown (next phase, detailed)

| # | Task | Depends on | Output |
|---|---|---|---|
| 1.1 | Verify in-place NTFS dev environment (`ADR-01` Amended), Git NTFS config, Hosted Supabase Dev (`orbit-dev`, `ap-south-1`) via `npx supabase`, live `npm view` stack verification (`ADR-09`) | Phase 0 sign-off | Verified env + pinned versions + linked `orbit-dev` |
| 1.2 | Scaffold Next.js (current stable pinned, `src/proxy.ts`, TS strict, ESLint + import boundaries, Prettier) | 1.1 | Booting app + lockfile |
| 1.3 | Tailwind v4 tokens (`globals.css`, tightened `--text-tertiary` + exact status/chart OKLCH), shadcn init, Inter/JetBrains Mono, theme provider (cookie + system), contrast test, **Step 2 `/design-system` interactive workbench (`ADR-14`)** | 1.2 | Tokens + interactive prototypes |
| 1.4 | App shell: sidebar (collapsible), top bar, bottom nav, AI panel slot, skip link, offline banner, honest "Coming in Phase N" module shells | 1.3 | Navigable responsive shell |
| 1.5 | Server-only BFF Supabase clients (`server`, `proxy`, `admin` — NO `browser`, `ADR-03`), `httpOnly` cookie adapter, `lib/env.ts`, `src/proxy.ts` session refresh + route guard | 1.2 | Verified BFF auth plumbing |
| 1.6 | Migrations `0001–0003` (`ADR-02`, `ADR-04`, `ADR-05`, `ADR-13`) + pgTAP tests (structure, RLS 5 actor classes, direct PostgREST privilege tests, `consume_usage` first-insert & concurrency) | 1.1 | Tested Phase 1 schema |
| 1.7 | Auth pages + flows (separate ToS/Privacy signup, `/auth/confirm`, `/onboarding/consent` gate, login, logout, forgot/reset, OAuth `/auth/callback` scaffold), onboarding v1 (profile + modules), profile & appearance settings, delete account | 1.5, 1.6 | `AUTH-01..07`, `ONB-01` (v1), `SET-01` |
| 1.8 | `defineAction`, error model, `pino` logger with redaction, Sentry, `private.rate_limit_hit` | 1.5, 1.6 | Shared server infra |
| 1.9 | Entitlement service + `<PlanGate>` | 1.6 | `lib/entitlements` |
| 1.10 | PWA manifest (`src/app/manifest.ts`), icons, static-only SW (never caching dynamic HTML, `ADR-09`), `/offline` | 1.4 | Installable PWA shell |
| 1.11 | Testing setup: Vitest + RTL + `vitest-axe`, Playwright (Phase 1 smoke + axe), GitHub Actions CI (`supabase start` + `db reset` + `test db` + build + E2E) | 1.6, 1.7 | Green CI |
| 1.12 | Docs: `README.md`, Environment Variables Guide, Auth & Authz Guide, Deployment Guide, Contribution Guide, API Docs baseline, release notes `v0.1` | all | Phase 1 docs |

## 4. Milestones
| Milestone | Target (relative) |
|---|---|
| M1 Foundation & interactive design workbench (Phase 1) | end of week 4 |
| M2 R0 internal alpha (Phases 1–3) | week 14 |
| M3 R1 private beta (Phases 4–5 + 7a, pre-monetization) | week 23 |
| M4 R2 public launch (Phase 6 + 7b) | week 28 |
