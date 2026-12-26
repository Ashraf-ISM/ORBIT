# ORBIT — Native Mobile App Evaluation & Architecture Blueprint

| Field | Value |
|---|---|
| Status | **Phase 8 Architectural Recommendation** |
| Last updated | 2026-12-26 |
| Master Spec Reference | §12 PWA & Mobile Experience · §16 Phase 8 |
| Companion | [Software Architecture](./06-software-architecture.md) · [Auth Guide](./auth-and-authz-guide.md) |

---

## 1. Current Mobile Readiness Baseline

ORBIT already delivers a mobile-first, installable Progressive Web App (PWA):
- Responsive mobile layouts with bottom navigation (`Home`, `Finance`, `Planner`, `AI`) and touch-friendly targets across all 93 routes.
- Installable `manifest.webmanifest` (`display: "standalone"`), static-only Service Worker (`ADR-09`), and offline Quick-Add Tasks & Notes IndexedDB outbox (`SET-06`).
- Co-located Vercel (`bom1`) + Supabase (`ap-south-1`) stack with 593.8 KiB gzipped client JS across the entire application.

---

## 2. Framework Evaluation: Capacitor vs. Expo (React Native)

| Dimension | Option A: Capacitor Wrapper (Recommended First Release) | Option B: Expo / React Native (Long-Term Native Tier) |
|---|---|---|
| **Code Reuse** | **~95%** — reuses existing Next.js responsive UI, Server Actions, BFF auth, and Tailwind v4 design tokens directly. | **~30–40%** — shares TypeScript `domain/` modules & Zod schemas, but requires rebuilding all 78 screens in React Native primitives. |
| **Time to Store Release** | **3–4 weeks** (Android Play Store first, then iOS App Store). | **4–6 months** for feature parity across Finance, Planner, Vault, Career, Journal, and AI. |
| **Native Capabilities** | Biometric lock (`FaceID`/`Fingerprint`), local push reminders, camera receipt capture, home-screen widget bridges via Capacitor plugins. | Full 60/120 fps native gestures, custom OS widgets (WidgetKit / Glance), full offline SQLite sync engine. |
| **Auth Compatibility (`ADR-03`)** | Works cleanly with BFF `httpOnly` cookie sessions or Bearer exchange tokens backed by Keychain/Keystore. | Requires adding a dedicated Bearer-token BFF/API layer alongside cookie auth for native HTTP clients. |
| **App Store Billing Rules** | Must comply with Google Play Billing & Apple IAP (15% Small Business Program) if digital subscriptions are purchased inside iOS/Android binaries (or operate as a "Reader / Cross-Platform SaaS" app per store rules). | Same App Store / Play Store billing rules apply; RevenueCat or native IAP bridges integrate cleanly with `internal_apply_billing_event()`. |

---

## 3. Recommended Phased Mobile Rollout

1. **Stage M1 (Immediate — Live Now):** Installable PWA with Offline Quick-Add (`SET-06`) for R1 Private Beta & early R2 validation across Indian Android devices (Chrome "Add to Home Screen").
2. **Stage M2 (Post-R2 PMF — ~3–4 Weeks):** Package Android & iOS apps via **Capacitor** pointing to the production ORBIT origin (`https://app.orbit...`), adding:
   - Native biometric app-lock screen (protecting Finance & Journal on shared phones).
   - Native local notification scheduling for Planner reminders & Habit nudges.
   - Camera receipt scan directly into Vault Documents (`FIN-15`).
3. **Stage M3 (Scale — ≥ 10,000 MAU):** Evaluate migrating high-frequency capture flows (Dashboard, Quick-Add, Finance, Planner, Journal) to **Expo / React Native** backed by shared `@orbit/domain` packages and local SQLite sync, only when justified by mobile retention metrics.

---

## 4. Architecture Prerequisite Checklist Before Native Store Submission

- [ ] Provision Apple Developer ($99/yr) & Google Play Console ($25 one-time) accounts.
- [ ] Add `apple-app-site-association` and `assetlinks.json` under `public/.well-known/` for universal/app links (`/auth/confirm`, `/auth/callback`).
- [ ] Align in-app subscription flows with Apple App Store Review Guidelines §3.1.1 and Google Play Payments Policy (extend `internal_apply_billing_event()` with `provider = 'apple' | 'google'` if IAP is enabled).
- [ ] Add biometric unlock gate in Capacitor shell before exposing `/finance` and `/journal`.
