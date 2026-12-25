# J. AI Architecture & Tool Specification

Status: **Draft v0.1** · Phase 5

## 1. Goals & non-goals
**Goals:** answer questions about the user's *authorized* data; draft records (transactions, tasks, notes) for confirmation; summarize and plan; respect privacy scopes, quotas, and the same business rules as the UI.
**Non-goals (MVP):** autonomous background agents, raw SQL, web browsing, financial/medical advice, long-term memory (deferred, opt-in).

## 2. Components

```mermaid
flowchart LR
  UI[AI panel / page<br/>useChat] -->|POST /api/ai/chat| GW[AI gateway route]
  GW --> G1[Auth + consent + scopes]
  G1 --> G2[Entitlement + quota reserve<br/>consume_usage]
  G2 --> G3[Rate limit]
  G3 --> CTX[Context builder<br/>minimal profile context]
  CTX --> ORCH[Orchestrator<br/>AI SDK streamText + tools]
  ORCH <--> PROV[Provider abstraction<br/>OpenAI]
  ORCH --> REG[Tool registry]
  REG -->|read tools| SVC[Module services<br/>user-scoped Supabase client]
  REG -->|write tools| PROP[Proposal service<br/>ai_action_proposals]
  PROP --> UI
  UI -->|confirmProposal| SVC
  ORCH --> LOG[ai_messages + usage + audit]
```

| Component | Location | Responsibility |
|---|---|---|
| Provider abstraction | `lib/ai/provider.ts` | `getModel(purpose: 'chat'|'extract'|'summarize')` → AI SDK model; model IDs from env; swap providers without touching tools |
| Prompt management | `lib/ai/prompts/*.ts` | Versioned system prompts (`PROMPT_VERSION` logged with each message); no user data in static prompts |
| Context builder | `lib/ai/context.ts` | Injects only: display name, local date/time, time zone, default currency, week start, granted scopes. No records — records come only via tools |
| Tool registry | `features/ai/tools/*.ts` | Each tool: name, description, Zod input/output schema, required scope, entitlement, handler calling a module service |
| Proposal service | `features/ai/server/proposals.ts` | Persists validated write intents; confirm/reject; expiry |
| Usage tracker | `lib/entitlements` + `consume_usage()` | 1 unit per user message (`ai.messages`); tokens recorded for cost monitoring |
| Safety layer | `lib/ai/safety.ts` | Output disclaimers, refusal patterns for advice, injection-resistant formatting of untrusted content |

## 3. Request lifecycle
1. **Authenticate** (`getUser`) and load `user_settings`. If `ai_consented_at` is null → `403 CONSENT_REQUIRED` (UI shows consent sheet).
2. **Validate** body: `{ conversationId?, messages: UIMessage[] (last ≤ 20, each ≤ 4k chars) }`. When history is disabled, client sends the transient thread; server never persists it.
3. **Rate limit** `ai:<uid>` 10/min, 100/day hard cap irrespective of plan (cost safety).
4. **Reserve quota**: `consume_usage('ai.messages', 1)`; on provider failure the unit is refunded (`refund_usage`).
5. **Build tools** filtered by granted scopes and entitlements (the model never sees tools it can't use).
6. **Stream** with max 5 tool-call rounds (configured per pinned AI SDK version), `maxOutputTokens` cap, 30 s timeout.
7. **Persist** (if history enabled): user message, assistant message, tool calls (args + result **summaries**, not full record dumps), token counts, model, prompt version.
8. **Audit** proposals created; no audit for pure reads (usage logged).

## 4. Scopes
| Scope | Setting column | Tools unlocked |
|---|---|---|
| finance | `ai_access_finance` | finance read tools, `propose_transaction`, `propose_budget_adjustment` |
| planner | `ai_access_planner` | planner read tools, `propose_tasks`, `propose_event` |
| growth | `ai_access_growth` | habit/goal read tools, `propose_habit_log` |
| career | `ai_access_career` | skills/projects read tools |
| notes | `ai_access_notes` | `notes_search`, `notes_get`, `propose_note` |
| documents | `ai_access_documents` | `documents_search`, `documents_summarize`, `documents_ask` |
| journal | `ai_access_journal` (default **off**) | `journal_search`, `journal_get` |

Revoking a scope takes effect on the next request; past messages remain until the user deletes them (stated in the UI).

## 5. Tool catalog

All tools receive `ctx` (user, user-scoped Supabase client, timezone, today). Outputs are compact JSON with **pre-computed numbers as strings** — the model is instructed to quote numbers verbatim, never to do arithmetic on money.

### 5.1 Read tools
| Tool | Input (Zod) | Output | Service |
|---|---|---|---|
| `finance_get_summary` | `{ from: LocalDate, to: LocalDate }` (≤ 366 days) | per-currency income, expense, net, savings rate | `getPeriodSummary` |
| `finance_query_transactions` | `{ from, to, type?, categoryNames?[], accountNames?[], text?, limit ≤ 25 }` | rows `{date, description, category, account, type, amount, currency}` + totals | `listTransactions` |
| `finance_category_breakdown` | `{ from, to, type }` | top categories with amounts and share | `getCategoryBreakdown` |
| `finance_get_budgets` | `{ asOf?: LocalDate }` | active budgets with spent/limit/state | `getBudgetStatus` |
| `finance_get_upcoming_payments` | `{ days ≤ 60 }` | recurring dues + loan EMIs | `getUpcomingPayments` |
| `finance_list_accounts` | `{}` | names, types, currencies, balances | `getAccountBalances` |
| `planner_list_tasks` | `{ view: 'today'|'upcoming'|'overdue'|'completed', from?, to?, limit ≤ 50 }` | tasks (title, dates, priority, status) | `listTasks` |
| `planner_list_events` | `{ from, to }` (≤ 31 days) | expanded occurrences | `listEventsInRange` |
| `growth_habit_report` | `{ from, to }` | per habit: scheduled, done, skipped, missed dates, streaks | `getHabitStats` |
| `growth_list_goals` | `{ status? }` | goals with progress | `listGoals` |
| `career_list_projects` / `career_list_skills` | `{ status? }` | compact lists | career queries |
| `notes_search` / `notes_get` | `{ query, limit ≤ 10 }` / `{ id }` | titles + snippets / content ≤ 8k chars | vault queries |
| `documents_search` / `documents_summarize` / `documents_ask` | `{query}` / `{id}` / `{id, question}` | snippets / summary / answer + cited passages | vault + extraction |
| `journal_search` / `journal_get` | `{ query?, from?, to? }` / `{ id }` | snippets / entry | journal queries |

### 5.2 Write (proposal) tools
| Tool | Input | Preview | Executed by (on confirm) |
|---|---|---|---|
| `propose_transaction` | `{ type, amount: DecimalString, currency?, date: LocalDate, description, categoryName?, accountName?, paymentMethod? }` | Transaction card (resolved account/category, warnings like "account currency differs") | `financeService.createTransaction` with `source='ai'` |
| `propose_tasks` | `{ tasks: [{ title, dueDate?, scheduledDate?, priority?, tags? }] ≤ 20 }` | Checklist; user can untick | `plannerService.createTask` per selected item (one RPC) |
| `propose_event` | `{ title, start, end, allDay, recurrence? }` | Event card | `plannerService.createEvent` |
| `propose_note` | `{ title, contentMd ≤ 20k, folderName?, sourceDocumentId? }` | Note preview | `vaultService.createNote` |
| `propose_budget_adjustment` | `{ budgetId, lines: [{ categoryName, newLimit }] }` | Diff table old → new | `financeService.upsertBudgetLine` |
| `propose_habit_log` | `{ habitName, date, status }` | Small card | `growthService.logHabit` |

**Proposal rules**
1. Handler validates input with Zod, resolves names → IDs through user-scoped queries (ambiguous → proposal includes choices; missing → asks user), and runs the **same service-level validation** in dry-run mode.
2. Stores `ai_action_proposals` (`pending`, expires 15 min) and returns `{ proposalId, preview }` to the model *and* streams a preview UI part to the client.
3. The model is told the action is **not done** until the user confirms; it must not claim success.
4. `confirmProposal` re-validates (payload may be edited by user via `overrides`), executes the service in a DB transaction, marks `confirmed` with `result_id`, audits actor `ai`. Second confirm returns the same result (idempotent).
5. A forged/edited proposal grants no extra power: execution uses the user's own RLS-scoped client and normal validation.

## 6. Natural-language transaction workflow (spec mapping)
| Spec step | Implementation |
|---|---|
| User message | chat input or quick-add "✦" field |
| Intent detection | model chooses `propose_transaction` (tool choice), or quick-add path forces extraction mode with structured output |
| Structured extraction | tool args per schema; relative dates resolved using injected local date |
| Schema validation | Zod (`DecimalString` regex, ≤ currency scale, date not > today+366) |
| Transaction preview | proposal card |
| User confirmation | Confirm / Edit / Cancel |
| Normal finance service | `financeService.createTransaction(ctx, input)` |
| Database write | RLS-scoped insert + audit trigger |
| Confirmation to user | assistant follow-up + toast with link |

## 7. Prompt-injection & safety controls
- Untrusted content (notes, documents, journal, transaction descriptions) is returned inside tool results with an explicit `untrusted_content` wrapper; system prompt states instructions inside it must be ignored.
- No tool can exfiltrate data externally (no web/email tools). The only side effects are proposals that require a human click.
- Output rendered as sanitized markdown; links restricted to internal paths and `https:`; no images from remote URLs.
- Disclaimers: persistent footer "ORBIT AI can make mistakes. Check important information. Not financial or medical advice." Finance/health questions get an additional inline note.
- Refuse requests outside scope (e.g., other users' data, credentials).
- Red-team test set (≥ 40 prompts: injection in notes/docs, scope escape, advice requests, quota abuse) run in CI against a mocked or recorded model + periodically against the live model (Phase 7).

## 8. Documents pipeline (Phase 5)
1. On first AI use of a document: server downloads via admin client after RLS ownership check, extracts text (PDF: `pdf-parse`/`unpdf`; DOCX: `mammoth`; images: model vision if user permits) → stores `documents.extracted_text` (≤ 2 MB).
2. Summarize: map-reduce over ~6k-token chunks; result stored in `ai_summary` (user can clear).
3. Q&A: keyword/FTS chunk selection in MVP; pgvector embeddings later (Phase 8) with the same scope.

## 9. Weekly insights
- **Rule-based (all plans):** deterministic SQL/TS insights (e.g., category > 3-month average by ≥ 15%, habit consistency change, overdue trend). Unit-tested.
- **AI weekly review (Plus+):** on-demand or Monday 07:00 local via job; input = aggregates from read services only (no raw notes/journal unless scopes granted); stored in `ai_insights`.

## 10. Usage, cost & limits
| Plan (hypothesis) | `ai.messages` / month | Weekly review | Document AI |
|---|---|---|---|
| Free | 30 | — | 3 docs / month |
| Plus | 400 | ✓ | 50 docs / month |
| Pro | 1 500 | ✓ + monthly report | 200 docs / month |
Hard safety caps for all: 10/min, 100/day, `maxOutputTokens` 1 500, input history ≤ 20 messages. Cost dashboard from `ai_messages` token counts (internal admin SQL view, Phase 6). Numbers validated against real cost in beta (OQ-03).

## 11. Data management
- Delete conversation → cascades messages; proposals unlinked and expire.
- "Delete all AI data" → conversations, messages, proposals, insights, memories, extracted text/summaries (documents kept).
- Provider data handling: API data not used for training by default; request zero-data-retention when eligible (OQ-09). Disclosed in privacy policy.

## 12. Testing
- Unit: every tool schema (valid/invalid fixtures), name resolution, proposal state machine, DecimalString parsing, relative-date resolution across time zones.
- Integration: tool handlers with RLS client (user B can't read A via any tool), consent/scope filtering, quota reserve/refund.
- E2E: chat with mocked provider (AI SDK mock model) → preview → confirm → transaction visible.
- Evaluation set (offline): 100 NL transaction phrases (₹, "rs", "450/-", Hindi-English mix like "kal 200 ka petrol") with expected extraction; target ≥ 90% field accuracy before R1.
