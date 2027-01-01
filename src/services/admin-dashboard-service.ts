import { callApi } from "@/services/http-client";
import type { AdminDashboardData, AdminTodayActivityData } from "@shared/types/admin-screens";

export const adminDashboardService = {
  getAdminDashboardData: () => callApi<AdminDashboardData>("GET", "/api/admin/dashboard"),
  getAdminTodayTransactions: () => callApi<AdminTodayActivityData>("GET", "/api/admin/today"),
};
