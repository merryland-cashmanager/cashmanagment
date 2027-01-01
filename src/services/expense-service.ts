import { callApi } from "@/services/http-client";
import { uploadReceipt } from "@/services/receipt-client";
import type { ServiceResult } from "@shared/types/service-result";
import type { CreateExpenseInput, ExpenseCommitResult } from "@shared/types/transaction";

export const expenseService = {
  /** The photo goes up first; the expense then refers to it. */
  async createExpense({ idempotencyKey, receiptFile, ...input }: CreateExpenseInput): Promise<ServiceResult<ExpenseCommitResult>> {
    let receiptId: string | undefined;
    if (receiptFile) {
      const upload = await uploadReceipt(receiptFile);
      if (!upload.ok) return upload;
      receiptId = upload.data;
    }
    return callApi<ExpenseCommitResult>("POST", "/api/expenses", { body: { ...input, receiptId }, idempotencyKey });
  },
};
