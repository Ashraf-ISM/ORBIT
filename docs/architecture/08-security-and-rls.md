# H. Security, Privacy & RLS Strategy

Status: **Draft v0.1**

## 1. Threat model (summary)

| Asset | Threats | Primary controls |
|---|---|---|
| Personal records (finance, journal, notes, documents) | Cross-user access (IDOR), leaked keys, over-broad AI context, logs leaking data | RLS + composite FKs, server-only secrets, AI scopes + minimization, log redaction |
| Accounts | Credential stuffing, session theft, enumeration | Supabase Auth rate limits, leaked-password check, HTTP-only Secure SameSite cookies, generic errors, optional MFA (S) |
| Entitlements/billing | Forged payment success, replayed webhooks, quota tampering | Server-created orders, HMAC-verified webhooks, idempotent `billing_events`, usage writes only via definer function |
| Files | Public exposure, malware, quota bypass, path traversal | Private buckets, signed URLs ≤ 60 s, server-issued upload URLs after quota check, magic-byte sniffing, server-generated paths |
| AI | Prompt injection from documents/notes, unwanted writes, cost abuse | Read tools only via RLS client, writes require confirmation, per-user quotas + rate limits, token caps |
| Infra | Secret leakage in client bundle/CI logs | `server-only`, env schema separation, secret scanning in CI |

## 2. Authorization layers

1. **Proxy/middleware** — session refresh; redirect unauthenticated workspace requests (UX layer, not a security boundary).
2. **Server (application)** — every Server Component query, Server Action and route handler resolves the user via `supabase.auth.getUser()` (or `getClaims()` with JWKS verification) on the server. Client-supplied user IDs are never accepted; schemas omit `user_id`.
3. **Database (RLS)** — authoritative boundary. All app queries use the **user-scoped** client (publishable key + user JWT) so RLS always applies.
4. **Privileged path** — the service-role client exists only in `src/lib/supabase/admin.ts` (`server-only`) and is imported by an allowlist of modules enforced by ESLint (see [architecture §2.1](./06-software-architecture.md#21-layer-rules-enforced-by-eslint-no-restricted-imports--boundaries)). Every admin call must pass an explicitly verified `userId` from the session and is audited.

## 3. RLS policy patterns

### 3.1 Standard user-owned table
```sql
alter table public.<t> enable row level security;
alter table public.<t> force row level security;
revoke all on public.<t> from anon;

create policy "<t>_select_own" on public.<t> for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "<t>_insert_own" on public.<t> for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "<t>_update_own" on public.<t> for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "<t>_delete_own" on public.<t> for delete to authenticated
  using ((select auth.uid()) = user_id);
create index on public.<t> (user_id);  -- or a composite index leading with user_id
```
`(select auth.uid())` is used so the planner evaluates it once per statement (Supabase performance guidance).

### 3.2 Cross-user relationship prevention
RLS on the child only checks the child's `user_id`. A plain FK `task.project_id → projects.id` would still let user A attach a task to user B's project if A learns the UUID (FK checks bypass RLS). Therefore every child references `(parent_id, user_id) → parent(id, user_id)`. Since the insert policy forces `user_id = auth.uid()`, the parent must also belong to the caller. pgTAP tests assert this for **every** FK between user-owned tables (generated from the catalog so new FKs can't be forgotten).

### 3.3 Per-table policy exceptions

| Table | Policy |
|---|---|
| `profiles` | select/update where `id = (select auth.uid())`; no insert (trigger) or delete (account deletion flow) by users; consent columns (`age_confirmed_at`, `terms_*`, `privacy_*`) are nullable initially for OAuth (`ADR-05`) and not directly updatable — written only at signup metadata bootstrap or via `accept_terms()` |
| `user_settings` | select/update where `user_id = (select auth.uid())`; no insert/delete |
| `plans`, `plan_prices`, `plan_features` | select to `anon, authenticated` where `is_active` (features: all); no writes |
| `subscriptions`, `payments` | select own where `user_id = (select auth.uid())` (`user_id IS NULL` anonymized records are never visible to `authenticated`, `ADR-04`); no write grants |
| `usage_records`, `export_jobs` | select own; no write grants |
| `audit_logs` | select own; no write grants |
| `notifications` | select/delete own; update only `read_at` (column grant) |
| `note_versions` | select own only (`ADR-13`); no direct insert/update/delete by `authenticated` |
| `billing_events`, `private.*` | RLS enabled, no policies; `private` schema not exposed |
| `ai_memories` | all policies additionally require `exists(select 1 from user_settings where user_id = (select auth.uid()) and ai_memory_enabled)` |
| `documents` | select own + column-restricted update (`name, folder_id, tags, kind`) only; **direct `INSERT` and `DELETE` revoked from `authenticated` (`ADR-13`)** — create/delete strictly via server services |

### 3.4 Automated RLS guardrails (CI)
- pgTAP: every table in `public` has `relrowsecurity = true` and ≥ 1 policy (except allowlisted public catalogs).
- pgTAP: every table with a `user_id` column has the four standard policies or a documented exception.
- pgTAP: every FK between user-owned tables includes `user_id`.
- Supabase database advisor (security lints) run in CI; any `ERROR` level fails the build.

## 4. Privileged columns pattern
Some columns must never be user-controlled even on own rows (e.g. `documents.size_bytes` — falsifying it bypasses storage quota; `documents.status`).

- `revoke update on public.documents from authenticated; grant update (name, folder_id, tags, kind) on public.documents to authenticated;`
- Privileged columns are written by the server through the admin client (upload finalize) or by SECURITY DEFINER functions that verify inputs.
- Same pattern: `profiles` consent columns, `notifications` (only `read_at`), `ai_action_proposals.status` (transitions only via `decide_proposal()` function), `transactions.source` (insert-only, immutable by trigger).

## 5. Authentication (Server-Only BFF — ADR-03 & ADR-05)
| Control | Implementation |
|---|---|
| Architecture | **Server-only Backend-for-Frontend (BFF) (`ADR-03`)** via `@supabase/ssr` (`createServerClient` only; **no browser-side `lib/supabase/browser.ts`**; no tokens in `localStorage` or `document.cookie`) |
| Cookies | **`httpOnly: true`, `Secure`, `SameSite=Lax`, `path: '/'`** enforced in `setAll` cookie adapter; verified across session refresh (`src/proxy.ts`), logout, OAuth callback, and protected routes |
| Session verification | Asymmetric JWT signing keys + local JWKS `getClaims()` for routine server reads & `src/proxy.ts`; live `getUser()` for sensitive mutations (password change, email change, account deletion, billing) |
| Verification | Email confirmation required (`enable_confirmations`); `/auth/confirm` uses `verifyOtp({ token_hash, type })` server-side |
| Consent gate | Separate Terms of Service and Privacy Policy consent checkboxes at email signup; OAuth signups start with nullable consent columns and are blocked by a mandatory server-side `/onboarding/consent` gate until versioned consent + 18+ attestation are recorded via `accept_terms()` (`ADR-05`) |
| Password policy | ≥ 10 chars, Supabase leaked-password protection (HIBP) enabled |
| Reset | Same-response request; single-use link; sign out other sessions after change |
| Redirects | `next` param must be a relative path starting with `/` and not `//`; allowlisted redirect URLs in Supabase config |
| Rate limits | Supabase Auth built-in + `private.rate_limit_hit` on signup/login/reset forms |
| MFA | TOTP (Supabase MFA) — S, required for future admin users |
| OAuth | Google via server-side PKCE `/auth/callback` (S) |
| Account deletion | Re-auth (password) → cancel subscription → stamp `anonymized_user_hash` on `subscriptions`/`payments` (`ADR-04`) → delete storage objects (admin) → `auth.admin.deleteUser` → cascade personal rows & null `payments.user_id` → `private.account_deletions` record → email |

## 6. Storage security
| Bucket | Public | Limits | Policies |
|---|---|---|---|
| `vault` | no | bucket `file_size_limit` = max plan limit (50 MB); `allowed_mime_types` allowlist | select: `bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text`; **no direct insert/update/delete for `authenticated`** (`ADR-13`) — uploads via short-lived signed upload tokens (`requestUpload`); deletes via server (`deleteDocument`) |
| `avatars` | no | 2 MB; jpeg/png/webp | select own folder; uploads/deletes routed via server (`uploadAvatar`) or locked to single fixed path `{uid}/avatar` so direct client calls cannot accumulate unbounded objects (`ADR-13`) |
| `exports` | no | — | select own folder; objects expire 24 h (cleanup job) |

Upload flow: `requestUpload(name, size, mime)` → server validates type/size/quota, creates `documents` row (`pending_upload`, via server service since direct `INSERT` is revoked) and path `{uid}/{docId}/{safeName}` → admin `createSignedUploadUrl(path)` → browser uploads directly using the signed upload token (no user JWT required in browser) → `finalizeUpload(docId)` → server reads object metadata + first bytes (magic number check) → `ready` or delete object + `failed`. Deletion (`deleteDocument`) deletes both storage object and DB row server-side; nightly reconciliation sweeps any orphaned objects.

Downloads: `GET /api/vault/documents/[id]/download` → authz via RLS read of row → `createSignedUrl(path, 60, { download: name })` → 302. Previews use same with `download: false`. `Content-Disposition` attachment for non-previewable types; SVG and HTML are **not** allowed types (XSS).

Malware scanning: not available natively — risk R-12; mitigations: strict allowlist, no inline rendering of Office files, previews only for PDF (sandboxed `<iframe sandbox>` / pdf.js) and raster images.

## 7. Application security controls
| Control | Implementation |
|---|---|
| Input validation | Zod on every action/route; DB constraints as second line |
| CSRF | Server Actions: Next.js origin check (configure `serverActions.allowedOrigins`); route handlers performing mutations require JSON content-type + same-origin `Origin` check; webhooks exempt but signature-verified |
| Security headers | CSP with nonces (script-src 'self' 'nonce-…'; connect-src Supabase/Sentry/PostHog; frame-ancestors 'none'), HSTS, X-Content-Type-Options, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy minimal |
| XSS | React escaping; markdown rendered with sanitization (rehype-sanitize allowlist); no `dangerouslySetInnerHTML` without sanitizer; links `rel="noopener noreferrer"` |
| Rate limiting | `private.rate_limit_hit` (service-role only, not exposed in `public`) per user+action (writes 60/min, AI 10/min, uploads 20/min, exports 3/hour) |
| Secrets | Env only; `.env*` git-ignored; CI secret scanning (gitleaks); `NEXT_PUBLIC_` reviewed in PRs |
| Logging | `pino` with redaction paths (`password`, `token`, `authorization`, `cookie`, `amount`, `content*`, `notes`, `description`); log IDs not content; Sentry `beforeSend` scrubbing + `sendDefaultPii: false` |
| Dependencies | `npm audit` in CI (high = fail), Dependabot/Renovate, lockfile committed |
| Audit logging | finance mutations, privacy setting changes, AI-confirmed actions, exports, subscription changes, account deletion |
| Open redirects | relative-path validator |

## 8. Privacy (DPDP Act 2023 alignment — legal review required, OQ-06)
| Principle | Implementation |
|---|---|
| Notice & consent | Signup consent with versioned privacy notice; AI consent separate; analytics opt-in |
| Purpose limitation | Personal records used only to provide features; product analytics never include record content |
| Data minimization | AI tools return the minimum fields; journal excluded by default |
| Rights | Access/portability (export), correction (edit), erasure (account deletion), grievance contact in Settings & privacy page |
| Children | 18+ attestation (D-029) |
| Retention | Active personal data until user deletes; legally required financial/payment records are architecturally separated via non-cascading anonymized retention (`ADR-04`). **Do not claim statutory compliance until exact retention periods and legal obligations are verified by qualified counsel (`OQ-05`).** Logs 30 days; billing webhook payloads 400 days |
| Processors | Supabase, Vercel, OpenAI, Razorpay, Sentry, PostHog, SMTP provider — listed in privacy policy |
| Breach response | Incident runbook (Phase 7) incl. notification to Data Protection Board and users |
| Residency | Primary data in Mumbai region; cross-border processing by AI/monitoring disclosed |

## 9. Backup & recovery
- Supabase Pro: daily backups + PITR (enable before R1 with real users).
- Quarterly restore drill into a scratch project; documented RPO ≤ 24 h (≤ 5 min with PITR), RTO ≤ 4 h.
- Storage objects: not covered by PITR — nightly copy of `vault` bucket to separate encrypted storage (Phase 7, R-13).

## 10. Security checklist gates
| Gate | When | Checks |
|---|---|---|
| Per PR | CI | lint (incl. import boundaries), typecheck, unit, pgTAP RLS suite, gitleaks, npm audit |
| Per phase | Phase review | threat model delta, new tables in RLS suite, new endpoints in API doc with authz column |
| Pre-R1 | Phase 7 | full security review, header scan, auth flow tests, storage policy tests, AI injection test set, restore drill |
