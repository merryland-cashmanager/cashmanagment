# 01  Architecture and trust boundaries

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](00_START_HERE.md) / [Next](02_FRONTEND_CODE_MAP.md)

### Current • local simulation

Next App Router pages render Admin and Staff shells. Client components collect form data, hooks call services, and repositories resolve catalog, identity and cash from the same browser. Zustand holds session and toast state. Ledger calculations and PDF assembly run locally. Browser events refresh other views. A local user can change storage and clock, so these values cannot authorize remote financial activity.

### Current frontend

```mermaid
flowchart LR
    N0["Role page"] --> N1["Hook or form"] --> N2["Service"] --> N3["Mock repository"] --> N4["Browser stores"]
```

AuthGuard and role-specific navigation reduce accidental exposure. The local credential adapter uses Web Crypto verification. IndexedDB stores receipt blobs separately. Ledger notifications persist locally. The Admin device switch changes a preference only. The local report generator can produce actual PDFs from fictional data.

### Proposed • one controlled write path

Deploy the Next application with same-origin server endpoints on Vercel. Use Supabase Auth, PostgreSQL, a private Storage bucket and authenticated Realtime channels. Keep financial commands in one database transaction per intent. A worker processes committed events. The browser never receives unrestricted database or storage access.

### Proposed request path

```mermaid
flowchart LR
    N0["Browser"] --> N1["Next API"] --> N2["Verified identity"] --> N3["SQL command"] --> N4["Ledger + outbox"]
```

### Proposed financial mutation

```mermaid
flowchart LR
    N0["Validate intent"] --> N1["Lock counter"] --> N2["Check access"] --> N3["Apply + audit"] --> N4["Commit result"]
```

### Proposed authentication

```mermaid
flowchart LR
    N0["Username"] --> N1["Private lookup"] --> N2["Auth provider"] --> N3["Session check"] --> N4["Role + grants"]
```

### Proposed cross-device update

```mermaid
flowchart LR
    N0["Commit"] --> N1["Worker"] --> N2["Private event"] --> N3["Refetch scope"] --> N4["Update view"]
```

Each arrow crosses a boundary where errors can occur. A failed precommit check rolls back every financial side effect. A lost response after commit requires replay by key. Delivery failure leaves the financial commit intact. A revision gap triggers an authorized snapshot refresh. Authentication revocation overrides cached role and transaction state.

The API can use separate request-scoped and administrative provider clients. Only server workers perform privileged provisioning or push. Keep report rendering in the browser with a version-bound dataset. Serve personalized data privately and bypass shared caches.

### Where data crosses the trust boundary

Keep optimistic UI confined to form state. On a successful command replace the affected workspace with a server-returned snapshot or refetch using its revision. If connectivity fails after confirmation, show an unresolved state until the operation key is resolved. Never increment a cached counter just because a button was clicked.

| Boundary | Permitted input | Authoritative result |
| --- | --- | --- |
| Page to service | User-entered amount, intent, proposed date and rendered revision | Client validation only. No identity or immutable record allocation. |
| Server to database | Verified principal, canonical request, operation ID and observed version | Atomic balance proof, attribution, audit and version increment. |
| Database to worker | Committed event key, routing subject and revision | Delivery attempt only. No financial mutation privilege. |
| Server to Staff | Session-bound authorized query | Safe totals and own effective entries. No raw list or catalog dump. |
| Export to browser | Admin-bound report snapshot | Display and file creation. A saved copy is outside later revocation. |
