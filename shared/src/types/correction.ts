import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { ClosingLifecycleStage, ClosingStatus } from "@shared/types/closing";
import type { MoneyAmount } from "@shared/types/money";
import type { AdminSafeTransaction, CollectionMode, CorrectionKind, CorrectionRequestStatus, TransactionCorrectionFields } from "@shared/types/transaction";

export interface CorrectionRequest {
  id: string;
  referenceCode: string;
  originalTransactionId: string;
  originalTransactionRef: string;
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

export interface RejectCorrectionRequestInput {
  requestId: string;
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
  openedBusinessDate?: string;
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
