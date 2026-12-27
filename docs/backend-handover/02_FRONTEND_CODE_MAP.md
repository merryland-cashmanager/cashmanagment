# 02  Frontend integration map

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](01_SYSTEM_ARCHITECTURE.md) / [Next](03_DATABASE_SCHEMA.md)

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
