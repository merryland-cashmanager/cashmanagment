import type { ReportConfiguration, ReportCorrectionRequestSummaryRow, ReportCorrectionRow, ReportCorrectionSummary } from "@shared/types/report";
import type { ReportLedger } from "../../types/report";
import type { Directory } from "./details";
import type { TextTracker } from "./text-tracker";

export function buildCorrections(
  ledger: ReportLedger,
  range: { fromDate: string; toDate: string },
  configuration: ReportConfiguration,
  directory: Directory,
  trackText: TextTracker["track"],
) {
  const { fromDate, toDate } = range;
  const { departmentId, categoryId, actorUserId, transactionType } = configuration.filters;
  const { usersById } = directory;
  const transactionsById = new Map(ledger.transactions.map((tx) => [tx.id, tx]));
  // 8. Build Correction Summary & Audit Rows inside [fromDate .. toDate]
  const opsInRange = ledger.correctionOperations.filter((op) => {
    if (op.businessDate < fromDate || op.businessDate > toDate) return false;
    const origTx = transactionsById.get(op.originalTransactionId);
    if (!origTx) return false;
    if (categoryId !== "all" && origTx.categoryId !== categoryId) return false;
    if (configuration.reportType === "staff" && usersById.get(op.originalActorUserId)?.role === "admin") return false;
    if (transactionType !== "all" && origTx.type !== transactionType) return false;
    if (departmentId !== "all" && origTx.departmentId !== departmentId) return false;
    if (actorUserId !== "all" && op.originalActorUserId !== actorUserId) return false;
    return true;
  });

  const correctionRows: ReportCorrectionRow[] = [...opsInRange]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((op) => {
      const origTx = transactionsById.get(op.originalTransactionId);
      const replTx = op.replacementTransactionId
        ? transactionsById.get(op.replacementTransactionId)
        : undefined;
      const origActor = usersById.get(op.originalActorUserId);
      trackText(op.reason);
      trackText(op.correctedByName);
      return {
        operationId: op.id,
        referenceCode: op.referenceCode,
        kind: op.kind,
        originalTransactionId: op.originalTransactionId,
        originalTransactionRef: op.originalTransactionRef,
        originalBusinessDate: op.businessDate,
        correctionTimestamp: op.createdAt,
        originalAmountPaise: origTx?.amountPaise ?? 0,
        correctedAmountPaise: replTx ? replTx.amountPaise : null,
        netBalanceDeltaPaise: op.netBalanceDeltaPaise,
        originalActorName: origTx?.actorNameSnapshot ?? origActor?.name ?? op.originalActorUserId,
        correctingAdminName: op.correctedByName,
        reason: op.reason,
        reversalTransactionRef: op.reversalTransactionRef,
        replacementTransactionRef: op.replacementTransactionRef,
      };
    });

  const reqsInRange = ledger.correctionRequests.filter((req) => {
    if (req.businessDate < fromDate || req.businessDate > toDate) return false;
    if (transactionType !== "all" && req.transactionType !== transactionType)
      return false;
    if (categoryId !== "all" && transactionsById.get(req.originalTransactionId)?.categoryId !== categoryId) return false;
    if (departmentId !== "all" && req.departmentId !== departmentId) return false;
    if (actorUserId !== "all" && req.requestedByUserId !== actorUserId)
      return false;
    return true;
  });

  const uncommittedCorrectionRequests: ReportCorrectionRequestSummaryRow[] =
    reqsInRange
      .filter((r) => r.status === "pending" || r.status === "rejected")
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
      .map((r) => {
        trackText(r.reason);
        trackText(r.resolutionReason);
        return {
          requestId: r.id,
          referenceCode: r.referenceCode,
          originalTransactionRef: r.originalTransactionRef,
          businessDate: r.businessDate,
          requestedByName: r.requestedByName,
          kind: r.kind,
          status: r.status,
          requestedAt: r.requestedAt,
          reason: r.reason,
          resolutionReason: r.resolutionReason,
        };
      });

  const correctionSummary: ReportCorrectionSummary = {
    committedOperationCount: correctionRows.length,
    reversalAndReplacementCount: correctionRows.filter(
      (r) => r.kind === "reversal_and_replacement"
    ).length,
    reversalOnlyCount: correctionRows.filter(
      (r) => r.kind === "reversal_only"
    ).length,
    pendingRequestCount: reqsInRange.filter((r) => r.status === "pending")
      .length,
    rejectedRequestCount: reqsInRange.filter((r) => r.status === "rejected")
      .length,
    totalNetBalanceDeltaPaise: correctionRows.reduce(
      (sum, r) => sum + r.netBalanceDeltaPaise,
      0
    ),
  };

  return { correctionRows, uncommittedCorrectionRequests, correctionSummary };
}
