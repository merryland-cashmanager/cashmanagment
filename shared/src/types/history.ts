import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { Category, Department } from "@shared/types/catalog";
import type { AdminClosingRecordView } from "@shared/types/closing";
import type { MoneyAmount } from "@shared/types/money";
import type { AdminSafeTransaction, TransactionType } from "@shared/types/transaction";

export type HistoryDatePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "this_month"
  | "custom";

export type HistoryTransactionTypeFilter =
  | "all"
  | TransactionType
  | "correction_related";

export type HistoryCorrectionStatusFilter =
  | "all"
  | "effective"
  | "corrected"
  | "reversed"
  | "superseded"
  | "pending_request";

export interface AdminHistoryTransactionFilters {
  datePreset: HistoryDatePreset;
  fromDate: string;
  toDate: string;
  typeFilter: HistoryTransactionTypeFilter;
  departmentId: string;
  categoryId: string;
  actorUserId: string;
  correctionStatus: HistoryCorrectionStatusFilter;
  searchQuery: string;
  page: number;
  pageSize: number;
}

export interface AdminHistoryEffectiveSummary {
  effectiveCount: number;
  rawAuditCount: number;
  effectiveCashInPaise: MoneyAmount;
  effectiveExpensePaise: MoneyAmount;
  effectiveHandoverPaise: MoneyAmount;
  effectiveAdjustmentPaise: MoneyAmount;
  correctionLinkedCount: number;
}

export interface AdminHistoryTransactionsResult {
  currentBusinessDate: string;
  liveSharedCounter: SharedCounterSnapshot;
  resolvedFromDate: string;
  resolvedToDate: string;
  departments: readonly Department[];
  categories: readonly Category[];
  staffMembers: readonly { id: string; name: string; displayLabel: string }[];
  transactions: readonly AdminSafeTransaction[];
  totalMatchedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  effectiveSummary: AdminHistoryEffectiveSummary;
}

export interface AdminClosingHistoryResult {
  currentBusinessDate: string;
  totalMatchedCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  records: readonly AdminClosingRecordView[];
}
