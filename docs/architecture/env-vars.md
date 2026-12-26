# ORBIT — Environment Variables Guide

| Field | Value |
|---|---|
| Status | **Phase 7 Synced** |
| Last updated | 2026-12-26 |
| Source of truth | [src/lib/env.ts](../../src/lib/env.ts) · [.env.example](../../.env.example) |
| Master Spec Reference | §15 Doc #9 |

> **Security Rule:** Never expose server-only secrets via `NEXT_PUBLIC_*`, never commit `.env.local`, never paste live credentials into `.env.example`, and rotate immediately if leaked. `npm run check:budgets` automatically fails builds if any server-only secret variable name or credential prefix appears in compiled `.next/static/` client bundles.

| Variable | Exposure | Required In | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_APP_ENV` | Public | All | Environment label (`development`, `preview`, `staging`, `production`) |
| `NEXT_PUBLIC_SITE_URL` | Public | All | Canonical origin for auth confirmation, OAuth callbacks, and HTTPS CSP `upgrade-insecure-requests` |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Auth/DB | Supabase project HTTPS URL (`ap-south-1` Mumbai) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Auth/DB | Supabase publishable key (never grants bypass over RLS) |
| `NEXT_PUBLIC_SENTRY_DSN` | Public | Staging/Prod (optional) | Sentry DSN for zero-SDK redacted server error envelopes (`src/lib/monitoring/server.ts`) and CSP `connect-src` allowlist |
| `NEXT_PUBLIC_POSTHOG_KEY` | Public | Beta/Prod (optional) | Consented product analytics key (opt-in only) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Public | Billing (India) | Razorpay Checkout public Key ID (`rzp_test_*` in staging, `rzp_live_*` in prod) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Public | Billing (International, Phase 8) | Stripe public publishable key (`pk_test_*` / `pk_live_*`) |
| `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED` | Public | Auth (Phase 8, optional) | Set to `'true'` only after enabling Google OAuth provider in Supabase Dashboard (`AUTH-09`) |
| `SUPABASE_SECRET_KEY` | **Server-Only** | Auth / RateLimit / Delete / Billing / Storage | Privileged service-role key; imported ONLY by ESLint-allowlisted modules (`src/lib/supabase/admin.ts`) |
| `ACCOUNT_DELETION_HMAC_KEY` | **Server-Only** | Account deletion | ≥ 32-byte random hex secret for HMAC user hashing in `private.account_deletions` and anonymized billing (`ADR-04`) |
| `CRON_SECRET` | **Server-Only** | Staging/Prod | ≥ 16-char random Bearer token protecting `POST /api/billing/reconcile` (`ADR-08`) |
| `OPENAI_API_KEY` | **Server-Only** | ORBIT AI (Phase 5+) | OpenAI-compatible API secret (never exposed to browser) |
| `OPENAI_BASE_URL` | **Server-Only** | Optional | Custom OpenAI-compatible API base URL (defaults to `https://api.openai.com/v1`) |
| `OPENAI_MODEL_CHAT` | **Server-Only** | ORBIT AI | Primary chat & tool-calling model (default `gpt-4.1-mini`) |
| `OPENAI_MODEL_EXTRACT` | **Server-Only** | ORBIT AI | Low-latency structured extraction model for NL transactions (default `gpt-4.1-nano`) |
| `OPENAI_MODEL_SUMMARIZE` | **Server-Only** | ORBIT AI | Document summarization & Q&A model (default `gpt-4.1-mini`) |
| `RAZORPAY_KEY_ID` | **Server-Only** | Billing (Phase 6+) | Razorpay server API Key ID |
| `RAZORPAY_KEY_SECRET` | **Server-Only** | Billing (India) | Razorpay server API secret & checkout signature verification key |
| `RAZORPAY_WEBHOOK_SECRET` | **Server-Only** | Billing (India) | HMAC-SHA256 webhook signature verification secret (`POST /api/webhooks/razorpay`) |
| `STRIPE_SECRET_KEY` | **Server-Only** | Billing (International, Phase 8) | Stripe server REST API secret key (`sk_test_*` / `sk_live_*`) |
| `STRIPE_WEBHOOK_SECRET` | **Server-Only** | Billing (International, Phase 8) | Stripe `Stripe-Signature` HMAC-SHA256 webhook secret (`POST /api/webhooks/stripe`) |
| `LOCAL_TEST_DATABASE_URL` | **Local/CI Only** | Optional local pgTAP | Native PostgreSQL connection string if running local `pg_prove` |
| `SENTRY_AUTH_TOKEN` | **CI Only** | Optional release builds | Source-map upload token |

## Generating High-Entropy Secrets

```bash
# Generate a 32-byte hex secret for ACCOUNT_DELETION_HMAC_KEY or CRON_SECRET
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
