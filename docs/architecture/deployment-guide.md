# ORBIT — Deployment, Operations & Recovery Guide

| Field | Value |
|---|---|
| Status | **Phase 7 Hardened Runbook** |
| Last updated | 2026-12-26 |
| Hosting | Vercel (`bom1` Mumbai) + Supabase (`ap-south-1` Mumbai) |
| Master Spec Reference | §11 Performance & Reliability · §15 Doc #8 |

---

## 1. Environments

| Environment | Vercel Branch | Supabase Project | Region | Purpose |
|---|---|---|---|---|
| Local Dev | `next dev` | Hosted `orbit-dev` | `ap-south-1` | In-place development (`ADR-01` Amended) |
| Preview | PR branches | `orbit-staging` / Supabase preview | `bom1` + `ap-south-1` | PR verification |
| Staging | `staging` | `orbit-staging` | `bom1` + `ap-south-1` | Pre-release soak & Razorpay Test Mode |
| Production | `main` (release tag) | `orbit-prod` (Pro tier + PITR) | `bom1` + `ap-south-1` | R1 Private Beta & R2 Public Launch |

---

## 2. Vercel Deployment Configuration

1. **Region Pinning:** `vercel.json` pins Serverless Functions to **`bom1` (Mumbai)** so server-side BFF queries remain co-located with Supabase `ap-south-1` (< 600 ms TTFB target).
2. **Environment Variables:** Populate all variables from [env-vars.md](./env-vars.md) in Vercel Project Settings. Mark every non-`NEXT_PUBLIC_*` variable as **Sensitive** and never paste live keys into `.env.example`.
3. **Supabase Auth Redirect Allowlist:** Add both:
   - `https://<production-domain>/auth/confirm`
   - `https://<production-domain>/auth/callback`
4. **Scheduled Jobs (`CRON_SECRET`):**
   - Trigger `POST https://<production-domain>/api/billing/reconcile` every 15 minutes with header `Authorization: Bearer <CRON_SECRET>` (via Vercel Cron, GitHub Actions scheduled workflow, or Supabase `pg_cron` `net.http_post`).
   - Verify `pg_cron` schedules installed by migrations (`0007` reminders, `0008` recurring finance, `0009` pending upload cleanup, `0012` AI proposal expiry, `0013` billing expiry) are active in `orbit-prod`.
5. **Release Quality Gate:** Every deployment must pass `.github/workflows/ci.yml`:
   - `quality`: `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm audit --audit-level=high`, `npm run build`, `npm run check:budgets`
   - `database-rls`: ephemeral `supabase start && supabase db reset && supabase test db supabase/tests/*.test.sql`
   - `e2e-smoke`: Playwright Chromium smoke, security header/nonce checks, and WCAG 2.2 AA axe sweep
   - `secret-scan`: Gitleaks full git history scan

---

## 3. Custom Transactional SMTP (`R-11` — Required Before R1 Beta)

Supabase's built-in email sender is heavily rate-limited and unsuitable for beta/production signups.
1. Provision Resend, Postmark, or Amazon SES (`ap-south-1`).
2. Configure DNS records on the sending domain: **SPF**, **DKIM**, and **DMARC** (`p=quarantine` or `p=reject` after verification).
3. Enter SMTP credentials in **Supabase Dashboard → Authentication → SMTP Settings** and customize sender name (`ORBIT`) and templates for signup verification and password reset.
4. Send a live test signup email to Gmail and Outlook inboxes and verify inbox delivery (not spam) and valid `/auth/confirm` deep link.

---

## 4. Monitoring, Alerting & Health Checks

1. **Health Endpoint:** Configure an external uptime monitor (Better Stack / Checkly / UptimeRobot) to poll `GET https://<production-domain>/api/health` every 60 seconds:
   - Expect HTTP `200`, `status === "ok"`, `Cache-Control: private, no-store`, and `capabilities.supabase === true`.
   - Alert on 2 consecutive non-200 responses or latency > 3,000 ms.
2. **Error Monitoring:** Set `NEXT_PUBLIC_SENTRY_DSN` in Staging and Production. Unexpected `INTERNAL` Server Action errors automatically redact PII/secrets via `src/lib/monitoring/redaction.ts` and ship structured envelopes via `reportServerError()`.
3. **Structured Logs:** Forward Vercel runtime JSON logs (`pino`) to your log drain and alert on elevated `5xx` rates, webhook signature failures (`/api/webhooks/razorpay`), or `AI_UNAVAILABLE` spikes.

---

## 5. Database Migration Promotion Rules

1. Never edit an already-pushed migration file; always create the next sequential `supabase/migrations/00XX_*.sql`.
2. Promote to `orbit-staging` first (`npx supabase db push`) and verify application smoke flows + `npm run db:types` diff.
3. Follow **expand-and-contract**: never drop or rename a live column in the same release that removes application reads of that column.
4. Before pushing a destructive or high-impact migration to `orbit-prod`, record the exact UTC timestamp for PITR rollback.

---

## 6. Backup, PITR & Restore Drill Runbook (`R-13`)

### 6.1 Backup Policy
- **PostgreSQL (`orbit-prod`):** Enable **Supabase Pro Point-in-Time Recovery (PITR)** (`RPO ≤ 2 minutes`, `RTO ≤ 30 minutes`) plus daily automated logical snapshots retained ≥ 14 days.
- **Private Storage (`vault`, `avatars`, `exports`):** PITR covers PostgreSQL metadata, **not** Storage object blobs. Configure a scheduled encrypted off-site sync (e.g., S3/R2 bucket in `ap-south-1` with versioning + lifecycle rules) before R2 Public Launch.

### 6.2 Quarterly Restore Drill Procedure (Run Once Before R1 Beta)
1. Create a temporary verification marker row in `orbit-staging` (or isolated drill project) and record the exact UTC timestamp `T0`.
2. Trigger a **Supabase PITR restore** to a fresh staging/branch instance targeting `T0 + 1 minute`.
3. Verify restored schema & data integrity:
   - Confirm row counts across `profiles`, `transactions`, `tasks`, `notes`, `documents`, and `subscriptions`.
   - Run `supabase test db supabase/tests/*.test.sql` (or targeted RLS spot checks) against the restored instance to verify policies and grants survived intact.
   - Verify a restored `documents` row matches an object in Storage backup (for R2 storage drill).
4. Record elapsed RTO, restored timestamp accuracy, and any friction in `docs/reviews/phase-7-launch-readiness-audit.md`, then destroy the temporary drill instance.

### 6.3 Incident Rollback Checklist
- **Application regression:** Roll back to the previous immutable Vercel deployment instantly in Vercel Dashboard (`Deployments → Promote to Production`).
- **Bad data mutation:** Freeze writes (Vercel maintenance mode / pause crons), restore `orbit-prod` via PITR to `T_before_incident`, verify `/api/health` and key user flows, and re-run `/api/billing/reconcile` to sync any Razorpay webhook state that occurred during downtime.
