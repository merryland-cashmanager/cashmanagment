import { callApi } from "@/services/http-client";
import type { ServiceResult } from "@shared/types/service-result";
import type { CreateExpenseInput, ExpenseCommitResult } from "@shared/types/transaction";

export const expenseService = {
  createExpense({ idempotencyKey, ...input }: CreateExpenseInput): Promise<ServiceResult<ExpenseCommitResult>> {
    return callApi<ExpenseCommitResult>("POST", "/api/expenses", { body: input, idempotencyKey });
  },
};
