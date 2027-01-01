import { callApi } from "@/services/http-client";
import type { StaffAccountInput, StaffAccountUpdate, StaffActivationInput, StaffManagementWorkspaceData, StaffPasswordResetInput } from "@shared/types/catalog";

export const staffManagementService = {
  getWorkspaceData: () => callApi<StaffManagementWorkspaceData>("GET", "/api/staff"),
  createStaffAccount: (body: StaffAccountInput) => callApi("POST", "/api/staff", { body }),
  updateStaffAccount: (body: StaffAccountUpdate) => callApi("PATCH", `/api/staff/${body.userId}`, { body }),
  resetStaffPassword: (body: StaffPasswordResetInput) => callApi("POST", `/api/staff/${body.userId}/password`, { body }),
  setStaffActivation: (body: StaffActivationInput) => callApi("PATCH", `/api/staff/${body.userId}/activation`, { body }),
};
