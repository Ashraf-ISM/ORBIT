# ORBIT — Release Notes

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
