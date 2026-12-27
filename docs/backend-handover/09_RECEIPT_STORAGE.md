# 09  Private receipt storage

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](08_NOTIFICATIONS_AND_REALTIME.md) / [Next](10_REPORTS_AND_PDF.md)

### Current • receipt adapter

src/stores/receipt-storage.ts uses IndexedDB cashtrack-demo-receipts version 1, object store receipts. StoredReceiptRecord contains attachmentId, blob, mimeType, fileName, sizeBytes and createdAt. ReceiptAttachmentMetadata on the ledger points to the object. StaffSafeReceiptAttachment limits exposure. Browser validation includes validateReceiptAttachment and validateBrowserImageDecode. JPEG, PNG and WebP are supported up to 5 MiB (5,242,880 bytes), one optional file per expense. HEIC remains unsupported.

Expense submission stages bytes before the local ledger save and attempts cleanup on failure. An interrupted browser, missing blob or quota error can split these stores. A valid expense reference alone does not prove that bytes exist. Do not treat a failed receipt read as a reason to repost the expense.

### Proposed private object protocol

### Receipt state progression

```mermaid
flowchart LR
    N0["Staged"] --> N1["Verified"] --> N2["Expense commit"] --> N3["Linked"] --> N4["Authorized read"]
```

1. POST /v1/receipts/stage with declared size, MIME, digest and operation key. Authenticate current Admin or eligible Staff. Reserve an opaque UUID and immutable random key under receipts/{uuid}/{nonce}. Return receiptId, upload capability and expiration. Bind to uploader and intent. No user filenames in paths or public listing.
2. Restrict upload to that exact key in a private bucket. Prevent overwrite. POST /v1/receipts/verify with receiptId. Check actual object length, signature, decoded format, digest, image dimensions and decompression limits. Quarantine unexpected content and remove metadata where required. Validate ownership and freshness. A claimed MIME alone is insufficient. Mark verified only for immutable checked bytes.
3. Commit expense with receiptId and the same intent. Lock the receipt row, reauthorize, recheck staged state and unique ownership. Link to the expense root and mark linked in the same SQL transaction as spending, audit and alert. Keep the same immutable key. No copy or rename is needed during commit. Preserve access linkage through legitimate correction versions.
4. On upload failure return an actionable retry. Never silently drop a selected attachment. On ambiguous expense response resolve the idempotency record first. Reuse verified bytes when eligible. An abandoned upload is reclaimed by a job after the approved grace interval. Lock metadata, prove no live reference or pending command, mark expired, then delete bytes idempotently. Retry failed deletes separately. Never delete a linked receipt on a client timeout.
5. Authorize every fetch from the transaction relationship. Check Admin or own current-day permitted effective expense, active session and expected attachment ID. Prefer a protected streaming proxy with private no-store for revocable access. A short-lived signed GET may be used only after approval of the residual access window. Hide endpoints from logs. Revoke preview object URLs on navigation and access loss.

Back up object bytes and the metadata manifest with digests. Verify a coordinated restore, missing-file alerts and disclosure controls. Reconcile orphan objects and dangling pointers. P15 and P21 govern retention, deletion, redaction and patient identifiers. No deletion interval or extra format is approved.
