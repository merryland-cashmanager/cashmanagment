import type { MoneyAmount } from "@shared/types/money";
import type { AdminSafeTransaction, TransactionType } from "@shared/types/transaction";

export type AdminTransactionTypeFilter = "all" | TransactionType;

export interface AdminTodayFilterCriteria {
  typeFilter: AdminTransactionTypeFilter;
  departmentId: string;
  actorUserId: string;
  categoryId: string;
  searchQuery: string;
}

export interface AdminFilteredActivitySummary {
  count: number;
  cashInPaise: MoneyAmount;
  expensePaise: MoneyAmount;
  handoverPaise: MoneyAmount;
  adjustmentPaise: MoneyAmount;
}

export function getAdminTransactionPrimaryLabel(
  tx: AdminSafeTransaction
): string {
  const prefix =
    tx.entryRole === "reversal"
      ? `Reversal${tx.reversesReferenceCode ? ` of ${tx.reversesReferenceCode}` : ""} · `
      : tx.entryRole === "replacement"
        ? "Replacement · "
        : "";

  if (tx.type === "cash_in") {
    if (tx.collectionMode === "consolidated") {
      return `${prefix}${
        tx.consolidatedReference
          ? `Consolidated (${tx.consolidatedReference})`
          : "Consolidated collection"
      }`;
    }
    return `${prefix}${tx.customerName ?? tx.categoryName}`;
  }
  if (tx.type === "expense") {
    return `${prefix}${tx.purpose ?? tx.categoryName}`;
  }
  if (tx.type === "handover") {
    return `${prefix}${tx.sourceReference ?? "Counter cash handover"}`;
  }
  return `${prefix}${tx.adjustmentReason ?? "Closing adjustment"}`;
}

export function filterAdminTodayTransactions(
  transactions: readonly AdminSafeTransaction[],
  criteria: AdminTodayFilterCriteria
): AdminSafeTransaction[] {
  const query = criteria.searchQuery.trim().toLowerCase();

  return transactions.filter((tx) => {
    if (criteria.typeFilter !== "all" && tx.type !== criteria.typeFilter) {
      return false;
    }
    if (
      criteria.departmentId !== "all" &&
      tx.departmentId !== criteria.departmentId
    ) {
      return false;
    }
    if (criteria.actorUserId !== "all") {
      const matchesActor = tx.actorUserId === criteria.actorUserId;
      const matchesAttributedHandoverSource =
        tx.type === "handover" &&
        tx.handoverSourceType === "staff" &&
        tx.handoverSourceUserId === criteria.actorUserId;
      if (!matchesActor && !matchesAttributedHandoverSource) {
        return false;
      }
    }
    if (
      criteria.categoryId !== "all" &&
      tx.categoryId !== criteria.categoryId
    ) {
      return false;
    }

    if (!query) return true;

    const haystacks = [
      tx.referenceCode,
      tx.categoryName,
      tx.departmentName,
      tx.actorName,
      tx.customerName,
      tx.consolidatedReference,
      tx.purpose,
      tx.recipient,
      tx.sourceReference,
      tx.receivedByName,
      tx.adjustmentReason,
      tx.remarks,
    ];
    return haystacks.some(
      (value) => typeof value === "string" && value.toLowerCase().includes(query)
    );
  });
}

export function computeFilteredActivitySummary(
  transactions: readonly AdminSafeTransaction[]
): AdminFilteredActivitySummary {
  let cashInPaise = 0;
  let expensePaise = 0;
  let handoverPaise = 0;
  let adjustmentPaise = 0;

  for (const tx of transactions) {
    if (tx.effectiveStatus !== undefined && tx.effectiveStatus !== "effective") {
      continue;
    }
    if (tx.type === "cash_in") cashInPaise += tx.amountPaise;
    else if (tx.type === "expense") expensePaise += tx.amountPaise;
    else if (tx.type === "handover") handoverPaise += tx.amountPaise;
    else if (tx.type === "adjustment") adjustmentPaise += tx.amountPaise;
  }

  return {
    count: transactions.filter(
      (tx) => tx.effectiveStatus === undefined || tx.effectiveStatus === "effective"
    ).length,
    cashInPaise,
    expensePaise,
    handoverPaise,
    adjustmentPaise,
  };
}
