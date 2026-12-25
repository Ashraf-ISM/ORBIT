# ORBIT — Development Environment Setup & NTFS Workarounds Guide (ADR-01 Amended)

| Field | Value |
|---|---|
| Status | **Approved Architecture — ADR-01 (Amended 2026-12-26)** |
| Target OS | Linux (Ubuntu/Debian-based, `x86_64`) |
| Active Repo Path | `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT` (`ntfs3`, `/dev/nvme0n1p5`, `27 GiB` free) |
| Last updated | 2026-12-26 |

> **Why NTFS In-Place + Hosted Supabase + GitHub Actions CI?**
> The Ubuntu root `ext4` partition (`/dev/nvme0n1p7`) has severe storage constraints (`6.8 GiB` free / `94%` used), while the NTFS data partition (`/dev/nvme0n1p5`) has **`27 GiB` free**. Moving the repository to `ext4` is intentionally **not** required. Instead, ORBIT develops directly inside the existing directory using:
> 1. **Existing NTFS working tree** (`/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`) with verified Linux `ntfs3` compatibility and lightweight Git/cache workarounds.
> 2. **Hosted Supabase Development project** (`orbit-dev`, `ap-south-1` Mumbai) as the primary database, Auth, and Storage environment — **no local Docker stack required**.
> 3. **Project-local Supabase CLI** (`npx supabase`, pinned `supabase@3.8.0` in `package.json`) for migrations, remote pushes, type generation, and optional remote pgTAP verification.
> 4. **GitHub Actions CI (`ubuntu-latest`)** for ephemeral Supabase migrations + pgTAP RLS suite, linting, typechecking, unit coverage, production builds, and Playwright E2E/axe tests.
> 5. **Optional local Playwright browsers** — kept uninstalled locally by default so zero large browser binaries consume `ext4` disk space.

Do **not** install Docker or run the full local Supabase Docker stack unless explicitly required later.

---

## Empirical NTFS Compatibility Audit (Verified 2026-12-26)

Every check below was empirically executed directly in `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`:

| Check | Measured Result | Verdict |
|---|---|---|
| **Disk space (NTFS workspace)** | `/dev/nvme0n1p5` (`ntfs3`): `179 GiB` total, **`27 GiB` free** (`86%` used) | **PASS** — sufficient for `node_modules` (`815 MiB`) + `.next` (`165 MiB`) + growth |
| **Disk space (Ubuntu `ext4` `/`)** | `/dev/nvme0n1p7`: `105 GiB` total, **`6.8 GiB` free** (`94%` used) | **PROTECT** — keep caches & optional Playwright browsers off `ext4` |
| **Mount options** | `ntfs3 rw,nosuid,nodev,relatime,uid=1000,gid=1000,windows_names,iocharset=utf8` (no `noexec`) | **PASS** with `windows_names` caveat |
| **Node.js / npm / Git** | `node v24.22.2`, `npm 11.19.1`, `git 2.55.0`; `548` packages installed (`0` vulnerabilities) | **PASS** |
| **Symbolic links & hardlinks** | `fs.symlinkSync`, `readlinkSync`, `node_modules/.bin/*` symlinks, and `fs.linkSync` all succeed | **PASS** |
| **Executable permissions (`chmod`)** | `chmod 644`/`755` persists on Linux-created files; `./node_modules/.bin/{next,tsc,eslint,vitest,playwright}` and `#!/usr/bin/env bash` scripts execute directly | **PASS** (configure `git core.filemode false` for cross-OS safety) |
| **Case sensitivity & Next.js route chars** | Case-sensitive (`CaseProbe.txt` ≠ `caseprobe.txt`); `[id].tsx`, `(group).tsx`, `@slot.tsx` all succeed; `0` filename/case hazards across `276` repo paths (max path `84` chars) | **PASS** |
| **Windows-reserved filename chars** | `:` rejected with `EINVAL` (`windows_names` blocks `: * ? " < > |`) | **WORKAROUND** — never use `:` in filenames |
| **Native `inotify` (`fs.watch`)** | `fs.watch` delivers `change`/`rename` events immediately (`3/3` events captured); kernel limit `65536` watches | **PASS** — no polling required |
| **Next.js 16.5.3 dev server & Hot Reload** | `next dev --turbopack` serves `/`, `/api/health`, `/design-system`, `/login`, `/offline` (`200`) and `/dashboard` (`307` → `/login?next=%2Fdashboard`); live route creation & modification hot-reloaded in **`47ms–449ms`** without polling | **PASS** — do NOT enable polling |
| **Lint / Typecheck / Unit / Prod Build** | `npm run lint` (`0` errors/warnings), `npm run typecheck` (`0` errors), `npm run test:coverage` (`32/32` pass), `npm run build` (`33/33` routes pass), `npx supabase --version` (`3.8.0`) | **PASS** |

---

## Step 1 — Configure Git Safely for NTFS (One-Time, In-Place)

On `ntfs3`, pre-existing or Windows-touched files may carry `0777` permission bits while `core.filemode=true` creates noisy `100644 → 100755` diffs, and default Git path quoting escapes non-ASCII UTF-8 paths. Run these exact commands in `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`:

```bash
cd "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT"

# Prevent spurious executable-bit diffs on NTFS
git config --local core.filemode false

# Keep LF line endings in Git without converting NTFS working files to CRLF
git config --local core.autocrlf input

# Print Unicode paths cleanly in git status/diff
git config --local core.quotepath false

# Optional: if Git ever warns about dubious ownership on NTFS
git config --global --add safe.directory "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT"

# Verify effective local Git config
git config --local --list
```

---

## Step 2 — Protect Ubuntu `ext4` Disk Space (Redirect Caches to NTFS)

Because `/dev/nvme0n1p7` (`ext4`, hosting `/home/ashraf`) has only `~6.8 GiB` free while `/dev/nvme0n1p5` (NTFS) has `27 GiB` free, move `npm`'s tarball cache (and any future optional Playwright browsers) onto a sibling cache directory on the NTFS drive — **outside** the ORBIT repository:

```bash
# Create an external cache directory on the NTFS drive (outside the Git repo)
mkdir -p "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/.dev-caches/npm"

# Point npm cache to NTFS so future installs never fill Ubuntu ext4
npm config set cache "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/.dev-caches/npm"
npm config get cache

# Optional: inspect & clear the old ext4 npm cache to reclaim space on /
du -sh ~/.npm 2>/dev/null || true
rm -rf ~/.npm
df -h / "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT"
```

---

## Step 3 — Provision & Link Hosted Supabase Development Project (No Docker)

1. In the Supabase Dashboard, create a dedicated project named **`orbit-dev`** in region **`ap-south-1` (Mumbai)** (kept strictly separate from any future staging/production projects).
2. In **Authentication** settings: enable **Email Confirmations**, **Leaked Password Protection**, and **Asymmetric JWT Signing Keys (ECC/RS256)** so `getClaims()` verifies locally via JWKS.
3. Link the existing project directory using the project-local Supabase CLI (`npx supabase`, already installed at `3.8.0`):

```bash
cd "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT"

# Authenticate and link hosted orbit-dev (no Docker required)
npx supabase login
npx supabase link --project-ref <YOUR_ORBIT_DEV_PROJECT_REF>

# Push Phase 1 migrations (0001–0003) to orbit-dev
npx supabase db push

# Regenerate strict TypeScript database types from the linked schema
npm run db:types
```

4. Copy `.env.example` to `.env.local` and populate your `orbit-dev` credentials (see [env-vars.md](./env-vars.md)):

```bash
cp .env.example .env.local
# Set:
#   NEXT_PUBLIC_SUPABASE_URL
#   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
#   SUPABASE_SECRET_KEY                (server-only, never NEXT_PUBLIC_)
#   ACCOUNT_DELETION_HMAC_KEY          (generate with: openssl rand -hex 32)
```

5. **Database & pgTAP RLS Testing (Zero Local Docker / Zero Mandatory Local Postgres):**
   - **Primary (Automated):** GitHub Actions CI ([.github/workflows/ci.yml](../../.github/workflows/ci.yml)) spins up an ephemeral Supabase stack on `ubuntu-latest`, resets migrations from an empty DB, and runs `supabase test db supabase/tests/*.test.sql` on every push and PR.
   - **Optional Remote Check:** If you enable the `pgtap` extension in your `orbit-dev` Dashboard (`Database → Extensions → pgtap`), you can also run the rollback-wrapped pgTAP suite directly against `orbit-dev`:
     ```bash
     npm run db:test:remote
     ```
   - *(Local native PostgreSQL is strictly optional and not required while `ext4` space is constrained.)*

---

## Step 4 — Keep Playwright Browsers Optional Locally

`npm install` / `npm ci` does **not** download Playwright browser binaries. Keep Playwright Chromium uninstalled locally during normal development and rely on the `e2e-smoke` job in GitHub Actions CI.

Only if you later want to run `npm run test:e2e` locally, store the browser download on the NTFS cache directory so it never consumes Ubuntu `ext4` space:

```bash
export PLAYWRIGHT_BROWSERS_PATH="/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/.dev-caches/ms-playwright"
npx playwright install chromium
PLAYWRIGHT_BROWSERS_PATH="/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/.dev-caches/ms-playwright" npm run test:e2e -- --project=chromium
```

---

## Step 5 — Keep Build Artifacts & Temporary Files Under Control

`.gitignore` already excludes `.next/`, `coverage/`, `playwright-report/`, `test-results/`, `*.tsbuildinfo`, and `supabase/.temp/`. Periodically prune local build/test artifacts on demand (never touches source files):

```bash
cd "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT"

# Reclaim .next (~165 MiB), coverage, and test outputs cleanly
npm run clean

# Inspect current workspace footprint
du -sh .next node_modules coverage src docs supabase 2>/dev/null || true
```

---

## Step 6 — Verify Node.js & Current Stable Stack Versions (ADR-09 Gate)

Executed and verified on **2026-12-26** directly from `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`:

- `node v24.22.2` (pinned via `.nvmrc`), `npm 11.19.1`
- Exact mutually compatible versions pinned in `package.json` + `package-lock.json` (`next@16.5.3`, `react@19.3.1`, `typescript@6.0.3` `<6.1.0` for `eslint-config-next@16.5.3`, `tailwindcss@4.3.5`, `@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.121.0`, `zod@4.6.7`, `decimal.js@10.6.0`, `vitest@5.1.2`, `@playwright/test@1.66.1`, `supabase@3.8.0`).
- Verification commands:

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

---

## Step 7 — Commit & Push to GitHub for Automated CI

```bash
cd "/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT"

git status
git add .
git commit -m "chore: establish ORBIT Phase 0 docs and Phase 1 foundation"
git branch -M main
git remote add origin <YOUR_GITHUB_REPO_URL>
git push -u origin main
```

GitHub Actions (`ubuntu-latest`) automatically runs all four CI jobs on every push/PR:
1. `quality`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm audit --audit-level=high`, `npm run build`
2. `database-rls`: ephemeral `supabase start -x ...`, `supabase db reset`, `supabase test db supabase/tests/*.test.sql`
3. `e2e-smoke`: `npx playwright install --with-deps chromium`, `npm run build`, `npx playwright test --project=chromium`
4. `secret-scan`: Gitleaks scan

---

## NTFS Environment Rules & Optional Fallbacks

1. **Filename safety (`windows_names`):** Never create files containing `:`, `*`, `?`, `"`, `<`, `>`, or `|`. For timestamped files/logs/exports, use hyphenated timestamps (`2026-12-26T01-47-42Z`) instead of colons.
2. **File watching (native `inotify` works — do NOT force polling):** Empirical testing verified `next dev --turbopack` hot-reloads in `47ms–449ms` natively. Only apply these fallbacks if a specific problem actually occurs:
   - **If `ENOSPC: System limit for number of file watchers reached` ever appears** as the repo grows (current kernel limit is `65536`):
     ```bash
     echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf
     sudo sysctl -p
     ```
   - **Only if an external editor or dual-boot workflow causes missed reload events:** temporarily test `WATCHPACK_POLLING=true npm run dev` (do not hardcode into `package.json`).
3. **Single `next dev` instance:** Next.js 16 locks `.next/dev/lock` cleanly on `ntfs3`. Avoid running two `next dev` servers simultaneously against the same repo.
4. **Offline `next/font/google` notice:** `next dev` gracefully falls back to system fonts when offline; `next build` requires outbound access to `fonts.googleapis.com` (normal in connected dev and GitHub Actions/Vercel CI).
