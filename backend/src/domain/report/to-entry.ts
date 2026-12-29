import type { ReportEntry } from "../../types/report";
import type { TransactionRecord } from "../../types/ledger";

/** A stored entry in the shape the report builder reads. Receipts are only counted, never located. */
export function toReportEntry(row: TransactionRecord, correctedById: string | undefined): ReportEntry {
  const optional = <T>(value: T | null) => value ?? undefined;
  return {
    id: row.id,
    referenceCode: row.referenceCode,
    businessDate: row.businessDate,
    createdAt: row.recordedAt,
    type: row.type,
    amountPaise: row.amountPaise,
    actorUserId: row.actorId,
    departmentId: row.departmentId,
    categoryId: row.categoryId,
    collectionMode: optional(row.collectionMode),
    customerName: optional(row.customerName),
    consolidatedReference: optional(row.consolidatedReference),
    salesCount: optional(row.salesCount),
    purpose: optional(row.purpose),
    recipient: optional(row.recipient),
    receiptAttachment: row.receipt ? { ...row.receipt, transactionId: row.id, storageKey: "" } : undefined,
    sourceReference: optional(row.handoverSourceName),
    handoverSourceType: optional(row.handoverSourceType),
    handoverSourceUserId: optional(row.handoverSourceUserId),
    receivedByUserId: optional(row.receivedById),
    linkedClosingId: row.closing?.id,
    adjustmentReason: optional(row.closing?.adjustmentReason ?? null),
    remarks: optional(row.remarks),
    backdateReason: optional(row.backdateReason),
    entryRole: row.entryRole,
    supersededByCorrectionId: row.isSuperseded ? row.supersededBy?.id ?? "superseded" : undefined,
    replacesTransactionId: row.entryRole === "replacement" ? row.original?.id : undefined,
    correctedByAdminUserId: correctedById,
    actorNameSnapshot: row.actorName,
    departmentNameSnapshot: optional(row.departmentName),
    categoryNameSnapshot: optional(row.categoryName),
  };
}
