# 06  Service and API contracts

CashTrack V5 • 1fb5d41 • [All chapters](../BACKEND_HANDOVER.md) / [Previous](05_FINANCIAL_BUSINESS_LOGIC.md) / [Next](07_CLOSING_AND_CORRECTIONS.md)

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
