# F. Software Architecture Document

Status: **Draft v0.1** · Style: **modular monolith** (D-001)

## 1. Context

```mermaid
flowchart LR
  user([User - browser / installed PWA])
  subgraph Vercel["Vercel (bom1 Mumbai)"]
    next[Next.js App Router<br/>RSC + Server Actions + Route Handlers]
  end
  subgraph Supabase["Supabase (ap-south-1)"]
    auth[Supabase Auth]
    pg[(PostgreSQL 15+<br/>RLS, pg_cron, pgTAP)]
    storage[(Storage<br/>private buckets)]
  end
  openai[OpenAI API]
  rzp[Razorpay]
  smtp[Transactional email<br/>SMTP provider]
  sentry[Sentry]
  posthog[PostHog - consented]
  user -- HTTPS, cookies --> next
  next -- user-scoped JWT --> pg
  next --> auth
  next -- signed URLs --> storage
  user -- signed upload/download URL --> storage
  next -- server-only key --> openai
  next -- server-only key --> rzp
  rzp -- signed webhooks --> next
  auth --> smtp
  next --> sentry
  user -. opt-in events .-> posthog
```

## 2. Container & layer view

```mermaid
flowchart TB
  subgraph Browser
    RSCOut[Server-rendered HTML + RSC payload]
    CC[Client components<br/>forms, editor, charts, DnD, AI chat]
    SW[Service worker<br/>shell cache, offline page]
    IDB[(IndexedDB<br/>offline quick-add queue - S)]
  end
  subgraph NextServer["Next.js server (Node runtime)"]
    PX[proxy/middleware<br/>session refresh, route guard, security headers]
    PAGES[app/ routes<br/>Server Components]
    ACT[Server Actions<br/>defineAction wrapper]
    API[Route handlers<br/>/api/*]
    subgraph Features["features/&lt;module&gt;/server"]
      SVC[Services<br/>business rules, authz, entitlements]
      REPO[Repositories<br/>Supabase queries / RPC]
      DOM[domain/<br/>pure logic: money, recurrence, streaks]
    end
    LIB[lib/: supabase clients, ai, entitlements, rate-limit, logger, errors]
  end
  CC --> ACT
  CC --> API
  PAGES --> SVC
  ACT --> SVC
  API --> SVC
  SVC --> DOM
  SVC --> REPO
  REPO --> LIB
  SVC --> LIB
```

### 2.1 Layer rules (enforced by ESLint `no-restricted-imports` / boundaries)

| Layer | May import | Must not import |
|---|---|---|
| `app/**` (routes) | `features/*/components`, `features/*/server/queries`, `features/*/server/actions`, `components/*` | repositories, `lib/supabase/admin` |
| `features/<m>/components` | `components/*`, own `schemas`, own `actions` (as functions), `hooks` | any `server/*` except action references |
| `features/<m>/server/actions.ts` | own `service`, `lib/actions` | repositories directly |
| `features/<m>/server/service.ts` | own `repository`, own `domain`, other modules' **public service API** (`features/<x>/server/index.ts`), `lib/*` | other modules' repositories |
| `features/<m>/server/repository.ts` | `lib/supabase/server`, `types/database` | services, UI |
| `features/<m>/domain/*` | nothing framework-specific (pure TS + `decimal.js`, `date-fns`/`@date-fns/tz`) | Supabase, Next.js |
| `lib/supabase/admin.ts` | — (marked `server-only`) | imported only by: billing webhook/reconciliation & subscription lifecycle services, account deletion service, storage upload-URL/finalize/delete service, AI document extraction download, data export job, usage refund, and unauthenticated rate-limiting |

Every server file starts with `import 'server-only'`.

## 3. Repository structure (planned)

Refines the spec's suggested structure (changes recorded in D-030).

```text
orbit/
├── public/                     icons/, images/
├── src/
│   ├── app/
│   │   ├── (marketing)/        page.tsx (landing), pricing/, privacy/, terms/
│   │   ├── (auth)/             login/, signup/, forgot-password/, reset-password/, verify-email/
│   │   ├── auth/               confirm/route.ts, callback/route.ts
│   │   ├── (workspace)/        layout.tsx (AppShell, auth guard), dashboard/, finance/, planner/,
│   │   │                       growth/, vault/, career/, journal/, ai/, analytics/, settings/, onboarding/
│   │   ├── api/                ai/, webhooks/razorpay/, billing/reconcile/, finance/transactions/export/,
│   │   │                       vault/, account/export/, health/
│   │   ├── offline/            page.tsx
│   │   ├── layout.tsx, globals.css, manifest.ts, sw (via Serwist)
│   ├── components/             ui/ (shadcn), layout/, shared/, charts/
│   ├── features/<module>/      components/, server/{actions,service,repository,queries,index}.ts,
│   │                           domain/, schemas.ts, types.ts, constants.ts
│   ├── lib/                    supabase/{server,admin,proxy}.ts (BFF only — no browser client, ADR-03), ai/, auth/, actions/,
│   │                           entitlements/, rate-limit/, money/, dates/, logger/, errors/, env.ts
│   ├── hooks/, types/ (database.ts generated), config/ (nav, widgets, features)
├── supabase/                   migrations/, tests/ (pgTAP), seed.sql, config.toml
├── tests/                      unit/, integration/, e2e/, fixtures/ (finance test vectors JSON)
├── docs/
└── .github/workflows/ci.yml
```

## 4. Key technical decisions (summary — full list in [decisions.md](../product/decisions.md))

| Concern | Decision |
|---|---|
| Framework & runtime | **Verified before scaffold (`ADR-09`):** late-2026 baseline targets Next.js 16.x (`src/proxy.ts`, Turbopack), React 19.x, Node.js 24 LTS (`v24.22.2` locally), TypeScript `strict` + `noUncheckedIndexedAccess` — exact mutually compatible versions verified via live `npm view` and pinned in `package.json` + `package-lock.json` |
| Auth architecture | **Server-only BFF (`ADR-03`)** via `@supabase/ssr` with `httpOnly: true` cookies (no browser-side Supabase client) |
| Package manager | npm (D-002) |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`) + shadcn/ui; tokens in `globals.css` `@theme` |
| Data reads | Server Components call `features/*/server/queries.ts` → service → repository |
| Mutations | Server Actions via `defineAction()`; route handlers for streaming, webhooks, file I/O, cron, exports |
| Client server-state | TanStack Query only for highly interactive views (AI chat, kanban, calendar, editor autosave); otherwise RSC + `revalidatePath` + `React.cache` (no shared Data Cache for private user records) |
| Forms | React Hook Form + Zod (`schemas.ts` shared client/server) |
| Money | `NUMERIC(19,4)` ↔ decimal string ↔ `decimal.js` (`lib/money`) |
| Dates | `date-fns` + `@date-fns/tz`; date-only values as `YYYY-MM-DD` strings typed `LocalDate`; instants as ISO strings |
| Charts | Recharts, lazy-loaded client components |
| Editor | Markdown-first editor (Tiptap w/ markdown serializer — spike in Phase 2, D-013) |
| AI | Vercel AI SDK (current stable `ai` + `@ai-sdk/openai`, verified per `ADR-09`) behind `lib/ai/provider.ts` |
| PWA | Static-asset + `/offline` Service Worker only (evaluate Serwist vs minimal SW against Next.js 16 Turbopack in Phase 1.10; **never cache authenticated dynamic HTML** to preserve CSP nonces, `ADR-09`) |
| Observability | Sentry (errors + traces), `pino` structured logs with redaction |
| Rate limiting | Postgres-backed fixed-window (`private.rate_limit_hit`, service-role only) for MVP; Upstash Redis if load requires |
| Scheduled jobs | `pg_cron` in Supabase for DB-only jobs (recurring transactions, reminders → notifications, proposal expiry, usage period rollover) |

## 5. Request flows

### 5.1 Read (Server Component)
1. `src/proxy.ts` refreshes the Supabase `httpOnly` session cookie (server-only `@supabase/ssr` pattern, `ADR-03`) and redirects unauthenticated workspace requests.
2. `(workspace)/layout.tsx` calls `requireUser()` (cached per request via `React.cache`), verifying session claims locally via JWKS `supabase.auth.getClaims()` (falling back/escalating to live `getUser()` on sensitive security/billing mutations) AND enforcing the mandatory `/onboarding/consent` gate (`ADR-05`).
3. Page calls `getXxx()` query → service → repository with the **user-scoped** server Supabase client; RLS enforces ownership a second time.
4. Independent widget queries run in parallel; each wrapped in `<Suspense>` with skeleton and an error boundary.

### 5.2 Mutation (Server Action)
```ts
export const createTransaction = defineAction({
  schema: createTransactionSchema,        // Zod
  rateLimit: { key: 'finance.write', max: 60, windowSec: 60 },
  entitlement: null,                      // or 'finance.csv_import' etc.
  handler: async ({ input, ctx }) => financeService.createTransaction(ctx, input),
});
```
`defineAction` resolves `ctx = { user, supabase, requestId, now, timezone }` server-side, enforces consent gate (`ADR-05`), validates input, checks entitlement/rate limit (`private.rate_limit_hit`), maps known errors to typed `ActionResult = { ok: true, data } | { ok: false, error: { code, message, fieldErrors? } }`, logs with redaction, and calls `revalidatePath` for affected routes. Client never sends `user_id`.

### 5.3 Domain module contract (example: finance)
```ts
// features/finance/server/index.ts — the only cross-module entry point
export { getMonthSummary, getUpcomingPayments, getAccountBalances } from './queries';
export { createTransaction as createTransactionService } from './service'; // used by AI tools
```

## 6. Cross-module integration
| Producer | Consumer | Mechanism |
|---|---|---|
| Finance, Planner, Growth, Vault, Career, Journal | Dashboard | Public query functions from each module's `server/index.ts` |
| All modules | AI | AI tools call module **services** with the user context (never repositories, never admin client) |
| All modules | Global search | `search_workspace(q, scopes)` SQL function (security invoker) unioning per-entity FTS |
| Vault | Finance, Career | `documents` rows referenced by `transaction_attachments`, `project_attachments`, `certifications.document_id` |
| Planner | Career, Growth | `tasks.project_id`, `tasks.goal_id`, `habits.goal_id` |
| Entitlements | All | `lib/entitlements` `can(ctx, key)` / `remaining(ctx, key)` / `consume(ctx, key, n)` |

No event bus in MVP; if needed later, use a Postgres outbox table.

## 7. Environments
| Env | Frontend | Database | Notes |
|---|---|---|---|
| Local (`ADR-01` Amended) | `next dev --turbopack` in-place on NTFS (`/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`, verified compatible with symlinks, `inotify`, and HMR) | Hosted Supabase Dev (`orbit-dev`, `ap-south-1`) + project-local `npx supabase` CLI for migrations & types; GitHub Actions CI for ephemeral Supabase + pgTAP RLS & Playwright E2E (no local Docker stack; local Playwright browsers optional; see [dev-environment-setup.md](./dev-environment-setup.md)) | Seed clearly labeled demo users (`demo-a@orbit.local`, `demo-b@orbit.local`) — never in prod |
| CI (PR checks) | GitHub Actions (`ubuntu-latest`) | Ephemeral Supabase CLI stack (`supabase start` + `db reset` + `test db`) | Full migration, RLS pgTAP, integration, build & E2E validation |
| Preview | Vercel preview per PR (`bom1`) | Supabase branch or shared staging project | No real payment keys (Razorpay test mode) |
| Staging | Vercel `staging` (`bom1`) | Supabase staging project | Mirrors prod config |
| Production | Vercel prod (`bom1`) | Supabase prod (`ap-south-1`), PITR enabled | Migrations applied via CI on main after approval |

## 8. Configuration & secrets
- `lib/env.ts` validates env with Zod at boot; separates `server` and `client` (`NEXT_PUBLIC_*`) schemas; build fails on missing vars.
- Public: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy anon key), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (Phase 6, public Checkout key ID).
- Server-only: `SUPABASE_SECRET_KEY` (service role), `ACCOUNT_DELETION_HMAC_KEY`, `CRON_SECRET`, `OPENAI_API_KEY`, `OPENAI_MODEL_CHAT`, `OPENAI_MODEL_EXTRACT`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SENTRY_AUTH_TOKEN`, `LOCAL_TEST_DATABASE_URL` (local/CI SQL testing only).
- Documented in `docs/` Environment Variables Guide (Phase 1) and `.env.example`.

## 9. Performance budgets
| Metric | Budget (p75, mid-range Android, 4G) |
|---|---|
| LCP | < 2.5 s (dashboard), < 2.0 s (lists) |
| INP | < 200 ms |
| CLS | < 0.1 |
| First-load JS per route | ≤ 180 KB gzip (shell + route); editor, charts, calendar, DnD lazy-loaded |
| Server response (TTFB) | < 600 ms for workspace pages (Mumbai region) |
| DB queries per page | ≤ 1 round-trip per widget; no N+1 (repository returns joined/aggregated data) |
| Lists | Keyset pagination, 50 rows default |

Measured via Lighthouse CI on preview deploys + Vercel Speed Insights in production.

## 10. Failure handling
| Failure | Behavior |
|---|---|
| Supabase unavailable | Route error boundary with retry; no partial writes (DB transactions/RPCs for multi-row writes) |
| OpenAI error/timeout | AI panel shows retry; usage not charged for failed calls (reservation released); rest of app unaffected |
| Razorpay webhook delayed | Subscription shows "Activating…"; reconciliation job polls provider for pending > 10 min |
| Storage upload interrupted | Document stays `pending_upload`; cleanup job removes rows/objects older than 24 h |
| Recurring job missed a day | Materializer catches up all due occurrences idempotently |

## 11. Future evolution
- Native app (Expo) reuses Supabase Auth, RLS, and RPCs; business rules that must be shared move into Postgres functions or a small `packages/core` TS package.
- Extract AI or billing into separate services only if scaling/compliance requires it.
- Semantic search via `pgvector` (document chunks) behind the documents AI scope.
