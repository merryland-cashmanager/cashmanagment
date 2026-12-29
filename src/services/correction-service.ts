import { callApi } from "@/services/http-client";
import type {
  AdminCorrectionRequestsResult,
  CommitAdminCorrectionInput,
  CommitCorrectionResult,
  CorrectionImpactPreview,
  CorrectionRequest,
  PreviewCorrectionInput,
  RejectCorrectionRequestInput,
  StaffCorrectionRequestInput,
} from "@shared/types/correction";

export const correctionService = {
  createStaffCorrectionRequest: ({ idempotencyKey, ...body }: StaffCorrectionRequestInput) =>
    callApi<{ request: CorrectionRequest; notificationCreated: boolean; wasIdempotentReplay: boolean }>("POST", "/api/correction-requests", { body, idempotencyKey }),
  getAdminCorrectionRequests: () => callApi<AdminCorrectionRequestsResult>("GET", "/api/correction-requests"),
  rejectCorrectionRequest: ({ idempotencyKey, requestId, ...body }: RejectCorrectionRequestInput) =>
    callApi<{ request: CorrectionRequest; wasIdempotentReplay: boolean }>("POST", `/api/correction-requests/${requestId}/reject`, { body, idempotencyKey }),
  previewCorrectionImpact: (body: PreviewCorrectionInput) => callApi<CorrectionImpactPreview>("POST", "/api/corrections/preview", { body, read: true }),
  commitAdminCorrection: ({ idempotencyKey, ...body }: CommitAdminCorrectionInput) =>
    callApi<CommitCorrectionResult>("POST", "/api/corrections", { body, idempotencyKey }),
};
