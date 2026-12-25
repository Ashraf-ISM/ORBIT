# C. User Journey Maps

Status: **Draft v0.1** · Personas from [PRD §3](./01-prd.md#3-target-users)

Each journey lists stages, user goal, touchpoints, risks of failure ("pain") and the design response. Story IDs link to [user stories](./02-feature-breakdown-and-user-stories.md).

---

## J1 — First run: signup to first value (Persona B, "Riya", 25, software engineer)

```mermaid
flowchart LR
  A[Landing / pricing] --> B[Sign up<br/>email + 18+ + consent]
  B --> C[Verify email]
  C --> D[Onboarding<br/>tz, currency, modules]
  D --> E[Add first account<br/>optional]
  E --> F[Dashboard with<br/>meaningful empty states]
  F --> G[First quick-add<br/>expense or task]
  G --> H[Dashboard updates<br/>= first value]
```

| Stage | Goal | Touchpoint | Pain risk | Design response |
|---|---|---|---|---|
| Discover | Understand value fast | Landing, pricing | Feature soup | One sentence positioning + 3 module highlights; honest "beta" label |
| Sign up | Low friction, trust | `/signup` | Long forms, privacy doubt | 3 fields + 2 checkboxes; plain-language privacy summary |
| Verify | Get in | Email → `/auth/confirm` | Email delayed / spam | Custom SMTP with SPF/DKIM; resend after 60 s |
| Onboard | Set context | `/onboarding` | Feels like homework | ≤ 3 steps, all skippable; defaults INR/Asia/Kolkata prefilled |
| First value | See something useful | Dashboard | Empty dashboard feels dead | Empty states explain *why* and offer one primary action each |
| Activate | Habitual use | Quick-add, reminders | Forgets to return | Optional daily reminder notification; weekly insight on Monday |

**Success signal:** activation definition in PRD §4 within 7 days.

## J2 — Monthly money check (Persona B)

1. Opens dashboard on the 1st → sees last month's income vs expense, savings rate.
2. Clicks spending trend → Finance analytics, filtered to last month.
3. Notices food overspend → drills into category → transaction list (same filter, totals reconcile).
4. Creates this month's budget via "Copy last month" and lowers Food limit.
5. Asks AI: "How much did I spend on food this month vs last?" → answer with tool-sourced numbers + link to filtered list.

| Pain risk | Design response |
|---|---|
| Totals don't match between screens | All screens use the same SQL aggregate functions (`finance_*` RPCs); reconciliation test |
| Mixed currencies confuse totals | Per-currency rows; never a silent sum |
| Budget setup tedious | Copy previous period; AI suggestion (Phase 5) shown as a preview |

## J3 — Natural-language expense via AI (all personas)

```mermaid
sequenceDiagram
  actor U as User
  participant UI as AI panel
  participant S as /api/ai/chat
  participant M as Model
  participant F as Finance service
  U->>UI: "Add ₹450 for groceries today"
  UI->>S: message (authenticated)
  S->>S: consent + entitlement + quota check
  S->>M: prompt + tool schemas
  M-->>S: tool call propose_transaction{amount:"450.00",...}
  S->>S: Zod validate, resolve category/account (RLS client)
  S->>S: store ai_action_proposal (pending, 15 min)
  S-->>UI: preview card
  U->>UI: Confirm (or Edit)
  UI->>F: confirmProposal(id)
  F->>F: re-validate, authorize, insert transaction, audit
  F-->>UI: success + link to transaction
```

| Pain risk | Design response |
|---|---|
| Wrong account/category guessed | Preview shows both with dropdowns; defaults = last used account |
| Ambiguous date ("yesterday" across midnight) | Server injects local date of user time zone into prompt; preview shows resolved date |
| Accidental double creation | Proposal is single-use; confirm is idempotent |

## J4 — Daily planning (Persona A, "Arjun", 21, final-year student)

1. Morning: opens Planner → Today. Sees overdue (gentle amber, not red alarm) and today's tasks.
2. "Plan my day" → selects tasks from Upcoming/backlog into Today.
3. Starts a 25-min focus session on "DSA practice" → logs time.
4. Evening: checks habits (Study 2h ✔, Run — skip as rest day).
5. Sunday: Weekly review → what got done, what slipped, pick next week's focus; optional AI study plan preview → confirm tasks.

## J5 — Habit recovery after a lapse (Persona A)

| Stage | Experience |
|---|---|
| Missed 4 days | No notifications nagging beyond user's chosen reminder |
| Returns | Banner: "Welcome back. Your 30-day consistency is 63% — that's real progress." |
| Streak | Current streak reset is shown neutrally; best streak preserved and celebrated |
| Analysis | "You tend to miss on Saturdays" + suggestion to switch to 5×/week schedule |

## J6 — Document to knowledge (Persona C, "Meera", 29, freelance designer)

1. Uploads client contract PDF to Vault → folder "Clients".
2. Opens preview → "Summarize" (requires documents scope; first time shows consent).
3. Summary with key dates/amounts → "Save as note" (preview) → note created with link to source doc.
4. "Create tasks from deadlines" → AI proposes 3 tasks → confirm.

## J7 — Career progress (Persona B)

1. Adds skills (TypeScript 3→4, System design 2→4).
2. Creates learning roadmap goal with milestones linked to skills.
3. Logs practice sessions; dashboard career widget shows skills practiced this week and next milestone.
4. Uploads updated resume (kind `resume`); records an interview with next-step date (appears on calendar).

## J8 — Upgrade and cancel (R2)

1. Hits AI monthly limit → friendly state with what Plus adds and remaining reset date.
2. Pricing → Upgrade → Razorpay checkout (UPI Autopay / card mandate).
3. Returns to app → "Activating…" until verified webhook flips entitlement (usually seconds); refresh-safe.
4. Later cancels → access until period end; data never deleted on downgrade; over-quota storage becomes read-only.

## J9 — Leaving ORBIT (privacy rights)

1. Settings → Data → Export all data (ZIP) → download.
2. Delete account → re-enter password → type DELETE → subscription cancelled → all data and files erased → confirmation email. Grievance contact visible (DPDP).
