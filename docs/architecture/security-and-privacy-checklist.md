# ORBIT — Security & Privacy Checklist

| Field | Value |
|---|---|
| Status | **Phase 7 Hardened — Active Release Gate** |
| Last updated | 2026-12-26 |
| Master Spec Reference | §10 Security & Privacy · §15 Doc #7 |
| Related | [Security & RLS Strategy](./08-security-and-rls.md) · [Auth & Authz Guide](./auth-and-authz-guide.md) · [Launch Readiness Audit](../reviews/phase-7-launch-readiness-audit.md) |

> **Verification Rule:** Items marked **Verified** are backed by automated code checks, ESLint architectural rules, Vitest suites, or compiled bundle audits. Items marked **Host / CI Pending** or **Legal / Ops Pending** MUST be executed outside the local dev sandbox before external R1 Private Beta or R2 Public Launch.

---

## 1. Authentication, Session & Transport Security

| # | Control | Status | Evidence / Implementation |
|---|---|---|---|
| `SEC-01` | Server-only BFF authentication with `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookies (`ADR-03`) | **Verified** | `src/lib/supabase/cookie-options.ts`, `src/lib/supabase/proxy.ts`, ESLint `no-restricted-imports` banning `@/lib/supabase/browser` |
| `SEC-02` | Never trust client-provided `user_id`; always derive user from server session | **Verified** | `defineAction()` (`src/lib/actions/define-action.ts`), `requireWorkspaceContext()`, RLS `WITH CHECK (user_id = auth.uid())` |
| `SEC-03` | Safe open-redirect protection on `?next=` and auth callbacks | **Verified** | `src/lib/auth/redirects.ts` + `tests/unit/auth-and-security.test.ts` |
| `SEC-04` | Separate Terms of Service, Privacy Policy, and 18+ consent attestation with server-side `/onboarding/consent` gate (`ADR-05`) | **Verified** | `src/app/(auth)/signup/`, `src/app/(workspace)/onboarding/consent/`, `defineAction` consent check |
| `SEC-05` | Per-request cryptographic CSP nonces (`'strict-dynamic'`), zero `'unsafe-inline'` or `'unsafe-eval'` in production `script-src` | **Verified** | `src/lib/security/csp.ts`, `src/proxy.ts`, `tests/unit/phase7-hardening.test.ts`, `tests/e2e/phase7-hardening.spec.ts` |
| `SEC-06` | Full security headers (`HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `COOP`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, `poweredByHeader: false`) | **Verified** | `next.config.ts` + `tests/e2e/phase7-hardening.spec.ts` |
| `SEC-07` | Authenticated workspace HTML & API responses emit `Cache-Control: private, no-store, max-age=0`; Service Worker never caches dynamic HTML (`ADR-09`) | **Verified** | `src/proxy.ts`, `public/sw.js` |

---

## 2. Database, Row Level Security & Direct PostgREST Hardening (`ADR-13`)

| # | Control | Status | Evidence / Implementation |
|---|---|---|---|
| `DB-01` | RLS enabled on every user-owned table across migrations `0001–0013` | **Code Complete · CI Pending** | Migrations `0001`–`0013` + pgTAP catalog & 5-actor tests (`supabase/tests/0001`–`0013`); requires `npx supabase db push` + CI `database-rls` run |
| `DB-02` | Composite ownership foreign keys (`(parent_id, user_id)`) prevent cross-user linking | **Code Complete · CI Pending** | Verified in migrations `0004`–`0013` and pgTAP cross-user FK assertions |
| `DB-03` | Direct PostgREST `INSERT`/`DELETE` revoked on `documents`; direct `UPDATE` revoked on `ai_action_proposals`; direct writes revoked on `subscriptions`, `payments`, `usage_records`, `audit_logs`, `billing_events`, `export_jobs` | **Code Complete · CI Pending** | Migrations `0003`, `0009`, `0012`, `0013` + pgTAP direct-PostgREST negative tests |
| `DB-04` | `createSupabaseAdminClient()` restricted to ESLint-allowlisted server modules | **Verified** | `eslint.config.mjs` (`orbit/admin-client-allowlist`) — `0` errors |
| `DB-05` | Atomic usage metering (`consume_usage`) prevents negative/zero abuse, first-insert overshoot, and race conditions | **Code Complete · CI Pending** | `0003_saas_core.sql` + `supabase/tests/0003_saas_core_rls.test.sql` |

---

## 3. Private Storage & File Upload Security

| # | Control | Status | Evidence / Implementation |
|---|---|---|---|
| `FILE-01` | Private-only Storage buckets (`vault`, `avatars`, `exports`); zero public URLs for private documents | **Verified (Code) · CI Pending** | `0009_documents_and_storage.sql`, `GET /api/vault/documents/[id]/download` (60 s signed URL after RLS check) |
| `FILE-02` | Strict MIME allowlist rejecting SVG, HTML, scripts, and executables + server magic-byte verification | **Verified** | `src/features/vault/domain/files.ts`, `tests/unit/phase4-domains.test.ts` |
| `FILE-03` | File size limits, per-plan storage quota enforcement, and storage object purge during account deletion | **Verified (Code)** | `src/features/vault/server/storage.ts`, `src/features/auth/server/account-deletion.ts` |
| `FILE-04` | Optional third-party malware/AV scanning evaluation (`KI-05`, `R-12`) | **Ops Pending (Pre-R2)** | Documented in [Known Issues](../product/known-issues.md) & [Risk Register](../product/14-risk-register.md) |

---

## 4. ORBIT AI Safety & Privacy Controls

| # | Control | Status | Evidence / Implementation |
|---|---|---|---|
| `AI-01` | Server-side AI gateway only; zero AI API keys or raw env names in client bundles | **Verified** | `src/lib/ai/provider.ts`, `scripts/check-budgets.mjs` (`0` secret leaks in `.next/static/`) |
| `AI-02` | Zero arbitrary SQL execution; 18 controlled tools reuse RLS-scoped application services | **Verified** | `src/features/ai/server/tools.ts`, `orchestrator.ts` |
| `AI-03` | Human-in-the-loop preview & atomic `claim_ai_proposal` confirmation for all 6 write actions | **Verified** | `0012_ai.sql`, `src/features/ai/server/proposals.ts`, `AiProposalCard` |
| `AI-04` | Journal excluded from AI by default; granular per-module `ai_access_*` toggles enforced server-side | **Verified** | `src/features/ai/domain/scopes.ts`, `tests/unit/ai-safety-and-domain.test.ts` |
| `AI-05` | 46-prompt red-team injection / SQL / secret-exfiltration / cross-user escape suite & non-advice disclaimers | **Verified** | `tests/unit/ai-safety-and-domain.test.ts` (`100%` line coverage on `safety.ts` & `scopes.ts`) |
| `AI-06` | One-click **Delete All AI Data** (`delete_all_ai_data` RPC) + per-document AI clear + `ai_usage_logs` content-free | **Verified (Code)** | `0012_ai.sql`, `/settings/data`, `/ai`, `/vault/documents/[id]` |

---

## 5. Payments, Webhooks & Secret Hygiene

| # | Control | Status | Evidence / Implementation |
|---|---|---|---|
| `PAY-01` | Constant-time HMAC-SHA256 webhook signature verification over raw request body | **Verified** | `src/features/billing/domain/webhooks.ts`, `POST /api/webhooks/razorpay` |
| `PAY-02` | Never trust client checkout success callbacks; entitlements change only after verified webhook or server reconciliation | **Verified** | `src/features/billing/server/service.ts`, `0013_billing.sql` |
| `PAY-03` | Idempotent & monotonic webhook application with row-level locking (`FOR UPDATE`) and full-refund revocation | **Verified (Unit) · CI Pending (pgTAP)** | `0013_billing.sql`, `tests/unit/billing-domain.test.ts`, `supabase/tests/0013_billing_rls.test.sql` |
| `PAY-04` | Compiled client bundle secret-leak scan + CI Gitleaks secret scan + `npm audit --audit-level=high` | **Verified (Bundle) · Host Action Pending** | `npm run check:budgets` (`0` leaks); **Host:** move live keys out of `.env.example` into `.env.local` and restore `.env.example` before committing! |
| `PAY-05` | Redacted server logging (`pino`) & redacted error monitoring (`reportServerError`) stripping tokens/passwords/JWTs/emails/notes | **Verified** | `src/lib/logger/index.ts`, `src/lib/monitoring/redaction.ts`, `tests/unit/phase7-hardening.test.ts` |

---

## 6. India DPDP Act 2023 & Data-Subject Rights (`ADR-04`, `ADR-12`)

| # | Requirement | Status | Action / Notes |
|---|---|---|---|
| `PRIV-01` | Full self-service data export (`AUTH-08`, ZIP archive across all modules) | **Verified (Code)** | `POST /api/account/export`, `/settings/data` |
| `PRIV-02` | Self-service account deletion with password re-auth + `DELETE` confirmation, storage purge, and anonymized payment retention (`ADR-04`) | **Verified (Code)** | `src/features/auth/server/account-deletion.ts`, `0003_saas_core.sql` |
| `PRIV-03` | Legal verification of Privacy Notice, Terms, Refund Policy, Grievance Officer details, Right to Nominate, and Eighth Schedule notice obligations (`OQ-06`, `OQ-07`) | **Legal Pending (Pre-R1 / Pre-R2)** | Requires qualified Indian legal counsel review before external beta/public launch |
| `PRIV-04` | CA / Tax counsel confirmation of GST treatment (`OQ-04`) and statutory anonymized payment retention window (`OQ-05`) | **Legal / CA Pending (Pre-R2)** | Required before enabling commercial paid subscriptions |
| `PRIV-05` | OpenAI Zero Data Retention (ZDR) & subprocessor disclosure (`OQ-09`) | **Ops / Legal Pending (Pre-R1)** | Confirm API data-retention settings on production OpenAI account |
