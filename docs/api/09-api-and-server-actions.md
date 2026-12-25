# I. API & Server-Action Design

Status: **Draft v0.1**

## 1. Principles
- **Server Actions** for form-style mutations from our own UI. **Route handlers** (`/api/*`) for: streaming (AI), webhooks, file transfer, CSV/ZIP export, health checks, anything a future native app needs.
- One implementation of each business rule lives in a **service** function; actions, route handlers and AI tools are thin adapters over it.
- All inputs validated with Zod schemas from `features/<m>/schemas.ts`. No `user_id` in any input.
- Result envelope (actions and JSON routes):
  ```ts
  type ActionResult<T> =
    | { ok: true; data: T }
    | { ok: false; error: { code: ErrorCode; message: string; fieldErrors?: Record<string, string[]>; requestId: string } };
  type ErrorCode = 'VALIDATION' | 'UNAUTHENTICATED' | 'NOT_FOUND' | 'CONFLICT' | 'FORBIDDEN'
    | 'PLAN_REQUIRED' | 'QUOTA_EXCEEDED' | 'RATE_LIMITED' | 'INTERNAL';
  ```
- Foreign or nonexistent IDs → `NOT_FOUND` (never `FORBIDDEN`, to avoid existence leaks).
- Money in/out as decimal strings `"1234.50"` + `currency`; dates as `YYYY-MM-DD`; instants as ISO-8601 with offset.
- Lists use keyset pagination: `{ items, nextCursor }` where cursor = base64url(`date|id`).
- Idempotency: create inputs accept optional `clientId` (uuid); duplicates return the existing record.

## 2. `defineAction` contract
| Step | Behavior |
|---|---|
| 1 | Resolve session → `ctx.user` (else `UNAUTHENTICATED`) and enforce `/onboarding/consent` gate unless action is exempt (`ADR-05`) |
| 2 | Parse input with schema (else `VALIDATION` + fieldErrors) |
| 3 | Rate limit via `private.rate_limit_hit` (else `RATE_LIMITED`) |
| 4 | Entitlement check if declared (else `PLAN_REQUIRED`/`QUOTA_EXCEEDED`) |
| 5 | Call service; map DB errors: `23505` → `CONFLICT`, `23503` → `NOT_FOUND`/`VALIDATION`, `23514` → `VALIDATION`, `P0001 quota_exceeded` → `QUOTA_EXCEEDED` |
| 6 | `revalidatePath` affected routes (no shared Next.js Data Cache for private user records) |
| 7 | Structured log `{ action, userId(hash), requestId, durationMs, outcome }` — no input payload |

## 3. Server actions by module

Notation: `name(input) → output` · E = entitlement key · RL = rate-limit bucket.

### Auth & settings (`features/settings`, `lib/auth`)
| Action | Notes |
|---|---|
| `signUp({email, password, displayName, ageConfirmed, acceptTerms, acceptPrivacy})` | Separate ToS & Privacy consents (`ADR-05`); sends verification; consents stored via versioned metadata |
| `acceptConsents({ageConfirmed, termsVersion, privacyVersion})` | Calls `accept_terms()` RPC; clears `/onboarding/consent` gate for OAuth/re-consent (`ADR-05`) |
| `signIn({email, password, next?})` / `signOut()` | RL `auth` (`private.rate_limit_hit`); server-only BFF `httpOnly` cookies (`ADR-03`) |
| `requestPasswordReset({email})` / `updatePassword({password})` | |
| `updateProfile({displayName, timezone, defaultCurrency, weekStart, locale})` | |
| `uploadAvatar(FormData)` | ≤ 2 MB image |
| `updateAppearance({theme})` | also sets `orbit-theme` cookie |
| `updateDashboardLayout({widgets[]})` | |
| `updatePrivacySettings({ai*, analyticsConsent, hideJournalPreviews, includeJournalInSearch})` | audited |
| `grantAiConsent({scopes})` | sets `ai_consented_at` |
| `completeOnboarding({...})` | |
| `deleteAccount({password, confirmation: 'DELETE'})` | admin client; see Security §5 |

### Finance (`features/finance`)
| Action | Notes |
|---|---|
| `createAccount`, `updateAccount`, `archiveAccount`, `reorderAccounts` | currency change blocked when referenced |
| `createTransaction`, `updateTransaction`, `deleteTransaction`, `duplicateTransaction` | RL `finance.write`; audited |
| `bulkDeleteTransactions({ids[] ≤ 500})`, `bulkRecategorize({ids[], categoryId})` | single DB transaction via RPC |
| `createTransfer`, `updateTransfer`, `deleteTransfer` | |
| `createCategory`, `updateCategory`, `archiveCategory`, `deleteCategory` (only if unused) | |
| `createRecurringRule`, `updateRecurringRule`, `pauseRecurringRule`, `deleteRecurringRule`, `confirmDueOccurrence({ruleId, occurrenceDate})` | |
| `createBudget`, `updateBudget`, `deleteBudget`, `copyBudgetToNextPeriod`, `upsertBudgetLine`, `deleteBudgetLine` | |
| `createSavingsGoal`, `updateSavingsGoal`, `addContribution`, `deleteContribution`, `completeSavingsGoal` | |
| `createLoan`, `updateLoan`, `recordLoanPayment({…, createTransaction?: {accountId, categoryId}})`, `deleteLoanPayment`, `closeLoan` | payment + optional transaction in one RPC |
| `previewImport(FormData)` → `{ batchToken, rows[], errors[], duplicates[] }` | E `finance.csv_import`; file parsed server-side, preview cached 30 min keyed by token |
| `commitImport({batchToken, mapping, accountId})` | atomic insert; returns batch id |
| `undoImport({batchId})` | within 24 h |

### Planner (`features/planner`)
| Action | Notes |
|---|---|
| `createTask`, `updateTask`, `deleteTask`, `setTaskStatus` (handles recurrence: next instance) | |
| `moveTask({id, status, beforeId?, afterId?})` | kanban; computes `sort_key` server-side |
| `scheduleTask({id, scheduledDate, dueAt?})` | |
| `createSubtask`, `toggleSubtask`, `updateSubtask`, `deleteSubtask`, `reorderSubtasks` | |
| `createEvent`, `updateEvent({scope: 'this'|'following'|'all', occurrence?})`, `deleteEvent({scope, occurrence?})` | exceptions/split series |
| `createReminder`, `deleteReminder`, `markNotificationRead`, `markAllNotificationsRead` | |
| `startFocusSession`, `endFocusSession` | |
| `savePlanningReview` | |

### Growth (`features/growth`)
`createHabit`, `updateHabit`, `archiveHabit`, `deleteHabit`, `logHabit({habitId, date, status, count?})`, `clearHabitLog`, `createGoal`, `updateGoal`, `setGoalStatus`, `createMilestone`, `toggleMilestone`, `updateMilestone`, `deleteMilestone`, `reorderMilestones`.

### Vault (`features/vault`)
| Action | Notes |
|---|---|
| `createNote`, `saveNote({id, expectedRevision, title?, contentMd?})` → `{revision}` or `CONFLICT` with server copy | autosave; RL `notes.save` 120/min |
| `pinNote`, `favoriteNote`, `archiveNote`, `deleteNote`, `moveNote`, `restoreNoteVersion` | |
| `createFolder`, `renameFolder`, `moveFolder`, `deleteFolder` (note + document variants) | |
| `requestUpload({name, sizeBytes, mimeType, folderId?, kind?})` → `{documentId, signedUploadUrl, token}` | E `vault.storage_bytes`; RL `upload` |
| `finalizeUpload({documentId})` | verifies object; sets `ready` |
| `updateDocument({name, folderId, tags, kind})`, `deleteDocument` | delete removes object |
| `attachDocument({target: 'transaction'|'project', targetId, documentId})`, `detachDocument` | |

### Career, Journal
CRUD actions per table (`createSkill`, `logSkillPractice`, `createProject`, `linkProjectSkill`, `createCertification`, `createInterviewRecord`, `createJournalEntry`, `saveJournalEntry({expectedRevision})`, …) following the same patterns.

### AI (`features/ai`)
| Action | Notes |
|---|---|
| `confirmProposal({proposalId, overrides?})` | re-validates payload (+overrides) with tool schema; executes via owning service; idempotent; audited actor `ai` |
| `rejectProposal({proposalId})` | |
| `renameConversation`, `deleteConversation`, `deleteAllConversations` | |
| `generateWeeklyInsight({periodStart})` | E `ai.weekly_review` |

### Billing (`features/billing`) — Phase 6
| Action | Notes |
|---|---|
| `startCheckout({priceId})` → `{provider: 'razorpay', subscriptionId, keyId}` | server creates Razorpay subscription; local `subscriptions` row `pending` |
| `cancelSubscription()` | provider API cancel at cycle end; state updated by webhook |

## 4. Route handlers

| Method & path | Auth | Purpose | Notes |
|---|---|---|---|
| `GET /auth/confirm` | public | email OTP verification | `token_hash`, `type`, safe `next` |
| `GET /auth/callback` | public | OAuth code exchange | PKCE |
| `POST /api/ai/chat` | user | streaming chat (AI SDK UI message stream) | consent, scopes, quota reserve, RL `ai` 10/min, max input 4k chars |
| `GET /api/finance/transactions/export` | user | CSV export with current filters | streamed; RL `export` |
| `GET /api/journal/export` | user | Journal export (`?format=json\|md-zip`, `JRN-04`) | RL `export` |
| `GET /api/vault/documents/[id]/download` | user | 302 to 60 s signed URL | `?inline=1` for preview |
| `POST /api/account/export` → `GET /api/account/export/[jobId]` | user | full data export ZIP | job in `exports` bucket, 15-min signed URL |
| `POST /api/webhooks/razorpay` | signature | billing events | raw body HMAC-SHA256 with webhook secret, constant-time compare; idempotent insert into `billing_events`; 200 quickly |
| `GET /api/billing/reconcile` | cron secret | poll provider for stale pending subscriptions | Vercel Cron, `Authorization: Bearer CRON_SECRET` |
| `GET /api/health` | public | liveness (no DB details) | |

Each route handler documents: auth requirement, rate limit, input schema, output schema, error codes, idempotency, audit event. Full OpenAPI-style reference is generated into `docs/api/` during Phase 1–5 as handlers are implemented.

## 5. Read/query layer (Server Components)

| Module | Query functions (server-only) |
|---|---|
| Dashboard | `getDashboardData(ctx, layout)` → parallel calls into module public queries |
| Finance | `listTransactions(filters, cursor)`, `getTransaction(id)`, `getAccountBalances(asOf?)`, `getPeriodSummary(from,to)`, `getCategoryBreakdown`, `getMonthlyTrend(months)`, `listBudgets`, `getBudgetStatus(id)`, `listSavingsGoals`, `listLoans`, `getUpcomingPayments(days)` |
| Planner | `listTasks(view, filters)`, `getTask(id)`, `listEventsInRange(from, to)` (expands recurrence + exceptions + interview next steps), `getOverdueSummary`, `listNotifications(cursor)` |
| Growth | `listHabitsForDate(date)`, `getHabitStats(id, window)`, `listGoals`, `getGoal(id)` |
| Vault | `listNotes(folder, filters, cursor)`, `getNote(id)`, `listDocuments`, `getStorageUsage` |
| Career | `listSkills`, `listProjects`, `getProject(id)`, `listCertifications`, `listInterviewRecords` |
| Journal | `listEntries(range, cursor)`, `getEntry(id)`, `getEntryDates(month)` |
| Search | `searchWorkspace(q)` |
| Entitlements | `getEntitlements()` |

## 6. Cache & revalidation policy
Private user data is **never** cached across users or placed in Next.js shared Data Cache; request deduplication uses `React.cache` per request, and mutations refresh affected views via `revalidatePath`. Public catalog data (`plans`, `plan_prices`, `plan_features`) may use short-TTL revalidation tags (`catalog:plans`).

## 7. Versioning
Internal server actions are not versioned. Route handlers intended for external/native clients get `/api/v1/` prefix when the native client is started (Phase 8).
