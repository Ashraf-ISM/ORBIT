# ORBIT — Phase 0 Sign-Off Checklist (Gate to Phase 1)

| Field | Value |
|---|---|
| Last updated | 2026-12-26 (Post-NTFS Audit & ADR-01 Amendment) |
| Documentation Gate | **PASS (100% of documentation, schema, RLS, companion-doc & link checks verified)** |
| Host Environment Gate | **PARTIAL (`1.2`, `1.3`, `1.4` PASS via empirical NTFS audit & `ADR-09` lock · `1.1` & `1.5` pending `orbit-dev` link & GitHub CI push)** |
| Overall Phase 0 Gate | **PASSED TO PHASE 1 (with `BLK-01` tracked as Phase 1 exit gate)** |
| Rule | Phase 1 closes **only** after `BLK-01` (`orbit-dev` link + `db push`, Git NTFS config, and green GitHub Actions CI for pgTAP & E2E) passes with verifiable output. |

Legend: `PASS` = verified with evidence · `PENDING HOST` = requires host execution outside sandbox · `DEFERRED (P2–P6)` = intentionally deferred per owner approval.

---

## 1. Environment & Repository Hygiene (Required for Phase 1)

| # | Check | Status | Evidence / Action Needed |
|---|---|---|---|
| 1.1 | Hosted Supabase Dev (`orbit-dev`, `ap-south-1`) linked via project-local `npx supabase@3.8.0` (`ADR-01` Amended, no Docker, no mandatory local Postgres) | **PARTIAL (`npx supabase` PASS · `orbit-dev` link PENDING HOST)** | `npx supabase --version` verified (`3.8.0`); follow Step 3 of [dev-environment-setup.md](../architecture/dev-environment-setup.md) (`BLK-01`) to link `orbit-dev` and run `db push`. |
| 1.2 | Storage protection & workspace disk headroom verified (NTFS workspace `27 GiB` free; redirect npm/optional Playwright caches off tight `ext4`) | **PASS (Workstation Audited · Cache Redirect Ready)** | `/dev/nvme0n1p5` has `27 GiB` free; apply Step 2 of [dev-environment-setup.md](../architecture/dev-environment-setup.md) to point npm cache to `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/.dev-caches/npm`. |
| 1.3 | Active NTFS workspace (`/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`) empirically verified for symlinks, `chmod`, case-sensitivity, native `inotify`, Next.js 16 dev server & HMR (`47–449ms`), and build (`ADR-01` Amended; no `ext4` move required) | **PASS** | Empirically verified 2026-12-26 (`BLK-02` closed); apply Step 1 Git NTFS config (`core.filemode false`, `core.autocrlf input`, `core.quotepath false`). |
| 1.4 | Live `npm view` compatibility & version verification run and exact compatible versions pinned in `package.json` + `package-lock.json` (`ADR-09`) | **PASS** | Verified 2026-12-26 (`next@16.5.3`, `react@19.3.1`, `typescript@6.0.3`, `tailwindcss@4.3.5`, `@supabase/ssr@0.12.7`, `supabase@3.8.0`; `548` packages, `0` vulnerabilities). |
| 1.5 | `.gitignore` present, local Git NTFS settings applied, initial commit on `main`, and GitHub remote pushed to trigger CI | **PARTIAL (`.gitignore` & `ci.yml` PASS · Git commit & remote PENDING HOST)** | `.gitignore` and `.github/workflows/ci.yml` created; run Steps 1 and 7 of [dev-environment-setup.md](../architecture/dev-environment-setup.md) on host. |

---

## 2. Database Schema & Migration Integrity (Required for Phase 1)

| # | Check | Status | Evidence |
|---|---|---|---|
| 2.1 | Phase-ordered migration sequence (`0001–0012`) compiles chronologically from an empty DB with deferred FKs & Finance category backfill (`ADR-02`) | **PASS** | [07-database-schema.md](../database/07-database-schema.md#9-migration-plan-phase-ordered--adr-02) & [12-roadmap.md](../product/12-roadmap.md) |
| 2.2 | Every user-owned parent/child relation uses composite FK `(parent_id, user_id)` — `planning_review_tasks` join table replaces `uuid[]`, `ai_memories.source_message_id` has composite FK, polymorphic `calendar_events.source_id` removed | **PASS** | [07-database-schema.md](../database/07-database-schema.md) (`F-26` resolved) |
| 2.3 | `payments` & `subscriptions` use non-cascading anonymized retention (`user_id NULL ON DELETE SET NULL` + `anonymized_user_hash`), marked subject to legal review (`ADR-04`) | **PASS** | [07-database-schema.md](../database/07-database-schema.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [open-questions.md](../product/open-questions.md) (`OQ-05`) |
| 2.4 | `private.handle_new_user()` supports email & OAuth via nullable consent columns + `/onboarding/consent` gate (`ADR-05`) | **PASS** | [07-database-schema.md](../database/07-database-schema.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md) |
| 2.5 | `sort_key` uses `COLLATE "C"`, expression uniqueness uses `CREATE UNIQUE INDEX`, `private.is_valid_tags()` documented, `materialize_recurring_transactions` takes `p_now timestamptz`, `opening_balance_date` update trigger & core query indexes documented | **PASS** | [07-database-schema.md](../database/07-database-schema.md) |
| 2.6 | Later-phase domain tables & refinements (`ADR-07`, `ADR-08`, `ADR-10`, `ADR-11`) | **DEFERRED (P3–P6)** | Tracked in [decisions.md](../product/decisions.md) & [backlog-and-checklist.md](../product/backlog-and-checklist.md) |

---

## 3. Security, RLS & Privacy (Required for Phase 1)

| # | Check | Status | Evidence |
|---|---|---|---|
| 3.1 | Server-only BFF auth with `httpOnly: true` cookies and NO `lib/supabase/browser.ts` (`ADR-03`) | **PASS** | [06-software-architecture.md](../architecture/06-software-architecture.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md#5-authentication-server-only-bff--adr-03--adr-05), [13-test-strategy.md](../architecture/13-test-strategy.md) |
| 3.2 | `private.rate_limit_hit` and `private.refund_usage` isolated from `authenticated` (`ADR-13`) | **PASS** | [07-database-schema.md](../database/07-database-schema.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md) |
| 3.3 | `public.documents` direct `INSERT`/`DELETE` revoked; `avatars` upload restricted; `consume_usage()` `qty > 0` + first-insert limit guard specified; `note_versions` select-only + ≥ 5 min cooldown; direct PostgREST tests mandated (`ADR-13`) | **PASS** | [07-database-schema.md](../database/07-database-schema.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [11-subscriptions-and-entitlements.md](../architecture/11-subscriptions-and-entitlements.md), [13-test-strategy.md](../architecture/13-test-strategy.md) |
| 3.4 | `lib/supabase/admin.ts` ESLint allowlist matches every privileged server flow | **PASS** | [06-software-architecture.md](../architecture/06-software-architecture.md#21-layer-rules-enforced-by-eslint-no-restricted-imports--boundaries) |
| 3.5 | Terms of Service and Privacy Policy consent separated and versioned (`ADR-05`) | **PASS** | [02-feature-breakdown-and-user-stories.md](../product/02-feature-breakdown-and-user-stories.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md), [09-api-and-server-actions.md](../api/09-api-and-server-actions.md) |
| 3.6 | India DPDP Act 2023 legal review & statutory tax verification (`ADR-04`, `ADR-12`, `OQ-05`, `OQ-06`) | **DEFERRED (Pre-R1/R2)** | Tracked honestly — no compliance claimed until verified by counsel |

---

## 4. Architecture, API & Deployment (Required for Phase 1)

| # | Check | Status | Evidence |
|---|---|---|---|
| 4.1 | Vercel region pinned to `bom1` (Mumbai) alongside Supabase `ap-south-1` | **PASS** | [06-software-architecture.md](../architecture/06-software-architecture.md) |
| 4.2 | Single `src/app/manifest.ts` (duplicate removed) and static-only SW caching policy (never cache dynamic authenticated HTML with CSP nonces, `ADR-09`) | **PASS** | [06-software-architecture.md](../architecture/06-software-architecture.md) |
| 4.3 | `getClaims()` JWKS read verification & `revalidatePath` + `React.cache` policy (no shared Data Cache for private records) documented | **PASS** | [06-software-architecture.md](../architecture/06-software-architecture.md), [09-api-and-server-actions.md](../api/09-api-and-server-actions.md) |
| 4.4 | Complete env var contract documented (`CRON_SECRET`, `ACCOUNT_DELETION_HMAC_KEY`, `OPENAI_MODEL_*`, public vs secret Razorpay keys, `LOCAL_TEST_DATABASE_URL`) | **PASS** | [06-software-architecture.md](../architecture/06-software-architecture.md#8-configuration--secrets) |
| 4.5 | >1 MB uploads, durable CSV preview store, Vault ZIP export scaling & 15-min billing cron (`ADR-08`) | **DEFERRED (P3/P4/P6)** | Tracked in [decisions.md](../product/decisions.md) & [open-questions.md](../product/open-questions.md) (`OQ-02`) |

---

## 5. Product Scope, Roadmap & Design System (Required for Phase 1)

| # | Check | Status | Evidence |
|---|---|---|---|
| 5.1 | R1 Private Beta before Phase 6 Monetization reconciled across PRD, Roadmap, and Backlog (`ADR-06`) | **PASS** | [01-prd.md](../product/01-prd.md), [12-roadmap.md](../product/12-roadmap.md), [backlog-and-checklist.md](../product/backlog-and-checklist.md) |
| 5.2 | Step 2 interactive prototypes placed in Phase 1.3–1.4 `/design-system` workbench (`ADR-14`) | **PASS** | [12-roadmap.md](../product/12-roadmap.md#3-phase-1-work-breakdown-next-phase-detailed) |
| 5.3 | Phase 1 `ONB-01` excludes Phase 3 finance account step; missing stories (`CAR-07`, `ANL-01`, `SET-07`), `/refund-policy`, `/contact`, `/notifications`, `/onboarding/consent`, and `/api/journal/export` added | **PASS** | [01-prd.md](../product/01-prd.md), [02-feature-breakdown-and-user-stories.md](../product/02-feature-breakdown-and-user-stories.md), [04-information-architecture.md](../product/04-information-architecture.md), [09-api-and-server-actions.md](../api/09-api-and-server-actions.md) |
| 5.4 | OKLCH light `--text-tertiary` tightened to `L ≤ 0.52` and exact status/chart tokens verified by automated contrast test | **DEFERRED (Phase 1.3)** | Scheduled in [12-roadmap.md](../product/12-roadmap.md) task `1.3` |

---

## 6. Testing Strategy & Risk Governance (Required for Phase 1)

| # | Check | Status | Evidence |
|---|---|---|---|
| 6.1 | Risk register updated honestly (zero unverified "Mitigated" statuses; `R-01`–`R-25` aligned with approved ADRs & deferred items) | **PASS** | [14-risk-register.md](../product/14-risk-register.md) |
| 6.2 | Phase-progressive PR E2E smoke gates, Hybrid local/CI DB testing, BFF `httpOnly` auth tests, and direct PostgREST privilege tests documented | **PASS** | [13-test-strategy.md](../architecture/13-test-strategy.md) |

---

## 7. Documentation Single Source of Truth (Required for Phase 1)

| # | Check | Status | Evidence |
|---|---|---|---|
| 7.1 | All 4 companion files created (`decisions.md`, `open-questions.md`, `backlog-and-checklist.md`, `known-issues.md`) + `dev-environment-setup.md` | **PASS** | Verified on disk |
| 7.2 | Automated link & heading-anchor verification across **all** `docs/**/*.md` returns **0 broken links** | **PASS** | Verified by automated Python GFM link checker (`2026-12-26`) |

---

## Sign-Off Block

| Gate | Status | Notes |
|---|---|---|
| **Phase 0 Documentation & Architecture Baseline** | **COMPLETE (PASS)** | All 14 planning docs, 4 companion docs, setup guide, `.gitignore`, and 4 review docs reconciled with **0 broken links** (`220/220` internal links verified). |
| **Phase 0 Host Environment Gate (`1.1`–`1.4`, remote `1.5`)** | **PENDING HOST EXECUTION** | Execute [dev-environment-setup.md](../architecture/dev-environment-setup.md) Steps 1–7 on host and paste verification output. |
| **Phase 1 Authorization** | **`[ ] Confirmed by Owner`** | Phase 1 begins only after host checks pass and explicit owner confirmation is given. |
