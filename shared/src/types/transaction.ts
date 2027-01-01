import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { MoneyAmount } from "@shared/types/money";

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

export interface CashInCommitResult {
  transaction: StaffSafeTransaction;
  sharedCounter: SharedCounterSnapshot;
  wasIdempotentReplay: boolean;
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

export interface HandoverCommitResult {
  transaction: AdminSafeTransaction;
  sharedCounter: SharedCounterSnapshot;
  wasIdempotentReplay: boolean;
}
