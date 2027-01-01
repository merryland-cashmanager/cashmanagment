import type { UserRole } from "@shared/types/auth";
import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { MoneyAmount } from "@shared/types/money";
import type { AdminSafeTransaction } from "@shared/types/transaction";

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
  previousOpeningPaise: MoneyAmount;
  reconciledOpeningPaise: MoneyAmount;
  deltaPaise: MoneyAmount;
  reason: string;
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
  /** Today's correction requests the owner hasn't answered. They should be settled before the count. */
  pendingCorrectionCount: number;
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
  /** Requests for the selected day. It can't be locked until these are approved or rejected. */
  pendingCorrectionCount: number;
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

export interface RequestClosingRecountInput {
  closingId: string;
  businessDate: string;
  reason: string;
  expectedRevisionNumber: number;
  idempotencyKey: string;
}

export interface VerifyAndLockClosingInput {
  closingId: string;
  businessDate: string;
  verifiedCashInput: string;
  verifiedDiffersReason?: string;
  adjustmentReason?: string;
  physicalCashVerified: boolean;
  reviewedExpectedPaise: MoneyAmount;
  reviewedRevisionNumber: number;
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
