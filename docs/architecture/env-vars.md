# ORBIT — Environment Variables Guide

Status: **Phase 1 Baseline** · Source of truth: [src/lib/env.ts](../../src/lib/env.ts) and [.env.example](../../.env.example).

> **Security Rule:** Never expose server-only secrets via `NEXT_PUBLIC_*`, never commit `.env.local`, and rotate immediately if leaked.

| Variable | Exposure | Required In | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_APP_ENV` | Public | All | Environment label (`development`, `preview`, `staging`, `production`) |
| `NEXT_PUBLIC_SITE_URL` | Public | All | Canonical origin for auth confirmation & OAuth callback URLs |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Auth/DB | Supabase project HTTPS URL (`ap-south-1` Mumbai) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Auth/DB | Supabase publishable key (never grants bypass over RLS) |
| `NEXT_PUBLIC_SENTRY_DSN` | Public | Staging/Prod | Client & server error monitoring DSN (optional locally) |
| `NEXT_PUBLIC_POSTHOG_KEY` | Public | Beta/Prod | Consented product analytics key (opt-in only) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Public | Phase 6 | Razorpay Checkout public Key ID |
| `SUPABASE_SECRET_KEY` | **Server-Only** | Auth/RateLimit/Delete | Privileged service-role key; imported ONLY by ESLint-allowlisted modules (`lib/supabase/admin.ts`) |
| `ACCOUNT_DELETION_HMAC_KEY` | **Server-Only** | Account deletion | ≥ 32-byte random hex secret for HMAC user hashing in `private.account_deletions` and anonymized billing (`ADR-04`) |
| `CRON_SECRET` | **Server-Only** | Staging/Prod | Bearer token protecting scheduled route handlers |
| `LOCAL_TEST_DATABASE_URL` | **Local/CI Only** | Local SQL tests | Native PostgreSQL connection string for pgTAP (`postgresql://localhost:5432/orbit_test`) |
| `OPENAI_API_KEY` | **Server-Only** | Phase 5 | OpenAI API secret (never exposed to browser) |
| `OPENAI_MODEL_CHAT` | **Server-Only** | Phase 5 | Primary chat model identifier |
| `OPENAI_MODEL_EXTRACT` | **Server-Only** | Phase 5 | Low-latency structured extraction model identifier |
| `RAZORPAY_KEY_SECRET` | **Server-Only** | Phase 6 | Razorpay server API secret |
| `RAZORPAY_WEBHOOK_SECRET` | **Server-Only** | Phase 6 | HMAC-SHA256 webhook signature verification secret |
| `SENTRY_AUTH_TOKEN` | **CI Only** | Release builds | Source-map upload token |
