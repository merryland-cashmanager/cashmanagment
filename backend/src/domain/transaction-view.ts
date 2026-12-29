import type { AdminSafeTransaction, EffectiveTransactionStatus, StaffSafeTransaction } from "@shared/types/transaction";
import type { TransactionRecord } from "../types/ledger";

const optional = <T>(value: T | null): T | undefined => value ?? undefined;

const receiptOf = (row: TransactionRecord) => (row.receipt ? { receiptAttachment: { ...row.receipt, transactionId: row.id } } : {});

/** A cash in or expense as its own author sees it. */
export function toOwnEntry(row: TransactionRecord, options: { canRequestCorrection: boolean }): StaffSafeTransaction {
  const request = row.latestRequest;
  return {
    id: row.id,
    referenceCode: row.referenceCode,
    businessDate: row.businessDate,
    createdAt: row.recordedAt,
    type: row.type === "expense" ? "expense" : "cash_in",
    amountPaise: row.amountPaise,
    departmentId: row.departmentId ?? "",
    departmentName: row.departmentName ?? "",
    categoryId: row.categoryId ?? "",
    categoryName: row.categoryName ?? "",
    isProvisionalCategory: row.isProvisionalCategory,
    collectionMode: optional(row.collectionMode),
    customerName: optional(row.customerName),
    consolidatedReference: optional(row.consolidatedReference),
    salesCount: optional(row.salesCount),
    purpose: optional(row.purpose),
    recipient: optional(row.recipient),
    ...receiptOf(row),
    remarks: optional(row.remarks),
    isCorrectedReplacement: row.entryRole === "replacement",
    isEligibleForCorrectionRequest: options.canRequestCorrection && request?.status !== "pending",
    latestCorrectionRequest: request && {
      requestId: request.id,
      referenceCode: request.referenceCode,
      status: request.status,
      requestedAt: request.requestedAt,
      resolvedAt: request.resolvedAt,
      reason: request.reason,
      ...(request.status === "rejected" && request.resolutionReason ? { resolutionReason: request.resolutionReason } : {}),
    },
  };
}

const FALLBACK_NAMES: Partial<Record<TransactionRecord["type"], { department: string; category: string }>> = {
  handover: { department: "Shared Counter", category: "Cash Handover" },
  adjustment: { department: "Shared Counter", category: "Signed Adjustment" },
};

export function getEffectiveStatus(row: Pick<TransactionRecord, "entryRole" | "isSuperseded">): EffectiveTransactionStatus {
  if (row.entryRole === "reversal") return "reversed";
  return row.isSuperseded ? "superseded" : "effective";
}

/** Any entry as the owner sees it, with its place in a correction. */
export function toAdminTransaction(row: TransactionRecord): AdminSafeTransaction {
  const fallback = FALLBACK_NAMES[row.type];
  const status = getEffectiveStatus(row);
  const correction = row.createdByCorrection ?? row.supersededBy;
  return {
    id: row.id,
    referenceCode: row.referenceCode,
    businessDate: row.businessDate,
    createdAt: row.recordedAt,
    type: row.type,
    amountPaise: row.amountPaise,
    actorUserId: row.actorId,
    actorName: row.actorName,
    departmentId: row.departmentId,
    departmentName: row.departmentName ?? fallback?.department ?? "",
    categoryId: row.categoryId,
    categoryName: row.categoryName ?? fallback?.category ?? "",
    ...(row.currentCategoryName && row.currentCategoryName !== row.categoryName ? { currentCategoryName: row.currentCategoryName } : {}),
    isProvisionalCategory: row.isProvisionalCategory,
    collectionMode: optional(row.collectionMode),
    customerName: optional(row.customerName),
    consolidatedReference: optional(row.consolidatedReference),
    salesCount: optional(row.salesCount),
    purpose: optional(row.purpose),
    recipient: optional(row.recipient),
    sourceReference: optional(row.handoverSourceName),
    handoverSourceType: optional(row.handoverSourceType),
    handoverSourceUserId: optional(row.handoverSourceUserId),
    receivedByUserId: optional(row.receivedById),
    receivedByName: optional(row.receivedByName),
    ...(row.type === "handover" ? { physicalReceiptConfirmed: true, physicalReceiptConfirmedAt: optional(row.physicalReceiptConfirmedAt) } : {}),
    linkedClosingId: row.closing?.id,
    adjustmentReason: optional(row.closing?.adjustmentReason ?? null),
    remarks: optional(row.remarks),
    backdateReason: optional(row.backdateReason),
    ...receiptOf(row),
    entryRole: row.entryRole,
    effectiveStatus: status,
    correctionOperationId: correction?.id,
    ...(row.entryRole === "reversal" ? { reversesTransactionId: row.original?.id, reversesReferenceCode: row.original?.referenceCode } : {}),
    ...(row.entryRole === "replacement" ? { replacesTransactionId: row.original?.id, replacesReferenceCode: row.original?.referenceCode } : {}),
    supersededByCorrectionId: row.supersededBy?.id,
    reversedByTransactionId: row.reversal?.id,
    reversedByReferenceCode: row.reversal?.referenceCode,
    replacedByTransactionId: row.replacement?.id,
    replacedByReferenceCode: row.replacement?.referenceCode,
    correctedByAdminName: correction?.correctedByName,
    pendingCorrectionRequestId: row.pendingRequest?.id,
    pendingCorrectionRequestRef: row.pendingRequest?.referenceCode,
    canAdminCorrect: status === "effective" && row.type !== "adjustment",
  };
}
