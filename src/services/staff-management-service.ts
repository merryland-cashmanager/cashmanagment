import { AccessManagementError } from "@/lib/access-management";
import { callApi, unwrap } from "@/services/http-client";
import type { StaffAccountInput, StaffAccountUpdate, StaffActivationInput, StaffManagementWorkspaceData, StaffPasswordResetInput } from "@shared/types/catalog";
import type { AccessManagementErrorCode, ServiceError } from "@shared/types/service-result";

const toError = (error: ServiceError) => new AccessManagementError(error.code as AccessManagementErrorCode, error.message);
type Saved = { workspace: StaffManagementWorkspaceData };
const save = async (method: "POST" | "PATCH", path: string, body: unknown) => unwrap(await callApi<Saved>(method, path, { body }), toError);

export const staffManagementService = {
  getWorkspaceData: async () => unwrap(await callApi<StaffManagementWorkspaceData>("GET", "/api/staff"), toError),
  createStaffAccount: (input: StaffAccountInput) => save("POST", "/api/staff", input),
  updateStaffAccount: (input: StaffAccountUpdate) => save("PATCH", `/api/staff/${input.userId}`, input),
  resetStaffPassword: (input: StaffPasswordResetInput) => save("POST", `/api/staff/${input.userId}/password`, input),
  setStaffActivation: (input: StaffActivationInput) => save("PATCH", `/api/staff/${input.userId}/activation`, input),
};
