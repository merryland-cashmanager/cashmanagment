# 13  Implementation sequence

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](12_MOCK_TO_BACKEND_MIGRATION.md) / [Next](14_BACKEND_TESTING_AND_ACCEPTANCE.md)

### Proposed delivery gates • no backend work executed

Each row is a dependency gate. The developer provides reviewed code, migration or no-schema-change evidence, automated tests and an operator recovery note. Do not enable any incomplete chain against live cash. B01 installs the audit and outbox primitives used before the B08 and B10 user-facing work. Use the module names from 02 and 06. Architecture and security review apply to every gate.

| Gate and dependency | Objective and implementation | Security or acceptance evidence | Risk and Owner review |
| --- | --- | --- | --- |
| B00 after Accepted checkpoint | Foundation • Isolate environments, CI and secrets. Define API adapter interfaces. No DB writes. | Bundle scan and repeatable build. Separate test and production credentials. | Leaked secrets • confirm controllers and hosting authority |
| B01 after B00 | Schema • Install 03 constraints, counter lock, audit and outbox support. Generate DB types. Block raw table access. | Empty install, uniqueness, denied direct writes and restore on throwaway DB. | Model drift • review P5, P7, P14, P28 before fixing irreversible constraints |
| B02 after B01 | Identity • Implement profiles, identity_links, sessions, Owner bootstrap and auth adapter. Keep Admin API private. | Four identities sign in. Generic denials, reset and remote revocation pass. | Orphan accounts • P17, P18, P34 |
| B03 after B02 | Grants • Implement departments, categories, grants, RLS and management workspaces. Serialize revocation. | Cross-role direct calls denied. Category removal defeats pending writes. | Dormant access • P4, P20, P33 |
| B04 after B03 | Posting and Cash In • Activate days, entries, collections, batch_claims, operations and impact previews. Connect dashboards and entry forms. | Exact paise, simultaneous deposits, replay and backdate tests reconcile. | Duplicate collection • P5, P7, P28 |
| B05 after B04 | Expenses • Enable receipts, expenses, private bucket validation and inbox rows. Connect Expense and receipt lookup. | Simulate failure between upload and commit. No duplicate or unauthorized receipt. | Orphans and privacy • P15, P21 |
| B06 after B05 | Handover • Install Admin transfer command and handovers subtype. Wire review and history. | Two concurrent withdrawals cannot overdraw. Source and actor preserved. | Stale full amount • P26, P27 |
| B07 after B06 | Daily closing • Enable submissions, recounts, lock, carry events and variance validation. Connect both workspaces. | Oldest-first freeze, revised counts, exact, shortage and excess all reconcile. | Bad carry • P8–14, P29 |
| B08 after B07 | Corrections and audit • Enable requests, corrections and immutable history queries. Wire previews, queue and audit. | No double effect or fork. Deny locked dependency and stale approval. | Historical drift • P14, P30 and audit retention |
| B09 after B08 | Reporting • Implement snapshots and Admin projection. Adapt reportService and keep browser renderer. | Reconcile ten presets, three fixture files, row boundary and revoked export. | Disclosure and script loss • P21–24, P31–32 |
| B10 after B09 | Delivery • Enable subscription records, private channels, delivery worker and read sync. Replace simulated switch. | Event deduplication, revoked device, retry and gap tests pass. | Missing or leaked alerts • P8, P19, P25 |
| B11 after B10 | Supported devices • Add approved manifest, secure worker and installation UX. No offline financial queue or DB expansion. | Physical closed-app push, update, receipt, focus, download and redaction tests. | Platform gaps • P15, P24–25 |
| B12 after B11 | Release qualification • Run staging integration, RLS, concurrency, accessibility and recovery suite. Freeze candidate schema. | Independent verification of 14 and 16 with reproducible evidence and no blocking defect. | False confidence • resolve required release choices |
| B13 after B12 | Controlled launch • Apply compatible migrations, deploy versioned UI/API and workers. Execute first count and monitoring runbook. | Rehearse rollback, verify first reconciliation and obtain explicit production sign-off. | Irreversible live writes • P5 and all applicable approvals |
