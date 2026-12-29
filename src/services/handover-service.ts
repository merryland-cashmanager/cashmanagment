import { callApi } from "@/services/http-client";
import type { AdminHandoverWorkspaceData } from "@shared/types/admin-screens";
import type { AdminSafeTransaction, CreateHandoverInput, HandoverCommitResult } from "@shared/types/transaction";

export const handoverService = {
  getHandoverWorkspaceData: (_businessDate?: string) => callApi<AdminHandoverWorkspaceData>("GET", "/api/handovers"),
  getAuthorizedHandoverDetail: (transactionId: string) => callApi<AdminSafeTransaction>("GET", `/api/transactions/${transactionId}`),
  createHandover: ({ idempotencyKey, ...body }: CreateHandoverInput) =>
    callApi<HandoverCommitResult>("POST", "/api/handovers", { body, idempotencyKey }),
};
