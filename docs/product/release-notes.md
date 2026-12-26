# ORBIT — Release Notes

## `v0.2.0-phase2` (2026-12-26 — Phase 2 Core Workspace)

### Added
- **Database Migrations & pgTAP Suites (`0004–0007`, `ADR-02`, `ADR-13`):**
  - `0004_growth.sql`: `goals`, `goal_milestones`, `habits` (with `last_reminded_on`), `habit_logs` (timezone-aware date trigger), composite FKs, and strict RLS.
  - `0005_planning.sql`: `tasks`, `subtasks`, `calendar_events`, `calendar_event_exceptions`, `reminders`, `notifications` (`ADR-13` select/delete + `read_at`-only update), `focus_sessions`, `planning_reviews`, and `planning_review_tasks` join table (`F-26`).
  - `0006_notes.sql`: `note_folders` (depth ≤ 5 + cycle trigger), `notes` (optimistic concurrency `revision`), and `note_versions` (`ADR-13` select-only + ≥ 5 min snapshot cooldown keeping newest 50).
  - `0007_search_v1_and_reminders_cron.sql`: `SECURITY INVOKER` `search_workspace` RPC + `private.dispatch_reminders()` (with optional `pg_cron` schedule).
- **Dashboard v1 (`/dashboard`) & Analytics v0 (`/analytics`):** Contextual local greeting, live summary stats, configurable/reorderable widgets persisted to `user_settings.dashboard_layout`, shared Quick-Add dialog (`+`), and rule-based Weekly Insights citing exact real numbers.
- **Planner (`/planner/**`):** Today, Upcoming (14d), Tasks (`all`/`overdue`/`completed` + search/priority filters), Task detail (subtasks, recurrence rules, goal linking, reminders), Kanban Board (drag-and-drop + keyboard Left/Right/Up/Down persisting fractional `sort_key`), Month/Week/Day Calendar (DST-safe recurrence expansion + single-occurrence exceptions), persistent Focus Timer (`PLAN-10`), and Daily Plan / Weekly Review (`PLAN-09`).
- **Growth (`/growth/**`):** Non-punitive Habits board (daily, N/week, specific weekdays, Done/Count+/Skip/Undo), Habit detail (12-week heatmap, current/best streak, 30-day consistency, neutral weekday missed-day breakdown), Goals (milestones/numeric/tasks/manual progress modes, reorderable milestones, Markdown reflections), and Growth Analytics.
- **Vault Notes (`/vault/notes/**`):** Nested folders (≤ 5 levels), full-text search with snippets, resolved `D-013` lossless Markdown editor (Write/Split/Preview, formatting toolbar, clickable checklists, zero `dangerouslySetInnerHTML`), 1-second debounced autosave with optimistic-concurrency conflict resolution dialog, and revision history restore.
- **Global Platform (`SET-02`, `SET-04`, `SET-07`):** `⌘K` / `Ctrl+K` Global Search command palette across tasks, goals, and notes; Top-bar Notification Bell popover + `/notifications` history + `/settings/notifications` preferences.

### Pending Verification
- Push Phase 2 migrations `0004–0007` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `database-rls` (pgTAP `0001–0007`) and `e2e-smoke` (`phase1-smoke` + `phase2-routes`).

---

## `v0.1.0-phase1` (2026-12-26 — Phase 1 Foundation)

### Added
- **Project & Stack (`ADR-09`):** Scaffolded Next.js `16.5.3` (App Router, `src/proxy.ts`), React `19.3.1`, TypeScript `6.0.3` strict mode, Tailwind CSS `4.3.5`, ESLint `10.17.0` with architectural layer & admin-allowlist import boundaries, Prettier, Vitest `5.1.2`, and Playwright `1.66.1`.
- **Design System & Step 2 Workbench (`ADR-14`):** Centralized OKLCH light/dark semantic tokens (`src/config/tokens.ts`, `src/app/globals.css`) with automated WCAG 2.2 AA contrast verification, zero-FOUC server-cookie + `<meta name="color-scheme">` theme switching, native `<dialog>` `ConfirmDialog`, accessible UI primitives, and interactive `/design-system` workbench.
- **Responsive App Shell:** Collapsible desktop sidebar, mobile 5-tab bottom navigation + overflow sheet, top bar, contextual AI panel slot, skip link, offline banner, and honest Phase N module shells.
- **Server-Only BFF Auth & Consent Gate (`ADR-03`, `ADR-05`):** `httpOnly: true` cookie enforcement, `src/proxy.ts` session refresh & protection, `/login`, `/signup` (separate 18+, Terms, Privacy checkboxes), `/verify-email`, `/auth/confirm`, `/auth/callback`, `/forgot-password`, `/reset-password`, `/onboarding/consent`, `/onboarding`, and `/settings/{profile,appearance,privacy,security,data}` (including password-verified account deletion).
- **Database Migrations & pgTAP Suite (`ADR-02`, `ADR-04`, `ADR-13`):** `0001_extensions_and_helpers.sql`, `0002_identity.sql`, `0003_saas_core.sql`, local native-Postgres `_local_auth_stub.sql`, dev `seed.sql`, and pgTAP RLS + direct-PostgREST + quota-overflow + non-cascading payment anonymization test suites.
- **Shared Infrastructure:** `defineAction()`, `lib/entitlements` + `<PlanGate>`, `lib/money` (`decimal.js`), `lib/dates` (`@date-fns/tz`), `pino` redacted logger, `lib/env.ts`, static-only PWA (`manifest.ts`, `public/sw.js`, `/offline`), and GitHub Actions CI (`.github/workflows/ci.yml`).

### Known Pending Host Verification
- Local NTFS environment compatibility (symlinks, `chmod`, native `inotify`, Next.js `16.5.3` Turbopack dev server + `47ms–449ms` HMR, lint, typecheck, `32/32` Vitest tests, and `next build`) is verified in-place at `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`. Remaining host steps to close Phase 1: apply local Git NTFS settings, link Hosted Supabase Dev (`orbit-dev`) + `npx supabase db push`, and push to GitHub to run CI (`database-rls` pgTAP + `e2e-smoke`) ([dev-environment-setup.md](../architecture/dev-environment-setup.md)).
