import { callApi } from "@/services/http-client";
import type { AdminHandoverWorkspaceData } from "@shared/types/admin-screens";
import type { CreateHandoverInput, HandoverCommitResult } from "@shared/types/transaction";

export const handoverService = {
  getHandoverWorkspaceData: () => callApi<AdminHandoverWorkspaceData>("GET", "/api/handovers"),
  createHandover: ({ idempotencyKey, ...body }: CreateHandoverInput) => callApi<HandoverCommitResult>("POST", "/api/handovers", { body, idempotencyKey }),
};
