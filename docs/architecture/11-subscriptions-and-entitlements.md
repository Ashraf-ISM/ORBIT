# K. Subscriptions & Entitlements Architecture

Status: **Draft v0.1** · Phase 6 (schema + entitlement service from Phase 1 so limits work from day one)

## 1. Plans (pricing hypotheses — not final, OQ-04)

| Plan | Monthly | Annual (proposed) | Positioning |
|---|---|---|---|
| Free | ₹0 | — | Everything core, limited AI & storage |
| Plus | ₹199 | ₹1,990 (~2 months free) | Advanced analytics, more AI, weekly reviews |
| Pro | ₹399 | ₹3,990 | Highest limits, advanced insights, automations, priority support |

GST (18%) treatment — inclusive vs exclusive display — pending tax advice (OQ-04).

## 2. Feature catalog (`plan_features`)

| feature_key | Type | Free | Plus | Pro |
|---|---|---|---|---|
| `ai.messages` | limit/month | 30 | 400 | 1 500 |
| `ai.document_actions` | limit/month | 3 | 50 | 200 |
| `ai.weekly_review` | flag | ✗ | ✓ | ✓ |
| `ai.monthly_report` | flag | ✗ | ✗ | ✓ |
| `finance.advanced_analytics` | flag | ✗ | ✓ | ✓ |
| `finance.csv_import` | limit/month (rows) | 500 | 10 000 | 50 000 |
| `finance.accounts` | limit/lifetime | 10 | unlimited | unlimited |
| `vault.storage_bytes` | limit/lifetime | 500 MB | 5 GB | 20 GB |
| `vault.max_file_bytes` | limit | 10 MB | 25 MB | 50 MB |
| `vault.note_versions` | flag | ✗ | ✓ | ✓ |
| `planner.advanced` (focus analytics, weekly review templates) | flag | ✗ | ✓ | ✓ |
| `reports.export` (PDF reports) | flag | ✗ | ✓ | ✓ |
| `automations` | flag | ✗ | ✗ | ✓ (Phase 8) |
| `support.priority` | flag | ✗ | ✗ | ✓ |

Core data features (finance basics, tasks, habits, goals, notes, journal, data export, account deletion) are **never** plan-gated.

## 3. Entitlement service

```ts
// src/lib/entitlements/index.ts (server-only)
type FeatureKey = 'ai.messages' | 'vault.storage_bytes' | …;   // generated from catalog
interface Entitlements { planId: 'free'|'plus'|'pro'; status: SubscriptionStatus; features: Record<FeatureKey, { enabled: boolean; limit: bigint | null; period: Period }> }

getEntitlements(ctx): Promise<Entitlements>          // React.cache per request; calls current_entitlements()
can(ctx, key): Promise<boolean>                       // flags
remaining(ctx, key): Promise<bigint | null>           // limits (null = unlimited)
consume(ctx, key, qty): Promise<{ remaining: bigint|null }>  // calls consume_usage(); throws QuotaExceeded
```

Rules:
- **No plan-name checks anywhere** outside this module (ESLint rule bans string literals `'plus'|'pro'` outside `lib/entitlements` and billing).
- UI gating reads `getEntitlements()` via a server component → `<PlanGate feature="…">` shows an upgrade card; the **server** re-checks on every action.
- Effective plan resolution in `current_entitlements()`: latest subscription in (`active`,`trialing`) → that plan; `past_due` → keep plan for 7-day grace from `current_period_end`; `cancelled` with `cancel_at_period_end` → plan until `current_period_end`; otherwise `free`.
- Storage usage is computed (`Σ documents.size_bytes where status='ready'`), not counted, to avoid drift.

`consume_usage(feature_key, qty)` (SECURITY DEFINER): validates `auth.uid() IS NOT NULL` and `qty > 0`, resolves limit for `auth.uid()`, **rejects `v_limit IS NOT NULL AND qty > v_limit` before upsert** (preventing first-insert bypass when no row exists yet, `ADR-13`), computes `period_start`, executes `insert … on conflict do update set quantity = quantity + qty where quantity + qty <= v_limit`, and raises `quota_exceeded` if no row was inserted/updated. Atomic under concurrency. Refunds on upstream AI failure run exclusively via `private.refund_usage()` (service-role only, never callable by `authenticated`).

## 4. Billing provider architecture

```mermaid
sequenceDiagram
  actor U as User
  participant App as ORBIT server
  participant R as Razorpay
  participant DB as Postgres
  U->>App: startCheckout(priceId)
  App->>R: create subscription (plan_id, customer, notes{user_id})
  R-->>App: subscription_id
  App->>DB: insert subscriptions(status=pending)
  App-->>U: open Razorpay Checkout(subscription_id)
  U->>R: authorize mandate (UPI Autopay / card)
  R-->>U: handler(payment_id, signature)
  U->>App: (optional) verifyCheckoutSignature — UI hint only
  R->>App: webhook subscription.activated / subscription.charged
  App->>App: verify HMAC(raw body, webhook secret)
  App->>DB: insert billing_events on conflict do nothing
  App->>DB: tx: update subscriptions, insert payments, audit
  App-->>R: 200
  U->>App: poll status → entitlements updated
```

- `BillingProvider` interface (`createSubscription`, `cancelSubscription`, `verifyWebhook`, `parseEvent`, `fetchSubscription`) with `RazorpayProvider` (R2) and `StripeProvider` (R3, international).
- **Client-side checkout success is never trusted** — it only switches UI to "Activating…".
- Webhook handler: read raw body → verify signature (constant-time) → upsert `billing_events` by `(provider, provider_event_id)` (Razorpay `x-razorpay-event-id`) → if already processed return 200 → process in a DB transaction → set `processed_at`. Errors leave `processed_at` null and return 500 so the provider retries; processing is idempotent and **monotonic** (ignore events older than the subscription's last applied event timestamp to handle out-of-order delivery).
- Handled events: `subscription.authenticated`, `.activated`, `.charged`, `.pending`, `.halted`, `.cancelled`, `.completed`, `.paused`, `.resumed`, `payment.failed`, `refund.processed`.
- Reconciliation cron (every 15 min): pending > 10 min or period ended without renewal → fetch from provider and apply.

## 5. Subscription state machine

```mermaid
stateDiagram-v2
  [*] --> pending: checkout started
  pending --> active: activated / charged
  pending --> expired: abandoned 24h
  active --> active: charged (renewal)
  active --> past_due: payment failed / halted
  past_due --> active: charged
  past_due --> expired: grace ended
  active --> cancelled: cancel requested (cancel_at_period_end)
  cancelled --> expired: period end
  expired --> [*]
```

## 6. Downgrade & over-limit policy
- Never delete user data on downgrade.
- Over storage quota → uploads blocked, existing files readable/downloadable/deletable.
- Over account limit → existing accounts usable; cannot create new ones.
- Feature flags turn off immediately at effective downgrade; generated AI insights remain readable.

## 7. Compliance considerations (India)
- RBI e-mandate rules for recurring payments (pre-debit notification, AFA thresholds) are handled by Razorpay Subscriptions; our UI must state renewal amount and date clearly.
- Website must publish: pricing, terms, privacy, refund & cancellation policy, contact details — required for payment gateway activation (start KYC in Phase 4).
- GST invoices: Razorpay invoices or dedicated invoicing — OQ-04.

## 8. Testing
- Unit: plan resolution matrix (status × dates), `can/remaining` mapping.
- DB: `consume_usage` concurrency (parallel calls never exceed limit), period rollover by user tz.
- Integration: webhook signature valid/invalid, duplicate event, out-of-order events, unknown event type → stored and ignored, processing failure → retry succeeds.
- E2E (Razorpay test mode): upgrade → webhook (via test fixtures replay in CI; live sandbox manually) → entitlement visible → cancel → access until period end.
