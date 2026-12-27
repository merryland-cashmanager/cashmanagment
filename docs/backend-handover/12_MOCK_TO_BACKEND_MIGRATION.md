# 12  Replacing browser persistence

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](11_SECURITY_AND_DATA_INTEGRITY.md) / [Next](13_BACKEND_IMPLEMENTATION_PLAN.md)

### Current persistence to replace

All listed paths are relative to src. Inventory browser data by schema only. Never copy values into staging tickets or documentation. The initial release has no migration of fictional browser data.

| Mechanism / location | Current shape and use | Replacement, test and rollback |
| --- | --- | --- |
| cashtrack:demo:session:v1 • stores/demo-storage.ts | StoredDemoSession with userId, signedInAt and optional sessionVersion | Replace reference with provider-backed session. Test reload, logout, version change. Rollback requires new login. |
| cashtrack:demo:credentials:v1 • stores/credential-storage.ts | PersistedCredentialStoreState v1, verifiersByUserId, local PBKDF2 verification | Provision new identities. Never import verifiers. Test reset and failure recovery. Disable incomplete identities. |
| cashtrack:demo:ledger:v1 • stores/ledger-storage.ts | PersistedLedgerState v1. seededBusinessDate, openingBalanceByDate, closingsByDate, transactions, notifications, correctionRequests, correctionOperations, auditEvents and idempotencyReceipts | Use days, entries, closings, correction and delivery tables. Test replay and reconciliation. Revert application version against the same database. |
| Same ledger • catalog partition | catalogRevision, catalogUsers, catalogCategories and catalogPermissions | Provision approved live departments, identities, categories and grants afresh. Compare effective permissions. Restore configuration via audited change. |
| cashtrack-demo-receipts / receipts • stores/receipt-storage.ts | IndexedDB v1 attachment and Blob records, idb:// references | Private storage pipeline. Test linking, revoke and cleanup. Stop failed uploads and preserve linked objects. |
| cashtrack:demo:admin-device-preference:v1 • features/notifications/components/device-preference.tsx | Local on/off string and cashtrack:device-preference event | Require new explicit consent and device subscription. Test denial and revoke. Disable push worker without erasing inbox. |
| cashtrack:ledger:mutation:v1 • stores/ledger-storage.ts | Web Locks serialization. cashtrack:ledger-updated plus storage events drive refresh. | Use SQL serialization and private revisions. Race two devices. On outage block financial submits and refresh on recovery. |
| stores/session-store.ts and stores/toast-store.ts | Zustand useSessionStore and useToastStore, transient UI | Keep presentation, replace hydration and synchronization with session endpoint. Clear on logout and revocation. |
| services/report-service.ts and PDF hooks | Issued local preview and temporary Blob URLs | Bind to server revision. Test stale data and identity change. Revoke and regenerate after rollback. |

### Cutover procedure

1. Keep mock mode restricted to disposable development builds. Extract adapter boundaries at src/repositories/index.ts and the service entry points. Replace unfiltered list reads with purpose-built DTOs. Preserve validation and accessible UI feedback. Run the same fixture suite against both isolated implementations.
2. Stand up empty production stores using reviewed migrations. Disable demo bootstrap, local credentials and QA logins. Audit the bundle for seed references. Provision the Owner out of band and verify access before creating any active Staff. Load only approved configuration with no demonstration transactions, alerts, receipts or reports.
3. Obtain Owner approval for the first physical count and business date under P5. Record witness or reference evidence under approved policy. In one restricted bootstrap transaction lock counter, assert no existing day, create the first day with that exact opening and open closing state, record audit and key. Reconcile the displayed opening with the count. Bootstrap replay must not create Cash In.
4. Switch all writers, reads, alerts and exports for the clinic together after staging acceptance. Before real postings a failed launch can be abandoned and the clean environment reprovisioned under change control. After real activity disable writes and roll back to a compatible server build, never to browser data. No independent dual writes, automatic local fallback or deferred offline posting.
5. Keep any legacy real records outside this plan. If they exist, stop import until a separate verified migration, reconciliation and approval process exists. Remove demo artifacts only from disposable profiles under authorized cleanup.
