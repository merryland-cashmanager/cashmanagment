import { callApi } from "@/services/http-client";
import type { EntryOptions, EntryPreview } from "@shared/types/entry-preview";
import type { CashInCommitResult, CreateCashInInput, CreateExpenseInput, ExpenseCommitResult } from "@shared/types/transaction";

export interface EntryDraft {
  businessDate: string;
  departmentId: string;
  categoryId: string;
  amountInput: string;
  backdateReason?: string;
  openedBusinessDate: string;
}

export const entryService = {
  getOptions: () => callApi<EntryOptions>("GET", "/api/entries/options"),
  /** What the entry would change, without saving it. */
  preview: (draft: EntryDraft, type: "cash_in" | "expense") => callApi<EntryPreview>("POST", "/api/entries/preview", { body: { ...draft, type }, read: true }),
  createCashIn: ({ idempotencyKey, ...body }: CreateCashInInput) => callApi<CashInCommitResult>("POST", "/api/cash-in", { body, idempotencyKey }),
  createExpense: ({ idempotencyKey, ...body }: CreateExpenseInput) => callApi<ExpenseCommitResult>("POST", "/api/expenses", { body, idempotencyKey }),
};
