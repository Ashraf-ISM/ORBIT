# ORBIT — Deployment Guide

Status: **Phase 1 Baseline** · Hosting: Vercel (`bom1` Mumbai) + Supabase (`ap-south-1` Mumbai)

## 1. Environments
| Environment | Vercel Branch | Supabase Project | Region |
|---|---|---|---|
| Local Dev | `next dev` | Hosted `orbit-dev` + native PostgreSQL (`orbit_test`) | `ap-south-1` |
| Preview | PR branches | Staging / Supabase preview branch | `bom1` + `ap-south-1` |
| Staging | `staging` | `orbit-staging` | `bom1` + `ap-south-1` |
| Production | `main` (release tag / approval) | `orbit-prod` (Pro tier + PITR enabled before R1 Beta) | `bom1` + `ap-south-1` |

## 2. Vercel Configuration
- `vercel.json` pins Serverless Functions to **`bom1` (Mumbai)** to stay co-located with Supabase `ap-south-1` (< 600 ms TTFB target).
- Configure all required environment variables from [env-vars.md](./env-vars.md) in Vercel Project Settings (mark all non-`NEXT_PUBLIC_` variables Sensitive).
- Set Supabase Auth Redirect URLs to include `https://<domain>/auth/confirm` and `https://<domain>/auth/callback`.

## 3. Database Migration Promotion
1. Every PR runs `supabase start && supabase db reset && supabase test db` in `.github/workflows/ci.yml` to verify migrations compile cleanly from an empty database and pass all pgTAP RLS & direct-PostgREST tests.
2. Promote migrations to `orbit-staging` first (`supabase db push`) and run smoke verification before promoting to `orbit-prod`.
3. Follow expand-and-contract rules: never drop or rename a column in the same release that removes application reads of that column.

## 4. Pre-Beta Production Requirements (Phase 7a)
- Configure custom SMTP (Resend / Postmark / SES) with SPF, DKIM, and DMARC in Supabase Auth (`R-11`).
- Enable Supabase PITR daily backups and run a documented restore drill (`R-13`).
- Complete legal review of Privacy Notice, Terms, and `ADR-04` payment retention (`OQ-05`, `OQ-06`).
