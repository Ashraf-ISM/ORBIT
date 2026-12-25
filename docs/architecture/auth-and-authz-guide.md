# ORBIT — Authentication & Authorization Guide

Status: **Phase 1 Implemented** · ADRs: `ADR-03`, `ADR-04`, `ADR-05`, `ADR-13`

## 1. Server-Only BFF Architecture (`ADR-03`)
- ORBIT deliberately omits any browser-side Supabase client (`src/lib/supabase/browser.ts` is banned by ESLint).
- Every Supabase auth cookie is wrapped by `enforceBffCookieOptions()` (`src/lib/supabase/cookie-options.ts`) enforcing `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, and `secure: true` in production.
- `src/proxy.ts` (Next.js 16 proxy) refreshes session cookies via `createServerClient`, validates tokens via `getClaims()` (falling back to `getUser()`), and redirects unauthenticated requests on workspace paths to `/login?next=<safeRelativePath>`.

## 2. Consent Gate (`ADR-05`)
- Email signup collects **separate** 18+ age attestation, Terms of Service consent, and Privacy Policy consent (`TERMS_VERSION`, `PRIVACY_VERSION`) and writes them during `private.handle_new_user()`.
- OAuth signups (`/auth/callback`) bootstrap with `NULL` consent columns so provider sign-in never fails in the trigger.
- `requireWorkspaceContext()` and `defineAction()` block access to all workspace pages and mutations until `age_confirmed_at`, `terms_accepted_at`, and `privacy_accepted_at` are non-null, redirecting to `/onboarding/consent` (which writes consents via privileged RPC `public.accept_terms()`).

## 3. Defense-in-Depth Authorization
1. **Route Proxy (`src/proxy.ts`):** UX redirect + session refresh.
2. **Server Component & `defineAction` (`src/lib/auth/session.ts`, `src/lib/actions/define-action.ts`):** Authoritative session verification, consent check, Zod validation, `private.rate_limit_hit`, entitlement check. Never trusts client-supplied `user_id`.
3. **PostgreSQL Row Level Security (`0002_identity.sql`, `0003_saas_core.sql`):** Every `public` table has `ENABLE` + `FORCE ROW LEVEL SECURITY`, strict column grants (consent columns on `profiles`, select-only on `subscriptions`/`payments`/`usage_records`/`audit_logs`), and `service_role`-only isolation for `internal_rate_limit_hit`, `internal_refund_usage`, and `internal_anonymize_user_billing`.
4. **Privileged Admin Allowlist:** ESLint forbids importing `src/lib/supabase/admin.ts` outside explicitly allowlisted server modules.

## 4. Account Deletion (`AUTH-07`, `ADR-04`)
- Requires live password verification (`signInWithPassword`) and explicit `DELETE` confirmation inside a native `<dialog>` modal.
- Calls `internal_anonymize_user_billing(userId, hmacHash)` before `auth.admin.deleteUser(userId)` so personal records cascade-delete while non-cascading billing rows retain only `anonymized_user_hash` (legal compliance pending `OQ-05` counsel review).
