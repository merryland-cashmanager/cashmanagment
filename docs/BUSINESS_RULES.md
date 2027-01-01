# Business Rules — V5.0
Companion to PROJECT_REQUIREMENTS.md. Rules labelled proposed are implementation defaults requiring review.

## Ledger and money
Use integer paise; positive integer amount for Cash In, Expense and Handover. Signed adjustment is admin-only with reason. No refund type. Balance = opening + collections - expenses - handovers + signed adjustments. Opening is a derived carry-forward, not a new collection. Single counter; departmental net contribution is not physical cash. Display INR using en-IN formatting. Reject zero, negative, invalid precision and unsafe numeric amounts. Reject outgoing transactions exceeding the available balance. The process for already-spent discrepancies remains open.

## Time and identity
Business date uses Asia/Kolkata, not browser UTC. Store event timestamps and effective business date separately. Closed Admin-managed user model: common username-and-password login with automatic role/department routing derived from the authenticated user record; no public user registration, no self-service password recovery, and no direct account switching without signing out and re-authenticating. Only Owner/Admin can create Staff accounts, assign usernames, set initial passwords, assign departments/categories, reset Staff passwords, and activate/deactivate accounts; existing passwords are never retrievable or displayed. Staff writes only current business day, actor and department derived from identity. Admin backdated entries require reason and audit. Future dates disallowed. Staff read only own current-day records in assigned department, aggregate shared balance and safe alerts. Never expose old attachment URLs. Production uses server time, hashed credential verification, and authorization.

## Collections and expenses
Cash In saves once and increases balance. Individual customer name required; consolidated pharmacy reference required, optional positive sales count. No overlap with individual entries; manual overlap cannot always be detected. Idempotency prevents repeated submission, not semantic duplicates. Expense purpose required; record only actual spending. Expense saves once, deducts and creates persistent admin notification and audit event; no approval. Optional receipt attachment failure must be visible and retryable without duplicating expense.

## Handover
Only admin confirms after physical receipt. Amount <= available cash at commit; full amount preview is revalidated. Multiple partial handovers allowed. No staff request or confirmation. Source reference is attribution, not separate account. Audit actor is admin.

## Closing
One closing per business day; states are open, submitted and locked. Staff counts physical cash, submits expected and actual values and difference (actual minus expected). A submitted day takes no entries or corrections. The owner can reopen it with a reason: the first count stays on record, entries can be added and fixed again, and a new count is needed. A count also needs repeating when the expected cash changes after it. A day can't be locked while correction requests for it are waiting. Admin resolves difference via signed adjustment with reason before locking. No automatic adjustment. Lock prevents normal writes. Next opening equals reconciled closing. If missed closing, show provisional opening based on ledger and alert admin; proposed allow next-day work with warning, require reconciliation in chronological order. No double carry-forward. Eligible open-day changes require Admin review, reconciliation of affected days and audit. Locked historical corrections remain blocked pending P14.

## Corrections
Staff can request correction for own current-day entry, not directly edit. Admin preserves original, records linked reversal/replacement with reason and actor. Reversal is an accounting correction, not a refund feature. Recalculate affected balance and report totals without counting superseded entries twice. Proposed: stale requests resolved by admin; staff sees status only if needed, without old details. No permanent deletion.

## Reporting
Inclusive business-date ranges; validate From <= To. Today, Yesterday, Last 7 Days and This Month resolve explicit IST dates. A Monday–Sunday week remains proposed. Opening is global balance before range; closing is global balance at end, provisional if unclosed. Live balance separate. Filters apply to transaction totals and breakdowns, not global balance. If filtered, clearly label global balance context and do not imply filtered totals reconcile it. Sum signed adjustments separately. Use same query/calculation for preview and PDF. Empty results show zero totals and no records; no fake data. Report generation timestamp and closing status visible.

## Notifications and audit
Expense alert is informational, read/unread; no approval. Store notification once per event. Future push retries independently of ledger commit. No patient name or sensitive medical details in lock-screen payload. Audit append-only, actor/time/action/reference/reason and relevant changes. Mock audit is demonstrative, not secure. Production logs observable unauthorized attempts; logout/session expiry only where detectable.

## Numerical acceptance scenarios
| Scenario | Expected |
|---|---|
| Opening 5,000 + wellness 35,000 + pharmacy 25,000 - expenses 5,000 | 60,000 INR |
| Handover 50,000 then 3,000 | 7,000 remaining |
| Actual counted 6,900 | shortage 100; adjustment -100 after admin review |
| Lock after adjustment | next opening 6,900 |
| Duplicate expense 500 with same idempotency key | one deduction and one alert |
| Balance 10,000; simultaneous expense 4,000 and handover 8,000 | cannot both succeed; atomic validation |
| Pharmacy individual 500 then consolidated 2,000 excluding that sale | collection 2,500 |
| Staff attempts yesterday record or handover | denied |
| Filter report to Yoga | Yoga totals only; shared balance labelled global |
| Previous day unclosed | provisional opening and alert; no old details for staff |

## Earlier entries and local coordination · Phase 12.2

Admin may post either entry type for an existing open day after explaining and confirming the change. Apply its signed delta once to later provisional openings in chronological order. Preserve later transactions and prior submissions. Flag affected submitted snapshots stale and require recount while keeping the freeze. Reject future, unknown, submitted, recount and locked targets, locked dependencies, inconsistent openings, stale previews and negative resulting balances. Backdated handover is excluded. Attribute entries to the actual actor regardless of department or Staff count. Keep consolidation references scoped to the selected day and department.

One shared Web Lock protects local read, recheck and publish. Without it reject changes. On storage errors preserve data and retry with the same operation key after checking history. Receipt cleanup is compensating and may fail. Simulated session events never affect balances. [Tests](qa/phase-12/codex/12.2/RESULTS.md).

## Phase 12.6 · 16 December 2026

Report openings depend on earlier unresolved activity. An open final day makes its ending provisional without changing a verified opening. The test in [two-day reconciliation](qa/phase-12/codex/12.6/END-TO-END-FINANCIAL-RECONCILIATION.md) applies one correction and one closing adjustment. No policy changed.
