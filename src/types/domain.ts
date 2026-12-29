import type { DepartmentCode, UserRole } from "./auth";
import type { MoneyAmount } from "./money";

export interface Department {
  id: string;
  code: DepartmentCode;
  name: string;
  description: string;
  active: boolean;
}

/**
 * Approved transaction types only.
 * Customer refunds and expense approval statuses are explicitly excluded.
 */
export type TransactionType =
  | "cash_in"
  | "expense"
  | "handover"
  | "adjustment";

export type CollectionMode = "individual" | "consolidated";

export type HandoverSourceType = "staff" | "shared_counter";

export interface HandoverSourceOption {
  key: string;
  sourceType: HandoverSourceType;
  staffUserId?: string;
  label: string;
  description: string;
}

export interface Category {
  id: string;
  departmentId: string;
  name: string;
  allowedTransactionTypes: readonly ("cash_in" | "expense")[];
  supportsConsolidatedCollection: boolean;
  active: boolean;
  /** True for provisional demo categories pending owner confirmation before production. */
  isProvisional?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryPermission {
  userId: string;
  categoryId: string;
  canCashIn: boolean;
  canExpense: boolean;
}

export interface AssignedCategorySummary extends Category {
  canCashIn: boolean;
  canExpense: boolean;
}

export type ReceiptMimeType = "image/jpeg" | "image/png" | "image/webp";

export interface ReceiptAttachmentMetadata {
  id: string;
  transactionId: string;
  fileName: string;
  mimeType: ReceiptMimeType;
  sizeBytes: number;
  storageKey: string;
  createdAt: string;
}

export interface StaffSafeReceiptAttachment {
  id: string;
  transactionId: string;
  fileName: string;
  mimeType: ReceiptMimeType;
  sizeBytes: number;
  createdAt: string;
}

export type TransactionEntryRole = "standard" | "reversal" | "replacement";

export type EffectiveTransactionStatus =
  | "effective"
  | "superseded"
  | "reversed";

export type CorrectionRequestStatus = "pending" | "corrected" | "rejected";

export type CorrectionKind = "reversal_and_replacement" | "reversal_only";

export interface TransactionCorrectionFields {
  amountPaise?: MoneyAmount;
  categoryId?: string;
  collectionMode?: CollectionMode;
  customerName?: string;
  consolidatedReference?: string;
  salesCount?: number;
  purpose?: string;
  recipient?: string;
  handoverSourceType?: HandoverSourceType;
  handoverSourceUserId?: string;
  sourceReference?: string;
  remarks?: string;
}

export interface CashTransaction {
  backdateReason?: string;
  id: string;
  referenceCode: string;
  businessDate: string;
  createdAt: string;
  type: TransactionType;
  /** Positive integer paise for standard/replacement; signed non-zero integer paise for adjustment or linked reversal. */
  amountPaise: MoneyAmount;
  actorUserId: string;
  departmentId: string | null;
  categoryId: string | null;
  collectionMode?: CollectionMode;
  customerName?: string;
  consolidatedReference?: string;
  salesCount?: number;
  purpose?: string;
  recipient?: string;
  receiptAttachment?: ReceiptAttachmentMetadata;
  sourceReference?: string;
  handoverSourceType?: HandoverSourceType;
  handoverSourceUserId?: string;
  receivedByUserId?: string;
  physicalReceiptConfirmed?: boolean;
  physicalReceiptConfirmedAt?: string;
  linkedClosingId?: string;
  adjustmentReason?: string;
  remarks?: string;
  /** Phase 09 append-only correction lineage metadata */
  entryRole?: TransactionEntryRole;
  correctionOperationId?: string;
  reversesTransactionId?: string;
  replacesTransactionId?: string;
  supersededByCorrectionId?: string;
  supersededAt?: string;
  correctedByAdminUserId?: string;
  /** Phase 11 transaction-time attribution snapshots so renames never rewrite history. */
  actorNameSnapshot?: string;
  departmentNameSnapshot?: string;
  categoryNameSnapshot?: string;
  handoverSourceNameSnapshot?: string;
}

export interface StaffCorrectionRequestStatusSummary {
  requestId: string;
  referenceCode: string;
  status: CorrectionRequestStatus;
  requestedAt: string;
  resolvedAt: string | null;
  reason: string;
  resolutionReason?: string;
}

/**
 * Staff-safe read-only transaction projection for current-day personal visibility only.
 */
export interface StaffSafeTransaction {
  id: string;
  referenceCode: string;
  businessDate: string;
  createdAt: string;
  type: "cash_in" | "expense";
  amountPaise: MoneyAmount;
  departmentId: string;
  departmentName: string;
  categoryId: string;
  categoryName: string;
  isProvisionalCategory: boolean;
  collectionMode?: CollectionMode;
  customerName?: string;
  consolidatedReference?: string;
  salesCount?: number;
  purpose?: string;
  recipient?: string;
  receiptAttachment?: StaffSafeReceiptAttachment;
  remarks?: string;
  isCorrectedReplacement?: boolean;
  isEligibleForCorrectionRequest?: boolean;
  latestCorrectionRequest?: StaffCorrectionRequestStatusSummary | null;
}

export interface SharedCounterSnapshot {
  businessDate: string;
  openingBalancePaise: MoneyAmount;
  totalCashInPaise: MoneyAmount;
  totalExpensesPaise: MoneyAmount;
  totalHandoversPaise: MoneyAmount;
  totalSignedAdjustmentsPaise: MoneyAmount;
  sharedCashBalancePaise: MoneyAmount;
  lastUpdatedAt: string | null;
  isProvisionalOpening: boolean;
}

export interface StaffPersonalSummary {
  businessDate: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  transactionCount: number;
  cashInCount: number;
  expenseCount: number;
}

export interface OperationalAlert {
  id: string;
  severity: "info" | "warning";
  title: string;
  message: string;
}

export type ClosingLifecycleStage =
  | "open"
  | "submitted"
  | "recount_required"
  | "locked";

export interface OperationalStatusSnapshot {
  businessDate: string;
  closingStatus: ClosingStatus;
  closingLifecycle: ClosingLifecycleStage;
  recountReason?: string | null;
  isSubmittedStale?: boolean;
  staleReason?: string | null;
  negativeExpectedBalance?: boolean;
  previousDayBusinessDate: string;
  previousDayUnresolved: boolean;
  isProvisionalOpening: boolean;
  statusSummary: string;
  safeAlerts: readonly OperationalAlert[];
}

export interface AdminSafeTransaction {
  backdateReason?: string;
  id: string;
  referenceCode: string;
  businessDate: string;
  createdAt: string;
  type: TransactionType;
  amountPaise: MoneyAmount;
  actorUserId: string;
  actorName: string;
  departmentId: string | null;
  departmentName: string;
  categoryId: string | null;
  categoryName: string;
  isProvisionalCategory: boolean;
  collectionMode?: CollectionMode;
  customerName?: string;
  consolidatedReference?: string;
  salesCount?: number;
  purpose?: string;
  recipient?: string;
  sourceReference?: string;
  handoverSourceType?: HandoverSourceType;
  handoverSourceUserId?: string;
  receivedByUserId?: string;
  receivedByName?: string;
  physicalReceiptConfirmed?: boolean;
  physicalReceiptConfirmedAt?: string;
  linkedClosingId?: string;
  adjustmentReason?: string;
  remarks?: string;
  receiptAttachment?: StaffSafeReceiptAttachment;
  entryRole?: TransactionEntryRole;
  effectiveStatus?: EffectiveTransactionStatus;
  correctionOperationId?: string;
  reversesTransactionId?: string;
  reversesReferenceCode?: string;
  replacesTransactionId?: string;
  replacesReferenceCode?: string;
  supersededByCorrectionId?: string;
  reversedByTransactionId?: string;
  reversedByReferenceCode?: string;
  replacedByTransactionId?: string;
  replacedByReferenceCode?: string;
  correctedByAdminName?: string;
  pendingCorrectionRequestId?: string;
  pendingCorrectionRequestRef?: string;
  canAdminCorrect?: boolean;
  /** Set when current catalog category display name differs from historical categoryNameSnapshot. */
  currentCategoryName?: string;
}

export interface AdminDepartmentSummary {
  departmentId: string;
  departmentCode: DepartmentCode;
  departmentName: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  netActivityPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
}

export interface AdminStaffSummary {
  userId: string;
  name: string;
  displayLabel: string;
  avatarInitials: string;
  departmentId: string | null;
  departmentName: string;
  active: boolean;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  lastTransactionAt: string | null;
}

export interface AdminCategorySummary {
  categoryId: string;
  categoryName: string;
  departmentId: string;
  departmentName: string;
  isProvisional: boolean;
  supportsCashIn: boolean;
  supportsExpense: boolean;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  consolidatedSalesCount: number;
}

export interface AdminOperationalStatusSnapshot
  extends OperationalStatusSnapshot {
  previousDayExpectedPaise: MoneyAmount | null;
  previousDayCountedPaise: MoneyAmount | null;
  todaySubmittedByName: string | null;
  todaySubmittedAt: string | null;
  todayVerifiedByName: string | null;
  todayVerifiedAt: string | null;
  outstandingClosingCount: number;
  outstandingClosingDates: readonly string[];
  pendingCorrectionCount?: number;
}

export interface DailyCashFlow {
  businessDate: string;
  cashInPaise: number;
  expensePaise: number;
  /** False when the ledger holds nothing for the day, which is not the same as zero. */
  hasRecords: boolean;
}

export interface AdminDashboardData {
  adminUser: {
    id: string;
    name: string;
    displayLabel: string;
  };
  businessDate: string;
  sharedCounter: SharedCounterSnapshot;
  departmentSummaries: readonly AdminDepartmentSummary[];
  staffSummaries: readonly AdminStaffSummary[];
  categorySummaries: readonly AdminCategorySummary[];
  weeklyFlow: readonly DailyCashFlow[];
  recentTransactions: readonly AdminSafeTransaction[];
  allTodayTransactionsCount: number;
  unreadNotificationCount: number;
  operationalStatus: AdminOperationalStatusSnapshot;
}

export interface AdminTodayActivityData {
  businessDate: string;
  sharedCounter: SharedCounterSnapshot;
  departments: readonly Department[];
  staffMembers: readonly { id: string; name: string; displayLabel: string }[];
  categories: readonly Category[];
  transactions: readonly AdminSafeTransaction[];
  operationalStatus: AdminOperationalStatusSnapshot;
}

export interface AdminNotificationDetailData {
  notification: Notification;
  linkedTransaction: AdminSafeTransaction | null;
  linkedTransactionMissing: boolean;
}

export interface AdminNotificationsOverview {
  unreadCount: number;
  totalCount: number;
  notifications: readonly Notification[];
}

export interface StaffDashboardData {
  user: {
    id: string;
    username: string;
    name: string;
    displayLabel: string;
  };
  department: Department | null;
  assignedCategories: readonly AssignedCategorySummary[];
  sharedCounter: SharedCounterSnapshot;
  personalSummary: StaffPersonalSummary;
  recentTransactions: readonly StaffSafeTransaction[];
  operationalStatus: OperationalStatusSnapshot;
}

export interface StaffTodayWorkspaceData {
  userId: string;
  businessDate: string;
  department: Department | null;
  assignedCategories: readonly AssignedCategorySummary[];
  personalSummary: StaffPersonalSummary;
  transactions: readonly StaffSafeTransaction[];
  operationalStatus: OperationalStatusSnapshot;
}

export type NotificationType =
  | "expense_recorded"
  | "closing_submitted"
  | "closing_overdue"
  | "closing_discrepancy"
  | "correction_requested";

export interface Notification {
  id: string;
  recipientUserId: string;
  eventId: string;
  type: NotificationType;
  title: string;
  message: string;
  actorName: string;
  actorUserId?: string;
  departmentId?: string;
  departmentName?: string;
  categoryId?: string;
  categoryName?: string;
  amountPaise?: MoneyAmount;
  purpose?: string;
  relatedTransactionId?: string;
  transactionRef?: string;
  correctionRequestId?: string;
  businessDate?: string;
  hasReceipt?: boolean;
  balanceSnapshotAtEventPaise?: MoneyAmount;
  createdAt: string;
  readAt: string | null;
}

export type ClosingStatus = "open" | "submitted" | "locked";

export interface ClosingSubmissionRevision {
  revisionNumber: number;
  submittedByUserId: string;
  submittedByName: string;
  submittedByRole: UserRole;
  submittedAt: string;
  expectedBalanceSnapshotPaise: MoneyAmount;
  actualCountedPaise: MoneyAmount;
  differencePaise: MoneyAmount;
  remarks?: string;
  recountReasonRequested?: string;
}

export interface ClosingRecountRequest {
  requestedByUserId: string;
  requestedByName: string;
  requestedAt: string;
  reason: string;
}

export interface ClosingOpeningReconciliation {
  reconciledAt: string;
  sourceClosingDate: string;
  sourceClosingId: string;
  previousOpeningPaise: MoneyAmount;
  reconciledOpeningPaise: MoneyAmount;
  deltaPaise: MoneyAmount;
  reason: string;
  staleLaterSubmissionFlagged?: boolean;
}

export interface ClosingCounterSnapshotTotals {
  openingBalancePaise: MoneyAmount;
  totalCashInPaise: MoneyAmount;
  totalExpensesPaise: MoneyAmount;
  totalHandoversPaise: MoneyAmount;
  totalSignedAdjustmentsPaise: MoneyAmount;
}

export interface DailyClosing {
  id: string;
  businessDate: string;
  version: number;
  status: ClosingStatus;
  openingBalancePaise: MoneyAmount;
  expectedClosingPaise: MoneyAmount;
  actualCountedPaise: MoneyAmount | null;
  differencePaise: MoneyAmount | null;
  adjustmentPaise: MoneyAmount | null;
  adjustmentReason?: string;
  submittedByUserId: string | null;
  submittedAt: string | null;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  remarks?: string;
  recountRequested?: boolean;
  recountRequest?: ClosingRecountRequest | null;
  submissionRevisions?: readonly ClosingSubmissionRevision[];
  currentRevisionNumber?: number;
  staleExpectedBalanceFlag?: boolean;
  staleReason?: string;
  snapshotTotals?: ClosingCounterSnapshotTotals;
  verifiedCountPaise?: MoneyAmount | null;
  verifiedDifferencePaise?: MoneyAmount | null;
  verifiedPhysicalCashConfirmed?: boolean;
  verifiedCountOverrideReason?: string;
  adjustmentTransactionId?: string | null;
  adjustmentReferenceCode?: string | null;
  finalClosingBalancePaise?: MoneyAmount | null;
  openingReconciliation?: ClosingOpeningReconciliation | null;
  submissionIdempotencyKey?: string;
  finalizationIdempotencyKey?: string;
}

export type AuditEventType =
  | "login"
  | "logout"
  | "session_revoked"
  | "access_denied"
  | "cash_in_created"
  | "expense_created"
  | "handover_created"
  | "closing_submitted"
  | "closing_recount_requested"
  | "closing_resubmitted"
  | "closing_verified_locked"
  | "closing_adjustment_created"
  | "opening_balance_reconciled"
  | "correction_requested"
  | "correction_request_rejected"
  | "correction_committed"
  | "reversal_created"
  | "replacement_created"
  | "staff_account_created"
  | "staff_details_updated"
  | "staff_password_reset"
  | "staff_activated"
  | "staff_deactivated"
  | "staff_department_changed"
  | "staff_categories_updated"
  | "category_created"
  | "category_updated"
  | "category_activated"
  | "category_deactivated";

export interface AuditEvent {
  id: string;
  eventType: AuditEventType;
  entityType:
    | "session"
    | "transaction"
    | "closing"
    | "correction_request"
    | "correction_operation"
    | "staff_account"
    | "category";
  entityId: string;
  entityReferenceCode?: string;
  businessDate: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  occurredAt: string;
  action: string;
  summary: string;
  reason?: string;
  beforeValues?: Record<string, unknown>;
  afterValues?: Record<string, unknown>;
  relatedTransactionIds?: readonly string[];
  relatedTransactionRefs?: readonly string[];
  correctionRequestId?: string;
  correctionOperationId?: string;
  closingId?: string;
  correlationId?: string;
}

export interface CorrectionRequest {
  id: string;
  referenceCode: string;
  originalTransactionId: string;
  originalTransactionRef: string;
  originalFingerprint: string;
  requestedByUserId: string;
  requestedByName: string;
  departmentId: string | null;
  businessDate: string;
  transactionType: "cash_in" | "expense";
  kind: CorrectionKind;
  originalSnapshot: TransactionCorrectionFields & {
    amountPaise: MoneyAmount;
    categoryName: string;
    collectionMode?: CollectionMode;
  };
  proposedChanges: TransactionCorrectionFields;
  proposedCategoryName?: string;
  reason: string;
  status: CorrectionRequestStatus;
  requestedAt: string;
  resolvedByUserId?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  resolutionReason?: string;
  correctionOperationId?: string;
  notificationId?: string | null;
  idempotencyKey?: string;
}

export interface CorrectionOperation {
  appliedFields?: TransactionCorrectionFields;
  id: string;
  referenceCode: string;
  kind: CorrectionKind;
  businessDate: string;
  originalTransactionId: string;
  originalTransactionRef: string;
  reversalTransactionId: string;
  reversalTransactionRef: string;
  replacementTransactionId: string | null;
  replacementTransactionRef: string | null;
  correctionRequestId: string | null;
  originalActorUserId: string;
  correctedByUserId: string;
  correctedByName: string;
  reason: string;
  netBalanceDeltaPaise: MoneyAmount;
  createdAt: string;
  idempotencyKey: string;
}

export interface HistoricalCorrectionImpactPreview {
  isLockedHistoricalDate: boolean;
  businessDate: string;
  verifiedClosingBalancePaise: MoneyAmount | null;
  existingClosingAdjustmentPaise: MoneyAmount | null;
  proposedNetAccountingDeltaPaise: MoneyAmount;
  verifiedPhysicalCashPreservedPaise: MoneyAmount | null;
  subsequentOpenedDates: readonly string[];
  subsequentSubmittedDates: readonly string[];
  subsequentLockedDates: readonly string[];
  policyBlocked: boolean;
  policyBlockReason: string | null;
}

export interface CorrectionImpactPreview {
  reviewRevision: string;
  downstreamBlockReason?: string;
  originalTransaction: AdminSafeTransaction;
  kind: CorrectionKind;
  isEligible: boolean;
  eligibilityBlockReason: string | null;
  closingStatus: ClosingStatus;
  closingLifecycle: ClosingLifecycleStage;
  reversalDeltaPaise: MoneyAmount;
  replacementDeltaPaise: MoneyAmount;
  netBalanceDeltaPaise: MoneyAmount;
  currentDayExpectedBalancePaise: MoneyAmount;
  projectedDayBalancePaise: MoneyAmount;
  negativeBalanceBlocked: boolean;
  affectedCategorySummary: string;
  affectedStaffOrDepartmentSummary: string;
  historicalImpact: HistoricalCorrectionImpactPreview | null;
}

export type ServiceErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "invalid_input"
  | "not_found"
  | "duplicate_reference"
  | "duplicate_submission"
  | "insufficient_balance"
  | "receipt_storage_failed"
  | "closed_day"
  | "policy_blocked"
  | "date_rollover"
  | "conflict"
  | "unavailable";

export interface ServiceError {
  code: ServiceErrorCode;
  message: string;
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ServiceError };

export interface CreateCashInInput {
  departmentId?: string;
  businessDate?: string;
  backdateReason?: string;
  previewRevision?: string;
  categoryId: string;
  collectionMode: CollectionMode;
  amountInput: string;
  customerName?: string;
  consolidatedReference?: string;
  salesCountInput?: string;
  confirmNoOverlap?: boolean;
  remarks?: string;
  openedBusinessDate: string;
  idempotencyKey: string;
}

export interface CreateCashInRecordPayload {
  actorSignedInAt: string;
  openedBusinessDate: string;
  backdateReason?: string;
  previewRevision?: string;
  actorUserId: string;
  actorName?: string;
  departmentId: string;
  categoryId: string;
  businessDate: string;
  amountPaise: MoneyAmount;
  collectionMode: CollectionMode;
  customerName?: string;
  consolidatedReference?: string;
  salesCount?: number;
  remarks?: string;
  idempotencyKey: string;
}

export interface CashInCommitResult {
  transaction: StaffSafeTransaction;
  sharedCounter: SharedCounterSnapshot;
  wasIdempotentReplay: boolean;
}

export interface StagedReceiptInput {
  attachmentId: string;
  fileName: string;
  mimeType: ReceiptMimeType;
  sizeBytes: number;
  blob: Blob;
  createdAt: string;
}

export interface CreateExpenseInput {
  departmentId?: string;
  businessDate?: string;
  backdateReason?: string;
  previewRevision?: string;
  categoryId: string;
  amountInput: string;
  purpose: string;
  recipient?: string;
  remarks?: string;
  receiptFile?: File | null;
  openedBusinessDate: string;
  idempotencyKey: string;
}

export interface CreateExpenseRecordPayload {
  actorSignedInAt: string;
  openedBusinessDate: string;
  backdateReason?: string;
  previewRevision?: string;
  transactionId: string;
  actorUserId: string;
  actorName: string;
  departmentId: string;
  departmentName: string;
  categoryId: string;
  categoryName: string;
  recipientAdminUserId: string;
  businessDate: string;
  amountPaise: MoneyAmount;
  purpose: string;
  recipient?: string;
  remarks?: string;
  receiptAttachment?: ReceiptAttachmentMetadata;
  idempotencyKey: string;
}

export interface ExpenseCommitResult {
  transaction: StaffSafeTransaction;
  sharedCounter: SharedCounterSnapshot;
  notificationCreated: boolean;
  notificationId: string | null;
  wasIdempotentReplay: boolean;
}

export interface CreateHandoverInput {
  businessDate?: string;
  reviewedBalancePaise?: number;
  amountInput: string;
  sourceKey: string;
  remarks?: string;
  physicalReceiptConfirmed: boolean;
  openedBusinessDate: string;
  idempotencyKey: string;
}

export interface CreateHandoverRecordPayload {
  reviewedBalancePaise?: number;
  transactionId: string;
  actorUserId: string;
  receivedByUserId: string;
  businessDate: string;
  amountPaise: MoneyAmount;
  handoverSourceType: HandoverSourceType;
  handoverSourceUserId?: string;
  sourceReference: string;
  physicalReceiptConfirmed: true;
  physicalReceiptConfirmedAt: string;
  remarks?: string;
  idempotencyKey: string;
}

export interface HandoverCommitResult {
  transaction: AdminSafeTransaction;
  sharedCounter: SharedCounterSnapshot;
  wasIdempotentReplay: boolean;
}

export interface AdminHandoverWorkspaceData {
  adminUser: {
    id: string;
    name: string;
    displayLabel: string;
  };
  businessDate: string;
  sharedCounter: SharedCounterSnapshot;
  operationalStatus: AdminOperationalStatusSnapshot;
  sourceOptions: readonly HandoverSourceOption[];
  todayHandovers: readonly AdminSafeTransaction[];
  todayHandoverCount: number;
  todayHandoverTotalPaise: MoneyAmount;
}

export interface StaffClosingSubmissionSummary {
  revisionNumber: number;
  submittedByName: string;
  submittedAt: string;
  expectedBalanceSnapshotPaise: MoneyAmount;
  actualCountedPaise: MoneyAmount;
  differencePaise: MoneyAmount;
  remarks?: string;
}

export interface StaffClosingWorkspaceData {
  user: {
    id: string;
    name: string;
    displayLabel: string;
  };
  businessDate: string;
  sharedCounter: SharedCounterSnapshot;
  operationalStatus: OperationalStatusSnapshot;
  closingLifecycle: ClosingLifecycleStage;
  closingStatus: ClosingStatus;
  currentSubmission: StaffClosingSubmissionSummary | null;
  recountRequest: {
    requestedByName: string;
    requestedAt: string;
    reason: string;
  } | null;
  finalSummary: {
    verifiedCountPaise: MoneyAmount;
    finalClosingBalancePaise: MoneyAmount;
    verifiedAt: string | null;
  } | null;
  submissionCount: number;
}

export interface AdminClosingRecordView {
  closing: DailyClosing;
  lifecycle: ClosingLifecycleStage;
  counterSnapshot: SharedCounterSnapshot;
  submittedByName: string | null;
  verifiedByName: string | null;
  linkedAdjustment: AdminSafeTransaction | null;
  negativeExpectedBalance: boolean;
  blockingEarlierDates: readonly string[];
  canFinalizeChronologically: boolean;
  isMissedUnclosedDay: boolean;
  nextCarryForwardDate: string;
  nextCarryForwardPreviewPaise: MoneyAmount | null;
}

export interface AdminClosingWorkspaceData {
  adminUser: {
    id: string;
    name: string;
    displayLabel: string;
  };
  currentBusinessDate: string;
  selectedBusinessDate: string;
  selectedRecord: AdminClosingRecordView;
  outstandingDates: readonly string[];
  outstandingRecords: readonly {
    businessDate: string;
    lifecycle: ClosingLifecycleStage;
    expectedClosingPaise: MoneyAmount;
    actualCountedPaise: MoneyAmount | null;
    isProvisional: boolean;
    staleExpectedBalanceFlag: boolean;
  }[];
  operationalStatus: AdminOperationalStatusSnapshot;
}

export interface SubmitClosingInput {
  targetBusinessDate?: string;
  actualCashInput: string;
  remarks?: string;
  physicalCountConfirmed: boolean;
  reviewedExpectedPaise: MoneyAmount;
  openedBusinessDate: string;
  idempotencyKey: string;
}

export interface SubmitClosingRecordPayload {
  openedBusinessDate: string;
  closingId: string;
  businessDate: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  recipientAdminUserId: string | null;
  actualCountedPaise: MoneyAmount;
  expectedBalanceSnapshotPaise: MoneyAmount;
  openingBalancePaise: MoneyAmount;
  snapshotTotals: ClosingCounterSnapshotTotals;
  remarks?: string;
  idempotencyKey: string;
  notificationId: string;
}

export interface RequestClosingRecountInput {
  businessDate: string;
  reason: string;
  expectedRevisionNumber: number;
  idempotencyKey: string;
}

export interface RequestClosingRecountPayload {
  businessDate: string;
  adminUserId: string;
  adminName: string;
  reason: string;
  expectedRevisionNumber: number;
  idempotencyKey: string;
}

export interface VerifyAndLockClosingInput {
  businessDate: string;
  verifiedCashInput: string;
  verifiedDiffersReason?: string;
  adjustmentReason?: string;
  physicalCashVerified: boolean;
  reviewedExpectedPaise: MoneyAmount;
  reviewedRevisionNumber: number;
  idempotencyKey: string;
}

export interface VerifyAndLockClosingPayload {
  businessDate: string;
  adminUserId: string;
  adminName: string;
  verifiedCountPaise: MoneyAmount;
  reviewedExpectedPaise: MoneyAmount;
  reviewedRevisionNumber: number;
  verifiedDiffersReason?: string;
  adjustmentReason?: string;
  adjustmentTransactionId: string;
  idempotencyKey: string;
}

export interface ClosingSubmissionResult {
  closing: DailyClosing;
  lifecycle: ClosingLifecycleStage;
  sharedCounter: SharedCounterSnapshot;
  notificationCreated: boolean;
  wasIdempotentReplay: boolean;
}

export interface ClosingFinalizationResult {
  closing: DailyClosing;
  sharedCounter: SharedCounterSnapshot;
  adjustmentTransaction: AdminSafeTransaction | null;
  affectedCarryForwardDates: readonly string[];
  wasIdempotentReplay: boolean;
}

export type HistoryDatePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "this_month"
  | "custom";

export type HistoryTransactionTypeFilter =
  | "all"
  | TransactionType
  | "correction_related";

export type HistoryCorrectionStatusFilter =
  | "all"
  | "effective"
  | "corrected"
  | "reversed"
  | "superseded"
  | "pending_request";

export interface AdminHistoryTransactionFilters {
  datePreset: HistoryDatePreset;
  fromDate: string;
  toDate: string;
  typeFilter: HistoryTransactionTypeFilter;
  departmentId: string;
  categoryId: string;
  actorUserId: string;
  correctionStatus: HistoryCorrectionStatusFilter;
  searchQuery: string;
  page: number;
  pageSize: number;
}

export interface AdminHistoryEffectiveSummary {
  effectiveCount: number;
  rawAuditCount: number;
  effectiveCashInPaise: MoneyAmount;
  effectiveExpensePaise: MoneyAmount;
  effectiveHandoverPaise: MoneyAmount;
  effectiveAdjustmentPaise: MoneyAmount;
  correctionLinkedCount: number;
}

export interface AdminHistoryTransactionsResult {
  currentBusinessDate: string;
  liveSharedCounter: SharedCounterSnapshot;
  resolvedFromDate: string;
  resolvedToDate: string;
  departments: readonly Department[];
  categories: readonly Category[];
  staffMembers: readonly { id: string; name: string; displayLabel: string }[];
  transactions: readonly AdminSafeTransaction[];
  totalMatchedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  effectiveSummary: AdminHistoryEffectiveSummary;
}

export interface AdminClosingHistoryResult {
  currentBusinessDate: string;
  records: readonly AdminClosingRecordView[];
}

export interface AdminAuditTrailFilters {
  datePreset: HistoryDatePreset;
  fromDate: string;
  toDate: string;
  actorUserId: string;
  eventType: "all" | AuditEventType;
  searchQuery: string;
  page: number;
  pageSize: number;
}

export interface AdminAuditTrailResult {
  currentBusinessDate: string;
  resolvedFromDate: string;
  resolvedToDate: string;
  events: readonly AuditEvent[];
  totalMatchedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  actors: readonly { id: string; name: string; role: UserRole }[];
}

export interface StaffCorrectionRequestInput {
  transactionId: string;
  kind: CorrectionKind;
  amountInput?: string;
  categoryId?: string;
  customerName?: string;
  consolidatedReference?: string;
  salesCountInput?: string;
  purpose?: string;
  recipient?: string;
  remarks?: string;
  reason: string;
  openedBusinessDate: string;
  idempotencyKey: string;
}

export interface CreateCorrectionRequestPayload {
  requestId: string;
  notificationId: string;
  recipientAdminUserId: string | null;
  originalTransactionId: string;
  requestedByUserId: string;
  requestedByName: string;
  departmentId: string | null;
  businessDate: string;
  transactionType: "cash_in" | "expense";
  kind: CorrectionKind;
  proposedChanges: TransactionCorrectionFields;
  proposedCategoryName?: string;
  reason: string;
  idempotencyKey: string;
}

export interface RejectCorrectionRequestInput {
  requestId: string;
  reason: string;
  idempotencyKey: string;
}

export interface RejectCorrectionRequestPayload {
  requestId: string;
  adminUserId: string;
  adminName: string;
  reason: string;
  idempotencyKey: string;
}

export interface PreviewCorrectionInput {
  originalTransactionId: string;
  kind: CorrectionKind;
  amountInput?: string;
  categoryId?: string;
  customerName?: string;
  consolidatedReference?: string;
  salesCountInput?: string;
  purpose?: string;
  recipient?: string;
  handoverSourceKey?: string;
  remarks?: string;
}

export interface CommitAdminCorrectionInput extends PreviewCorrectionInput {
  reviewRevision?: string;
  reason: string;
  requestId?: string;
  expectedOriginalUpdatedFingerprint?: string;
  openedBusinessDate?: string;
  idempotencyKey: string;
}

export interface CommitCorrectionRecordPayload {
  reviewRevision?: string;
  operationId: string;
  reversalTransactionId: string;
  replacementTransactionId: string | null;
  originalTransactionId: string;
  expectedFingerprint: string;
  kind: CorrectionKind;
  adminUserId: string;
  adminName: string;
  reason: string;
  correctedFields: TransactionCorrectionFields;
  requestId?: string;
  idempotencyKey: string;
}

export interface CommitCorrectionResult {
  operation: CorrectionOperation;
  originalTransaction: AdminSafeTransaction;
  reversalTransaction: AdminSafeTransaction;
  replacementTransaction: AdminSafeTransaction | null;
  sharedCounter: SharedCounterSnapshot;
  resolvedRequestId: string | null;
  wasIdempotentReplay: boolean;
}

export interface AdminCorrectionRequestsResult {
  currentBusinessDate: string;
  requests: readonly CorrectionRequest[];
  pendingCount: number;
  staffMembers: readonly { id: string; name: string; displayLabel: string }[];
}

export interface ReportLedgerSnapshot {
  snapshotRevisionId: string;
  capturedAt: string;
  seededBusinessDate: string;
  openingBalanceByDate: Readonly<Record<string, MoneyAmount>>;
  closingsByDate: Readonly<Record<string, DailyClosing>>;
  transactions: readonly CashTransaction[];
  correctionRequests: readonly CorrectionRequest[];
  correctionOperations: readonly CorrectionOperation[];
  auditEvents: readonly AuditEvent[];
}

export type ReportType =
  | "complete_financial"
  | "cash_collection"
  | "expense"
  | "balance_on_hand"
  | "handover"
  | "department"
  | "category"
  | "staff"
  | "daily_closing"
  | "custom";

export type ReportSectionId =
  | "global_financial_summary"
  | "cash_in_summary"
  | "cash_in_details"
  | "expense_summary"
  | "expense_details"
  | "handover_summary"
  | "handover_details"
  | "signed_adjustments"
  | "department_breakdown"
  | "category_breakdown"
  | "staff_breakdown"
  | "daily_closing_details"
  | "correction_summary"
  | "correction_audit_details";

export type ReportDetailLevel =
  | "summary_only"
  | "detailed_only"
  | "summary_and_details";

export interface ReportDateRange {
  preset: HistoryDatePreset;
  fromDate?: string;
  toDate?: string;
}

export type ReportTransactionTypeFilter = "all" | TransactionType;

export interface ReportFilters {
  departmentId: string;
  categoryId: string;
  actorUserId: string;
  transactionType: ReportTransactionTypeFilter;
}

export interface ReportConfiguration {
  reportType: ReportType;
  dateRange: ReportDateRange;
  filters: ReportFilters;
  detailLevel: ReportDetailLevel;
  selectedSections: readonly ReportSectionId[];
}

export interface ReportPreset {
  id: ReportType;
  label: string;
  shortLabel: string;
  description: string;
  defaultDetailLevel: ReportDetailLevel;
  defaultTransactionType: ReportTransactionTypeFilter;
  defaultSummarySections: readonly ReportSectionId[];
  defaultDetailSections: readonly ReportSectionId[];
}

export interface ReportFilterOptionItem {
  historicalDepartmentIds?: readonly string[];
  id: string;
  label: string;
  departmentId?: string | null;
  active?: boolean;
  isProvisional?: boolean;
  allowedTransactionTypes?: readonly ("cash_in" | "expense")[];
}

export interface ReportBuilderOptions {
  currentBusinessDate: string;
  currentLedgerRevisionId: string;
  presets: readonly ReportPreset[];
  departments: readonly ReportFilterOptionItem[];
  categories: readonly ReportFilterOptionItem[];
  staffMembers: readonly ReportFilterOptionItem[];
  earliestCoveredDate: string | null;
}

export interface ReportWarning {
  code:
    | "provisional_opening"
    | "unresolved_closing"
    | "coverage_unavailable"
    | "filtered_scope"
    | "empty_results"
    | "unsupported_characters"
    | "policy_note";
  severity: "info" | "warning";
  title: string;
  message: string;
}

export interface ReportFinancialSummary {
  periodOpeningAvailable: boolean;
  periodOpeningBalancePaise: MoneyAmount | null;
  earliestCoveredDate: string | null;
  globalCashInPaise: MoneyAmount;
  globalCashInCount: number;
  globalConsolidatedSalesCount: number;
  globalExpensePaise: MoneyAmount;
  globalExpenseCount: number;
  globalHandoverPaise: MoneyAmount;
  globalHandoverCount: number;
  globalSignedAdjustmentsPaise: MoneyAmount;
  globalAdjustmentCount: number;
  periodEndingAvailable: boolean;
  periodEndingBalancePaise: MoneyAmount | null;
  periodEndingLabel: string;
  isEndingVerified: boolean;
  isProvisionalOpening: boolean;
  isProvisionalChain: boolean;
  verifiedToDateClosingBalancePaise: MoneyAmount | null;
  toDateClosingLifecycle: ClosingLifecycleStage | "no_record";
}

export interface ReportFilteredActivitySummary {
  hasActiveFilters: boolean;
  effectiveTransactionCount: number;
  cashInTotalPaise: MoneyAmount;
  cashInCount: number;
  cashInIndividualTotalPaise: MoneyAmount;
  cashInIndividualCount: number;
  cashInConsolidatedTotalPaise: MoneyAmount;
  cashInConsolidatedCount: number;
  consolidatedSalesCount: number;
  expenseTotalPaise: MoneyAmount;
  expenseCount: number;
  handoverTotalPaise: MoneyAmount;
  handoverCount: number;
  signedAdjustmentsTotalPaise: MoneyAmount;
  adjustmentCount: number;
  netActivityPaise: MoneyAmount;
}

export interface ReportTransactionRow {
  id: string;
  referenceCode: string;
  businessDate: string;
  createdAt: string;
  type: TransactionType;
  amountPaise: MoneyAmount;
  actorUserId: string;
  actorName: string;
  departmentId: string | null;
  departmentName: string;
  categoryId: string | null;
  categoryName: string;
  isProvisionalCategory: boolean;
  collectionMode?: CollectionMode;
  customerName?: string;
  consolidatedReference?: string;
  salesCount?: number;
  purpose?: string;
  recipient?: string;
  hasReceipt: boolean;
  sourceReference?: string;
  handoverSourceType?: HandoverSourceType;
  handoverSourceUserId?: string;
  handoverTransferLabel?: string;
  receivedByName?: string;
  adjustmentReason?: string;
  linkedClosingId?: string;
  remarks?: string;
  entryRole: TransactionEntryRole;
  replacesReferenceCode?: string;
  correctedByAdminName?: string;
}

export interface ReportDepartmentSummary {
  departmentId: string;
  departmentName: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  netActivityPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  totalCount: number;
}

export interface ReportCategorySummary {
  categoryId: string;
  categoryName: string;
  departmentId: string;
  departmentName: string;
  classificationLabel: string;
  isProvisional: boolean;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  consolidatedSalesCount: number;
}

export interface ReportStaffSummary {
  userId: string;
  staffName: string;
  departmentId: string | null;
  departmentName: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  netActivityPaise: MoneyAmount;
}

export interface ReportClosingRow {
  businessDate: string;
  openingBalanceAvailable: boolean;
  openingBalancePaise: MoneyAmount | null;
  cashInPaise: MoneyAmount;
  expensePaise: MoneyAmount;
  handoverPaise: MoneyAmount;
  existingAdjustmentsBeforeClosingPaise: MoneyAmount;
  expectedBeforeAdjustmentPaise: MoneyAmount | null;
  submittedCountPaise: MoneyAmount | null;
  verifiedCountPaise: MoneyAmount | null;
  closingDifferencePaise: MoneyAmount | null;
  closingAdjustmentPaise: MoneyAmount | null;
  finalVerifiedBalancePaise: MoneyAmount | null;
  endingLedgerBalancePaise: MoneyAmount | null;
  lifecycle: ClosingLifecycleStage | "no_record";
  statusLabel: string;
  isProvisional: boolean;
  submittedByName: string | null;
  verifiedByName: string | null;
  lockedAt: string | null;
  hasRecordedActivity: boolean;
}

export interface ReportCorrectionSummary {
  committedOperationCount: number;
  reversalAndReplacementCount: number;
  reversalOnlyCount: number;
  pendingRequestCount: number;
  rejectedRequestCount: number;
  totalNetBalanceDeltaPaise: MoneyAmount;
}

export interface ReportCorrectionRow {
  operationId: string;
  referenceCode: string;
  kind: CorrectionKind;
  originalTransactionId: string;
  originalTransactionRef: string;
  originalBusinessDate: string;
  correctionTimestamp: string;
  originalAmountPaise: MoneyAmount;
  correctedAmountPaise: MoneyAmount | null;
  netBalanceDeltaPaise: MoneyAmount;
  originalActorName: string;
  correctingAdminName: string;
  reason: string;
  reversalTransactionRef: string;
  replacementTransactionRef: string | null;
}

export interface ReportCorrectionRequestSummaryRow {
  requestId: string;
  referenceCode: string;
  originalTransactionRef: string;
  businessDate: string;
  requestedByName: string;
  kind: CorrectionKind;
  status: CorrectionRequestStatus;
  requestedAt: string;
  reason: string;
  resolutionReason?: string;
}

export interface ReportData {
  reportId: string;
  snapshotRevisionId: string;
  generatedAt: string;
  generatedByAdminId: string;
  generatedByAdminName: string;
  currentBusinessDate: string;
  configuration: ReportConfiguration;
  presetLabel: string;
  reportTitle: string;
  resolvedFromDate: string;
  resolvedToDate: string;
  appliedFilterLabels: {
    department: string;
    category: string;
    staff: string;
    transactionType: string;
  };
  warnings: readonly ReportWarning[];
  globalSummary: ReportFinancialSummary;
  filteredSummary: ReportFilteredActivitySummary;
  cashInRows: readonly ReportTransactionRow[];
  expenseRows: readonly ReportTransactionRow[];
  handoverRows: readonly ReportTransactionRow[];
  adjustmentRows: readonly ReportTransactionRow[];
  departmentSummaries: readonly ReportDepartmentSummary[];
  categorySummaries: readonly ReportCategorySummary[];
  staffSummaries: readonly ReportStaffSummary[];
  closingRows: readonly ReportClosingRow[];
  missingClosingDatesCount: number;
  correctionSummary: ReportCorrectionSummary;
  correctionRows: readonly ReportCorrectionRow[];
  uncommittedCorrectionRequests: readonly ReportCorrectionRequestSummaryRow[];
  hasUnsupportedPdfCharacters: boolean;
  totalDetailRowsCount: number;
  suggestedFileName: string;
}

export interface ReportGenerationResult {
  report: ReportData;
  isEmptyActivity: boolean;
}

// ---------------------------------------------------------------------------
// Phase 11 — Staff, Category & Access Management Domain Contracts
// ---------------------------------------------------------------------------

export type AccountStatus = "active" | "inactive";

export type CatalogRevision = number;

export type CategoryUsageOption = "cash_in" | "expense" | "both";

export type CategoryUsageFilter = "all" | CategoryUsageOption;

export interface StaffCategoryAssignment {
  categoryId: string;
  canCashIn: boolean;
  canExpense: boolean;
}

export interface StaffAccountInput {
  name: string;
  username: string;
  initialPassword: string;
  confirmPassword: string;
  departmentId: string;
  categoryAssignments: readonly StaffCategoryAssignment[];
  active?: boolean;
}

export interface StaffAccountUpdate {
  userId: string;
  name: string;
  username: string;
  departmentId: string;
  categoryAssignments: readonly StaffCategoryAssignment[];
  confirmDepartmentChange?: boolean;
  expectedUpdatedAt?: string | null;
  expectedCatalogRevision?: CatalogRevision;
}

export interface StaffPasswordResetInput {
  userId: string;
  newPassword: string;
  confirmPassword: string;
  confirmed: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface StaffActivationInput {
  userId: string;
  active: boolean;
  confirmed: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface CategoryCreateInput {
  name: string;
  departmentId: string;
  usage: CategoryUsageOption;
  supportsConsolidatedCollection?: boolean;
  active?: boolean;
  isProvisional?: boolean;
}

export interface CategoryUpdateInput {
  categoryId: string;
  name: string;
  departmentId?: string;
  usage: CategoryUsageOption;
  confirmedAccessImpact?: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface CategoryActivationInput {
  categoryId: string;
  active: boolean;
  confirmed: boolean;
  expectedCatalogRevision?: CatalogRevision;
}

export interface StaffDirectoryEntry {
  id: string;
  username: string;
  name: string;
  displayLabel: string;
  role: "staff";
  departmentId: string;
  departmentName: string;
  active: boolean;
  status: AccountStatus;
  avatarInitials: string;
  createdAt?: string;
  updatedAt?: string;
  createdByAdminId?: string;
  sessionVersion: number;
  assignedCategories: readonly AssignedCategorySummary[];
  /** True if account has at least one active assigned category supporting Cash In or Expense. */
  hasUsableCashInCategory: boolean;
  hasUsableExpenseCategory: boolean;
  historicalTransactionCount: number;
}

export interface CategoryDirectoryEntry {
  id: string;
  departmentId: string;
  departmentName: string;
  name: string;
  allowedTransactionTypes: readonly ("cash_in" | "expense")[];
  usage: CategoryUsageOption;
  supportsConsolidatedCollection: boolean;
  active: boolean;
  status: AccountStatus;
  isProvisional: boolean;
  assignedStaffCount: number;
  activeAssignedStaffCount: number;
  /** Staff who currently use this category and would lose coverage for Cash In or Expense if deactivated/restricted. */
  staffAtRiskIfDisabledNames: readonly string[];
  historicalTransactionCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffManagementWorkspaceData {
  catalogRevision: CatalogRevision;
  departments: readonly Department[];
  categories: readonly Category[];
  staffEntries: readonly StaffDirectoryEntry[];
  totalStaffCount: number;
  activeStaffCount: number;
  inactiveStaffCount: number;
  /** Provisional operational scale note: baseline clinic demo uses 2 Staff; additional Staff accounts are provisional pending owner confirmation. */
  provisionalAccountScaleLimitNote: string;
}

export interface CategoryManagementWorkspaceData {
  catalogRevision: CatalogRevision;
  departments: readonly Department[];
  categories: readonly CategoryDirectoryEntry[];
  totalCategoryCount: number;
  activeCategoryCount: number;
  inactiveCategoryCount: number;
  staffEntries: readonly StaffDirectoryEntry[];
}

export type AccessManagementErrorCode =
  | "unauthorized"
  | "session_invalidated"
  | "validation_error"
  | "duplicate_username"
  | "duplicate_category"
  | "not_found"
  | "admin_account_protected"
  | "department_change_requires_confirmation"
  | "category_department_locked"
  | "usage_change_requires_confirmation"
  | "stale_revision"
  | "credential_unavailable"
  | "storage_failure";
