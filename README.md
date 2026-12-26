# ORBIT — Your Personal Operating System

> One intelligent workspace to organize your money, time, goals, knowledge, and personal growth.

ORBIT is an independent, AI-assisted personal productivity and life-management SaaS built as a modular monolith with Next.js App Router, TypeScript strict mode, Tailwind CSS v4, and Supabase PostgreSQL.

## Features & Release Roadmap

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | PRD, Architecture, Schema, Security/RLS, AI, Billing & Risk Docs | Complete (docs) |
| **Phase 1** | Foundation: Next.js 16 + Tailwind v4 OKLCH tokens + Step 2 `/design-system` workbench + responsive App Shell + Server-only BFF `httpOnly` auth + migrations `0001–0003` + pgTAP RLS suite + entitlements + static-only PWA + CI | **Complete (pushed to GitHub)** |
| **Phase 2** | Core Workspace: Migrations `0004–0007`, Dashboard v1 (configurable widgets, Quick-Add, weekly insights), Planner (Today, Upcoming, Tasks, Kanban, Calendar, Focus, Review), Growth (Habits, Goals, Analytics), Vault Notes (folders, lossless Markdown editor, autosave + conflict UI, versions), Notifications, Global Search `⌘K` | **Complete (pushed to GitHub)** |
| **Phase 3** | Personal Finance: Migration `0008`, Multi-Currency Accounts, Transactions (keyset pagination, bulk actions, audit trail), Transfers, Categories, Recurring Bills, Budgets, Savings Goals, Loans & EMIs, CSV Import/Export (Indian bank dual columns + 24h undo), Finance Analytics (Indian FY), Dashboard `DASH-02`, `/analytics` v1, Onboarding v2 | **Implemented (lint, typecheck, 60 tests & 57-route build verified; push `0008` + CI pending)** |
| **Phase 4** | Vault Documents, Private Journal, Career & Skills, Full Data Export | Planned |
| **Phase 5** | ORBIT AI (Consent-scoped Read Tools, Human-Confirmed Write Previews, NL Transactions) | Planned |
| **Phase 7a** | R1 Private Beta Hardening (≤ 200 users, pre-monetization) | Planned |
| **Phase 6 + 7b** | SaaS Monetization (Razorpay, Webhooks, Entitlements) & R2 Public Launch | Planned |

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
# Push Phase 1 migrations (0001–0003) to your linked Hosted Supabase Dev project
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
| `npm run test:e2e` | Run Playwright E2E smoke + axe accessibility tests (browsers optional locally; runs in CI) |
| `npm run clean` | Remove `.next`, `coverage`, and test output directories to keep disk usage tidy |
| `npm run verify` | Run `lint && typecheck && test && build` |

## Documentation Index

- Product: [PRD](./docs/product/01-prd.md) · [User Stories](./docs/product/02-feature-breakdown-and-user-stories.md) · [Roadmap](./docs/product/12-roadmap.md) · [Decisions](./docs/product/decisions.md) · [Backlog & DoD](./docs/product/backlog-and-checklist.md) · [Risk Register](./docs/product/14-risk-register.md)
- Architecture: [Software Architecture](./docs/architecture/06-software-architecture.md) · [Security & RLS](./docs/architecture/08-security-and-rls.md) · [Auth Guide](./docs/architecture/auth-and-authz-guide.md) · [Env Vars](./docs/architecture/env-vars.md) · [Deployment Guide](./docs/architecture/deployment-guide.md)
- Database & API: [Database Schema](./docs/database/07-database-schema.md) · [API & Server Actions](./docs/api/09-api-and-server-actions.md) · [Test Strategy](./docs/architecture/13-test-strategy.md)
