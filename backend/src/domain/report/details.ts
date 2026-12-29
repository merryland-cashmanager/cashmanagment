import type { UserRecord } from "@backend/types/catalog";
import type { Category, Department } from "@shared/types/catalog";
import type { ReportConfiguration, ReportFilteredActivitySummary, ReportTransactionRow } from "@shared/types/report";
import type { ReportEntry, ReportLedger } from "../../types/report";
import type { DayChain } from "./chain";

export interface Directory {
  usersById: ReadonlyMap<string, UserRecord>;
  categoriesById: ReadonlyMap<string, Category>;
  departmentsById: ReadonlyMap<string, Department>;
}

/** The entries the filters leave, as report rows with their totals. */
export function buildDetails(
  ledger: ReportLedger,
  chain: DayChain,
  range: { fromDate: string; toDate: string },
  configuration: ReportConfiguration,
  directory: Directory,
) {
  const { fromDate, toDate } = range;
  const { effectiveAsc, handoverTransferLabels } = chain;
  const { usersById, categoriesById, departmentsById } = directory;
  const transactionsById = new Map(ledger.transactions.map((tx) => [tx.id, tx]));
  // 5. Filter effective transactions in [fromDate .. toDate] by configuration.filters
  const { departmentId, categoryId, actorUserId, transactionType } =
    configuration.filters;
  const hasActiveFilters =
    departmentId !== "all" ||
    categoryId !== "all" ||
    actorUserId !== "all" ||
    transactionType !== "all";

  const filteredEffective = effectiveAsc.filter(({ tx }) => {
    if (configuration.reportType === "staff" && usersById.get(tx.actorUserId)?.role === "admin") return false;
    if (tx.businessDate < fromDate || tx.businessDate > toDate) return false;
    if (transactionType !== "all" && tx.type !== transactionType) return false;
    if (departmentId !== "all" && tx.departmentId !== departmentId) return false;
    if (categoryId !== "all" && tx.categoryId !== categoryId) return false;
    if (actorUserId !== "all") {
      if (tx.type === "handover") {
        // Only attribute handovers explicitly sourced to that Staff user; never allocate shared_counter
        if (
          tx.handoverSourceType !== "staff" ||
          tx.handoverSourceUserId !== actorUserId
        ) {
          return false;
        }
      } else if (tx.type === "adjustment") {
        // Closing adjustments are shared counter reconciliations, not Staff activity
        return false;
      } else if (tx.actorUserId !== actorUserId) {
        return false;
      }
    }
    return true;
  });

  // Sort detailed rows newest-first for readable operational reports (matching Admin Today/History)
  const filteredNewestFirst = [...filteredEffective].sort((a, b) => {
    if (a.tx.businessDate !== b.tx.businessDate) {
      return b.tx.businessDate.localeCompare(a.tx.businessDate);
    }
    if (a.tx.createdAt !== b.tx.createdAt) {
      return b.tx.createdAt.localeCompare(a.tx.createdAt);
    }
    return b.index - a.index;
  });

  let cashInTotalPaise = 0;
  let cashInCount = 0;
  let cashInIndividualTotalPaise = 0;
  let cashInIndividualCount = 0;
  let cashInConsolidatedTotalPaise = 0;
  let cashInConsolidatedCount = 0;
  let consolidatedSalesCount = 0;
  let expenseTotalPaise = 0;
  let expenseCount = 0;
  let expenseReceiptCount = 0;
  let handoverTotalPaise = 0;
  let handoverCount = 0;
  let signedAdjustmentsTotalPaise = 0;
  let adjustmentCount = 0;

  const cashInRows: ReportTransactionRow[] = [];
  const expenseRows: ReportTransactionRow[] = [];
  const handoverRows: ReportTransactionRow[] = [];
  const adjustmentRows: ReportTransactionRow[] = [];

  for (const { tx } of filteredNewestFirst) {
    const actor = usersById.get(tx.actorUserId);
    const dept = tx.departmentId
      ? departmentsById.get(tx.departmentId)
      : undefined;
    const cat = tx.categoryId ? categoriesById.get(tx.categoryId) : undefined;
    const receivedBy = tx.receivedByUserId
      ? usersById.get(tx.receivedByUserId)
      : undefined;
    const correctedByAdmin = tx.correctedByAdminUserId
      ? usersById.get(tx.correctedByAdminUserId)
      : undefined;
    const replacesTx = tx.replacesTransactionId
      ? transactionsById.get(tx.replacesTransactionId)
      : undefined;

    const fallbackDept =
      tx.type === "handover" || tx.type === "adjustment"
        ? "Shared Counter"
        : tx.departmentId ?? "Unknown Department";
    const fallbackCat =
      tx.type === "handover"
        ? "Cash Handover"
        : tx.type === "adjustment"
          ? "Signed Adjustment"
          : tx.categoryId ?? "Uncategorized";

    const row: ReportTransactionRow = {
      id: tx.id,
      referenceCode: tx.referenceCode,
      businessDate: tx.businessDate,
      createdAt: tx.createdAt,
      type: tx.type,
      amountPaise: tx.amountPaise,
      actorUserId: tx.actorUserId,
      actorName: tx.actorNameSnapshot ?? actor?.name ?? tx.actorUserId,
      departmentId: tx.departmentId,
      departmentName: tx.departmentNameSnapshot ?? dept?.name ?? fallbackDept,
      categoryId: tx.categoryId,
      categoryName: tx.categoryNameSnapshot ?? cat?.name ?? fallbackCat,
      isProvisionalCategory: Boolean(cat?.isProvisional),
      collectionMode: tx.collectionMode,
      customerName: tx.customerName,
      consolidatedReference: tx.consolidatedReference,
      salesCount: tx.salesCount,
      purpose: tx.purpose,
      recipient: tx.recipient,
      hasReceipt: Boolean(tx.receiptAttachment),
      sourceReference: tx.type === "handover"
        ? tx.sourceReference?.trim() || (tx.handoverSourceType === "shared_counter" ? "Shared Counter" : "Source not recorded")
        : tx.sourceReference,
      handoverSourceType: tx.handoverSourceType,
      handoverSourceUserId: tx.handoverSourceUserId,
      handoverTransferLabel: handoverTransferLabels.get(tx.id),
      receivedByName: receivedBy?.name,
      adjustmentReason: tx.adjustmentReason,
      linkedClosingId: tx.linkedClosingId,
      remarks: tx.remarks,
      entryRole: tx.entryRole ?? "standard",
      replacesReferenceCode: replacesTx?.referenceCode,
      correctedByAdminName: correctedByAdmin?.name,
    };

    if (tx.type === "cash_in") {
      cashInTotalPaise += tx.amountPaise;
      cashInCount += 1;
      if (tx.collectionMode === "consolidated") {
        cashInConsolidatedTotalPaise += tx.amountPaise;
        cashInConsolidatedCount += 1;
        if (typeof tx.salesCount === "number") {
          consolidatedSalesCount += tx.salesCount;
        }
      } else {
        cashInIndividualTotalPaise += tx.amountPaise;
        cashInIndividualCount += 1;
      }
      cashInRows.push(row);
    } else if (tx.type === "expense") {
      expenseTotalPaise += tx.amountPaise;
      expenseCount += 1;
      if (row.hasReceipt) expenseReceiptCount += 1;
      expenseRows.push(row);
    } else if (tx.type === "handover") {
      handoverTotalPaise += tx.amountPaise;
      handoverCount += 1;
      handoverRows.push(row);
    } else if (tx.type === "adjustment") {
      signedAdjustmentsTotalPaise += tx.amountPaise;
      adjustmentCount += 1;
      adjustmentRows.push(row);
    }
  }

  const filteredSummary: ReportFilteredActivitySummary = {
    hasActiveFilters,
    effectiveTransactionCount: filteredNewestFirst.length,
    cashInTotalPaise,
    cashInCount,
    cashInIndividualTotalPaise,
    cashInIndividualCount,
    cashInConsolidatedTotalPaise,
    cashInConsolidatedCount,
    consolidatedSalesCount,
    expenseTotalPaise,
    expenseCount,
    expenseReceiptCount,
    handoverTotalPaise,
    handoverCount,
    signedAdjustmentsTotalPaise,
    adjustmentCount,
    netActivityPaise: cashInTotalPaise - expenseTotalPaise,
  };

  // Rows nobody asked to see would only make the answer heavier; the totals above already count them.
  const chosen = new Set(configuration.selectedSections);
  return {
    filteredEffective,
    filteredSummary,
    hasActiveFilters,
    cashInRows: chosen.has("cash_in_details") ? cashInRows : [],
    expenseRows: chosen.has("expense_details") ? expenseRows : [],
    handoverRows: chosen.has("handover_details") ? handoverRows : [],
    adjustmentRows: chosen.has("signed_adjustments") ? adjustmentRows : [],
  };
}
