# 11  Security and integrity

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](10_REPORTS_AND_PDF.md) / [Next](12_MOCK_TO_BACKEND_MIGRATION.md)

### Proposed production controls

Authorize each command independently of route visibility. Separate migration, API, worker and operational read roles. Rotate secrets per environment and log administrative use. Default deny user tables and private buckets. Validate schemas and business invariants again at the transaction boundary. Use parameterized queries, output encoding, a reviewed content security policy and strict cookie and origin controls. Keep financial responses out of shared caches, error trackers, analytics and service-worker caches.

| Threat or failure | Control | Evidence required |
| --- | --- | --- |
| Stolen or stale session | Check issuer, audience, expiration, subject, revocation and profile version on each access. Rotate refresh credentials securely. | Reset while another device is posting. No new entry after revocation. |
| Role or identifier substitution | RLS, verified subject, self projections and separate Owner methods | Direct Staff request for another receipt and all history is denied. |
| Credential exposure | Provider-managed secrets, redacted request logging and abuse limits. No user enumeration. | Inspect bundles, traces, logs and generic error behavior. |
| Double spend or retry | One locked counter, ordered date locks, unique operation and batch constraints | Simultaneous deductions plus a timeout after commit conserve cash. |
| Stale correction or altered history | Immutable posted rows, unique successor, chronological versions and no unlock grant | Direct update denied. One winner for competing corrections. |
| Clock or amount manipulation | Server IST, strict decimal parsing, checked sums and authenticated revisions | Boundary, rollover and precision tests. |
| Upload misuse or document exposure | Private staging, constrained paths, decode checks and scoped reads | Corrupt file, cross-user denial and orphan recovery. |
| Realtime or push disclosure | Channel isolation, generic payload, subscription revocation and delivery deduplication | Observe notification while locked and on a revoked device. |
| Audit alteration or data loss | Insert-only writer, segregated backups, controlled exports and restore drills | No app role can overwrite history. Reconcile restored balances and files. |
| Resource exhaustion | Bound page size, query duration, export scope, upload bytes and retry loops | Measure load and alert on growing latency, lock waits and queue age. |

### Audit vocabulary and isolation

Use successful business events in the same transaction as their facts. Failed intents must not emit success records. Security denials may be logged independently with minimal context. Retain event ID, timestamp, correlation ID, actor snapshot, authorized references, effective day and redacted before/after fields. Never store password material, access tokens, signed URLs, push endpoints, receipt bytes or unnecessary patient text in audit. Protect operator access and decide retention before release.

Current AuditEventType members follow. Their presence describes the client contract. It does not imply a complete server audit trail.

| Area | Event identifiers |
| --- | --- |
| Identity | login, logout, session_revoked, access_denied |
| Posting | cash_in_created, expense_created, handover_created |
| Closing | closing_submitted, closing_recount_requested, closing_resubmitted, closing_verified_locked, closing_adjustment_created, opening_balance_reconciled |
| Corrections | correction_requested, correction_request_rejected, correction_committed, reversal_created, replacement_created |
| Staff | staff_account_created, staff_details_updated, staff_password_reset, staff_activated, staff_deactivated, staff_department_changed, staff_categories_updated |
| Category | category_created, category_updated, category_activated, category_deactivated |

Require DB lock order shared by grant changes, close and correction. Sequence monetary commands against one counter version. Use database uniqueness as a second defense. Treat deadlock or serialization failure as rollback until the result is recovered by key. Monitor failed logins, denied reads, repeated conflicts, unexplained variance, missing audit links and storage integrity. Page the designated operator on reconciliation failure. Freeze new commands until reconciled. No destructive repair through normal UI.
