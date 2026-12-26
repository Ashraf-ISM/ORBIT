# ORBIT — Your Personal Operating System

> One intelligent workspace to organize your money, time, goals, knowledge, and personal growth.

ORBIT is an independent, AI-assisted personal productivity and life-management SaaS built as a modular monolith with Next.js App Router, TypeScript strict mode, Tailwind CSS v4, and Supabase PostgreSQL.

## Features & Release Roadmap

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | PRD, Architecture, Schema, Security/RLS, AI, Billing & Risk Docs | Complete (docs) |
| **Phase 1** | Foundation: Next.js 16 + Tailwind v4 OKLCH tokens + Step 2 `/design-system` workbench + responsive App Shell + Server-only BFF `httpOnly` auth + migrations `0001–0003` + pgTAP RLS suite + entitlements + static-only PWA + CI | **Complete (pushed to GitHub)** |
| **Phase 2** | Core Workspace: Migrations `0004–0007`, Dashboard v1 (configurable widgets, Quick-Add, weekly insights), Planner (Today, Upcoming, Tasks, Kanban, Calendar, Focus, Review), Growth (Habits, Goals, Analytics), Vault Notes (folders, lossless Markdown editor, autosave + conflict UI, versions), Notifications, Global Search `⌘K` | **Complete (pushed to GitHub)** |
| **Phase 3** | Personal Finance: Migration `0008`, Multi-Currency Accounts, Transactions (keyset pagination, bulk actions, audit trail), Transfers, Categories, Recurring Bills, Budgets, Savings Goals, Loans & EMIs, CSV Import/Export (Indian bank dual columns + 24h undo), Finance Analytics (Indian FY), Dashboard `DASH-02`, `/analytics` v1, Onboarding v2 | **Complete (pushed to GitHub)** |
| **Phase 4** | Personal Knowledge & Career: Migrations `0009–0011`, Vault Documents (private signed upload/download, magic-byte validation, `ADR-13` hardening, tx/project attachments), Career & Skills (Skills, Projects, Certifications + 30d reminders, Resumes, Calendar-synced Interviews, Learning Roadmap skill links), Private Journal (Markdown + optimistic concurrency, neutral moods, Calendar, JSON/Markdown ZIP export, strict AI/search opt-in), Full Data Export (`AUTH-08`), Dashboard/Analytics/Search v2, draft `/refund-policy` & `/contact` | **Implemented (lint, typecheck, 68 tests & 66-route build verified; push `0009–0011` + CI pending)** |
| **Phase 5** | ORBIT AI: Migration `0012_ai`, Consent & Scope Gate, 18 Scope-Gated Tools (12 Read + 6 Human-Confirmed Write Proposals), Atomic `claim_ai_proposal` State Machine, NL Transaction Entry (100-Phrase Indian/English Benchmark), Vault Document AI (Summarize/Extract/Cited Q&A/Save-as-Note), Contextual AI Panel, Weekly/Monthly Reviews, Red-Team Safety Suite | **Implemented (lint, typecheck, 80 tests & 68-route build verified; push `0009–0012` + CI pending)** |
| **Phase 6** | SaaS Monetization: Migration `0013_billing`, Public `/pricing` (Monthly/Annual, GST transparency, feature matrix), `/settings/billing` (5 live usage meters, over-quota non-destructive policy, Razorpay Checkout + webhook polling, cancel-at-cycle-end, payment history), Constant-Time HMAC Webhooks (`POST /api/webhooks/razorpay`), Reconciliation (`POST /api/billing/reconcile`), `ADR-08` & `ADR-11` | **Implemented (lint, typecheck, 87 tests & 73-route build verified; push `0009–0013`, CI & Razorpay sandbox pending)** |
| **Phase 7a + 7b** | Hardening & Launch Readiness: Per-request CSP nonces + hardened security headers, redacted server error monitoring + Sentry envelope, Next.js 16 root/workspace error boundaries, hardened `/api/health`, Offline Quick-Add Tasks & Notes IndexedDB sync (`SET-06`), build performance & client-bundle secret-leak budget gate (`0` leaks), WCAG 2.2 AA & Security E2E suite, Security & Privacy Checklist, User Guide, Deployment/PITR Restore Runbook, Launch Readiness Audit | **Engineering Complete (host push, CI, SMTP, PITR drill, Razorpay sandbox & legal sign-off pending)** |
| **Phase 8** | Growth & Expansion: Migration `0014`, Pro Smart Automations (`/settings/automations`), RFC 5545 Calendar `.ics` feed/export/import & Google OAuth `AUTH-09` (`/settings/integrations`), International Stripe USD provider/webhook + INR/USD `/pricing`, Documented FX Rates + Consolidated Net Worth, Semantic Knowledge Search (`⌘K` Smart Match), User Feedback Hub (`/settings/feedback`), Personal Retention Momentum (`/analytics`), `hi-IN` i18n foundation, Native Mobile Architecture Evaluation | **Engineering Complete (`lint`, `typecheck`, 105 tests, 90.48% coverage, 93 routes & `check:budgets` verified; push `0009–0014` & CI pending)** |

## Pinned Technology Stack (Verified 2026-12-26, ADR-09)

- **Framework:** Next.js `16.5.3` (App Router, `src/proxy.ts`, Turbopack), React `19.3.1`, TypeScript `6.0.3` (`strict` + `noUncheckedIndexedAccess`)
- **UI & Design:** Tailwind CSS `4.3.5`, OKLCH semantic tokens, Radix UI `1.9.1`, Lucide React `1.96.0`, Sonner `2.0.8`
- **Backend & Database:** Supabase (`@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.121.0`), PostgreSQL 16+ with strict Row Level Security and composite ownership foreign keys
- **Validation & Domain Precision:** Zod `4.6.7`, React Hook Form `7.94.0`, `decimal.js@10.6.0`, `date-fns@4.4.0` + `@date-fns/tz@1.5.0`, `pino@10.4.0`
- **Testing & QA:** Vitest `5.1.2`, React Testing Library `16.3.3`, `axe-core@4.14.1`, Playwright `1.66.1`, `@axe-core/playwright@4.14.1`, pgTAP

## Prerequisites

- **Node.js `24.x` LTS** (see `.nvmrc`, supports `>=22.12.0 <25.0.0`) and **npm `10+`**
- **Development Environment (`ADR-01` Amended):**
  - Runs directly in-place on the existing workspace (`/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`, `ntfs3` verified compatible with Node 24, `node_modules` symlinks, native `inotify`, and Next.js 16 Turbopack HMR)
  - Dedicated Hosted Supabase Dev project (`orbit-dev`, `ap-south-1`) — no local Docker stack required
  - GitHub Actions CI for ephemeral Supabase migrations, pgTAP RLS suite, and Playwright E2E (local Playwright browsers remain optional)
  - Full setup & NTFS workarounds: [docs/architecture/dev-environment-setup.md](./docs/architecture/dev-environment-setup.md)

## Local Installation & Environment Setup

```bash
# 1. Install pinned dependencies
npm ci

# 2. Configure environment variables
cp .env.example .env.local
# Populate NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
# SUPABASE_SECRET_KEY, and ACCOUNT_DELETION_HMAC_KEY from your orbit-dev project.
```

See [docs/architecture/env-vars.md](./docs/architecture/env-vars.md) for every variable's scope and security classification.

## Database Migrations & pgTAP Tests

```bash
# Push database migrations (0001–0014) to your linked Hosted Supabase Dev project
npx supabase login
npx supabase link --project-ref <YOUR_ORBIT_DEV_PROJECT_REF>
npx supabase db push
npm run db:types

# pgTAP RLS & direct-PostgREST tests run automatically in GitHub Actions CI,
# or optionally against orbit-dev once the pgtap extension is enabled:
npm run db:test:remote
```

## Development & Verification Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js 16 dev server (`http://localhost:3000`) |
| `npm run lint` | Run ESLint including architectural layer & security import boundaries |
| `npm run typecheck` | Run `tsc --noEmit` in strict mode |
| `npm run test` | Run Vitest unit, WCAG contrast, security & component accessibility tests |
| `npm run test:coverage` | Run unit tests with V8 coverage report |
| `npm run build` | Production build verification |
| `npm run check:budgets` | Audit compiled client JS/CSS gzip budgets and scan `.next/static/` for leaked server secrets |
| `npm run test:e2e` | Run Playwright E2E smoke + security header + WCAG 2.2 AA accessibility tests (runs in CI) |
| `npm run clean` | Remove `.next`, `coverage`, and test output directories to keep disk usage tidy |
| `npm run verify` | Run `lint && typecheck && test && build && check:budgets` |

## Documentation Index (Master Spec §15)

- Product: [PRD](./docs/product/01-prd.md) · [User Stories](./docs/product/02-feature-breakdown-and-user-stories.md) · [User Guide](./docs/product/user-guide.md) · [Roadmap](./docs/product/12-roadmap.md) · [Decisions](./docs/product/decisions.md) · [Backlog & DoD](./docs/product/backlog-and-checklist.md) · [Risk Register](./docs/product/14-risk-register.md) · [Contribution Guide](./docs/product/contribution-guide.md) · [Release Notes](./docs/product/release-notes.md)
- Architecture & Security: [Software Architecture](./docs/architecture/06-software-architecture.md) · [Security & RLS](./docs/architecture/08-security-and-rls.md) · [Security & Privacy Checklist](./docs/architecture/security-and-privacy-checklist.md) · [Auth Guide](./docs/architecture/auth-and-authz-guide.md) · [AI Architecture](./docs/architecture/10-ai-architecture.md) · [Billing & Entitlements](./docs/architecture/11-subscriptions-and-entitlements.md) · [Mobile Evaluation](./docs/architecture/mobile-evaluation.md) · [Env Vars](./docs/architecture/env-vars.md) · [Deployment & Recovery Guide](./docs/architecture/deployment-guide.md)
- Database, API & Audits: [Database Schema](./docs/database/07-database-schema.md) · [API & Server Actions](./docs/api/09-api-and-server-actions.md) · [Test Strategy](./docs/architecture/13-test-strategy.md) · [Test Results](./docs/product/test-results.md) · [Phase 7 Launch Readiness Audit](./docs/reviews/phase-7-launch-readiness-audit.md)
