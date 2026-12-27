# 05  Financial posting rules

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](04_AUTH_AND_PERMISSIONS.md) / [Next](06_API_AND_REPOSITORY_CONTRACTS.md)

### Six Owner approvals • binding

1. Admin and authorized Staff may record Cash In.
2. Admin and authorized Staff may record Expense.
3. Only Admin can backdate either operation on an eligible existing open day.
4. More than two Staff accounts are permitted.
5. The frontend includes simulated authentication audit.
6. A deduction cannot produce negative cash on any affected balance.

P1 groups the first two decisions. P2, P3, P16 and P6 record the others. All other pending choices remain in 16. Preserve one Owner, one counter, INR integer paise, Asia/Kolkata dates, immediate expense deduction and Admin-only physical handovers. There is no approval queue for expenses.

### Invariant and projections

```text
ending = opening + effective cash_in - effective expense
         - effective handover + signed adjustment
difference = verified physical count - expected before variance
next opening = prior reconciled ending
```

For raw posted legs sum each kind with its sign. Reversals have negative amount within the original kind. For effective business totals select only uncorrected standard or replacement legs and the closing adjustment once. Both methods must agree. Never combine a filtered effective total with another reversal delta. Staff personal activity is attributed collection less spending. Admin postings remain in global and department totals and stay out of Staff breakdowns. A category change cannot rewrite the original label.

### Proposed financial command protocol

Validate the authenticated actor before lookup. Begin one SQL transaction. Lock the singleton counter before affected dates in ascending order, then target entries, revisions, permissions and request rows in a fixed order. Require access mutations to share this serialization order. Resolve current IST date and permissions again after waiting. Reject a changed form day even if it was valid when opened.

Within the lock, resolve the unique actor/action/key. A committed same-body retry returns the original safe result after reauthorization, even if the first attempt locked the day. A different normalized body conflicts. For new attempts validate every version and compute a fresh projected chain. Write the legs, subtype records, carry, alerts, outbox, audit, revision and replay result together. Roll back on failure. Do not call storage or a push provider inside this transaction. Retry serializable conflicts with the same key and bounded backoff.

Parse rupee input as a decimal string, maximum two fractional digits, no float rounding, scientific notation or negative entry. Check the current per-input ceiling of 99,999,999,999 paise. Zero is a valid final balance and physical count. Reject zero ordinary entries and arithmetic overflow. Check every affected opening and ending, including corrections that decrease earlier collections. Never clamp a negative result.

| Command • actor | Checks and effects beyond common protocol | Success event • alert • response |
| --- | --- | --- |
| Cash In • Admin or granted Staff | Open eligible day. Resolve active compatible department and category. Add one positive entry and collection. Named individual or validated Pharmacy batch. | cash_in_created • no ordinary alert • CashInCommitResult |
| Expense • Admin or granted Staff | Same date and catalog gates. Nonblank purpose. Verify optional receipt ownership. Reject if any projected balance &lt; 0. Deduct immediately. | expense_created • expense_recorded to Owner, including Admin spend • ExpenseCommitResult |
| Handover • Admin | Today open. Positive amount &lt;= locked available cash. Recheck reviewed amount, source and physical acknowledgment. Add transfer and receiver. | handover_created • no expense alert • HandoverCommitResult |
| Submit • authorized counter operator | Open or explicit recount only. Append immutable expected/count snapshot, revision and reasons. Freeze writes. | closing_submitted or closing_resubmitted • submission alert per revision • ClosingSubmissionResult |
| Recount • Admin | Submitted latest version only. Record reason, preserve frozen state and counts. | closing_recount_requested • no separate required push • closing and replay flag |
| Lock • Admin | Check chronology, revision, expected, acknowledgment and reasons. Add signed adjustment only when needed and roll carry. | closing_verified_locked plus conditional closing_adjustment_created • no expense alert • ClosingFinalizationResult |
| Request • Staff | Own eligible open-day entry and reason. Enforce one pending request. No balance change. | correction_requested • Owner request alert • request and replay flag |
| Reject • Admin | Pending matching request and reason. No ledger effect. | correction_request_rejected • no new financial alert • resolved request |
| Commit • Admin | Open original and unchanged preview. Reverse once, optionally replace. Resolve request and propagate eligible carry. | correction_committed, reversal_created and conditional replacement_created • no duplicate expense alert • CommitCorrectionResult |

### Entry details and failure rules

Current limits from the service constants are provisional. Individual customer name up to 120 characters. Consolidated Pharmacy only, reference up to 64, optional integral sales count 1–100000 and explicit no-overlap confirmation. Enforce trim and uppercase uniqueness per business day and department among effective batches. Transfer the claim atomically during correction. IP, OP and Counter Sale remain category classifications. The application cannot prove whether unidentifiable physical sales overlap. Reject duplicate keys and duplicate effective references independently.

Expense purpose up to 160, recipient up to 120, remarks up to 300. Receipt rules in 09. An attachment failure must not silently create spending without the intended attachment. Handover uses an active Staff source or shared_counter. Persist source text and actual Admin receiver. Several partial transfers are valid. A full transfer requires renewed review if available cash changed. A Staff source does not own a wallet.

For earlier Cash In or Expense, validate openedBusinessDate against server today, require a reason and resolve an existing open target. Keep posted_at separate. Use the rows, before/after amounts, revisions and affected dates in the preview. Reject unknown or future days, broken carry chains, submitted or recount targets, locked dependencies, stale preview, inactive category, impersonation and insufficient balance. On success log opening_balance_reconciled for changed dates. Chapter 07 covers dependencies. Apply the error and retry contract in 06 to every command.

### Worked impact preview • illustrative INR

Assume three established dates. An Admin discovers an omitted expense of 300 on the first open day. The original net flows are +1000, -400 and +200. The submitted third day stays frozen. The preview must expose each before and after value rather than showing only today’s total.

| Day and state | Opening before / after | Ending before / after | Action |
| --- | --- | --- | --- |
| 1 • open | 10000 / 10000 | 11000 / 10700 | Record earlier expense and reason |
| 2 • open | 11000 / 10700 | 10600 / 10300 | Carry once without a new entry |
| 3 • submitted | 10600 / 10300 | 10800 / 10500 | Preserve old count and require recount |

If the omitted expense were 10700 instead, the first day would end at 300 and the second at -100. A positive third-day ending would not cure the intermediate overdraft. Reject the entire operation and leave all three dates untouched. A locked third day also blocks the earlier change regardless of sign.

### Command review checklist

- Bind the preview to the entry kind, business date, original actor, requested amount, affected versions and current catalog.
- Re-evaluate after acquiring the lock. A changed dependency requires renewed consent even if the displayed total is unchanged.
- Compare the signed delta derived from the saved legs with the preview, then assert the closing and opening chain before commit.
- Return the committed revision and invalidate affected historical reports. A changed opening never produces an additional income or expense row.
