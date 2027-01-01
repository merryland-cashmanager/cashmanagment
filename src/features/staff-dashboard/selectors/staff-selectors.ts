import type { StaffSafeTransaction } from "@shared/types/transaction";

export type StaffTransactionTypeFilter = "all" | "cash_in" | "expense";

export interface StaffTransactionFilterState {
  typeFilter: StaffTransactionTypeFilter;
  categoryId: string;
  searchQuery: string;
}

/**
 * Pure filter selector operating strictly on already-authorized current-day Staff transactions.
 */
export function filterStaffTodayTransactions(
  transactions: readonly StaffSafeTransaction[],
  filters: StaffTransactionFilterState
): StaffSafeTransaction[] {
  const normalizedQuery = filters.searchQuery.trim().toLowerCase();

  return transactions.filter((tx) => {
    if (filters.typeFilter !== "all" && tx.type !== filters.typeFilter) {
      return false;
    }

    if (
      filters.categoryId !== "all" &&
      tx.categoryId !== filters.categoryId
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const searchableFields = [
      tx.referenceCode,
      tx.categoryName,
      tx.customerName ?? "",
      tx.consolidatedReference ?? "",
      tx.purpose ?? "",
      tx.recipient ?? "",
      tx.remarks ?? "",
    ];

    return searchableFields.some((field) =>
      field.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function getTransactionPrimaryLabel(tx: StaffSafeTransaction): string {
  if (tx.type === "cash_in") {
    if (tx.collectionMode === "consolidated") {
      return tx.consolidatedReference
        ? `Consolidated (${tx.consolidatedReference})`
        : "Consolidated Collection";
    }
    return tx.customerName ?? "Individual Cash In";
  }

  return tx.purpose ?? "Counter Expense";
}
