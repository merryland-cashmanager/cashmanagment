import { callApi } from "@/services/http-client";
import { getAuthorizedReceipt } from "@/services/receipt-client";
import type { StaffDashboardData, StaffTodayWorkspaceData } from "@shared/types/staff-screens";
import type { StaffSafeTransaction } from "@shared/types/transaction";

export type { AuthorizedReceiptPayload } from "@/services/receipt-client";

// The server always answers for today in India; the date a screen holds only tells it when to ask again.
export const staffWorkspaceService = {
  getStaffDashboardData: (_businessDate?: string) => callApi<StaffDashboardData>("GET", "/api/staff-screens/dashboard"),
  getStaffTodayWorkspace: (_businessDate?: string) => callApi<StaffTodayWorkspaceData>("GET", "/api/staff-screens/today"),
  getAuthorizedTransactionDetail: (transactionId: string, _businessDate?: string) =>
    callApi<StaffSafeTransaction>("GET", `/api/transactions/${transactionId}`),
  getAuthorizedReceiptBlob: (transactionId: string, _businessDate?: string) => getAuthorizedReceipt(transactionId),
};
