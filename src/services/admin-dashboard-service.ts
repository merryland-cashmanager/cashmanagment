import { callApi } from "@/services/http-client";
import { getAuthorizedReceipt } from "@/services/receipt-client";
import type { AdminDashboardData, AdminTodayActivityData } from "@shared/types/admin-screens";
import type { AdminSafeTransaction } from "@shared/types/transaction";

export const adminDashboardService = {
  getAdminDashboardData: (_businessDate?: string) => callApi<AdminDashboardData>("GET", "/api/admin/dashboard"),
  getAdminTodayTransactions: (_businessDate?: string) => callApi<AdminTodayActivityData>("GET", "/api/admin/today"),
  getAuthorizedAdminTransactionDetail: (transactionId: string) => callApi<AdminSafeTransaction>("GET", `/api/transactions/${transactionId}`),
  getAuthorizedAdminReceiptBlob: (transactionId: string, attachmentId?: string) => getAuthorizedReceipt(transactionId, attachmentId),
};
