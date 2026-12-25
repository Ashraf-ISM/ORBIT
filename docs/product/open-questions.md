# ORBIT — Open Questions Register

| Field | Value |
|---|---|
| Status | **Active** |
| Last updated | 2026-12-26 |
| Companion | [Decisions](./decisions.md) · [Risk Register](./14-risk-register.md) |

Unresolved product, legal, commercial, and engineering questions are tracked here with their decision deadline. Questions blocking a phase must be resolved before that phase starts.

> Note: `OQ-01`, `OQ-02`, and `OQ-08` were unreferenced slots from the initial Phase 0 draft and are populated below for completeness.

| ID | Question | Category | Needed By | Owner | Current Status |
|---|---|---|---|---|---|
| `OQ-01` | Which exact Hosted Supabase Dev project (`ap-south-1`), GitHub repository remote, and transactional SMTP provider (Resend / Postmark / SES) will be provisioned? | Infra | Phase 1 (SMTP before R1 Beta) | Owner / DevOps | Open |
| `OQ-02` | Which Vercel tier (Hobby during R0/R1 vs Pro for R2) and background-job mechanism will be used for Vault ZIP exports and 15-min billing reconciliation? (`ADR-08`) | Infra / Cost | Before Phase 4 (export) / Phase 6 (billing) | Owner / Arch | Deferred (`ADR-08`) |
| `OQ-03` | What are the actual per-message token costs and sustainable monthly AI quotas across Free / Plus / Pro plans? | AI / Unit Economics | Phase 5 / R1 Beta | PM / AI Eng | Open — validate in R1 Beta |
| `OQ-04` | Are proposed subscription prices (₹199 / ₹399 monthly; ₹1,990 / ₹3,990 annual) GST-inclusive or +18% GST, and will Razorpay generate compliant GST invoices? (`ADR-11`) | Commercial / Tax | Start in Phase 4; finalize before Phase 6 | Owner / CA | Deferred (`ADR-11`) |
| `OQ-05` | What exact retention period and fields are legally mandated in India (CGST Act, Income Tax Act, Companies Act) for anonymized billing/payment records after a user exercises DPDP erasure? (`ADR-04`) | Legal / Tax | Legal verification before R2 public billing (architectural separation implemented in Phase 1) | Owner / Legal & CA | Open — counsel review required |
| `OQ-06` | India DPDP Act 2023 & Rules legal review: exact signup notice wording, Right to Nominate (§14), Eighth Schedule notice languages (§5(3)), breach notification workflow, inactivity erasure window, and Grievance Officer details. (`ADR-12`) | Legal / Privacy | Before R1 Private Beta (public launch items before R2) | Owner / Legal | Deferred (`ADR-12`) |
| `OQ-07` | Confirm whether 18+ minimum age policy (`D-029`) excludes under-18 college freshmen for MVP and verify exact attestation copy. | Product / Legal | Before R1 Private Beta | Owner / Legal | Open (18+ default approved for Phase 1) |
| `OQ-08` | Confirm Finance domain edge-case rules (`ADR-07`): non-zero account archiving, unified transactions+transfers ledger cursor, skipping due recurring bills, loan payment cross-currency linkage, Indian FY (`Apr–Mar`) preset, and dual debit/credit CSV columns. | Product / Finance | Before Phase 3 | Owner / PM | Deferred (`ADR-07`) |
| `OQ-09` | Is ORBIT eligible for OpenAI Zero Data Retention (ZDR) or regional data residency, and what exact subprocessor disclosures are needed in the privacy notice? | AI / Privacy | Before Phase 5 / R1 Beta | Owner / AI Eng | Open |
| `OQ-10` | Confirm trademark clearance for the name "ORBIT" in India (Nice Classes 9 and 42) before public launch (`R-18`). | Legal / Brand | Before R2 Public Launch | Owner / Legal | Open |
