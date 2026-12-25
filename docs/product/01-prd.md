# ORBIT — Product Requirements Document (PRD)

| Field | Value |
|---|---|
| Document | A. Product Requirements Document |
| Status | **Draft v0.1 — awaiting review** (Phase 0) |
| Owner | Product (ORBIT core team) |
| Source | ORBIT Master Product, Design & Engineering Specification |
| Last updated | 2026-12-26 |

> **Single source of truth.** This PRD is the canonical requirements document. The master specification is the origin; any decision that refines or changes it is recorded in [decisions.md](./decisions.md) and reflected here. Unresolved items live in [open-questions.md](./open-questions.md).

---

## 1. Summary

ORBIT ("Your Personal Operating System") is an AI-assisted personal productivity and life-management SaaS. It unifies personal finance, tasks and calendar, habits and goals, notes and documents, career development, journaling, analytics and a controlled AI assistant in a single workspace.

- **Platforms:** responsive web app + installable PWA; architecture ready for a future native client.
- **Initial market:** India (INR, `en-IN` formatting, Asia/Kolkata default), international later.
- **Business model:** freemium; monthly and annual paid plans (pricing is a hypothesis to validate).

### Positioning
> One intelligent workspace to organize your money, time, goals, knowledge, and personal growth.

### Product principles (from spec, ordered)
1. Simplicity over complexity. 2. Function over decoration. 3. Privacy and security by default. 4. Consistent UX across modules. 5. Useful AI, user stays in control. 6. Reliable data, transparent calculations. 7. Accessibility, performance, responsiveness. 8. Scalable without premature microservices. 9. Modular, maintainable code. 10. Every feature solves a recognizable problem.

## 2. Problem statement

Young adults manage money, time, learning and goals across 5–10 disconnected tools (bank apps, spreadsheets, to-do apps, notes apps, calendars). The fragmentation causes:

- No single picture of "where am I right now?" (money, deadlines, progress).
- Low follow-through on habits and goals because progress is invisible.
- Repeated manual admin (logging expenses, planning the week).
- Privacy anxiety about putting sensitive life data into many services.

ORBIT solves this with one private, connected workspace where every module shares the same identity, design language, search, and an assistant that can reason across authorized data — without bypassing the user's control.

## 3. Target users

| Persona | Core jobs-to-be-done | MVP priority |
|---|---|---|
| **B — Young working professional** (primary validation cohort) | Track salary/expenses/bills/savings; manage work + personal tasks; track skills and learning; one view of responsibilities | **Primary** |
| **A — Student / graduate (18+)** | Study plans, learning goals, personal expenses, notes/docs, career prep | Secondary |
| **C — Freelancer** | Income/expense visibility, project deadlines, admin help from AI | Secondary |

> **Decision D-029:** MVP accounts require users to confirm they are **18 or older** (India DPDP Act 2023 requires verifiable parental consent for minors). See open question OQ-07.

Explicitly **out of scope for MVP**: teams/shared workspaces, business accounting (GST invoicing for the user's own business), bank account aggregation, investment portfolio tracking, external calendar sync, native apps.

## 4. Goals and success metrics

### Product goals (first 6 months after beta)
| Goal | Metric | Initial target (hypothesis) |
|---|---|---|
| Activation | % of signups who, within 7 days, create ≥1 account + ≥3 transactions **or** ≥5 tasks **and** complete onboarding | ≥ 40% |
| Multi-module value | % of weekly active users using ≥3 modules | ≥ 35% |
| Retention | Week-4 retention of activated users | ≥ 30% |
| Trust | Finance calculation defects reported in beta | 0 critical |
| AI usefulness | % of AI transaction previews confirmed without edit | ≥ 70% |
| Monetization (post-Phase 6) | Free → paid conversion | 2–4% |

### Engineering goals
- Zero cross-user data access (RLS tested for every user-owned table).
- p75 LCP < 2.5 s, INP < 200 ms, CLS < 0.1 on a mid-range Android over 4G.
- All finance calculations covered by unit + database tests.

## 5. Scope

### 5.1 Release plan

| Release | Contents | Audience |
|---|---|---|
| **R0 — Internal alpha** | Phases 1–3: foundation, auth, dashboard, planner, habits, goals, notes, settings, finance | Team only |
| **R1 — Private beta** | + Phase 4 (vault documents, journal, career), Phase 5 (AI, free-tier limits), Phase 7 hardening subset | ≤ 200 invited young professionals |
| **R2 — Public launch** | + Phase 6 (plans, Razorpay, entitlements), full Phase 7 | India public |
| **R3+** | Phase 8 growth items (integrations, i18n, native evaluation, Stripe) | International |

### 5.2 MVP functional scope by module

Legend: **M** = must for R1, **S** = should (R1 if capacity, else R2), **L** = later (R3+).

#### Module 1 — Dashboard
| Requirement | Priority |
|---|---|
| Greeting with date/time-of-day in the user's time zone | M |
| Widgets: net position (per currency), income vs expense, monthly spending trend, savings progress, today's tasks & task completion summary, upcoming events, upcoming deadlines (tasks/goals/projects), upcoming bills/EMIs, habit summary, active goals & progress, recent notes, recent journal entries (titles only, hidden if journal privacy lock on), career progress, quick-add | M |
| Rule-based weekly insights (deterministic, no AI) | M |
| AI-generated weekly insights | S (Plus) |
| Show/hide and reorder widgets; persisted per user | M |
| Date-range filter on finance widgets | M |
| Every widget has loading skeleton, empty state, error state; never fabricates data | M |

#### Module 2 — Personal finance
| Requirement | Priority |
|---|---|
| Accounts: cash, savings, current, wallet, credit card, other; name, type, opening balance + date, currency, institution, active flag | M |
| Transactions: income/expense, date, amount, account, category, payment method, description, notes, tags | M |
| Add / edit / delete / duplicate / search / filter / keyset pagination | M |
| Transfers between accounts (incl. cross-currency with both amounts) — never counted as income/expense | M |
| Categories: seeded defaults (spec list) + custom; archive instead of delete when used | M |
| Recurring transactions (daily/weekly/monthly/yearly + interval), auto-post or "due" mode | M |
| Budgets: monthly or custom period, per-category limits, warning threshold, progress, history, budget-vs-actual | M |
| Savings goals: target, contributions history, progress, completion | M |
| Loans: lender, principal, opening outstanding, rate, EMI, start, tenure, next due, payments (principal/interest split) | M |
| Analytics: monthly trend, category distribution, savings rate, cash flow, balances, budget utilization, loan progress, period comparison | M (basic) / S (advanced = Plus) |
| CSV import with column mapping, preview, duplicate detection; CSV export | M |
| Bulk delete / bulk recategorize with confirmation | M |
| Transaction attachments (receipt) | S |
| AI category suggestions; natural-language entry | M (via Phase 5) |
| Auditable change history for finance records | M |
| Multi-currency aggregation with user-provided exchange rates | L |

**Financial rules (non-negotiable):** see [Database schema §4](../database/07-database-schema.md#4-finance-semantics) for the formal definitions. Summary:
- Money is `NUMERIC(19,4)` in PostgreSQL, a decimal **string** on the wire, and `decimal.js` in TypeScript. No `number` arithmetic on money anywhere.
- Every monetary row stores its ISO-4217 currency; a transaction's currency must equal its account's currency (enforced by composite foreign key).
- Amounts are always positive; direction comes from `type` (`income`/`expense`) or the transfer direction.
- Different currencies are never summed. Totals are shown per currency until a documented exchange rate exists.
- `account balance = opening_balance + Σincome − Σexpense + Σtransfers_in − Σtransfers_out` (account currency).
- Credit-card accounts carry negative balances meaning "amount owed"; UI labels it "Outstanding".
- Net worth, income, cash flow and balance are distinct, defined metrics (see schema doc).

#### Module 3 — Planner & tasks
| Requirement | Priority |
|---|---|
| Tasks: title, description (markdown), priority, status, due date (+ optional time), start date, scheduled date, tags, subtasks, project and goal links | M |
| Recurring tasks (next instance created on completion) | M |
| Views: Today, Upcoming, All, Completed, Overdue, Kanban board, Calendar | M |
| Calendar: month / week / day; events (timed + all-day), recurring events with per-occurrence edits; tasks shown by scheduled/due date | M |
| Reminders (in-app notifications) for tasks/events | M; web push S; email L |
| Drag-and-drop: kanban status + order, reschedule on calendar | M (kanban) / S (calendar) |
| Daily planning flow and weekly review | S |
| Focus sessions (timer linked to a task) | S |
| Overdue summary; task recommendations (rule-based; AI later) | S |

#### Module 4 — Growth & habits
| Requirement | Priority |
|---|---|
| Habits: daily, N-times-per-week, specific weekdays; optional daily count target; reminders | M |
| Logs per local date: done / skipped (rest day); edit past 7 days freely, older with confirmation | M |
| Streaks (current, best), consistency %, calendar heatmap, missed-day analysis | M |
| **Non-punitive design:** rest days don't break streaks, copy is supportive, consistency % is primary over streak length | M |
| Goals: short/long-term, category, target date, milestones, progress (milestones / numeric / manual), status, reflections | M |
| Growth analytics: weekly/monthly consistency, goal completion, activity trend | M |

#### Module 5 — Vault
| Requirement | Priority |
|---|---|
| Notes: markdown-first rich editor, folders (nested ≤ 5), tags, search, pin, favorite, archive, autosave with conflict detection | M |
| Note version history (last 50 revisions) | S |
| Documents: PDF, images (JPEG/PNG/WebP/HEIC), Office (DOCX/XLSX/PPTX), TXT/CSV/MD; upload/download/preview (PDF + images), metadata, folders, tags, search, delete | M |
| Private storage, short-lived signed URLs only; storage usage meter; plan quotas | M |
| AI summarize / extract / Q&A on selected docs; convert to note | M (Phase 5, consent-gated) |
| Semantic search (pgvector) | L |

#### Module 6 — Career & skills
| Requirement | Priority |
|---|---|
| Skills: name, category, current/target proficiency (1–5), notes, practice log → last practiced date | M |
| Projects: description, status, dates, progress, milestones, linked tasks, related skills, notes, attachments, portfolio flag + links | M |
| Certifications (with optional document), interview/application records | M |
| Career goals & learning roadmap = goals (category career/learning) with milestones linked to skills | M |
| Resume storage = vault documents of kind `resume` | M |

#### Module 7 — Journal
| Requirement | Priority |
|---|---|
| Entries by date (multiple per day), markdown content, optional mood, tags, search, calendar view, favorites, export (Markdown/JSON) | M |
| Excluded from AI unless `ai_access_journal` explicitly enabled (default **off**) | M |
| Optional "hide journal previews on dashboard" | M |

#### Module 8 — ORBIT AI
| Requirement | Priority |
|---|---|
| Chat with streaming responses; conversation list; delete conversations; history toggle | M |
| Read tools across modules, each gated by consent scope + entitlement | M |
| Write tools produce **previews only**; user confirms; execution through the same service layer as UI | M |
| Natural-language transaction entry (spec workflow) | M |
| Weekly plan, study plan, habit review, project summary, finance summary | M |
| Weekly/monthly AI reports | S (Plus) |
| Usage limits per plan, logging, rate limiting; visible remaining quota | M |
| Persistent disclaimer: may be wrong; not financial/medical advice | M |
| AI memory/personalization | L (explicit opt-in) |

### 5.3 Cross-cutting requirements
| Area | Requirement | Priority |
|---|---|---|
| Auth | Email+password, email verification, login/logout, forgot/reset password, SSR cookie sessions, protected routes, profile + avatar, account deletion | M |
| Auth | OAuth providers (Google) | S |
| Settings | Theme (light/dark/system, persisted), time zone, currency, week start, notifications, AI privacy controls, data export, account deletion | M |
| Search | Global search (Cmd/Ctrl+K) across tasks, notes, transactions, documents, goals, projects (journal only if user opts in) | M |
| PWA | Manifest, icons, standalone, offline shell + explicit offline banner | M; offline quick-add queue S |
| Accessibility | WCAG 2.2 AA target; keyboard, screen reader, focus, contrast, reduced motion | M |
| Billing | Plans, entitlements, Razorpay subscriptions, verified idempotent webhooks, payment history, cancel | M for R2 |
| Legal | Privacy policy, terms, DPDP-aligned consent and data-principal rights (access, correction, erasure, grievance) | M for R1 |
| Observability | Error monitoring (Sentry), structured logs without sensitive data | M |
| Product analytics | Consent-based, separate from personal data (PostHog) | S |

## 6. Non-functional requirements

| Category | Requirement |
|---|---|
| Security | RLS on every user-owned table; server-side authz; secrets server-only; no client-trusted user IDs; private storage; signed URLs ≤ 60 s for downloads; audit logs for sensitive actions |
| Privacy | Data minimization for AI; consent toggles per data domain; journal AI-off by default; export + erasure; no sensitive data in logs or analytics |
| Correctness | Decimal money; documented formulas; date-only vs instant semantics; user time zone for "today" |
| Performance | Budgets in [Software architecture §9](../architecture/06-software-architecture.md#9-performance-budgets); keyset pagination; indexes from query patterns; no N+1 |
| Reliability | Idempotent webhooks/imports/recurring jobs; graceful degradation when AI or payments are unavailable; daily backups (Supabase PITR on paid tier) |
| Accessibility | WCAG 2.2 AA where practical; automated axe checks in E2E |
| Data residency | Supabase project in `ap-south-1` (Mumbai); AI subprocessors disclosed |
| Maintainability | Strict TypeScript; feature modules; shared UI kit; ≥ 80% line coverage on `domain/` pure logic |

## 7. Acceptance criteria for MVP (R1)

R1 ships only when all are true:
1. Every **M** requirement above meets the [Definition of Done](./backlog-and-checklist.md#definition-of-done).
2. RLS test suite passes for 100% of user-owned tables across the five actor classes (anon, owner, other user, invalid ownership, cross-user related record).
3. Finance test vectors (balances, transfers, budgets, loans, savings, recurring materialization) pass in both TypeScript and SQL.
4. E2E suite passes: register, verify, login, create/update transaction, create budget, create task, complete habit, create note, upload document, update settings, AI transaction preview → confirm.
5. No critical/high findings open from the security review; no console errors on core flows; axe shows no serious/critical violations on core pages.
6. Privacy policy, terms and consent flows reviewed.
7. Known issues documented in [known-issues.md](./known-issues.md).

## 8. Assumptions
- Users enter data manually or via CSV; no bank connections.
- English UI at launch; `Intl` formatting (`en-IN` default: lakh/crore grouping).
- Single user per workspace.
- Supabase + Vercel managed services are acceptable vendors; OpenAI is acceptable as AI subprocessor with disclosure.

## 9. Dependencies & constraints
- In-place local development environment (`ADR-01` Amended): existing workspace on NTFS (`/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`, verified compatible with Node 24, symlinks, native `inotify`, and Next.js 16 Turbopack HMR), Hosted Supabase Dev (`orbit-dev`, `ap-south-1`), project-local `npx supabase` CLI, optional local Playwright browsers, and GitHub Actions CI for full migration/pgTAP/E2E validation (no local Docker required; see [dev-environment-setup.md](../architecture/dev-environment-setup.md)).
- Payment provider onboarding (Razorpay KYC, website compliance pages) takes weeks; start in Phase 4.
- Custom SMTP provider required for production auth emails (Supabase default SMTP is rate-limited).

## 10. Related documents
- [B. Feature breakdown & user stories](./02-feature-breakdown-and-user-stories.md)
- [C. User journeys](./03-user-journeys.md)
- [D. Information architecture & routes](./04-information-architecture.md)
- [E. Design system](../design/05-design-system.md)
- [F. Software architecture](../architecture/06-software-architecture.md)
- [G. Database schema & ERD](../database/07-database-schema.md)
- [H. Security & RLS](../architecture/08-security-and-rls.md)
- [I. API & server actions](../api/09-api-and-server-actions.md)
- [J. AI architecture & tools](../architecture/10-ai-architecture.md)
- [K. Subscriptions & entitlements](../architecture/11-subscriptions-and-entitlements.md)
- [L. Roadmap](./12-roadmap.md)
- [M. Test strategy](../architecture/13-test-strategy.md)
- [N. Risk register](./14-risk-register.md)
