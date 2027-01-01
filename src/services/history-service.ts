import { callApi } from "@/services/http-client";
import type { AdminAuditTrailFilters, AdminAuditTrailResult } from "@shared/types/audit";
import type { AdminClosingHistoryResult, AdminHistoryTransactionFilters, AdminHistoryTransactionsResult } from "@shared/types/history";

// Searches go in the body: the text can be a customer's name, which must never be in an address.
export const historyService = {
  getAdminHistoryTransactions: (body: Partial<AdminHistoryTransactionFilters> = {}) =>
    callApi<AdminHistoryTransactionsResult>("POST", "/api/history/transactions", { body, read: true }),
  getAdminDailyClosingHistory: (page = 1) => callApi<AdminClosingHistoryResult>("GET", `/api/history/closings?page=${page}`),
  getAdminAuditTrail: (body: Partial<AdminAuditTrailFilters> = {}) =>
    callApi<AdminAuditTrailResult>("POST", "/api/history/audit", { body, read: true }),
};
