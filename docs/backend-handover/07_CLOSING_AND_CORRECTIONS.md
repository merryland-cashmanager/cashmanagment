# 07  Closing and corrections

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](06_API_AND_REPOSITORY_CONTRACTS.md) / [Next](08_NOTIFICATIONS_AND_REALTIME.md)

### Current state and proposed transition checks

DailyClosing.status is open, submitted or locked. Recount is submitted plus recountRequested. staleExpectedBalanceFlag prevents verification of an obsolete expected amount. Store the revisions under one closing identity.

### Normal count

```mermaid
flowchart LR
    N0["Open"] --> N1["Submitted"] --> N2["Admin verification"] --> N3["Locked"]
```

### Correction of a physical count

```mermaid
flowchart LR
    N0["Submitted"] --> N1["Recount required"] --> N2["New revision"] --> N3["Submitted"]
```

| From / actor | Required checks | Durable result |
| --- | --- | --- |
| Open • Staff today or eligible Admin | Check established date, nonnegative count, expected amount, physical confirmation, discrepancy explanation | Revision 1, snapshot, submitted, alert Owner |
| Submitted • Admin recount | Latest revision, no outstanding recount, valid reason | Preserve count, append recount, retain freeze |
| Submitted with recount • eligible submitter | Fresh expected amount, actual counter identity and acknowledgment | Append next revision, clear obsolete flags only with current data |
| Submitted • Admin lock | No stale flag or recount, all earlier established days locked, latest expected and revision, verified amount, final confirmation | Immutable verification, optional adjustment, carry and audit |
| Locked • any actor | Replay identical authorized operation only | Return original result. Deny all new transitions |

Submitted and recount dates reject ordinary Cash In, Expense, handover, correction requests and financial correction commits at the server. Two Staff submissions against the initial state produce a single initial revision. Another eligible counter operator may perform a requested recount. Preserve each real identity. Never fabricate a Staff submitter for Admin initiation. Use Admin review for earlier outstanding dates. Do not create phantom counts for calendar gaps.

### Verification and carry

Use expected cash before the closing adjustment. Submitted physical count and final verified count are distinct. Require a reason for Admin override and a separate reason for a nonzero adjustment. Link exactly one adjustment for nonzero difference, attributed to Admin, otherwise none. Preserve signed difference, original count, revision, verification time and prior opening. Adjustment is neither expense nor collection.

For expected INR 14,000, verify 13,800 to post -200 or 14,300 to post +300. Exact 14,000 posts none. If Staff recounted to 13,950, use the latest revision and post -50. If Admin overrides a submitted 13,800 to 13,900, retain both and post -100. Count zero against 500 posts -500 with explanation. Reject negative physical count or negative expected balance.

An earlier unresolved day gives later dates provisional openings. Lock oldest first. On an earlier delta, walk all subsequent established days. Verify that each prior ending equals the next stored opening before applying the change. Recompute opening and expected amount once per day. Reject any negative result, broken chain or locked dependency. Preserve submitted snapshots and flag changed ones stale with recount required. Carry events capture old and new values. After reconciliation clear provisional status only where no earlier unresolved activity remains.

### Correction lifecycle

1. Staff submits a reasoned proposal on an owned effective collection or expense today with matching live permission. Reject reversal legs, adjustments, handovers, duplicates, superseded originals and frozen dates. Save the initial fingerprint. A pending request changes no cash.
2. Admin inspects the original and proposed fields. Rejection records a reason, reviewer and time and leaves entries untouched. Staff sees only a safe status. A direct Admin correction can also target an eligible handover. No general editing of posted rows.
3. Build CorrectionImpactPreview with original fingerprint, reasoned proposed fields, net effect, affected dates and blocking issues. A locked preview is informational. For commit reauthorize, compare request, target, revision and day under lock. Recompute eligibility including prior unresolved dependencies, category usage, batch conflicts and nonnegative downstream amounts.
4. Write one negative reversal with the original kind, references and amounts. For replacement write the validated new version under original attribution. Preserve receipt lineage and snapshots. Link the Admin operation and mark a reviewed request corrected. A later correction targets the effective replacement. Never reverse a reversal.
5. Recalculate the historical chain atomically. For a collection corrected from 8500 to 8000 the change is -500. Reducing an expense by 500 increases cash by 500. Reversal only removes the original effect. Replay cannot emit another reversal or notification.

Current EffectiveTransactionStatus values are effective, superseded and reversed. Never use a pending request as a substitute for a committed operation.

Use src/lib/correction-review.ts, src/services/correction-service.ts and src/repositories/mock/mock-transaction-repository.ts together. P8–14, P29 and P30 govern unsettled cutoffs, holidays, control roles, tolerance, locked corrections and visibility. No reopening feature is authorized.
