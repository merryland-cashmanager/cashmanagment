import { callApi } from "@/services/http-client";
import type { StaffDashboardData, StaffTodayWorkspaceData } from "@shared/types/staff-screens";

// The server always answers for today in India.
export const staffWorkspaceService = {
  getStaffDashboardData: () => callApi<StaffDashboardData>("GET", "/api/staff-screens/dashboard"),
  getStaffTodayWorkspace: () => callApi<StaffTodayWorkspaceData>("GET", "/api/staff-screens/today"),
};
