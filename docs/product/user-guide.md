# ORBIT — User Guide

| Field | Value |
|---|---|
| Version | `v0.7.0` |
| Master Spec Reference | §15 Doc #12 |
| Audience | Students, working professionals, and freelancers using ORBIT |

Welcome to **ORBIT** — *Your Personal Operating System*. ORBIT brings your money, schedule, habits, goals, knowledge, career growth, private reflections, and contextual AI into one cohesive workspace.

---

## 1. Getting Started & Navigation

- **Sign up & Onboarding:** Create an account with your email and password, verify your email, confirm the 18+ age attestation and Terms/Privacy notices, choose your timezone and preferred currency (default `INR`), enable the modules you want, and optionally add your first financial account.
- **Desktop Navigation:** Use the collapsible left sidebar to switch modules, press **`⌘K` / `Ctrl+K`** anywhere to open Global Search, click **`+ Quick Add`** for fast capture, or open the right-hand **ORBIT AI** drawer.
- **Mobile Navigation & PWA:** Use the bottom tab bar on mobile screens. You can install ORBIT to your home screen as a Progressive Web App (PWA) directly from Chrome, Edge, or Safari.
- **Themes:** Switch between **Light**, **Dark**, and **System** appearance under **Settings → Appearance**.

---

## 2. Personal Dashboard (`/dashboard`)

Your Dashboard summarizes your day and month in one glance:
- **Net Financial Position & Monthly Cash Flow** (grouped safely per currency — never mixing different currencies without conversion).
- **Today's Tasks, Upcoming Calendar Events & Upcoming Bills.**
- **Habit Consistency & Active Goal Progress.**
- **Career Progress, Recent Notes, Recent Journal** (preview text can be blurred or hidden via **Settings → Privacy**), and **Weekly AI Insights**.
- Click **Customize** to show, hide, or reorder widgets.

---

## 3. Personal Finance (`/finance`)

- **Accounts (`/finance/accounts`):** Track cash, bank savings/current accounts, digital wallets, and credit cards in any ISO-4217 currency. Account balances are calculated deterministically with fixed-precision decimal math (`NUMERIC(19,4)`).
- **Transactions (`/finance/transactions`):** Add income or expenses, attach receipts from your Vault, filter by date/account/category/type, perform confirmed bulk actions, and inspect every transaction's audit trail.
- **Transfers:** Move money between accounts without inflating income or expenses.
- **Categories & Recurring Rules (`/finance/categories`, `/finance/recurring`):** Manage default and custom categories and schedule recurring bills or salary entries.
- **Budgets (`/finance/budgets`):** Set monthly or custom-period spending limits per category with warning thresholds and actual-vs-budget progress.
- **Savings Goals & Loans (`/finance/savings`, `/finance/loans`):** Track savings targets with contribution/withdrawal logs and loans with principal, interest rate, EMI, and outstanding repayment history.
- **CSV Import & Export (`/finance/import`):** Preview and import Indian bank statements (including dual Debit/Credit columns and `DD/MM/YYYY` dates) with duplicate detection and a 24-hour undo window, or export filtered transactions to CSV.
- **Finance Analytics (`/finance/analytics`):** Review income/expense trends, savings rate, category distribution, and Indian Financial Year (`Apr–Mar`) summaries.

---

## 4. Planner & Task Management (`/planner`)

- **Views:** Switch across **Today**, **Upcoming**, **All Tasks**, **Kanban Board**, **Calendar** (Month / Week / Day), **Focus Sessions**, and **Weekly Planning Review**.
- **Tasks & Subtasks:** Set priorities (`None` to `Urgent`), due/scheduled dates, tags, recurring schedules, subtasks, and reminders.
- **Calendar & Reminders:** Manage timezone-aware events, all-day items, and scheduled reminders delivered to your in-app **Notifications** inbox (`/notifications`).

---

## 5. Growth & Habits (`/growth`)

- **Habits (`/growth/habits`):** Create daily, weekly, or custom-weekday habits. Check in on your calendar history and track completion rate and streaks with supportive, non-punitive feedback (skip days without harsh streak shaming).
- **Goals (`/growth/goals`):** Set short- and long-term goals with target dates, milestones, and optional links to Career skills.
- **Growth Analytics (`/growth/analytics`):** View weekly and monthly consistency trends.

---

## 6. Vault — Notes & Documents (`/vault`)

- **Notes (`/vault/notes`):** Organize lossless Markdown notes inside nested folders with tags, pinning, favorites, archive, autosave, version history, and conflict-safe editing across browser tabs.
- **Documents (`/vault/documents`):** Upload PDFs, images, and Office/text documents into private encrypted storage (never exposed on public URLs). Organize in folders, preview supported files, link receipts to Finance transactions or Career projects, and track your storage usage meter.

---

## 7. Career & Skills (`/career`)

- **Skills (`/career/skills`):** Track current vs. target proficiency, learning notes, and practice logs.
- **Projects (`/career/projects`):** Track portfolio projects, milestones, linked skills, tasks, and attachments.
- **Certifications & Interviews (`/career/certifications`, `/career/interviews`):** Log certifications (with automatic 30-day expiry reminders) and interview rounds (automatically synced onto your Planner Calendar).
- **Resumes:** Tag resume documents in your Vault for quick access from `/career`.

---

## 8. Private Journal (`/journal`)

- Write multiple daily Markdown entries, attach optional neutral 5-point mood labels and tags, browse the 42-day Calendar view, and export your journal anytime as **JSON** or a **Markdown ZIP archive**.
- **Privacy by default:** Journal entries are **excluded from ORBIT AI and Global Search** unless you explicitly turn those toggles on in **Settings → Privacy**. You can also hide journal preview snippets from the Dashboard.

---

## 9. ORBIT AI (`/ai` & Contextual Drawer)

- **Consent & Granular Scopes:** Before first use, review and select exactly which modules ORBIT AI is allowed to read (Finance, Planner, Growth, Notes, Documents, Career, Journal). You can change scopes, disable conversation history, or click **Delete All AI Data** anytime.
- **Natural-Language Transaction Entry:** Type phrases like *"Add ₹450 for groceries today"* or *"kal 200 ka petrol"* to generate an editable transaction preview.
- **Human Confirmation Always Required:** Whenever ORBIT AI proposes creating or modifying data (transactions, tasks, calendar events, notes, budget adjustments, or habit check-ins), it displays a preview card. Nothing is saved until you click **Confirm**.
- **Document AI (`/vault/documents/[id]`):** Summarize uploaded PDFs/DOCX/text files, extract key facts, ask questions with cited passages, or save summaries as Vault notes.
- **Notice:** AI outputs can contain errors and are **not** certified financial, tax, legal, or medical advice.

---

## 10. Offline Quick-Add & Sync

- When your internet connection drops, ORBIT shows an explicit **Offline** banner.
- **What works offline:** You can queue **Quick-Add Tasks and Notes** locally in your browser (up to 50 items). Once connectivity returns, ORBIT automatically syncs them safely (Tasks use idempotent client IDs to prevent duplicates), or you can click **Sync now**.
- **What requires internet:** Financial writes, Habit/Goal mutations, Document uploads, AI requests, and Billing actions require an active internet connection so your data remains consistent and verified.

---

## 11. Settings, Data Export, Deletion & Billing (`/settings`)

- **Profile & Security (`/settings/profile`, `/settings/security`):** Update your display name, timezone, currency, or password.
- **Privacy & AI Controls (`/settings/privacy`):** Manage module AI read permissions, conversation history, AI memory, journal search opt-in, and dashboard preview hiding.
- **Data Portability & Erasure (`/settings/data`):**
  - **Download Full Data Export:** Generate a private ZIP archive of your ORBIT workspace data.
  - **Delete All AI Data:** Clear AI conversations, messages, proposals, insights, and memories without touching your notes or documents.
  - **Delete Account:** Permanently delete your account and private storage files (requires password re-authentication and typing `DELETE`).
- **Billing & Plans (`/pricing`, `/settings/billing`):** View Free, Plus, and Pro limits, monitor your 5 live usage meters, upgrade via Razorpay Checkout, review payment history, or cancel at the end of your billing cycle. Existing data is never deleted if you downgrade.
