# CashTrack V5 | Backend developer handover

**16 December 2026 • Phase 13 • Frontend checkpoint 1fb5d41**

Accepted browser-local frontend. Proposed backend specification. Production approval outstanding.

## Contents

- [00 Developer briefing](#chapter-00)
- [01 Architecture and trust boundaries](#chapter-01)
- [02 Frontend integration map](#chapter-02)
- [03 PostgreSQL data model](#chapter-03)
- [04 Identity and permissions](#chapter-04)
- [05 Financial posting rules](#chapter-05)
- [06 Service and API contracts](#chapter-06)
- [07 Closing and corrections](#chapter-07)
- [08 Notifications and synchronization](#chapter-08)
- [09 Private receipt storage](#chapter-09)
- [10 Reports and PDF export](#chapter-10)
- [11 Security and integrity](#chapter-11)
- [12 Replacing browser persistence](#chapter-12)
- [13 Implementation sequence](#chapter-13)
- [14 Acceptance and traceability](#chapter-14)
- [15 Deployment and operations](#chapter-15)
- [16 Owner decisions and limitations](#chapter-16)
- [17 Developer sign-off](#chapter-17)

<a id="chapter-00"></a>

## 00  Developer briefing

CashTrack V5 tracks physical INR at one clinic counter shared by Wellness and Pharmacy. One Owner acts as Admin. Multiple Staff can work in either department. There is one cash position, even when two people collect simultaneously.

**Handover baseline** • main at 1fb5d41, 16 December 2026. The Owner accepted Phase 12.6 for the documented frontend mock scope. Phase 13 supplies specifications only. No production financial system, backend project, database, provider account, push service or deployment is supplied.

### How to read this specification

“Current” describes source at the checkpoint. “Verified” means a stated fictional test passed. “Simulated” means the browser stands in for a trusted service. “Proposed” describes implementation work for the receiver. P-numbers identify Owner decisions. A deadline in this document is a recommended dependency gate. It never confers approval.

Read 00–02 before changing adapters. Review 03–07 together with the Owner for identity, money and corrections. Use 08–11 for storage, delivery, reporting and security. Follow 12–15 for rollout. Resolve applicable items in 16 before signing 17. Chapter numbers match the detailed file prefixes.

### Run a disposable copy

Obtain repository access and the private QA credential file from the authorized maintainer through an approved secret-sharing channel. Never include that file in a ticket, commit, client build or deployment. Use the locked dependency tree and a fresh browser profile on localhost. Keep the normal demo profile separate. Check the revision before installing.

```sh
git rev-parse --short HEAD
npm ci
npm run dev
```

Stop development before production checks. The browser test starts its own server on 127.0.0.1 port 34789 and creates a temporary Chrome profile. Supply the ignored .env.qa.local privately. CHROME_BIN can select an installed Chrome executable. Run npm run start only for a separate manual production preview.

```sh
npm run lint
npm run typecheck
npm test
npm run build -- --webpack
npm run test:browser
```

npm test runs test:unit, test:services and test:integration. The Phase 12.6 baseline is 6 + 11 + 119 = 136 tests, plus one browser scenario. A normal seeded login shows INR 22,000. A separate two-day fixture ends at INR 14,800 expected. Never import either amount as a real opening.

### Toolchain at the checkpoint

| Layer | Locked packages or environment |
| --- | --- |
| UI | next 16.5.1, react 19.3.1, react-dom 19.3.1, radix-ui 1.8.4, recharts 3.11.3 |
| Forms and state | react-hook-form 7.93.0, zod 4.6.7, zustand 5.1.0 |
| CSS | tailwindcss 4.3.3, @tailwindcss/turbopack 4.3.3, shadcn 4.24.1 |
| Tools and export | typescript 5.9.3, eslint 10.16.0, @react-pdf/renderer 4.9.2, date-fns 4.4.0 |
| Verification host | v26.13.0 • npm 11.20.0 • macOS arm64 |

package.json defines commands. package-lock.json pins dependencies. tsconfig.json enables strict checking, bundler resolution, ES2017 and @/* mapped to src/*. next.config.ts enables cacheComponents and partialPrefetching. src/app/globals.css supplies Tailwind and design tokens. No checked-in environment example was found. See 15 for proposed configuration.

### Operator walkthrough

Admin signs in, checks the live shared amount and overdue dates, sets category access and provisions Staff. Review Today for actual postings. Record your own receipts or expenses, select the department explicitly, and review earlier dates before submitting. Confirm each cash handover only on physical receipt. Follow alerts into closing or correction review. Use History for ledger lineage and Reports for export.

Wellness Staff sign in, choose an assigned category such as Yoga, record an individual collection with customer name, and enter spending with purpose and optional receipt. Verify the entry under Today. Request a correction there before the day freezes. Profile is read-only.

Pharmacy Staff choose an eligible IP, OP or Counter Sale category. Use an individual record for one named customer or a consolidated reference for a disjoint batch. Confirm no overlap before posting. Never enter the same sales both ways. Both departments see the same counter.

At day end one authorized person counts all physical cash. Submit even when the count is zero. Admin may request a recount or verify the latest submission. Explain differences, post one signed variance if necessary and lock. The next business day uses the reconciled balance. Sign out before switching users.

No refunds, expense approvals, multiple wallets, bank payments, tax accounting, inventory, clinical records or public registration are implied.

<a id="chapter-01"></a>

## 01  Architecture and trust boundaries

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

<a id="chapter-02"></a>

## 02  Frontend integration map

### Route inventory • current

Page paths are relative to the repository root. For a route /x the entry file is src/app/x/page.tsx. Root uses src/app/page.tsx. Route guards live in src/components/shared/auth-guard.tsx. src/components/layouts/admin-shell.tsx and staff-shell.tsx own navigation. The public login and 17 protected routes form the 18-screen test matrix. Root redirects by session. The design preview returns 404 outside development.

| Route | Page export | UI entry | Service stem |
| --- | --- | --- | --- |
| /admin/cash-in | Page | AdminEntry | cash-in + admin-entry |
| /admin/closing | AdminClosingPage | AdminClosingWorkspaceView | closing |
| /admin/expense | Page | AdminEntry | expense + admin-entry |
| /admin/handover | AdminHandoverPage | AdminShell, HandoverWorkspaceView | handover |
| /admin/history | AdminHistoryPage | AdminHistoryView | history + correction |
| /admin/notifications | AdminNotificationsPage | AdminNotificationsView | notification |
| /admin | AdminHomePage | AdminDashboardView | admin-dashboard |
| /admin/reports | AdminReportsPage | AdminReportsView | report |
| /admin/settings | AdminSettingsPage | AuthGuard, CategoryManagementView, DevicePreference | category-management |
| /admin/staff | AdminStaffPage | AuthGuard, StaffManagementView | staff-management |
| /admin/today | AdminTodayPage | AdminTodayView | admin-dashboard + correction |
| /dev/design-system | DesignSystemPreviewPage | DesignSystemShowcase | none |
| /login | LoginPage | LoginPage form | auth |
| / | RootEntryPage | ResponsiveContainer, LoadingState | auth |
| /staff/cash-in | StaffCashInPage | CashInForm | cash-in |
| /staff/closing | StaffClosingPage | StaffClosingWorkspaceView | closing |
| /staff/expense | StaffExpensePage | ExpenseForm | expense |
| /staff | StaffHomePage | StaffDashboardView | staff-workspace |
| /staff/profile | StaffProfilePage | PageHeader, StatusBadge | catalog + auth |
| /staff/today | StaffTodayPage | StaffTodayView | staff-workspace + correction |

### Component locations

| Screen | Component definitions or inline page |
| --- | --- |
| /admin/cash-in | src/features/admin-entry.tsx |
| /admin/closing | src/features/closing/components/admin-closing-workspace-view.tsx |
| /admin/expense | src/features/admin-entry.tsx |
| /admin/handover | src/components/layouts/admin-shell.tsx, src/features/handover/components/handover-workspace-view.tsx |
| /admin/history | src/features/history/components/admin-history-view.tsx |
| /admin/notifications | src/features/notifications/components/admin-notifications-view.tsx |
| /admin | src/features/admin-dashboard/components/admin-dashboard-view.tsx |
| /admin/reports | src/features/reports/components/admin-reports-view.tsx |
| /admin/settings | src/components/shared/auth-guard.tsx, src/features/category-management/components/category-management-view.tsx, src/features/notifications/components/device-preference.tsx |
| /admin/staff | src/components/shared/auth-guard.tsx, src/features/staff-management/components/staff-management-view.tsx |
| /admin/today | src/features/admin-dashboard/components/admin-today-view.tsx |
| /dev/design-system | src/features/design-system/design-system-showcase.tsx |
| /login | src/app/login/page.tsx |
| / | src/components/shared/responsive-container.tsx, src/components/shared/loading-state.tsx |
| /staff/cash-in | src/features/cash-in/components/cash-in-form.tsx |
| /staff/closing | src/features/closing/components/staff-closing-workspace-view.tsx |
| /staff/expense | src/features/expense/components/expense-form.tsx |
| /staff | src/features/staff-dashboard/components/staff-dashboard-view.tsx |
| /staff/profile | src/app/staff/profile/page.tsx |
| /staff/today | src/features/staff-dashboard/components/staff-today-view.tsx |

### Trace a change

Each stem maps to src/services/{stem}-service.ts. Use the signatures in 06. src/repositories/index.ts wires authRepository, catalogRepository, transactionRepository and notificationRepository. Both management aliases use the same catalogRepository. src/repositories/contracts.ts defines the ports. Files below are relative to src. src/types/auth.ts defines User and Session, src/types/domain.ts defines financial and view models and src/types/money.ts supplies money types. The source keys below are relative to the checkout, never proposed filesystem paths. All workspace reads depend on live session resolution.

| Workflow and test stem | Validation or projection | Persistence and integration |
| --- | --- | --- |
| Login / profile • session, access | schemas/auth.ts, lib/permissions.ts, stores/session-store.ts | MockAuthRepository • replace demo-storage and credential-storage with server session |
| Staff and categories • administration, races | schemas/access-management.ts, lib/access-management.ts, normalizeAssignmentsForDepartment | MockCatalogRepository • catalog revision, grants, secure provisioning |
| Dashboard and Today • finance, acceptance | lib/ledger.ts • computeSharedCounterSnapshot, computeStaffPersonalSummary, selectAuthorizedStaffTodayTransactions | Transaction + catalog + notification reads • return role-specific workspaces |
| Cash In • finance | features/cash-in/schemas/cash-in-schema.ts, lib/entry-impact.ts | MockTransactionRepository • cash command and reviewed impact |
| Expenses • finance | features/expense/schemas/expense-schema.ts, stores/receipt-storage.ts | Transaction + IndexedDB • stage receipt and commit one expense |
| Transfers • finance | features/handover/schemas/handover-schema.ts, buildHandoverSourceOptions | Transaction • compare full balance and receipt acknowledgment |
| Closing • closing | features/closing/schemas/closing-schema.ts, getClosingLifecycleStage | Transaction + notifications • lock revision and affected dates |
| History / corrections • closing | lib/correction-review.ts, correctionRevision, downstreamBlock, computeTransactionFingerprint in lib/ledger.ts | Transaction • protected queries and append-only resolution |
| Alerts • finance, closing | features/notifications/components/device-preference.tsx, notification-service.ts in services | MockNotificationRepository • recipient reads, outbox and device enrollment |
| Exports • reports | lib/reports.ts, validateReportConfigurationPure, features/reports/hooks/use-admin-reports.ts | Transaction report snapshot • replace local authority, preserve PDF presentation |

Test stems refer to tests/integration/*.test.mjs except access in tests/services. tests/browser/smoke.test.mjs invokes the browser helpers. Preserve presentation components in src/components/ui, dashboard cards, explicit form reviews and amount formatting. Adapt session providers, queries, submit handlers and receipt delivery. Move all balance, date, identity, correction and snapshot authority to the server. Remove seed initialization, browser credential checks and local write fallback from production.

### Repository port mapping

The following are the actual callable interface entries, including the optional denial hook. getWorkspaceSnapshot is shared by two interfaces. The last column names a proposed internal read, command or service equivalent. Internal ports are never public raw-table endpoints. Chapter 06 defines the service-facing envelope. Repository payloads that include actor or recipient are constructed exclusively inside the trusted boundary.

### AuthRepository

src/repositories/mock/mock-auth-repository.ts

| Current method and arguments | Current return | Proposed equivalent |
| --- | --- | --- |
| denied(required: "admin" &#124; "staff") | Promise&lt;void&gt; | Record verified denial |
| getSession() | Promise&lt;Session &#124; null&gt; | Resolve current session |
| signInWithCredentials(credentials: SignInCredentials) | Promise&lt;Session&gt; | Exchange username |
| signOut() | Promise&lt;void&gt; | Revoke session |

### CatalogRepository

src/repositories/mock/mock-catalog-repository.ts

| Current method and arguments | Current return | Proposed equivalent |
| --- | --- | --- |
| getCatalogRevision() | Promise&lt;CatalogRevision&gt; | Read catalog version |
| listDepartments() | Promise&lt;readonly Department[]&gt; | List safe departments |
| getDepartmentById(departmentId: string) | Promise&lt;Department &#124; null&gt; | Lookup allowed department |
| listCategories() | Promise&lt;readonly Category[]&gt; | Filter category rows |
| listCategoryPermissions() | Promise&lt;readonly CategoryPermission[]&gt; | Resolve self or Admin grants |
| listUsers() | Promise&lt;readonly User[]&gt; | Admin directory |
| getPrimaryAdminRecipientId() | Promise&lt;string &#124; null&gt; | Resolve Owner internally |

### StaffManagementRepository

src/repositories/mock/mock-catalog-repository.ts

| Current method and arguments | Current return | Proposed equivalent |
| --- | --- | --- |
| getWorkspaceSnapshot() | Promise&lt;CatalogManagementSnapshot&gt; | Staff workspace |
| createStaffAccount(params: { actorAdmin: User, input: StaffAccountInput}) | Promise&lt;{ user: User, permissions: readonly CategoryPermission[], auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | Provision identity and grants |
| updateStaffAccount(params: { actorAdmin: User, input: StaffAccountUpdate}) | Promise&lt;{ user: User, permissions: readonly CategoryPermission[], auditEvents: readonly AuditEvent[], catalogRevision: CatalogRevision, departmentChanged: boolean, usernameChanged: boolean, categoriesChanged: boolean}&gt; | Edit Staff and invalidate |
| resetStaffPassword(params: { actorAdmin: User, input: StaffPasswordResetInput}) | Promise&lt;{ user: User, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | Rotate provider secret |
| setStaffActivation(params: { actorAdmin: User, input: StaffActivationInput}) | Promise&lt;{ user: User, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | Suspend or restore Staff |

### CategoryManagementRepository

src/repositories/mock/mock-catalog-repository.ts

| Current method and arguments | Current return | Proposed equivalent |
| --- | --- | --- |
| getWorkspaceSnapshot() | Promise&lt;CatalogManagementSnapshot&gt; | Category workspace |
| createCategory(params: { actorAdmin: User, input: CategoryCreateInput}) | Promise&lt;{ category: Category, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | Insert category |
| updateCategory(params: { actorAdmin: User, input: CategoryUpdateInput}) | Promise&lt;{ category: Category, auditEvent: AuditEvent, catalogRevision: CatalogRevision, usageRestricted: boolean}&gt; | Edit compatible category |
| setCategoryActivation(params: { actorAdmin: User, input: CategoryActivationInput}) | Promise&lt;{ category: Category, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | Toggle category |

### TransactionRepository

src/repositories/mock/mock-transaction-repository.ts

| Current method and arguments | Current return | Proposed equivalent |
| --- | --- | --- |
| listTransactionsByDate(businessDate: string) | Promise&lt;readonly CashTransaction[]&gt; | Date ledger projection |
| listAllTransactions() | Promise&lt;readonly CashTransaction[]&gt; | Admin paged history |
| getTransactionById(transactionId: string) | Promise&lt;CashTransaction &#124; null&gt; | Authorized detail |
| getOpeningBalanceForDate(businessDate: string) | Promise&lt;MoneyAmount&gt; | Opening projection |
| getDailyClosing(businessDate: string) | Promise&lt;DailyClosing &#124; null&gt; | Authorized status |
| listClosings() | Promise&lt;readonly DailyClosing[]&gt; | Admin close history |
| listKnownBusinessDates() | Promise&lt;readonly string[]&gt; | Admin date options |
| listCorrectionRequests() | Promise&lt;readonly CorrectionRequest[]&gt; | Admin queue or scoped status |
| listCorrectionOperations() | Promise&lt;readonly CorrectionOperation[]&gt; | Admin correction history |
| listAuditEvents() | Promise&lt;readonly AuditEvent[]&gt; | Admin audit search |
| getReportLedgerSnapshot() | Promise&lt;ReportLedgerSnapshot&gt; | Consistent report query |
| createCashInTransaction(payload: CreateCashInRecordPayload) | Promise&lt;{ transaction: CashTransaction, wasIdempotentReplay: boolean}&gt; | Post Cash In |
| checkExpenseIdempotency(idempotencyKey: string, payload: ExpenseIdempotencyCheckInput) | Promise&lt;ExpenseIdempotencyCheckResult&gt; | Private replay lookup |
| createExpenseTransaction(payload: CreateExpenseRecordPayload) | Promise&lt;{ transaction: CashTransaction, notificationCreated: boolean, notificationId: string &#124; null, wasIdempotentReplay: boolean}&gt; | Post expense and alert |
| checkHandoverIdempotency(idempotencyKey: string, payload: HandoverIdempotencyCheckInput) | Promise&lt;HandoverIdempotencyCheckResult&gt; | Private replay lookup |
| createHandoverTransaction(payload: CreateHandoverRecordPayload) | Promise&lt;{ transaction: CashTransaction, wasIdempotentReplay: boolean}&gt; | Post handover |
| submitClosingRecord(payload: SubmitClosingRecordPayload) | Promise&lt;{ closing: DailyClosing, notificationCreated: boolean, wasIdempotentReplay: boolean}&gt; | Append count |
| requestClosingRecountRecord(payload: RequestClosingRecountPayload) | Promise&lt;{ closing: DailyClosing, wasIdempotentReplay: boolean}&gt; | Request recount |
| verifyAndLockClosingRecord(payload: VerifyAndLockClosingPayload) | Promise&lt;{ closing: DailyClosing, adjustmentTransaction: CashTransaction &#124; null, affectedCarryForwardDates: readonly string[], wasIdempotentReplay: boolean}&gt; | Lock and reconcile |
| createCorrectionRequestRecord(payload: CreateCorrectionRequestPayload) | Promise&lt;{ request: CorrectionRequest, notificationCreated: boolean, wasIdempotentReplay: boolean}&gt; | Request correction |
| rejectCorrectionRequestRecord(payload: RejectCorrectionRequestPayload) | Promise&lt;{ request: CorrectionRequest, wasIdempotentReplay: boolean}&gt; | Reject request |
| commitCorrectionRecord(payload: CommitCorrectionRecordPayload) | Promise&lt;{ operation: CorrectionOperation, originalTransaction: CashTransaction, reversalTransaction: CashTransaction, replacementTransaction: CashTransaction &#124; null, resolvedRequestId: string &#124; null, wasIdempotentReplay: boolean}&gt; | Commit correction group |

### NotificationRepository

src/repositories/mock/mock-notification-repository.ts

| Current method and arguments | Current return | Proposed equivalent |
| --- | --- | --- |
| listNotificationsForRecipient(recipientUserId: string) | Promise&lt;readonly Notification[]&gt; | Recipient feed |
| getNotificationById(notificationId: string) | Promise&lt;Notification &#124; null&gt; | Recipient detail |
| markNotificationRead(notificationId: string, recipientUserId: string, readAt?: string) | Promise&lt;Notification &#124; null&gt; | Mark one read |
| markAllNotificationsRead(recipientUserId: string, targetIds?: readonly string[], readAt?: string) | Promise&lt;{ markedCount: number, notifications: readonly Notification[]}&gt; | Mark selected read |
| ensureOverdueClosingNotifications(recipientUserId: string, currentBusinessDate: string) | Promise&lt;number&gt; | Scheduled overdue scan |

The separate ReceiptStorageAdapter in src/stores/receipt-storage.ts maps saveReceipt(record: StoredReceiptRecord) to staged upload, getReceiptBlob(attachmentId: string) to authorized bytes, deleteReceipt(attachmentId: string) to orphan cleanup and clearAllReceipts() to disposable test teardown only. Its read returns Promise&lt;Blob | null&gt;, the others Promise&lt;void&gt;. No production bulk deletion route. CredentialStorageAdapter disappears with the mock identity provider.

<a id="chapter-03"></a>

## 03  PostgreSQL data model

### Proposed design • one clinic

Use a private PostgreSQL schema. The single ledger is the authority. A business day row holds the opening, never an opening transaction. Compute balance from posted legs since that opening. A closing records a verified result. Subtype rows add metadata without additional monetary effects. The counter row serializes financial and access changes across dates. Auth identities and Storage objects are external resources.

### Schema notation

Each row below is one proposed table. Column names precede SQL types. All columns are NOT NULL unless marked ?. No default unless shown with =. In a column such as actor_id FK(profiles), FK implies UUID. A question mark on the column name makes that foreign key nullable. The shorthand id PK means id uuid PRIMARY KEY DEFAULT gen_random_uuid(). FK(table) means uuid REFERENCES table(id), except day references explicitly target days(day). PK and U are unique B-tree indexes. IX is an additional B-tree index. Every referencing column also receives an index unless already leading an index. Foreign keys restrict deletion. Enforce cross-row rules in the command plus a deferred constraint trigger where a CHECK cannot read related rows.

All tables deny direct browser writes. A means Admin projection only. S allows a scoped Staff projection in 04. I means internal functions or workers only. H rows and referenced labels are historical, with no update or deletion except the explicit state changes described. C rows are versioned configuration, retired by disabling. O rows are operational and retained through retry and approved retention windows. Audit every configuration and lifecycle change.

### Identity and configuration

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| counter • I C • serialization | singleton boolean PK=true, revision bigint=0, catalog_version bigint=1, zone text=Asia/Kolkata | CHECK singleton and exact zone, revision &gt;= 0 and catalog_version &gt; 0. Seed exactly once. No deletion or second row. |
| departments • A S C • assignments | id PK, code text, name text, active boolean=true | U(code), CHECK code in wellness, pharmacy and nonblank name. Retain inactive references. |
| profiles • A S C • principals | id PK, auth_id uuid? FK auth.users(id), username_key text, name text, role text, department_id? FK(departments), active boolean=false, session_version bigint=1, created_at timestamptz=now(), created_by? FK(profiles) | CHECK role in admin or staff. U(auth_id), U(username_key), U(role) WHERE role=admin. Staff requires department, Admin has none. Active requires identity. Positive version. Enforce one permanent Owner after bootstrap. IX(department_id, active). |
| identity_links • I O • secure mapping | profile_id FK(profiles) PK, provider_login text, state text, operation_id uuid, changed_at timestamptz=now() | U(provider_login), U(operation_id). State pending, ready, suspended or failed. No password. IX(state, changed_at). |
| sessions • I O • revocation | id PK, profile_id FK(profiles), provider_session text, issued_version bigint, issued_at timestamptz=now(), revoked_at timestamptz? | U(provider_session), IX(profile_id, revoked_at). Positive issued_version. Reject revocation before issue. Store opaque provider ID only. |
| categories • A S C • posted classifications | id PK, department_id FK(departments), name text, name_key text, allow_in boolean, allow_expense boolean, active boolean=true, provisional boolean=false | U(department_id, name_key), CHECK at least one usage, normalized nonempty name. IX(department_id, active). Protect used classifications. |
| grants • A S C • explicit actions | profile_id FK(profiles), category_id FK(categories), can_in boolean=false, can_expense boolean=false, changed_by FK(profiles), changed_at timestamptz=now() | PK(profile_id, category_id). At least one grant. Ensure Staff department and permitted usage match. Removal retires access with audit. |
| settings • A C • approved configuration | key text PK, version bigint=1, value jsonb, changed_by FK(profiles), changed_at timestamptz=now() | CHECK nonempty allowlisted key, schema by key and positive version. No credentials. Record prior versions in audit. |

### Ledger and attachments

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| days • A S H • opening chain | day date PK, prior_day date? FK days(day), opening_paise bigint, provisional boolean, version bigint=1, created_at timestamptz=now() | U(prior_day), unique constant index WHERE prior_day IS NULL for first day. CHECK prior_day &lt; day when present and opening &gt;= 0. Only commands update unverified carry. IX(provisional, day). |
| entries • A S H • financial fact | id PK, ref text, day date FK days(day), posted_at timestamptz=now(), actor_id FK(profiles), recorded_by FK(profiles), actor_label text, department_id? FK(departments), department_label text?, category_id? FK(categories), category_label text?, kind text, leg text=standard, amount_paise bigint, remarks text?, backdate_reason text?, receipt_id? FK(receipts) | U(ref), IX(day, posted_at, id), IX(actor_id, day), IX(category_id, day). Kinds cash_in, expense, handover, adjustment. Standard and replacement positive except signed adjustment. Reversal negates original. No zero legs. Only expense may reference receipt. |
| collections • A S H • Cash In details | entry_id uuid PK FK entries(id), mode text, customer text?, batch_ref text?, sale_count integer?, overlap_confirmed boolean=false | Individual requires customer and no batch fields. Consolidated requires Pharmacy, batch_ref, confirmation and no customer. Optional sales 1–100000. Every cash_in has exactly one row including reversals. |
| batch_claims • I O • effective reservation | day date FK days(day), department_id FK(departments), ref_key text, root_entry_id FK(entries) | PK(day, department_id, ref_key). Uppercase trimmed nonblank key. Same lineage can retain a reference. Release superseded claims in the correction transaction. Keep prior reference text in collections. |
| expenses • A S H • spending detail | entry_id uuid PK FK entries(id), purpose text, recipient text? | Nonblank purpose. Exactly one for each expense leg. Original receipt association retained through lineage. |
| handovers • A H • physical receipt | entry_id uuid PK FK entries(id), source_type text, source_user? FK(profiles), source_label text, received_by FK(profiles), confirmed_at timestamptz | Staff source requires source_user. shared_counter requires NULL. Require Admin receiver. Reversals retain original metadata. |
| receipts • I O • protected object | id PK, uploader FK(profiles), object_key text, mime text, bytes integer, digest text, state text, created_at timestamptz=now(), expires_at timestamptz?, root_entry_id? FK(entries) | U(object_key), U(root_entry_id), IX(state, expires_at). Enforce 1–5242880 bytes, allowlisted MIME and one root per linked receipt. States staged, verified, linked, quarantined or expired. Defer circular link validation until commit. |

### Close and correction history

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| closings • A S H • one per day | id PK, day date FK days(day), status text=open, revision integer=0, recount boolean=false, stale boolean=false, version bigint=1, verified_by? FK(profiles), verified_at timestamptz?, verified_paise bigint?, override_reason text?, adjustment_reason text?, adjustment_id? FK(entries) | U(day), U(adjustment_id), IX(status, day). Valid transitions in 07. Locked requires latest revision, nonnegative verified amount, actor and time. Only nonzero variance links a single standard adjustment. No edits after lock. |
| submissions • A S H • immutable counts | closing_id FK(closings), revision integer, submitted_by FK(profiles), submitter_label text, submitter_role text, submitted_at timestamptz=now(), expected_paise bigint, counted_paise bigint, snapshot jsonb, remarks text? | PK(closing_id, revision). Positive gapless revision, nonnegative count, snapshot of opening and component totals. Require explanation for difference. |
| recounts • A H • requests | closing_id FK(closings), revision integer, requested_by? FK(profiles), requested_at timestamptz=now(), reason text, automatic boolean=false | PK and composite FK(closing_id, revision) to submissions. Nonempty reason. Explicit Admin or automatic stale event. Preserve later invalidations in carry_events. |
| carry_events • A H • changes to provisional openings | id PK, day date FK days(day), origin_day date FK days(day), before_paise bigint, after_paise bigint, reason text, actor_id FK(profiles), at timestamptz=now(), revision bigint | U(day, revision), CHECK origin_day &lt; day, both amounts &gt;= 0. Preserve alert when later submission is stale. |
| requests • A S H • correction queue | id PK, original_id FK(entries), requester FK(profiles), fingerprint text, kind text, proposal jsonb, reason text, status text=pending, requested_at timestamptz=now(), reviewer? FK(profiles), reviewed_at timestamptz?, rejection text? | U(original_id) WHERE status=pending. IX(status, requested_at). Only pending to rejected or corrected. Preserve proposal. Rejected requires reason. Validate kind as in corrections. |
| corrections • A H • immutable lineage | id PK, original_id FK(entries), reversal_id FK(entries), replacement_id? FK(entries), request_id? FK(requests), admin_id FK(profiles), kind text, reason text, fingerprint text, committed_at timestamptz=now() | U separately on original_id, reversal_id, replacement_id and request_id. Distinct legs on same day and of same kind. reversal_only has no replacement. reversal_and_replacement requires one. No cycle, fork or unmatched reversal. |

### Delivery and evidence

| Table and scope | Columns | Constraints and access paths |
| --- | --- | --- |
| notifications • A H • Owner inbox | id PK, recipient FK(profiles), event_key text, kind text, actor_id? FK(profiles), entry_id? FK(entries), closing_id? FK(closings), request_id? FK(requests), payload jsonb, created_at timestamptz=now(), read_at timestamptz? | U(recipient, event_key), IX(recipient, read_at, created_at). Validate event and target per 08. Only first read timestamp mutable. Payload retains authorized event snapshots. |
| subscriptions • I O • device enrollment | id PK, owner_id FK(profiles), endpoint_hash text, encrypted_subscription bytea, key_version text, enabled boolean=true, created_at timestamptz=now(), revoked_at timestamptz? | U(endpoint_hash), IX(owner_id, enabled). Only active Admin. Revoked implies disabled. Encrypt push endpoint and subscription material. |
| outbox • I O • retryable delivery | id PK, event_key text, topic text, revision bigint, notification_id? FK(notifications), device_id? FK(subscriptions), state text=pending, attempts integer=0, due_at timestamptz=now(), lease_until timestamptz?, error_code text? | U(event_key, topic, device_id) NULLS NOT DISTINCT on PostgreSQL 15+. IX(state, due_at). Topic realtime or push. Push requires device and alert. State pending, leased, delivered or dead. Attempts &gt;= 0. |
| audit • A H • append-only events | id PK, at timestamptz=now(), actor_id? FK(profiles), actor_label text?, event_type text, entity_type text, entity_id text, day date?, correlation_id uuid, detail jsonb | IX(day, at, id), IX(correlation_id), IX(actor_id, at). Validate event and redacted payload. System actions use explicit system attribution. Generic target validated by emitting command. |
| operations • I O • replay record | actor_id FK(profiles), action text, request_key text, digest text, outcome jsonb, revision bigint, created_at timestamptz=now() | PK(actor_id, action, request_key). Nonempty key and canonical hash. IX(created_at). Store safe result IDs, never credentials or attachment bytes. Retain financial keys through replay horizon. |
| report_snapshots • I O • export authorization | id PK, session_id FK(sessions), revision bigint, catalog_version bigint, config jsonb, content_hash text, generated_at timestamptz=now(), expires_at timestamptz | IX(session_id, expires_at). Expiry after creation. Hash canonical dataset plus config and generated time. Recompute from unchanged revision or invalidate. No PDF archive by default. |

### Core relationships

```mermaid
erDiagram
    departments ||--o{ categories : groups
    profiles ||--o{ grants : receives
    categories ||--o{ grants : permits
    profiles ||--o{ entries : attributed
    days ||--o{ entries : includes
    days ||--|| closings : controls
    closings ||--o{ submissions : records
    entries ||--o| corrections : corrected
    entries ||--o{ requests : reviewed
    receipts |o--o{ entries : supports
    notifications |o--o{ outbox : dispatches
```

Use deferred subtype and lineage checks at commit. Validate snapshots on insertion. Actor is the attributed collector or spender, recorded_by is the authenticated executor. A replacement keeps the original attribution while the Admin signs the correction. A handover or adjustment has no department or category. Reversal references and supersession are derived through corrections. Use separate unique generated display references. Do not derive identifiers from row counts.

PostgreSQL bigint spans -9223372036854775808 to 9223372036854775807. Sum in numeric, check every intermediate and reject out-of-contract totals. Transport integer paise as signed base-10 strings. Parse to BigInt and enforce the current safe integer boundary of ±9007199254740991 before conversion to the frontend MoneyAmount. Apply the smaller input limit separately. Use timestamptz for instants and date for IST business dates.

### Proposed SQL fragments • illustrative only

```sql
CREATE UNIQUE INDEX one_admin ON profiles (role)
  WHERE role = 'admin';
CREATE UNIQUE INDEX pending_per_entry ON requests (original_id)
  WHERE status = 'pending';
SELECT revision FROM counter WHERE singleton FOR UPDATE;
```

An index alone only caps the number of Owners. Bootstrap the first Owner under restricted control and reject removal or demotion of the last Owner. Install the foreign keys between receipts and entries after both tables exist. The examples are documentation, never executed migrations.

<a id="chapter-04"></a>

## 04  Identity and permissions

### Current controls and approved boundaries

The common username/password form selects the role from the active user. src/lib/permissions.ts routes Admin to /admin and Staff to /staff. The current session is simulated. Staff have one assigned department and explicit per-category cash and expense flags. The Owner has no Staff impersonation control. There is no public signup or self-service recovery.

### Proposed identity exchange

Retain the username form. Supabase password sign-in uses an email or phone identity. Create a unique, private provider login address for each provisioned subject on an organization-controlled domain. Resolve the normalized username to that address in identity_links through a server-only lookup. Use signInWithPassword on the server. Never derive the authorization role from the submitted name, URL, local store or editable metadata.

Disable public enrollment. Throttle by network and account key with comparable handling of unknown, invalid, disabled and pending identities. Use a generic rejection, avoid enumeration through timing and never return the provider alias. On success verify the provider token and subject. Require a ready link and active profile. Issue an opaque Secure, HttpOnly, SameSite session cookie backed by protected server token storage. Bind the verified provider session to the issued profile version. Rotate on renewal and reject replay after revocation. Validate origin and CSRF protection on mutations.

Bootstrap one Owner through a controlled operator procedure. For Staff creation reserve a normalized username and pending profile in a transaction. Provision via a server-only provider client with an operation ID. Record the subject and grants, then enable login. On partial failure keep the account disabled, reconcile by operation ID and remove orphan provider identities only after checking references. Never store a retrievable password or log the provisioning body.

Reset or deactivate by disabling the local access gate and incrementing session_version before the remote change. Invalidate sessions, private channels, delivery targets and cached exports. Resolve provider failure before restoring access. Reactivation requires a fresh login. Username or department changes invalidate old versions. Reassign categories explicitly after department changes. Recheck live grants even without a version change. Existing provisional limits are 3–32 username characters from letters, digits, underscore, dot and hyphen, 8–128 password characters and 80 characters for Staff or category name. P17, P18 and P34 remain open.

| Capability | Owner / Admin | Staff • Wellness or Pharmacy |
| --- | --- | --- |
| Counter and activity | Global plus raw history and breakdowns | Shared balance, safe warnings and own authorized current-day effective entries |
| Cash In / expense | Own identity across compatible active categories | Today, own department and matching action grant |
| Earlier posting | Existing eligible open day, reviewed reason | Denied |
| Receipt | Authorized transaction inspection | Reauthorize own eligible current-day expense for each fetch |
| Handover | Physical confirmation only | Denied including direct invocation |
| Submit / resubmit | Existing provisional initiation policy, real Admin attribution | Current day, eligible count revision only |
| Recount request / lock | Latest eligible submission | Denied |
| Correction | Review, reject or commit on eligible originals | Request only on own eligible current-day collection or expense |
| History, reports, export, audit | Allowed, refreshed session required | Denied |
| Inbox and device | Own Admin inbox and preferences | Denied |
| Access settings | Manage Staff, categories and grants | Own read-only profile only |

### Proposed row-level security

Enable RLS on every exposed table. Revoke anonymous and authenticated direct table mutations. Keep critical tables in an unexposed schema. Permit only scoped API views or narrow functions. Resolve auth.uid() to active profiles.auth_id and check the server session, role and live version. If the API uses a separate database role, bind the verified subject in trusted transaction context. Do not accept a caller-supplied principal parameter.

For S rows expose only self profile and grants, permitted catalog metadata and aggregate counter or safe closing fields. A Staff entry projection requires actor = current profile, current IST date, matching department, matching action grant, cash_in or expense, no reversal and no successor. Prevent joins exposing peers, internal reasons, object paths or credential fields. Check receipt authorization again after asynchronous retrieval. A rows require the live Owner. Notifications additionally require recipient equality. No direct user access to I rows. Return sanitized login results even if a provider has detailed error codes.

Service credentials bypass ordinary user protections. Limit their use to isolated workers. For privileged SQL functions pin search_path, schema-qualify relations, revoke public execution and check the principal inside each function. Test via direct database and API clients, including an authenticated Staff session with a guessed transaction ID. Route guards alone cannot stop these reads.

<a id="chapter-05"></a>

## 05  Financial posting rules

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

<a id="chapter-06"></a>

## 06  Service and API contracts

### Proposed transport and existing types

Use POST /v1/{service-stem}/{method} on the same origin for the RPC-style contract. In each table the source heading gives the exact service singleton and the endpoint prefix. Append the case-sensitive method name. One JSON object holds the named arguments. Flatten a sole input, config or credentials argument to its declared fields. Empty arguments use {}. Preserve the input strings for rupee forms and parse on the server. Use decimal strings for paise on the wire and checked conversion at the adapter. Times are ISO 8601 with offset, business dates YYYY-MM-DD.

The return column is the existing promise type. Return HTTP 200 with {ok:true,data,revision,requestId} where data is the inner ServiceResult value or the unwrapped direct result. Void maps to null. Failures use {ok:false,error:{code,message,field?,retryable},requestId}. Map to existing service errors in one adapter. For management and Admin entry helpers preserve thrown-error semantics. Do not forward raw provider errors. Reject extra fields. The transport changes below override local signatures.

- User arguments are replaced by server identity. Never accept a role, signed-in time, recipient, authoritative balance or actor from the client. Return a safe production session DTO without isDemoSession. Update the session store and its consumers accordingly.
- Staff date overrides are forbidden. Resolve today from server time. Honor historical selection only on eligible Admin operations. Treat reviewed amounts and versions as comparisons. Replace local review fingerprints with opaque, server-bound revisions.
- Replace receiptFile with a verified receiptId. AuthorizedReceiptPayload is fetched as protected binary plus safe content metadata. Do not return storage URLs in transaction history.
- Replace verifyPdfDownloadAuthorization(report) input with snapshotId, revision and contentHash. Never authorize arbitrary report JSON. Dashboard, history and report queries return only the requested projection. Offset parameters must be bounded. Add stable date, timestamp and ID ordering. Avoid exposing internal snapshot reads.
- Confirm password locally and omit confirmPassword in transit. Submit the new secret only over the protected auth channel. Separate read intent from optional markAsRead in notification detail.

### Contract profiles

A requires a live Admin. S requires a live Staff principal. U requires either role with self scope. P is an unauthenticated exchange or session probe. Read means one consistent authorized snapshot with no financial side effects. Repeat reads are safe. Use 400, 401, 403 and 404 as applicable. Query calls do not create success audits or alerts unless stated. A denied authenticated access can create a sanitized audit. The scheduled overdue scan is separate from reads on the server.

Post means apply the matching command in 05 and 07 with role and permission gates. Require Idempotency-Key plus expected revision for previews and state transitions. Move idempotencyKey from the current DTO to the header, reject mismatches. Include all semantic fields in canonical hashing. Reject stale intent and duplicate conflicts with 409. No success side effect on rejection. Preview reads validate exactly like posting but cannot change cash. They return the comparison token, even when the current UI calls it reviewRevision.

Manage means Admin only, operation key plus expected catalog version, serialize against financial commands. Validate normalized unique username or category, department, assignment flags and explicit change confirmation. Return refreshed workspace and revision. Emit the matching account or category audit in 11. Provider actions use the staged procedure in 04. No financial alert. Read-state means recipient-scoped first-read-wins updates, idempotent by IDs, preserving later arrivals. Detail without markAsRead is a read.

Session exchange authenticates privately with throttling. Successful sign-in creates one session and login audit. Avoid automatic sign-in retries, probe current session after an ambiguous result. Sign-out revokes the bound session once and records logout. A missing session probe returns null. Session revocation is recorded on detection. Export authorization is a fresh session and revision comparison before and after render. It creates no posting or inbox event.

### adminDashboardService

src/services/admin-dashboard-service.ts • POST /v1/admin-dashboard/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getAdminDashboardData(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;AdminDashboardData&gt;&gt; | A / Read |
| getAdminTodayTransactions(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;AdminTodayActivityData&gt;&gt; | A / Read |
| getAuthorizedAdminTransactionDetail(transactionId: string) | Promise&lt;ServiceResult&lt;AdminSafeTransaction&gt;&gt; | A / Read |
| getAuthorizedAdminReceiptBlob(transactionId: string, attachmentId?: string) | Promise&lt;ServiceResult&lt;AuthorizedReceiptPayload&gt;&gt; | A / Read |

### admin-entry

src/services/admin-entry-service.ts • POST /v1/admin-entry/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| entryOptions() | Promise&lt;{ today: string, dates: string[], departments: Department[], categories: Category[]}&gt; | A / Read |
| reviewEntry(input: EntryDraft, type: "cash_in" &#124; "expense") | Promise&lt;{ rows: { day: string, opening: number, nextOpening: number, before: number, after: number, status: ClosingStatus, version: number, recount: boolean, stale: boolean}[], issue: string, revision: string}&gt; | A / Preview |

### authService

src/services/auth-service.ts • POST /v1/auth/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getSession() | Promise&lt;ServiceResult&lt;Session &#124; null&gt;&gt; | P / Probe |
| signIn(credentials: SignInCredentials) | Promise&lt;ServiceResult&lt;Session&gt;&gt; | P / Exchange |
| signOut() | Promise&lt;ServiceResult&lt;void&gt;&gt; | U / Revoke |

### cashInService

src/services/cash-in-service.ts • POST /v1/cash-in/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| createCashIn(input: CreateCashInInput) | Promise&lt;ServiceResult&lt;CashInCommitResult&gt;&gt; | U / Post |

### catalogService

src/services/catalog-service.ts • POST /v1/catalog/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getCatalogSnapshot() | Promise&lt;ServiceResult&lt;CatalogSnapshot&gt;&gt; | A / Read |
| listDepartments() | Promise&lt;ServiceResult&lt;readonly Department[]&gt;&gt; | U / Read |
| getDepartmentForUser(user: User) | Promise&lt;ServiceResult&lt;Department &#124; null&gt;&gt; | U / Read |
| getUserCatalogContext(user: User) | Promise&lt;ServiceResult&lt;UserCatalogContext&gt;&gt; | U / Read |

### categoryManagementService

src/services/category-management-service.ts • POST /v1/category-management/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getWorkspaceData() | Promise&lt;CategoryManagementWorkspaceData&gt; | A / Read |
| createCategory(input: CategoryCreateInput) | Promise&lt;{ workspace: CategoryManagementWorkspaceData, category: Category, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | A / Manage |
| updateCategory(input: CategoryUpdateInput) | Promise&lt;{ workspace: CategoryManagementWorkspaceData, category: Category, auditEvent: AuditEvent, catalogRevision: CatalogRevision, usageRestricted: boolean}&gt; | A / Manage |
| setCategoryActivation(input: CategoryActivationInput) | Promise&lt;{ workspace: CategoryManagementWorkspaceData, category: Category, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | A / Manage |

### closingService

src/services/closing-service.ts • POST /v1/closing/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getStaffClosingWorkspace(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;StaffClosingWorkspaceData&gt;&gt; | S / Read |
| getOutstandingClosingDates() | Promise&lt;ServiceResult&lt;readonly string[]&gt;&gt; | A / Read |
| getAuthorizedClosingDetail(businessDate: string) | Promise&lt;ServiceResult&lt;AdminClosingRecordView&gt;&gt; | A / Read |
| getAdminClosingWorkspace(selectedDateOverride?: string) | Promise&lt;ServiceResult&lt;AdminClosingWorkspaceData&gt;&gt; | A / Read |
| submitDailyClosing(input: SubmitClosingInput) | Promise&lt;ServiceResult&lt;ClosingSubmissionResult&gt;&gt; | U / Post |
| requestClosingRecount(input: RequestClosingRecountInput) | Promise&lt;ServiceResult&lt;{ closing: DailyClosing, wasIdempotentReplay: boolean}&gt;&gt; | A / Post |
| verifyAndLockClosing(input: VerifyAndLockClosingInput) | Promise&lt;ServiceResult&lt;ClosingFinalizationResult&gt;&gt; | A / Post |

### correctionService

src/services/correction-service.ts • POST /v1/correction/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| createStaffCorrectionRequest(input: StaffCorrectionRequestInput) | Promise&lt;ServiceResult&lt;{ request: CorrectionRequest, notificationCreated: boolean, wasIdempotentReplay: boolean}&gt;&gt; | S / Post |
| getAdminCorrectionRequests() | Promise&lt;ServiceResult&lt;AdminCorrectionRequestsResult&gt;&gt; | A / Read |
| rejectCorrectionRequest(input: RejectCorrectionRequestInput) | Promise&lt;ServiceResult&lt;{ request: CorrectionRequest, wasIdempotentReplay: boolean}&gt;&gt; | A / Post |
| previewCorrectionImpact(input: PreviewCorrectionInput) | Promise&lt;ServiceResult&lt;CorrectionImpactPreview&gt;&gt; | A / Preview |
| commitAdminCorrection(input: CommitAdminCorrectionInput) | Promise&lt;ServiceResult&lt;CommitCorrectionResult&gt;&gt; | A / Post |

### expenseService

src/services/expense-service.ts • POST /v1/expense/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| createExpense(input: CreateExpenseInput) | Promise&lt;ServiceResult&lt;ExpenseCommitResult&gt;&gt; | U / Post |

### handoverService

src/services/handover-service.ts • POST /v1/handover/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getHandoverWorkspaceData(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;AdminHandoverWorkspaceData&gt;&gt; | A / Read |
| getTodayHandovers(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;readonly AdminSafeTransaction[]&gt;&gt; | A / Read |
| getAuthorizedHandoverDetail(transactionId: string, businessDateOverride?: string) | Promise&lt;ServiceResult&lt;AdminSafeTransaction&gt;&gt; | A / Read |
| createHandover(input: CreateHandoverInput) | Promise&lt;ServiceResult&lt;HandoverCommitResult&gt;&gt; | A / Post |

### historyService

src/services/history-service.ts • POST /v1/history/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getAdminHistoryTransactions(filters?: Partial&lt;AdminHistoryTransactionFilters&gt;) | Promise&lt;ServiceResult&lt;AdminHistoryTransactionsResult&gt;&gt; | A / Read |
| getAdminDailyClosingHistory() | Promise&lt;ServiceResult&lt;AdminClosingHistoryResult&gt;&gt; | A / Read |
| getAdminAuditTrail(filters?: Partial&lt;AdminAuditTrailFilters&gt;) | Promise&lt;ServiceResult&lt;AdminAuditTrailResult&gt;&gt; | A / Read |

### notificationService

src/services/notification-service.ts • POST /v1/notification/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| listAdminNotifications() | Promise&lt;ServiceResult&lt;readonly Notification[]&gt;&gt; | A / Read |
| getNotificationsOverview() | Promise&lt;ServiceResult&lt;AdminNotificationsOverview&gt;&gt; | A / Read |
| getAdminUnreadCount() | Promise&lt;ServiceResult&lt;number&gt;&gt; | A / Read |
| getAdminNotificationById(notificationId: string) | Promise&lt;ServiceResult&lt;Notification&gt;&gt; | A / Read |
| getAdminNotificationDetail(notificationId: string, options?: { markAsRead?: boolean}) | Promise&lt;ServiceResult&lt;AdminNotificationDetailData&gt;&gt; | A / Read-state |
| markNotificationRead(notificationId: string) | Promise&lt;ServiceResult&lt;Notification&gt;&gt; | A / Read-state |
| markAllNotificationsRead(targetNotificationIds?: readonly string[]) | Promise&lt;ServiceResult&lt;{ markedCount: number, notifications: readonly Notification[]}&gt;&gt; | A / Read-state |

### reportService

src/services/report-service.ts • POST /v1/report/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getReportBuilderOptions() | Promise&lt;ServiceResult&lt;ReportBuilderOptions&gt;&gt; | A / Read |
| validateReportConfiguration(config: ReportConfiguration) | Promise&lt;ServiceResult&lt;ReportValidationResult&gt;&gt; | A / Preview |
| generateFinancialReport(config: ReportConfiguration) | Promise&lt;ServiceResult&lt;ReportGenerationResult&gt;&gt; | A / Read |
| getReportPreviewData(config: ReportConfiguration) | Promise&lt;ServiceResult&lt;ReportGenerationResult&gt;&gt; | A / Read |
| verifyPdfDownloadAuthorization(report: ReportData) | Promise&lt;ServiceResult&lt;{ authorizedAdminId: string, authorizedAdminName: string, snapshotRevisionId: string}&gt;&gt; | A / Export |

### staffManagementService

src/services/staff-management-service.ts • POST /v1/staff-management/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getWorkspaceData() | Promise&lt;StaffManagementWorkspaceData&gt; | A / Read |
| createStaffAccount(input: StaffAccountInput) | Promise&lt;{ workspace: StaffManagementWorkspaceData, user: User, permissions: readonly CategoryPermission[], auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | A / Manage |
| updateStaffAccount(input: StaffAccountUpdate) | Promise&lt;{ workspace: StaffManagementWorkspaceData, user: User, permissions: readonly CategoryPermission[], auditEvents: readonly AuditEvent[], catalogRevision: CatalogRevision, departmentChanged: boolean, usernameChanged: boolean, categoriesChanged: boolean}&gt; | A / Manage |
| resetStaffPassword(input: StaffPasswordResetInput) | Promise&lt;{ workspace: StaffManagementWorkspaceData, user: User, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | A / Manage |
| setStaffActivation(input: StaffActivationInput) | Promise&lt;{ workspace: StaffManagementWorkspaceData, user: User, auditEvent: AuditEvent, catalogRevision: CatalogRevision}&gt; | A / Manage |

### staffWorkspaceService

src/services/staff-workspace-service.ts • POST /v1/staff-workspace/{method}

| Current call • request | Current return • adapter target | Gate |
| --- | --- | --- |
| getStaffDashboardData(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;StaffDashboardData&gt;&gt; | S / Read |
| getStaffTodayWorkspace(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;StaffTodayWorkspaceData&gt;&gt; | S / Read |
| getAuthorizedTransactionDetail(transactionId: string, businessDateOverride?: string) | Promise&lt;ServiceResult&lt;StaffSafeTransaction&gt;&gt; | S / Read |
| getAuthorizedReceiptBlob(transactionId: string, businessDateOverride?: string) | Promise&lt;ServiceResult&lt;AuthorizedReceiptPayload&gt;&gt; | S / Read |
| getStaffClosingOverview(businessDateOverride?: string) | Promise&lt;ServiceResult&lt;StaffClosingOverviewData&gt;&gt; | S / Read |

### Request dictionary

Extracted from src/types/domain.ts and src/types/auth.ts. The question mark marks an optional field. Types in the preceding tables are current client types, subject to the transport exclusions above. EntryDraft in src/lib/entry-impact.ts requires businessDate, departmentId, categoryId, amountPaise and openedBusinessDate, with optional backdateReason. reviewEntry also requires type cash_in or expense. Resolve a handover source as shared_counter or staff:{id}. Keep unselected filter sentinel values in the UI adapter. Enforce audience constraints before returning any requested relation.

| Type | Existing fields and TypeScript types |
| --- | --- |
| SignInCredentials | username string, password string |
| StaffCategoryAssignment | categoryId string, canCashIn boolean, canExpense boolean |
| StaffAccountInput | name string, username string, initialPassword string, confirmPassword string, departmentId string, categoryAssignments readonly StaffCategoryAssignment[], active? boolean |
| StaffAccountUpdate | userId string, name string, username string, departmentId string, categoryAssignments readonly StaffCategoryAssignment[], confirmDepartmentChange? boolean, expectedUpdatedAt? string &#124; null, expectedCatalogRevision? number |
| StaffPasswordResetInput | userId string, newPassword string, confirmPassword string, confirmed boolean, expectedCatalogRevision? number |
| StaffActivationInput | userId string, active boolean, confirmed boolean, expectedCatalogRevision? number |
| CategoryCreateInput | name string, departmentId string, usage CategoryUsageOption, supportsConsolidatedCollection? boolean, active? boolean, isProvisional? boolean |
| CategoryUpdateInput | categoryId string, name string, departmentId? string, usage CategoryUsageOption, confirmedAccessImpact? boolean, expectedCatalogRevision? number |
| CategoryActivationInput | categoryId string, active boolean, confirmed boolean, expectedCatalogRevision? number |
| CreateCashInInput | departmentId? string, businessDate? string, backdateReason? string, previewRevision? string, categoryId string, collectionMode CollectionMode, amountInput string, customerName? string, consolidatedReference? string, salesCountInput? string, confirmNoOverlap? boolean, remarks? string, openedBusinessDate string, idempotencyKey string |
| CreateExpenseInput | departmentId? string, businessDate? string, backdateReason? string, previewRevision? string, categoryId string, amountInput string, purpose string, recipient? string, remarks? string, receiptFile? File &#124; null, openedBusinessDate string, idempotencyKey string |
| CreateHandoverInput | businessDate? string, reviewedBalancePaise? number, amountInput string, sourceKey string, remarks? string, physicalReceiptConfirmed boolean, openedBusinessDate string, idempotencyKey string |
| SubmitClosingInput | targetBusinessDate? string, actualCashInput string, remarks? string, physicalCountConfirmed boolean, reviewedExpectedPaise number, openedBusinessDate string, idempotencyKey string |
| RequestClosingRecountInput | businessDate string, reason string, expectedRevisionNumber number, idempotencyKey string |
| VerifyAndLockClosingInput | businessDate string, verifiedCashInput string, verifiedDiffersReason? string, adjustmentReason? string, physicalCashVerified boolean, reviewedExpectedPaise number, reviewedRevisionNumber number, idempotencyKey string |
| StaffCorrectionRequestInput | transactionId string, kind CorrectionKind, amountInput? string, categoryId? string, customerName? string, consolidatedReference? string, salesCountInput? string, purpose? string, recipient? string, remarks? string, reason string, openedBusinessDate string, idempotencyKey string |
| RejectCorrectionRequestInput | requestId string, reason string, idempotencyKey string |
| PreviewCorrectionInput | originalTransactionId string, kind CorrectionKind, amountInput? string, categoryId? string, customerName? string, consolidatedReference? string, salesCountInput? string, purpose? string, recipient? string, handoverSourceKey? string, remarks? string |
| CommitAdminCorrectionInput | reviewRevision? string, reason string, requestId? string, expectedOriginalUpdatedFingerprint? string, openedBusinessDate? string, idempotencyKey string, originalTransactionId string, kind CorrectionKind, amountInput? string, categoryId? string, customerName? string, consolidatedReference? string, salesCountInput? string, purpose? string, recipient? string, handoverSourceKey? string, remarks? string |
| AdminHistoryTransactionFilters | datePreset HistoryDatePreset, fromDate string, toDate string, typeFilter HistoryTransactionTypeFilter, departmentId string, categoryId string, actorUserId string, correctionStatus HistoryCorrectionStatusFilter, searchQuery string, page number, pageSize number |
| AdminAuditTrailFilters | datePreset HistoryDatePreset, fromDate string, toDate string, actorUserId string, eventType AuditEventType &#124; "all", searchQuery string, page number, pageSize number |
| ReportConfiguration | reportType ReportType, dateRange ReportDateRange, filters ReportFilters, detailLevel ReportDetailLevel, selectedSections readonly ReportSectionId[] |
| ReportDateRange | preset HistoryDatePreset, fromDate? string, toDate? string |
| ReportFilters | departmentId string, categoryId string, actorUserId string, transactionType ReportTransactionTypeFilter |

### Response shapes • selected boundaries

| Type | Existing fields and TypeScript types |
| --- | --- |
| SharedCounterSnapshot | businessDate string, openingBalancePaise number, totalCashInPaise number, totalExpensesPaise number, totalHandoversPaise number, totalSignedAdjustmentsPaise number, sharedCashBalancePaise number, lastUpdatedAt string &#124; null, isProvisionalOpening boolean |
| CashInCommitResult | transaction StaffSafeTransaction, sharedCounter SharedCounterSnapshot, wasIdempotentReplay boolean |
| ExpenseCommitResult | transaction StaffSafeTransaction, sharedCounter SharedCounterSnapshot, notificationCreated boolean, notificationId string &#124; null, wasIdempotentReplay boolean |
| HandoverCommitResult | transaction AdminSafeTransaction, sharedCounter SharedCounterSnapshot, wasIdempotentReplay boolean |
| ClosingSubmissionResult | closing DailyClosing, lifecycle ClosingLifecycleStage, sharedCounter SharedCounterSnapshot, notificationCreated boolean, wasIdempotentReplay boolean |
| ClosingFinalizationResult | closing DailyClosing, sharedCounter SharedCounterSnapshot, adjustmentTransaction AdminSafeTransaction &#124; null, affectedCarryForwardDates readonly string[], wasIdempotentReplay boolean |
| CommitCorrectionResult | operation CorrectionOperation, originalTransaction AdminSafeTransaction, reversalTransaction AdminSafeTransaction, replacementTransaction AdminSafeTransaction &#124; null, sharedCounter SharedCounterSnapshot, resolvedRequestId string &#124; null, wasIdempotentReplay boolean |
| AdminDashboardData | adminUser { id: string, name: string, displayLabel: string}, businessDate string, sharedCounter SharedCounterSnapshot, departmentSummaries readonly AdminDepartmentSummary[], staffSummaries readonly AdminStaffSummary[], categorySummaries readonly AdminCategorySummary[], recentTransactions readonly AdminSafeTransaction[], allTodayTransactionsCount number, unreadNotificationCount number, operationalStatus AdminOperationalStatusSnapshot |
| StaffDashboardData | user { id: string, username: string, name: string, displayLabel: string}, department Department &#124; null, assignedCategories readonly AssignedCategorySummary[], sharedCounter SharedCounterSnapshot, personalSummary StaffPersonalSummary, recentTransactions readonly StaffSafeTransaction[], operationalStatus OperationalStatusSnapshot |
| StaffTodayWorkspaceData | userId string, businessDate string, department Department &#124; null, assignedCategories readonly AssignedCategorySummary[], personalSummary StaffPersonalSummary, transactions readonly StaffSafeTransaction[], operationalStatus OperationalStatusSnapshot |
| AdminHistoryTransactionsResult | currentBusinessDate string, liveSharedCounter SharedCounterSnapshot, resolvedFromDate string, resolvedToDate string, departments readonly Department[], categories readonly Category[], staffMembers readonly { id: string, name: string, displayLabel: string}[], transactions readonly AdminSafeTransaction[], totalMatchedCount number, page number, pageSize number, totalPages number, effectiveSummary AdminHistoryEffectiveSummary |
| AdminNotificationsOverview | unreadCount number, totalCount number, notifications readonly Notification[] |
| ReportGenerationResult | report ReportData, isEmptyActivity boolean |

### Example • proposed authorized Wellness intent

```http
POST /v1/cash-in/createCashIn
Idempotency-Key: qa-collection-01
Content-Type: application/json

{
  "categoryId": "cat_yoga",
  "collectionMode": "individual",
  "amountInput": "8500.00",
  "customerName": "Example",
  "openedBusinessDate": "2026-12-15"
}
```

Example response fragment after commit. The full result follows CashInCommitResult. Use identifiers issued by the target environment.

```json
{
  "ok": true,
  "revision": 41,
  "data": {
    "transaction": {"referenceCode": "CT-IN-101", "amountPaise": "850000"},
    "wasIdempotentReplay": false
  }
}
```

### Shared failure vocabulary • proposed

| HTTP and code | When to return | Client recovery |
| --- | --- | --- |
| 400 INVALID_INPUT | Unknown field, bad amount, missing acknowledgment or reason | Keep safe fields and show field errors |
| 400 INVALID_DATE | Future, unsupported day or IST rollover | Reload date options and reopen form |
| 401 INVALID_CREDENTIALS | Failed exchange regardless of account state | Generic denial. Never identify a valid username |
| 401 SESSION_REVOKED | Inactive, expired, changed version or replaced session | Clear sensitive state and require login |
| 403 PERMISSION_REVOKED | Grant, actor or role gate failed | Stop queued action and refetch workspace |
| 404 NOT_FOUND | Missing or concealed protected resource | Close details and drop cached bytes |
| 409 CATEGORY_INACTIVE | Assignment or category no longer available | Repopulate options and review |
| 409 INSUFFICIENT_CASH | Any affected balance below zero | Refresh impacted dates. Change intent explicitly |
| 409 DAY_FROZEN / DAY_LOCKED | Submitted, recount or locked dependency | Show state. Never offer an unlock |
| 409 STALE_PREVIEW | Closing revision, correction or export changed | Regenerate and require fresh consent |
| 409 IDEMPOTENCY_CONFLICT | Same key with different intent | Recover original. New key only for a new intent |
| 409 DUPLICATE_REFERENCE | Effective batch or pending request exists | Inspect original before posting |
| 409 WRITE_CONFLICT | Concurrent update exhausted retry | Refetch version and review |
| 413 DETAIL_LIMIT / FILE_TOO_LARGE | Detail cap or upload cap | Shorten period, use summary or replace file |
| 429 RATE_LIMITED | Abuse or resource limit | Respect Retry-After and bound retries |
| 503 STORAGE_FAILURE | Blob, provider or database unavailable | Check status before retrying same key |
| Transport NETWORK_UNKNOWN | Response lost or interrupted | Reauthenticate if needed. Query operation status or replay identical key |

### Additional proposed endpoints

GET /v1/operations/{action}/{key} returns the current actor’s safe result or unknown. Require fresh authorization. Serialize lookup against the matching command. Unknown does not preclude an in-flight commit. Never issue a second key to handle a timeout. POST /v1/receipts/stage and /verify under that prefix use the upload protocol in 09. POST /v1/devices/enroll and /v1/devices/revoke use the current Admin and deduplicate by endpoint hash. Delivery and overdue workers are internal only. Use POST /v1/receipts/verify for the verification step. The server builds repository inputs from validated DTOs. It supplies IDs, timestamps, actor snapshots, normalized paise and related objects. For Staff, return only the applicable Staff-safe view, including after a write or replay. Replace raw closing and request objects at the network boundary with current status, own confirmation, authorized summary and permitted totals. Never include internal reasons or another submitter’s private history. A raw getReportLedgerSnapshot or listAllTransactions must never become an unrestricted browser RPC.

### Repository adapter exit criteria

Preserve the API error distinction between no authorized session, stale permission, an empty valid result and an unavailable store. Direct production repository calls must never fall back to in-memory demo records. The safe view contract applies to successful creation as well as later reads. Staff must not receive a full CashTransaction object to be filtered after delivery.

For example, the Admin history endpoint returns AdminHistoryTransactionsResult with its own match count, paging and effective totals. A browser cannot reproduce that endpoint by downloading all entries and all Staff. Use a single snapshot for the page and aggregate. The Admin route can drill into an allowed reference without exposing an attachment capability in list rows.

<a id="chapter-07"></a>

## 07  Closing and corrections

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

<a id="chapter-08"></a>

## 08  Notifications and synchronization

### Current • local Admin inbox

The browser stores notifications with eventId, recipientUserId, actor, related IDs, business date, event time, contextual snapshots and nullable readAt. notificationService lists the inbox, retrieves detail, counts unread, marks individual or selected notifications read and checks the active Admin. src/features/notifications/hooks/use-admin-notifications.ts refreshes UI state. Settings stores a simulated toggle. No push subscriber or application service worker delivers messages.

| Event | Creation and uniqueness | Authorized destination |
| --- | --- | --- |
| expense_recorded | One per committed expense, including Admin and earlier entries. Capture business date and actual recording time. | Admin detail with authorized receipt lookup via relatedTransactionId |
| closing_submitted | One per business date and revision, including resubmission. Preserve the actual submitter. | /admin/closing after session check |
| closing_overdue | Existing earlier open dates only. Deduplicate by date. Local scan runs when invoked. | /admin/closing with outstanding date review |
| correction_requested | One per committed Staff request. Resolve request ID after authorization. | /admin/history?tab=corrections |
| closing_discrepancy | Declared NotificationType. No separate creation path identified in mock repositories. | Do not invent a second event or delivery policy |

### Proposed delivery sequence

Create the inbox event and outbox intents within the posting transaction. Select the active Owner on the server. Reject missing required recipient configuration instead of losing an expense alert. A retry must resolve the same event ID. Overdue detection is a scheduled idempotent scan against trusted IST dates, subject to P8 and P9. Use no implicit escalation for submitted dates. Mark read with server time only where read_at is null and recipient matches. Mark-all accepts known IDs or a captured boundary so a new arrival stays unread. Emit a revision invalidation after read-state commit.

### Proposed closed-app delivery

```mermaid
flowchart LR
    N0["Committed alert"] --> N1["Outbox lease"] --> N2["Push service"] --> N3["Service worker"] --> N4["Secure inbox"]
```

1. On an authenticated Admin action, explain the purpose, feature-detect secure context, service worker, PushManager and Notifications, then request permission in the user gesture. Handle denial without prompting on every visit. Register the proposed worker over HTTPS. Never cache protected financial responses.
2. Subscribe with userVisibleOnly and a public VAPID application key. Send the subscription endpoint, browser encryption material and device consent to the authenticated enrollment endpoint. Bind to verified Owner and endpoint hash. Keep the encrypted subscription server-side. Reject arbitrary delivery targets. Reconcile endpoint changes on launch and renewal. Allow multiple devices.
3. Store the VAPID private key in a secret manager. Version key pairs, maintain old signing keys during a planned transition and resubscribe affected devices. Remove or disable on logout, consent withdrawal, account suspension or provider expiry. Verify enrollment again at delivery.
4. Claim due rows with a lease and a bounded worker batch. Recheck authorization. Emit only an opaque event token with a generic message such as “Open CashTrack to review an update.” No amounts, customer names, purpose or receipt data on lock screens. The worker displays a visible notification and uses the event key as a tag. On click focus or open an allowlisted same-origin route. Reauthenticate and resolve the destination server-side.
5. Handle expired endpoints such as 404 or 410 by revoking them. Back off with jitter on 429 and transient failures. Honor Retry-After. Track exhausted attempts in the dead queue for controlled replay. Record provider acceptance separately from display and read state. Outbox is at-least-once. Deduplicate per event and device. Push failure never reverses a financial posting.

### Realtime and platform qualification

Use authenticated private channels scoped to profile and counter visibility. Publish minimal revision and topic signals after commit. Discard older revisions, refresh after missed events, reconnect, resume or midnight and replace rather than accumulate the server totals. A Staff channel receives safe counter invalidation only, never another user’s rows. A revocation signal closes subscriptions, clears local details and cancels downloads. Every command and read rechecks the server even if that signal is delayed.

Closed-app push is a production requirement on supported platforms. For iPhone and iPad test a Home Screen web app on supported iOS/iPadOS versions, including the WebKit 16.4 introduction baseline. Supply a manifest with stable identity, icons, start URL and standalone display. Install, launch from the icon, grant permission by direct interaction, lock the phone, close the app and send an event from another device. Test denied permissions, badge reconciliation, expiration, offline recovery and multiple subscriptions. Safari tab behavior alone is insufficient. Retain in-app delivery and report unsupported platforms explicitly.

<a id="chapter-09"></a>

## 09  Private receipt storage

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

<a id="chapter-10"></a>

## 10  Reports and PDF export

### Current presets from src/lib/reports.ts

Use REPORT_PRESETS and buildDefaultReportConfiguration. Defaults below are identifiers, including the initial transaction filter. Section lists describe available defaults. resolveSectionsForPresetAndDetailLevel selects the applicable set. The Admin can select summary_only, detailed_only or summary_and_details and supported sections.

| Preset and ID | Initial mode and filter | Summary sections • detail sections |
| --- | --- | --- |
| Complete Financial Report / complete_financial | summary_and_details / all | global_financial_summary, cash_in_summary, expense_summary, handover_summary, signed_adjustments, department_breakdown, category_breakdown, staff_breakdown, daily_closing_details, correction_summary • cash_in_details, expense_details, handover_details |
| Cash Collection Report / cash_collection | summary_and_details / cash_in | cash_in_summary, department_breakdown, category_breakdown, staff_breakdown • cash_in_details |
| Expense Report / expense | summary_and_details / expense | expense_summary, department_breakdown, category_breakdown, staff_breakdown • expense_details |
| Balance on Hand Report / balance_on_hand | summary_only / all | global_financial_summary, signed_adjustments, daily_closing_details • None |
| Cash Handover Report / handover | summary_and_details / handover | handover_summary • handover_details |
| Department-wise Report / department | summary_only / all | department_breakdown, category_breakdown • cash_in_details, expense_details |
| Category-wise Report / category | summary_only / all | category_breakdown • cash_in_details, expense_details |
| Staff-wise Report / staff | summary_only / all | staff_breakdown • cash_in_details, expense_details |
| Daily Closing Report / daily_closing | summary_only / all | daily_closing_details, signed_adjustments • None |
| Custom Report / custom | summary_and_details / all | global_financial_summary, department_breakdown, daily_closing_details • cash_in_details, expense_details |

### Query semantics

Check Admin, validate the ReportConfiguration and resolve inclusive IST dates. Support today, yesterday, last_7_days (today minus six through today), this_month (first through today) and custom fromDate and toDate. Reject invalid or reversed ranges and future dates. Show unavailable coverage before the known ledger, never invent zero opening. Missing dates do not imply physical counts.

Read one consistent ledger plus catalog and identity snapshot. Compute the range opening once. Include only effective records in ordinary breakdowns, using transaction-time actor, department and category snapshots. Keep Admin activity outside Staff totals. Group batches without inventing customer names. Show signed closing adjustments separately. Keep recorded timestamps distinct for earlier entries. Display original and correction references as lineage. Filter by departmentId, categoryId, actorUserId and transactionType. Return globalSummary and filteredSummary separately. A no-match query can still have a nonzero global balance.

An unresolved prior active day can make the opening provisional. An open final day does not by itself make the opening provisional. Q46 separated isProvisionalOpening and isProvisionalChain. Use verified closing only when eligible. Otherwise show expected ledger ending and warnings. No range filter may change the live dashboard balance.

### Authorization and PDF pipeline

src/services/report-service.ts binds the issued report object to its login and serialized content. src/features/reports/hooks/use-admin-reports.ts invalidates changed data and calls verifyPdfDownloadAuthorization before and after rendering. src/features/reports/pdf/generate-report-pdf.ts creates a nonempty Blob via @react-pdf/renderer, then triggerBrowserPdfDownload creates and removes a temporary anchor and schedules URL revocation after ten seconds. src/features/reports/pdf/report-pdf-document.tsx registers local Geist and formats the A4 report. No renderer replacement is required.

For the proposed API mint report_snapshots from a repeatable read. Bind canonical configuration, actor session, revision, catalog, date, generation timestamp and digest. Before rendering and before releasing download, compare the current versions, digest, authorization and date. A logout followed by login to the same account invalidates the old preview. Reject changes, clear stale objects and offer regeneration. Keep reports private and uncached. A client-generated file is not a server-signed artifact.

Count only selected Cash In, expense, handover, signed adjustment and correction audit detail rows. The existing ceiling is 500. Block oversized detail before download and offer shorter dates, narrower selection or summary-only. Test 499, 500, 501 and an 800-row summary. A large summary is not proof of unlimited performance. Verify repeated headers, page numbers, headings with data, valid references and no duplicate rows. On rendering failure remove temporary objects and allow retry against a fresh snapshot.

sanitizePdfText can substitute unsupported Malayalam and Indic glyphs. Warn users and avoid relying on substituted identities. Keep P24 open. Test Safari and installed Home Screen preview, download, share, filename, low-memory recovery and all three financial fixture outputs on physical devices.

<a id="chapter-11"></a>

## 11  Security and integrity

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

<a id="chapter-12"></a>

## 12  Replacing browser persistence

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

<a id="chapter-13"></a>

## 13  Implementation sequence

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

<a id="chapter-14"></a>

## 14  Acceptance and traceability

### Existing frontend evidence • verified again

At 1fb5d41 lint, typecheck and npm test passed. Six unit, eleven service and 119 integration cases give 136 permanent cases. The Webpack build generated 23/23 static pages. One Chrome scenario executed 136 protected-route combinations and 126 layout samples. Findings are scoped to the browser environment. Chrome tabs share browser state and cannot prove server isolation.

Keep tests/unit for money, dates and report projections. Keep tests/services for authorization and report failures. Run tests/integration/acceptance.test.mjs, finance, closing, reports, administration, session and races against the current mocks. Reuse business expectations in separate provider tests with independent DB connections. Replace injected localStorage, fake session references, local clock and Web Lock coordination with disposable users, server-controlled test dates and real concurrent requests. Reuse tests/helpers/check-acceptance.py with deterministic fixture references or a validated mapping of server-issued references.

### Financial oracles • amounts in INR

Seed only in isolated development. Opening 15000 + receipts 14500 - expenses 2500 - handover 5000 = 22000. Server integration tests must create their own isolated fixtures. Assert exact integer paise and compare ledger, both dashboards, history, alerts, report preview and extracted PDF amounts.

| Fixture | Sequence | Expected checks |
| --- | --- | --- |
| 12.2 separate Admin case | 10000 opening. Wellness 8500, Pharmacy OP 3200 and IP batch 6800, Admin 1000. Wellness expense 1250, Pharmacy 750, Admin 500. Hand over 8000 and 5000. | 19500 receipts, 2500 spending, 13000 transferred, 14000 ending. Nine posts, three expense alerts. Staff receipts 8500 and 10000. Admin excluded from personal totals. |
| 12.6 • day 1 | 10000 opening. Same first three receipts total 18500. Expenses 1250 and 750. Hand over 8000 then 5000. Correct Wellness 8500 to 8000. | Before correction 13500. One -500 net change gives 18000 effective receipts and 13000 expected. Preserve both correction legs. |
| Count and carry | Staff counts 12800. Admin verifies 12800 and repeats the same key. Advance one IST day and post 2000. | One -200 adjustment. Locked closing and next opening 12800. Day 2 expected 14800. No provisional opening label. |
| Combined reports | Export both single-day and the inclusive range. Compare transaction references and original lineage. | 10000 + 20000 - 2000 - 13000 - 200 = 14800. Adjustment separate. Retain locked day and personal attribution. |

### Proposed multi-device protocol

Use two physical devices with separate cookies, networks and user sessions against the same staging database. Synchronize requests behind a test barrier, invert order and repeat after dropped responses. Verify database rows, operation IDs, audit counts, inbox and rendered results on both devices. Include separate sessions of the same authorized Owner. Run each test on a fresh fixture.

| Race or interruption | Required result |
| --- | --- |
| Two expenses of 3000 and 4000 against 5000 | Exactly one succeeds. Ending 2000 or 1000, one alert and one success audit. |
| Simultaneous receipts 1000 and 2000 against 5000 | Ending 8000, two unique references. Same-key double tap produces one posting instead. |
| Expense 4000 versus handover 8000 against 10000 | Only one succeeds. Two transfers of 10000 against 14000 leave 4000. |
| Two Staff initial counts, two Owner verification sessions | Single initial revision. Lock once with at most one adjustment. Recount invalidates old review. |
| Historical correction versus competing correction or close | No fork. Recompute affected chain. Reject stale review, locked dependency or downstream overdraft. |
| Remove a grant or reset session before queued commit | After revocation linearizes, no new unauthorized row, alert or success audit. Test both orders. |
| Disconnect after commit, worker outage, delayed invalidation | One operation after replay, eventual deduplicated inbox, reloaded totals match server. |
| Crash between staging and posting, or during recovery | Reclaim unlinked file only. Restore linked file and verify digest. No orphan financial record. |
| Restore isolated backup and replay events | Reconcile openings, references, audit lineage, subscription state and file manifest. Suppress outgoing push during drill. |

### Requirement-to-test matrix

Each AT identifier is a proposed backend or release acceptance test, not an executed backend result. Chapter numbers refer to the matching numbered documents. The baseline requirement text is from the 44-row Phase 12 register.

| Requirement | Chapters | Proposed test and pass condition |
| --- | --- | --- |
| A1 • Common login and role landing | 04 | AT-A1 • All valid identities reach only their authorized landing page. |
| A2 • Generic invalid credentials | 04 | AT-A2 • Unknown, wrong and disabled logins have indistinguishable public errors. |
| A3 • No self-registration, switching or recovery | 04 | AT-A3 • Reject public provisioning, self-reset and unauthenticated role change. |
| A4 • Persist minimal session reference | 04, 12 | AT-A4 • Reload resolves the current session without exposed credentials. |
| A5 • Admin creates, edits, resets and deactivates Staff | 04 | AT-A5 • Reset revokes old sessions. Reactivate with fresh login and current grants. |
| A6 • One Owner and multiple Staff | 03, 04 | AT-A6 • Reject second Owner. Add and authenticate a third Staff user. |
| A7 • Department and category grants with retained history | 04, 05 | AT-A7 • Reassign department and deny stale grants. Earlier labels remain intact. |
| A8 • Simulated login, logout, detected revocation and authenticated denial | 11 | AT-A8 • Compare login, logout, denial and revocation with redacted audit. |
| A9 • View-only Staff profile and sign out | 04 | AT-A9 • Staff cannot edit profile or another account. Logout prevents return via Back. |
| F1 • Exact paise input | 05 | AT-F1 • Reject fractional paise, scientific notation and unsafe sums. Accept exact paise. |
| F2 • Shared balance equation | 05 | AT-F2 • Compute both fixtures independently including zero and overdraft. |
| F3 • IST date from timestamp | 05 | AT-F3 • Cross midnight IST, leap day, month and year boundary using server time. |
| F4 • Own current-day effective entries and safe warnings | 04, 05 | AT-F4 • Attempt peer and prior-day lookups. Only own effective activity returns. |
| F5 • Assigned category, positive individual amount, customer and unique reference | 05 | AT-F5 • Reject blank individual customer and unauthorized category. Capture stable reference. |
| F6 • Individual and consolidated with reference and overlap warning | 05 | AT-F6 • Post IP, OP and Counter Sale in both modes. Race normalized batch references. |
| F7 • Purpose, optional recipient, immediate deduction and one informational alert | 05, 08 | AT-F7 • One eligible expense deducts immediately with exactly one Owner notification. |
| F8 • Optional photo with safe retry | 09 | AT-F8 • Reject oversized or invalid bytes. Reauthorize after session loss and retry safely. |
| F9 • Admin only, physical confirmation, repeat full or partial transfer | 05 | AT-F9 • Deny Staff transfers. Repeat partial then full amount to reach zero. |
| F10 • Admin Cash In and Expense for all categories | 05 | AT-F10 • Admin posts own collection and expense without Staff attribution. |
| F11 • Reasoned audited Admin backdates, never Staff or future | 05, 07 | AT-F11 • Earlier open day recomputes downstream cash. Reject future, frozen or locked days. |
| F12 • Live balance separate from historical totals, breakdowns | 05, 10 | AT-F12 • Change filter. Counter stays global and historical labels do not drift. |
| F13 • Persistent expense details, read/unread only | 08 | AT-F13 • Read one then read all across two devices. New arrivals remain unread. |
| F14 • Notification settings and simulated devices | 08 | AT-F14 • Revoke one device and retain the other. No hidden enrollment. |
| F15 • Closed-app delivery | 08, 15 | AT-F15 • Prove closed-app delivery on supported hardware with generic lock-screen text. |
| C1 • One physical count and Admin review | 07 | AT-C1 • One closing per date across concurrent Staff submissions. |
| C2 • Reasoned signed discrepancy then lock | 07 | AT-C2 • Test exact, excess, shortage, zero, full shortage and Admin override. |
| C3 • Freeze submitted and recount-required dates | 07 | AT-C3 • Invoke all ordinary writes directly when submitted and in recount. All fail. |
| C4 • Carry reconciled balance once, provisional if missed | 07 | AT-C4 • Carry once across missing dates and reconcile in order. |
| C5 • Own today request, Admin append-only replacement or reversal | 07 | AT-C5 • Approve or reject own-day request. Verify reversal and replacement references. |
| C6 • Preserve locked physical count | 07 | AT-C6 • Attempt locked historical correction and assert unchanged signed count. |
| C7 • Admin search, attachments, closing and audit history | 06, 07 | AT-C7 • Search and paginate raw history and verify protected attachment and audit access. |
| R1 • Ten report types, custom sections and summary/detail | 10 | AT-R1 • All ten presets and custom sections reconcile to oracle. |
| R2 • Inclusive periods and multidimensional filters, global opening/closing | 10 | AT-R2 • Change range and filters. Keep global opening and ending independent. |
| R3 • Preview and PDF match, timestamps, pagination and labels | 10 | AT-R3 • Parse downloaded PDF and reject stale or revoked preview. |
| R4 • PDF detail ceiling | 10 | AT-R4 • Verify 499 and 500 references. Block 501 and allow reduced summary. |
| R5 • Multilingual output decision | 10, 16 | AT-R5 • Validate chosen language policy with actual names and rendered glyphs. |
| R6 • Empty and correction-aware results, no invented consolidated customers | 10 | AT-R6 • Empty and corrected results have no invented individual batch customers. |
| U1 • Responsive Neumorphism, keyboard and accessible states | 02, 16 | AT-U1 • Repeat 18 screens at seven widths and assistive technology checks. |
| U2 • Physical Safari and Home Screen download | 08, 10 | AT-U2 • Use physical Safari and Home Screen to save, open and share the range export. |
| U3 • Seed balance visible to three accounts | 00, 12 | AT-U3 • Seed 22000 only in test and verify all roles. Confirm production is empty. |
| U4 • Admin reports, Staff and category pages open | 02, 04 | AT-U4 • Open protected Admin screens. Reject equivalent Staff deep links. |
| D1 • Phase sequence | 13 | AT-D1 • Record signed prerequisite gates. No release by documentation alone. |
| D2 • Server identity, atomic storage and push | 03, 11, 15 | AT-D2 • Verify independent clients, database roles, atomic recovery and real delivery. |
| D3 • No refunds, approvals, wallets, non-cash or unrelated clinic modules | 00, 05 | AT-D3 • Check schema and APIs exclude refunds, wallets and unapproved modules. |

Release requires passing schema constraints and direct RLS denial tests, evidence from real devices, replay and restore drills, immutable audit and reconciliation, secure delivery and no unresolved critical integrity or privacy failure. Keep test evidence sanitized and versioned. Resolve applicable Owner decisions and obtain independent release authorization.

<a id="chapter-15"></a>

## 15  Deployment and operations

### Proposed deployment • no resources created

Local development uses the existing browser mocks until adapters are ready. Use a disposable database and private test bucket for integration, isolated provider tenants for automated tests and a production-like staging environment with synthetic data. Separate domains, credentials, keys, databases, buckets, channels and alert recipients. Prevent Vercel preview deployments from accessing production resources.

In production use a reviewed Vercel project, HTTPS custom domain, strict redirect allowlist, protected deployment pipeline and managed secrets. Configure the Supabase project region, schema exposure, database roles, RLS, Auth enrollment restrictions, bucket policies, backup capability and private broadcast access before connecting clients. Run durable jobs in a managed worker or scheduled service with leases. Verify manifest scope, worker upgrade, VAPID pair, push origin and CSP on the actual domain.

| Setting • proposed unless stated | Visibility | Use |
| --- | --- | --- |
| NODE_ENV • current | Runtime | Development-only design route guard. Use production builds for verification. |
| CHROME_BIN, CT_ADMIN_PASSWORD, CT_STAFF01_PASSWORD, CT_STAFF02_PASSWORD • current | Private QA only | Browser runner. No values in source, handover, screenshots or deployment. |
| APP_ORIGIN, SUPABASE_URL | Server configuration | Canonical HTTPS origin and environment-specific provider URL. |
| NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public only if browser Realtime client needs them | Expose only intentionally publishable configuration. Issue narrowly scoped short-lived channel access. |
| DATABASE_URL, MIGRATION_DATABASE_URL | Restricted server and CI respectively | Least-privilege runtime connection distinct from schema owner. |
| SUPABASE_SECRET_KEY, SESSION_ENCRYPTION_KEY | Server-only secret store | Isolated provider administration and encrypted session vault. Never NEXT_PUBLIC. |
| RECEIPT_BUCKET, PUSH_SUBSCRIPTION_KEY | Server only | Private bucket identifier and subscription encryption key. |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Public key only in browser | Versioned sender keys and operator contact. Private key in worker only. |
| ERROR_REPORTING_DSN, WORKER_AUTH_SECRET | Restricted operations | Sanitized telemetry and authenticated scheduled invocations. |

### Build and release procedure

1. Pin the reviewed lockfile. Run lint, typecheck, npm test, npm run build -- --webpack and npm run test:browser. Require isolated Chrome and controlled network access for fonts. Inspect generated assets for secrets. Q45 configured the existing Tailwind loader for Webpack after the fallback omitted styles and History overflowed 133px at 320px. Retain the responsive test.
2. Default npm run build was blocked in Phase 12.6 first by Google font fetch and then by Turbopack child-process socket binding. The successful production verification used Webpack. Reverify the default build on CI with dynamic loopback and font access before changing build method. Do not bypass worker protections.
3. Review migration checksums, plans, lock duration, RLS and reversible application compatibility in staging. Take a verified backup. Apply additive changes, deploy compatible readers then commands, validate data and enable traffic gradually. Remove obsolete columns only after the rollback window. No migrations are included here.
4. Provision the Owner and confirm the first physical count via 12. Run login, negative permission, reconciliation and generic push smoke checks. Record first-day close and independent verification. Never post fictional financial transactions in production.
5. Monitor availability, latency, DB capacity, lock contention, denial rate, conflict and replay counts, balance mismatches, outstanding closings, queue lag, push failures, object linkage and backup age. Route alerts to named operators. Redact personal fields and tokens from logs. Rotate secrets and test permissions after each change.

### Incident and rollback runbook

For suspected cash divergence stop writes, preserve audit and relevant versions, record time and affected dates, reconcile raw and effective totals and alert the Owner. For identity exposure revoke sessions and keys and review accessed objects. Restore service only after independent verification. Delivery outages should isolate the worker and preserve the inbox and replay ledger.

Agree recovery time and data-loss objectives, backup frequency, geographic constraints, retention, restore-drill schedule and incident contacts before launch. Include encrypted DB backups, log-based recovery where available, independent object backups and configuration/key recovery. Restore to isolated infrastructure with push disabled. Check totals, operation IDs, receipts, grants, snapshots and audit before controlled traffic switch. Roll back the application only to schema-compatible versions. A destructive migration cannot safely be undone by redeploying code. Prefer a reviewed forward repair and reconcile post-backup writes before any restoration.

<a id="chapter-16"></a>

## 16  Owner decisions and limitations

### Policy ledger • 29 decisions remain pending

The source of authority is docs/OWNER_POLICY_CONFIRMATION.md. P1, P2, P3, P6 and P16 cover the six approvals in 05. The rows below are planning recommendations. “Before Bxx” means before implementing that affected module. “Release” means evidence and decision before production sign-off. “Optional” defers only the enhancement and retains the safe baseline. No additional decision prevents documentation or isolated B00 planning. Unresolved required gates block their indicated work. No proposed default is approval.

| Decision / deadline | Current • options | Recommendation • business impact | Backend • security impact |
| --- | --- | --- | --- |
| P4 • Pharmacy expenses / Before B03 | Medicines & Stock and Packaging & Consumables provisional • Keep or rename | Confirm clinic terminology • Historical labels | Set category seed labels • Protect existing references |
| P5 • Opening balance / Before B04 | INR 15,000 demo • Verified count or imported reconciliation | Owner-confirm initial physical count • All subsequent balances | Specify bootstrap evidence • Restrict initial count authority |
| P7 • Consolidated reference / Before B04 | Normalized per department/day • Daily or longer uniqueness | Retain daily unless references span days • Duplicate prevention | Define uniqueness window • Prevent duplicate receipts |
| P8 • Closing cutoff / Before B07 | Earlier open dates detected when scanned • Earlier EOD or midnight | Agree clinic cutoff and submitted escalation • Late reminders | Schedule overdue scan • Avoid unauthorized escalation |
| P9 • Holiday and missed days / Before B07 | Provisional openings, outstanding alerts • Every day or reasoned holiday waiver | Require reconciliation for active dates • Continuity | Define active-day creation • Audit any approved waiver |
| P10 • Admin initiation / Before B07 | Admin count available • Single or dual control | Record exception when Staff absent • Separation of duties | Set submitter gate • Separate count and review |
| P11 • Tolerance / Before B07 | Nonzero requires remarks • Exact or tolerance | Keep exact paise reasons • Trace differences | Set reason threshold • Keep all variances attributable |
| P12 • Chronology / Before B07 | Earlier unresolved dates gate verification • Strict or formal revisions | Verify oldest first • Stable openings | Validate predecessor locks • Prevent silent carry changes |
| P13 • Recount / Before B07 | Submitted flag freezes writes • Fresh count or separately approved reopen | Preserve freeze and stale recount • Protect signed counts | Define transitions • Preserve frozen revisions |
| P14 • Locked corrections / Before B08 | Preview only • Keep block or versioned reclose | Keep blocked pending revision design • Protect historic physical counts | Keep locked commit denied • Protect signed-off history |
| P15 • Receipt policy / Before B05 | One JPEG, PNG or WebP up to 5 MiB, local • Change sizes, formats and retention period | Confirm device formats and deletion schedule • Quota and privacy | Specify storage cleanup • Minimize retained photos |
| P17 • Passwords / Before B02 | 8–128 characters, Admin reset • Require first-login reset or existing flow | Confirm complexity and rotation • Account takeover risk | Map provider constraints • Prevent weak resets |
| P18 • Session changes / Before B02 | Version revocation for identity changes • Revalidate grants or force logout | Revalidate each write and define expiry • Stale authorization | Bind session lifetimes • Limit stale access |
| P19 • Device preferences / Before B10 | Local toggle only. Real supported mobile delivery required • Core alerts or additional allowed alert classes | Require explicit opt-in per device, define optional alerts • No implied real delivery | Define consent scope • Revoke subscriptions promptly |
| P20 • Dormant assignments / Before B03 | Restored on reactivation • Retain or require fresh grants | Review prior access before restoration • Unintended privilege | Rebuild grants safely • Prevent dormant privilege |
| P21 • Patient names and receipts / Before B05 | Detail names, receipt flag only • Redact or selected details | Minimize identifiers and omit image bytes • Export privacy | Define field projections • Minimize patient exposure |
| P22 • Branding / Optional | CashTrack demo header • Clinic name, logo and signature lines or plain | Approve supplied assets and signature roles • Client acceptance | Keep neutral header • Avoid false certification |
| P23 • Detail cap / Before B09 | 500 selected rows • Retain or change after profiling | Keep guard pending device tests • Memory limits | Bound export workload • Limit resource exhaustion |
| P24 • Malayalam / Release | Unsupported glyph replacement • Explicit language limits or validated shaping | Require legible Malayalam if used • Misidentified names and notes | Qualify supported scripts • Prevent ambiguous identity |
| P25 • iPhone / Release | No physical confirmation • Safari only or Home Screen too | Test both on target iOS versions • Download reliability | Define device support matrix • Test device-local copies |
| P26 • Handover source / Before B06 | Active Staff or shared counter • Allow inactive source or shared only | Agree end-of-day attribution and filter behavior • Unsettled trays | Freeze source labels • Prevent false attribution |
| P27 • Handover controls / Optional | INR 1k, INR 5k, INR 10k and 300-char remarks • Keep or customize | Confirm presets and maximum • Entry speed | Keep existing shortcuts • Require amount confirmation |
| P28 • Input ceilings / Before B01 | 120 name, 64 reference, 300 remarks, 100k sales, 99,999,999,999 paise • Keep or tighten | Confirm practical bounds and expense purpose 160, recipient 120 • Input rejection | Align API and DB checks • Reject unsafe input |
| P29 • Closing visibility and limits / Before B07 | Staff final balance and time, 300-char notes • Change visibility or lengths | Keep internal reasons private and reject negative expected lock • Privacy and reconciliation | Restrict Staff DTO • Hide Admin-only reasons |
| P30 • Correction scope / Before B08 | Direct or request, original actor and receipt retained • Request only or both | Retain links and decide stale request visibility • Accountability | Validate correction actors • Maintain traceability |
| P31 • Report defaults / Optional | Complete today, rolling seven days available • Alternate presets and week boundaries | Confirm Monday week and chosen default • Consistent periods | Keep rolling ranges • Avoid ambiguous date scope |
| P32 • Report retention / Before B09 | Transient Blob • Ephemeral or audited archives | Define retention before production • Privacy and historical proof | Choose archive or expiry • Control downloaded copies |
| P33 • Category administration / Before B03 | 80-char label, explicit assignment, department reset • Change bounds or grant rules | Require explicit grants after transfer • Least privilege | Set grant lifecycle • Prevent inherited access |
| P34 • Username reservation / Before B02 | 3–32 normalized, inactive names reserved • Reuse or reserve | Preserve historical identity • Reassignment confusion | Define username reuse • Avoid principal confusion |

### Frontend limits accepted for demonstration

Browser-local credentials and state can be altered or lost. Cookies across devices, private cloud receipts, hardened audit, real push and conflict-safe remote writes do not exist here. Offline preview survival after load did not make a fresh offline reload succeed. There is no offline financial synchronization. Do not promise disconnected writes. Storage interruption and cross-store atomicity remain unresolved in the mock.

Automated axe checks found zero sampled violations after the earlier 122 findings. The responsive grid passed but some controls remain below 44 CSS pixels on one dimension. Manual keyboard, touch, VoiceOver and TalkBack qualification remains open. Firefox, physical iPhone Safari and installed Home Screen behavior are unverified. HEIC is unsupported. Malayalam and other Indic text may be substituted in PDF. Test fonts and actual names before authorizing such exports. Default Turbopack verification remains open.

### Production blockers

Block live cash until trusted identity, RLS, transactional postings, receipt recovery, immutable evidence, approved opening, restore testing, monitoring, real supported mobile delivery and independent device qualification pass. Resolve affected privacy, export and operational policies. Do not convert optional improvements into conditions for the accepted fictional demo. Q45 and Q46 were fixed within the tested frontend scope. The 46-entry defect register includes historical issues rather than 46 current failures.

<a id="chapter-17"></a>

## 17  Developer sign-off

### Receiving developer • record reviewer, date and evidence for each gate

- [ ] Obtain repository and restricted test access separately. Verify main checkpoint 1fb5d41 and read the 18 chapters.
- [ ] Install the lockfile in isolation. Confirm the normal INR 22,000 demo and all three role landings. Preserve private QA credentials outside the package.
- [ ] Repeat lint, typecheck, Node, Webpack and browser QA. Investigate any variance against the 136-case baseline and rerun the default build on a suitable host.
- [ ] Review the 27 proposed tables, foreign keys, indexes, deferred checks, single Owner invariant, grants and server authorization with the database reviewer.
- [ ] Walk all 60 service operations and 47 repository interface entries. Assign adapters, validation ownership, retry handling and DTO redaction.
- [ ] Record the 29 decisions against their proposed gates. Keep approved rules and change history separate.
- [ ] Plan B00–B13 with named reviewers. Have authentication, security, privacy and recovery owners approve the designs before production access.
- [ ] Prove atomic posting, exact-zero guard, nonnegative downstream balances, freeze, immutable revisions, replay and historical protection under actual multi-device races.
- [ ] Exercise private receipt staging, malware and content checks, orphan recovery and restore. Confirm redacted push while closed, revocation, reconnect and event deduplication.
- [ ] Reconcile the two financial oracles and three downloaded reports. Verify row caps, snapshot revocation, scripts and physical-device usability.
- [ ] Rehearse configuration-only migration without demo data. Bootstrap the real Owner and opening only under separate release authorization.
- [ ] Attach results to all 44 AT cases, a release rollback rehearsal, monitoring contacts and recorded production decision. Keep production disabled while a mandatory gate is open.

### Phase 13 verification record

At the handover checkpoint npm run lint, npm run typecheck, npm test, npm run build -- --webpack and npm run test:browser each returned exit 0. Node tests passed 6 unit, 11 service and 119 integration. Next generated 23/23 static pages. The isolated Chrome run took about 126.4 seconds and logged 136 guarded combinations and 126 responsive samples, with zero observed console errors, exceptions or hydration errors. The Node module-type warning remains. The standard Turbopack build was not requalified. No backend tests, migration, real notification, production authentication or deployment was executed.

The handover inventory uses the checked-in TypeScript program, actual page exports, service signatures, repository interfaces, storage adapters, locked package versions, report preset constants, existing tests and Phase 12 registers. The underlying QA inventory contains 44 requirements, 110 edge cases and 46 findings including historical fixes. Financial examples and current behavior are traceable to the checkpoint. All SQL, endpoint designs, delivery plans and deadlines are proposals for review.

### Provider references • verify again at implementation

[Supabase password authentication](https://supabase.com/docs/guides/auth/passwords) and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) inform the identity boundary in 04.

[PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) and [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control) support the proposals in 05 and 09.

[WebKit Home Screen push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) and [MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) inform the delivery design in 08. Verify current support on the intended devices.

**Handover status** • The accepted frontend is ready for developer review and backend planning. Backend implementation has not started. Acceptance of these documents and approval to operate real clinic cash are separate decisions.

### Review record to complete

Record the receiving developer, exact revision, environment and review date. Link the agreed schema and threat review, decision log, unresolved risks and first implementation gate. The Owner should record documentation acceptance separately from any instruction to begin backend work.
