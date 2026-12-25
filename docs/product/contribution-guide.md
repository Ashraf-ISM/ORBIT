# ORBIT — Contribution & Engineering Workflow Guide

Status: **Phase 1 Baseline**

## Engineering Process (Per Feature)
1. Confirm story ID and acceptance criteria in [02-feature-breakdown-and-user-stories.md](./02-feature-breakdown-and-user-stories.md) and [backlog-and-checklist.md](./backlog-and-checklist.md).
2. Respect module boundaries enforced by `eslint.config.mjs`:
   - Never create or import `lib/supabase/browser.ts` (`ADR-03`).
   - Never import `lib/supabase/admin.ts` outside the allowlist.
   - App routes must call `features/*/server/{queries,actions,service}` — never repositories directly.
   - `features/*/domain/*` must stay pure (no Next.js or Supabase imports).
3. Keep all database changes in chronological numbered SQL migrations under `supabase/migrations/` (`ADR-02`) with companion pgTAP tests in `supabase/tests/`.
4. Never use JS `number` for monetary math (`src/lib/money/` + `decimal.js` only, `D-003`).
5. Run `npm run verify` (`lint`, `typecheck`, `test`, `build`) before opening a PR.
6. Update docs and [release-notes.md](./release-notes.md) when behavior or contracts change.
