# ORBIT — Product & Architecture Decision Log

| Field | Value |
|---|---|
| Status | **Active — Single Source of Truth for Decisions** |
| Last updated | 2026-12-26 |
| Companion | [Architecture Decisions Review](../reviews/architecture-decisions.md) · [Open Questions](./open-questions.md) |

Every architectural or product decision that refines the ORBIT Master Specification is recorded here.

---

## 1. Phase 0 Core Decisions (`D-001` – `D-031`)

> Note: Unused historical ID slots (`D-004`–`D-006`, `D-008`–`D-011`, `D-015`–`D-028`) are intentionally retired rather than renumbered so existing cross-references remain immutable.

| ID | Topic | Decision | Status | References |
|---|---|---|---|---|
| `D-001` | Architecture style | Modular monolith (Next.js App Router + Supabase PostgreSQL); no premature microservices | **Approved** | [06-software-architecture.md](../architecture/06-software-architecture.md) |
| `D-002` | Package manager | `npm` with committed `package-lock.json` | **Approved** | [06-software-architecture.md](../architecture/06-software-architecture.md) |
| `D-003` | Money wire transport | Store money as `NUMERIC(19,4)`; cast to `text` over PostgREST (`amount::text`); compute in TypeScript with `decimal.js`; forbid JS `number` for money | **Approved** | [07-database-schema.md](../database/07-database-schema.md) |
| `D-007` | Multi-currency FX | No automatic FX conversion in MVP; never sum different currencies; totals grouped per ISO-4217 currency | **Approved** | [01-prd.md](./01-prd.md), [07-database-schema.md](../database/07-database-schema.md) |
| `D-012` | Tag storage | Store tags as `text[]` (≤ 20 items, 1–40 chars, lowercase, validated via `private.is_valid_tags()`) with GIN index | **Approved** | [07-database-schema.md](../database/07-database-schema.md) |
| `D-013` | Notes/journal editor | **Spike resolved (Phase 2):** Canonical-Markdown rich editor (`src/features/vault/domain/markdown.ts` + `note-editor-client.tsx`) with formatting toolbar, Write/Split/Preview modes, clickable checklist sync, GFM tables, pure React AST rendering (zero `dangerouslySetInnerHTML` XSS), lossless Markdown round-trip, and zero extra ProseMirror bundle weight. | **Approved & Implemented** | [05-design-system.md](../design/05-design-system.md), [06-software-architecture.md](../architecture/06-software-architecture.md) |
| `D-014` | Full-text search config | Use PostgreSQL `simple` FTS configuration on generated `tsvector` columns for multilingual / Indian-name safety | **Approved** | [07-database-schema.md](../database/07-database-schema.md) |
| `D-029` | Minimum user age | MVP accounts require 18+ self-attestation to comply with India DPDP Act 2023 minor-consent rules | **Approved (confirm legal wording in OQ-06/OQ-07)** | [01-prd.md](./01-prd.md), [08-security-and-rls.md](../architecture/08-security-and-rls.md) |
| `D-030` | Route-group structure | Refined App Router layout separating `(marketing)`, `(auth)`, `auth/`, `(workspace)`, `api/`, and `offline/` | **Approved** | [06-software-architecture.md](../architecture/06-software-architecture.md), [04-information-architecture.md](./04-information-architecture.md) |
| `D-031` | Finance test parity | Maintain shared JSON finance test vectors (`tests/fixtures/finance/vectors.json`) executed against both SQL functions (`supabase/tests/0008_finance_rls.test.sql`) and TypeScript `decimal.js` domain helpers (`tests/unit/finance-domain.test.ts`) | **Approved & Implemented** | [07-database-schema.md](../database/07-database-schema.md), [13-test-strategy.md](../architecture/13-test-strategy.md) |

---

## 2. Phase 0 Readiness Review ADRs (`ADR-01` – `ADR-14`)

Full context, alternatives, and trade-offs live in [architecture-decisions.md](../reviews/architecture-decisions.md).

| ID | Title | Approved Decision / Direction | Status | Effective |
|---|---|---|---|---|
| `ADR-01` | Local Development Environment | **NTFS In-Place + Hosted Supabase + GitHub Actions CI (Amended 2026-12-26):** preserve existing workspace at `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT` (`ntfs3`, `27 GiB` free — symlinks, `chmod`, case-sensitivity, native `inotify`, and Next.js 16 Turbopack HMR verified working); apply lightweight workarounds (`git core.filemode false`, no `:` in filenames, npm/Playwright caches redirected off tight `ext4` onto NTFS); Hosted Supabase Dev (`orbit-dev`, `ap-south-1`) as primary DB; project-local `npx supabase` CLI; GitHub Actions CI for ephemeral Supabase migrations, pgTAP RLS, and Playwright E2E (local Playwright browsers optional; no local Docker stack). | **Approved (Amended)** | Active ([Setup Guide](../architecture/dev-environment-setup.md)) |
| `ADR-02` | Migration Sequencing | **Phase-ordered migrations** (`0001–0003` P1, `0004–0007` P2, `0008` P3, `0009–0011` P4, `0012–0014` P5) with deferred FKs (`ALTER TABLE`) and idempotent default finance-category backfill in `0008_finance`. Must run cleanly from an empty database. | **Approved** | Phase 1 |
| `ADR-03` | Auth Cookie Model | **Server-only BFF with `httpOnly: true` cookies.** Do not add `lib/supabase/browser.ts`. Verify session refresh (`src/proxy.ts`), logout, OAuth callback, and protected routes. Direct browser-to-Storage uploads use short-lived signed upload tokens only. | **Approved** | Phase 1 |
| `ADR-04` | Tax Retention vs Account Erasure | Separate personal account data from legally required financial records; use non-cascading, anonymized payment retention (`payments.user_id nullable ON DELETE SET NULL` + `anonymized_user_hash` / dedicated ledger). **Do not claim statutory compliance until retention periods and obligations are verified by qualified legal counsel (`OQ-05`).** | **Approved as architectural direction (Subject to legal review)** | Phase 1 schema / Legal review before R2 |
| `ADR-05` | OAuth & Legal Consent | Nullable consent timestamps on `profiles` (`age_confirmed_at`, `terms_accepted_at`, `privacy_accepted_at`) + mandatory server-side `/onboarding/consent` gate. Separate Terms of Service and Privacy Policy consents with version tracking via `accept_terms()`. | **Approved** | Phase 1 |
| `ADR-06` | Private Beta Before Monetization | Ship **R1 Private Beta** after Phase 5 + Phase 7a security hardening; implement **Phase 6 Monetization** + Phase 7b hardening afterwards for **R2 Public Launch**. | **Approved** | Roadmap |
| `ADR-07` | Finance Domain Rules & India Enhancements | **Resolved (Phase 3):** Archiving non-zero accounts permitted (excluded from active Liquid Position/Net Worth; ledger remains viewable); separate `account_transfers` merged in account ledgers and excluded from analytics; manual recurring rules support Confirm & Skip; loan linked expense requires matching account currency; Indian FY (`Apr 1 – Mar 31`) analytics preset & dual `Withdrawal`/`Deposit` CSV mapping implemented; credit-card negative balance displayed as Outstanding; savings net balance floor ≥ 0 enforced by DB trigger. | **Approved & Implemented** | Phase 3 |
| `ADR-08` | Vercel Hosting Tier, Serverless Limits & Background Jobs | **Phase 3 Slice Resolved:** ≤ 5 MB CSV uploads routed via `POST /api/finance/import/preview` (bypassing 1 MB Server Action limit) with durable RLS-protected `public.import_previews` (30-min TTL). **Deferred to Phases 4 & 6:** Vault ZIP export streaming/manifest architecture (`AUTH-08`) and 15-min billing reconciliation cron (`Vercel Pro` vs `pg_cron`+`pg_net`). | **Partial (Phase 3 Implemented · P4/P6 Deferred)** | Phase 3 / Resolve P4 & P6 before respective phases |
| `ADR-09` | Technology Stack Verification | Live registry & peer checks completed (`2026-12-26`) and pinned in `package.json` + `package-lock.json` (`next@16.5.3`, `react@19.3.1`, `typescript@6.0.3`, `tailwindcss@4.3.5`, `@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.121.0`, `vitest@5.1.2`, `@playwright/test@1.66.1`, `supabase@3.8.0`). Static-only SW caching (never cache authenticated HTML with CSP nonces). | **Approved & Verified** | Phase 1 scaffold |
| `ADR-10` | AI Scope, Metering, Cost Telemetry & Atomicity | Atomic `confirmProposal` (`executing` claim + `client_id` idempotency), server-side history load, content-free `ai_usage_logs`, on-demand weekly review, AI category suggestions scope, `ai.document_actions` metering, UTC/cycle quota anchor. | **Deferred** | Resolve before Phase 5 |
| `ADR-11` | Subscription Lifecycle Completeness | Plus ↔ Pro upgrades (India UPI Autopay mandate re-auth), Pro → Plus downgrades, resubscribe overlap guard, full refund revocation, GST pricing/invoicing (`OQ-04`). | **Deferred** | Resolve before Phase 6 |
| `ADR-12` | India DPDP Act 2023 Compliance Scope | Right to Nominate (§14), Eighth Schedule notice languages (§5(3)), inactivity erasure policy, off-site vault backup erasure window (`OQ-06`). | **Deferred** | Resolve with counsel before R1/R2 |
| `ADR-13` | Direct PostgREST Hardening | Revoke direct `INSERT`/`DELETE` on `public.documents` from `authenticated`; isolate `private.rate_limit_hit` and `private.refund_usage`; fix `consume_usage()` first-insert limit bypass + `qty > 0`; restrict `avatars` uploads; make `note_versions` select-only with ≥ 5 min snapshot cooldown; test direct PostgREST access in pgTAP/integration tests. | **Approved** | Phase 1+ |
| `ADR-14` | Companion Docs & Step 2 Prototypes | Create `decisions.md`, `open-questions.md`, `backlog-and-checklist.md`, `known-issues.md`; resolve all broken links; build Step 2 interactive prototypes as a Phase 1.3–1.4 `/design-system` workbench using real restyled primitives. | **Approved** | Phase 0 / Phase 1.3 |
