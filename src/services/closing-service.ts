import { callApi } from "@/services/http-client";
import type {
  AdminClosingWorkspaceData,
  ClosingFinalizationResult,
  ClosingSubmissionResult,
  DailyClosing,
  RequestClosingRecountInput,
  StaffClosingWorkspaceData,
  SubmitClosingInput,
  VerifyAndLockClosingInput,
} from "@shared/types/closing";

export const closingService = {
  getStaffClosingWorkspace: (_businessDate?: string) => callApi<StaffClosingWorkspaceData>("GET", "/api/closings/staff"),
  getAdminClosingWorkspace: (date?: string) =>
    callApi<AdminClosingWorkspaceData>("GET", date ? `/api/closings?date=${encodeURIComponent(date)}` : "/api/closings"),
  submitDailyClosing: ({ idempotencyKey, ...body }: SubmitClosingInput) =>
    callApi<ClosingSubmissionResult>("POST", "/api/closings", { body, idempotencyKey }),
  requestClosingRecount: ({ idempotencyKey, closingId, ...body }: RequestClosingRecountInput) =>
    callApi<{ closing: DailyClosing; wasIdempotentReplay: boolean }>("POST", `/api/closings/${closingId}/recount`, { body, idempotencyKey }),
  verifyAndLockClosing: ({ idempotencyKey, closingId, ...body }: VerifyAndLockClosingInput) =>
    callApi<ClosingFinalizationResult>("POST", `/api/closings/${closingId}/lock`, { body, idempotencyKey }),
};
