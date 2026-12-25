# ORBIT — Implementation Blockers Register

| Field | Value |
|---|---|
| Last updated | 2026-12-26 (Post-NTFS Audit & ADR-01 Amendment) |
| Gate | **1 Open Host Action (`BLK-01`: Hosted `orbit-dev` link + GitHub CI push) to Close Phase 1 Verification** |
| Setup Guide | [docs/architecture/dev-environment-setup.md](../architecture/dev-environment-setup.md) |
| Companion | [phase-0-readiness-review.md](./phase-0-readiness-review.md) · [architecture-decisions.md](./architecture-decisions.md) |

---

## Status Summary

| Status | Count | Blockers |
|---|---:|---|
| **OPEN — Host Action Required** | **1** | `BLK-01` (Git NTFS config + initial push to GitHub CI + link Hosted Supabase Dev `orbit-dev`) |
| **RESOLVED BY EMPIRICAL AUDIT & DESIGN** | **9** | `BLK-02` (NTFS in-place verified working; no `ext4` move required), `BLK-11` (`ADR-09` stack pinned & built), `BLK-03`, `BLK-04`, `BLK-05`, `BLK-06`, `BLK-07`, `BLK-09`, `BLK-10` |
| **DEFERRED TO PHASE 5** | **1** | `BLK-08` (tracked under deferred `ADR-10`) |

---

## 1. Open Host Action (`BLK-01`)

Empirical workstation diagnostics executed on **2026-12-26** directly in `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`:

```text
FS mount : /dev/nvme0n1p5 -> ntfs3 (rw,nosuid,nodev,relatime,uid=1000,gid=1000,windows_names,iocharset=utf8)
Disk     : NTFS workspace 179G total, 27G avail (86%) | Ubuntu ext4 / 105G total, 6.8G avail (94%)
Tools    : node v24.22.2 | npm 11.19.1 | git 2.55.0 | npx supabase 3.8.0 (project-local)
Verified : symlinks, hardlinks, chmod 644/755, exec, case-sensitivity, native inotify,
           Next.js 16.5.3 Turbopack dev server + 47ms-449ms HMR (no polling needed),
           lint (0 err), typecheck (0 err), Vitest (32/32 pass), next build (33/33 routes pass)
Caveats  : windows_names rejects ':' in filenames; git core.filemode=true (set to false);
           npm cache currently on tight ext4 (~/.npm -> redirect to NTFS sibling dir)
```

### BLK-01 [HIGH — OPEN: HOST EXECUTION REQUIRED] — Hosted Supabase Dev (`orbit-dev`) Link, Git NTFS Config & GitHub CI Activation
- **Approved Architecture (`ADR-01` Amended):** Keep repository in `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`, use Hosted Supabase Dev (`orbit-dev`, `ap-south-1`) via `npx supabase`, and run full ephemeral Supabase + pgTAP + Playwright E2E in GitHub Actions CI. **No Docker install, no `ext4` repo move, and no mandatory local PostgreSQL or Playwright browser install required.**
- **Why still open:** Applying `.git/config` writes, logging into Supabase to link `orbit-dev`, creating `.env.local` with real secrets, and pushing to a GitHub remote require host terminal / account credentials outside the agent sandbox.
- **Exact playbook:** Follow Steps 1, 2, 3, and 7 of [dev-environment-setup.md](../architecture/dev-environment-setup.md).
- **Exit verification evidence required:**
  - `git config --local core.filemode` outputs `false` and repo is pushed to GitHub.
  - `npx supabase db push` succeeds cleanly against `orbit-dev` and `.env.local` is configured.
  - GitHub Actions workflow `.github/workflows/ci.yml` passes all 4 jobs (`quality`, `database-rls`, `e2e-smoke`, `secret-scan`).

---

## 2. Resolved Blockers

| ID | Blocker | Resolution Applied | Evidence |
|---|---|---|---|
| **BLK-02** | NTFS (`ntfs3`) workspace compatibility (`F-55`) | **Resolved by user environment decision + empirical audit (`ADR-01` Amended):** Verified symlinks, `node_modules/.bin/*` execution, `chmod`, case-sensitivity, native `inotify`, Next.js `16.5.3` Turbopack dev + `47ms–449ms` HMR, lint, typecheck, `32/32` Vitest tests, and `next build` directly in `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`. Documented lightweight workarounds (`core.filemode false`, no `:` in filenames, NTFS-side caches). No `ext4` migration required. | [dev-environment-setup.md](../architecture/dev-environment-setup.md), [known-issues.md](../product/known-issues.md) |
| **BLK-11** | Live stack version pinning (`ADR-09`) | **Resolved (`2026-12-26`):** Live registry + peer checks executed; exact compatible versions pinned in `package.json` + `package-lock.json` (`next@16.5.3`, `react@19.3.1`, `typescript@6.0.3`, `tailwindcss@4.3.5`, `@supabase/ssr@0.12.7`, `supabase@3.8.0`). | `package.json`, [dev-environment-setup.md](../architecture/dev-environment-setup.md#step-6--verify-nodejs--current-stable-stack-versions-adr-09-gate) |
| **BLK-03** | Broken migration ordering & forward FKs (`F-23`) | **Resolved (`ADR-02`):** Strict phase-ordered migrations (`0001–0003` implemented for Phase 1; `0004–0012` planned for Phases 2–5). | [07-database-schema.md](../database/07-database-schema.md#9-migration-plan-phase-ordered--adr-02), `supabase/migrations/0001–0003` |
| **BLK-04** | `@supabase/ssr` `httpOnly` cookie contradiction (`F-17`) | **Resolved (`ADR-03`):** Server-only BFF implemented (no `lib/supabase/browser.ts`; ESLint enforced; `httpOnly: true` adapter + `src/proxy.ts`). | [06-software-architecture.md](../architecture/06-software-architecture.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md#5-authentication-server-only-bff--adr-03--adr-05) |
| **BLK-05** | `payments` cascade vs Indian tax retention (`F-24`) | **Resolved architecturally (`ADR-04`, subject to `OQ-05` legal review):** Implemented `ON DELETE SET NULL` + `anonymized_user_hash` in `0003_saas_core.sql`; no statutory compliance claimed until counsel verifies. | [07-database-schema.md](../database/07-database-schema.md), `supabase/migrations/0003_saas_core.sql` |
| **BLK-06** | `handle_new_user()` blocks OAuth (`F-25`) | **Resolved (`ADR-05`):** Nullable consent columns + `/onboarding/consent` gate + separate ToS/Privacy consents via `accept_terms()` implemented in `0002_identity.sql` and `(onboarding)/`. | [07-database-schema.md](../database/07-database-schema.md), `supabase/migrations/0002_identity.sql` |
| **BLK-07** | Direct PostgREST holes (`ADR-13`) | **Resolved in Phase 1 schema & pgTAP suite:** Column-restricted `profiles` update grants, `private.rate_limit_hit` & `private.refund_usage` isolated behind `service_role`-only wrappers, hardened `consume_usage()` (`qty > 0` + first-insert limit check), and negative pgTAP tests authored (awaiting CI/`orbit-dev` execution). | `supabase/migrations/0002–0003`, `supabase/tests/0001–0003` |
| **BLK-09** | 4 missing referenced companion docs (`F-01`) | **Resolved (`ADR-14`):** Created `decisions.md`, `open-questions.md`, `backlog-and-checklist.md`, `known-issues.md`; zero broken links verified. | [decisions.md](../product/decisions.md), [open-questions.md](../product/open-questions.md), [backlog-and-checklist.md](../product/backlog-and-checklist.md), [known-issues.md](../product/known-issues.md) |
| **BLK-10** | R1 vs Phase 6/7 roadmap conflict & Step 2 prototypes (`F-06`, `F-10`) | **Resolved (`ADR-06`, `ADR-14`):** Roadmap aligned to Phase 5 → Phase 7a (R1 Private Beta) → Phase 6 (Monetization) → Phase 7b (R2); Step 2 `/design-system` workbench implemented. | [12-roadmap.md](../product/12-roadmap.md), `src/app/(marketing)/design-system/page.tsx` |

---

## 3. Blockers Deferred Beyond Phase 1

| ID | Blocker | Target Phase | Tracked Under |
|---|---|---|---|
| **BLK-08** | Non-atomic AI `confirmProposal` race condition (`F-41`) | Resolve before **Phase 5** | Deferred [ADR-10](./architecture-decisions.md#adr-10--ai-scope-metering-cost-telemetry--atomicity) |
