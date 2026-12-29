import "server-only";
import type { Category } from "@shared/types/catalog";
import type { CorrectionRequest } from "@shared/types/correction";
import type { RequestRecord } from "@backend/queries/correction";
import type { TransactionRecord } from "@backend/types/ledger";

export function toRequestView(request: RequestRecord, original: TransactionRecord, categories: readonly Category[]): CorrectionRequest {
  const proposed = request.proposedChanges.categoryId;
  return {
    id: request.id,
    referenceCode: request.referenceCode,
    originalTransactionId: original.id,
    originalTransactionRef: original.referenceCode,
    requestedByUserId: request.requestedById,
    requestedByName: request.requestedByName,
    departmentId: original.departmentId,
    businessDate: original.businessDate,
    transactionType: original.type === "expense" ? "expense" : "cash_in",
    kind: request.kind,
    originalSnapshot: {
      amountPaise: original.amountPaise,
      categoryId: original.categoryId ?? undefined,
      categoryName: original.categoryName ?? "",
      collectionMode: original.collectionMode ?? undefined,
      customerName: original.customerName ?? undefined,
      consolidatedReference: original.consolidatedReference ?? undefined,
      salesCount: original.salesCount ?? undefined,
      purpose: original.purpose ?? undefined,
      recipient: original.recipient ?? undefined,
      remarks: original.remarks ?? undefined,
    },
    proposedChanges: request.proposedChanges,
    proposedCategoryName: categories.find((category) => category.id === proposed)?.name,
    reason: request.reason,
    status: request.status,
    requestedAt: request.requestedAt,
    resolvedByUserId: request.resolvedById ?? undefined,
    resolvedByName: request.resolvedByName ?? undefined,
    resolvedAt: request.resolvedAt ?? undefined,
    resolutionReason: request.resolutionReason ?? undefined,
    correctionOperationId: request.correctionId ?? undefined,
  };
}
