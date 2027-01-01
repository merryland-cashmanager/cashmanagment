import { callApi } from "@/services/http-client";
import type { CashInCommitResult, CreateCashInInput } from "@shared/types/transaction";

export const cashInService = {
  createCashIn: ({ idempotencyKey, ...body }: CreateCashInInput) => callApi<CashInCommitResult>("POST", "/api/cash-in", { body, idempotencyKey }),
};
