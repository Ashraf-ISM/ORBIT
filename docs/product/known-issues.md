# ORBIT — Known Issues & Environment Limitations

| Field | Value |
|---|---|
| Status | **Active** |
| Last updated | 2026-12-26 |
| Related | [Implementation Blockers](../reviews/implementation-blockers.md) · [Risk Register](./14-risk-register.md) |

This file tracks verified defects, platform constraints, and deliberate MVP limitations honestly. Nothing is hidden or marked fixed until verified.

---

## 1. Active Development Environment Constraints & Workarounds

| ID | Severity | Issue / Constraint | Evidence | Workaround / Status |
|---|---|---|---|---|
| `KI-01` | **Low (Managed)** | Workspace intentionally remains on the NTFS (`ntfs3`) drive at `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT` (`27 GiB` free). Empirical audit (`2026-12-26`) confirmed symlinks, hardlinks, `chmod`, executables, case-sensitivity, native `inotify`, and Next.js 16 Turbopack dev + `47ms–449ms` HMR all work natively; however, `windows_names` rejects `: * ? " < > |` in filenames (`EINVAL`) and pre-existing/Windows-touched files can carry `0777` mode bits while `.git/config` has `core.filemode=true`. | Verified 2026-12-26 via `findmnt`, Node FS/watch probes, and live `next dev` HMR probe. | **Active workaround (`ADR-01` Amended):** Run `git config --local core.filemode false`, `core.autocrlf input`, `core.quotepath false`; never use `:` in filenames (use hyphens in timestamps). See [Setup Guide](../architecture/dev-environment-setup.md). |
| `KI-02` | **Medium (Managed)** | Ubuntu root `ext4` partition (`/dev/nvme0n1p7`, hosting `/home/ashraf`) has tight free space (`6.8 GiB` free / `94%` used) and `7.5 GiB` RAM; `npm` cache currently points to `/home/ashraf/.npm` on `ext4`. | Verified 2026-12-26 via `df -h`, `npm config get cache`. | **Active workaround (`ADR-01` Amended):** Redirect `npm` cache to `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/.dev-caches/npm`, keep Playwright browsers uninstalled locally (use CI or set `PLAYWRIGHT_BROWSERS_PATH` on NTFS if ever needed), do not install Docker, use Hosted Supabase Dev (`orbit-dev`) via local `npx supabase@3.8.0`. |
| `KI-03` | **Medium (Open Host)** | No initial Git commit, GitHub remote, or live `orbit-dev` link has been executed on the host yet (agent sandbox mounts `.git/` read-only). | Verified 2026-12-26 via `git remote -v` (empty). | Run Steps 1, 3, and 7 of [Setup Guide](../architecture/dev-environment-setup.md) in host terminal to push to GitHub and activate `.github/workflows/ci.yml` (`BLK-01`). |
| `KI-10` | **Low** | `next/font/google` (`Inter`, `JetBrains Mono`) requires outbound access to `fonts.googleapis.com` during `npm run build` (`next dev` falls back gracefully when offline). | Verified 2026-12-26 during offline vs connected `next build` and `.next/dev/logs/next-development.log`. | Normal for connected dev and GitHub Actions/Vercel CI; optionally switch to bundled `next/font/local` woff2 files in Phase 7 if fully offline builds are needed. |

---

## 2. Known Platform & MVP Design Limitations (Intentional / Tracked)

| ID | Area | Limitation | Planned Mitigation / Phase |
|---|---|---|---|
| `KI-04` | Vault | HEIC images cannot be rendered natively in `<img />` on Chrome, Firefox, or Edge (Safari-only). | Treat HEIC as download-only in MVP or transcode server-side with `sharp` (Phase 4). |
| `KI-05` | Security / Files | Supabase Storage has no native antivirus/malware scanning. | Strict MIME allowlist, server magic-byte verification, forbid SVG/HTML, sandboxed PDF/image previews, download-only for Office files; evaluate scanning service in Phase 7 (`R-12`). |
| `KI-06` | Finance | No automatic FX conversion across currencies in MVP (`D-007`). | Totals displayed per ISO-4217 currency; user-entered FX rates planned for Phase 8. |
| `KI-07` | Finance | No live bank aggregation / Account Aggregator (AA) sync in MVP. | Manual entry, recurring rules, CSV import, and AI natural-language entry. |
| `KI-08` | Auth / Realtime | Server-only BFF (`ADR-03`) omits browser-side Supabase client (`httpOnly: true` cookies), so direct browser Supabase Realtime WebSockets are not used. | Notifications and data refreshes use Server Actions + `revalidatePath` (and polling/SSE if live push is needed later). |
| `KI-09` | Compliance | Tax record retention (`ADR-04`) and DPDP Act 2023 obligations (`ADR-12`) are architecturally designed, **not yet legally certified**. | Counsel & CA review (`OQ-05`, `OQ-06`) required before external beta/billing. |
