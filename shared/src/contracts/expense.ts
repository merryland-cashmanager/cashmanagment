import { z } from "zod";
import { EXPENSE_LIMITS } from "@shared/utils/limits";
import { entryFields, optionalText, recordId, requiredText } from "./fields";

export const createExpenseContract = z
  .object({
    ...entryFields,
    purpose: requiredText("Expense purpose", EXPENSE_LIMITS.PURPOSE_MAX),
    recipient: optionalText("Paid To / recipient", EXPENSE_LIMITS.RECIPIENT_MAX),
    remarks: optionalText("Remarks", EXPENSE_LIMITS.REMARKS_MAX),
    receiptId: recordId("Add the receipt photo again.").optional(),
  })
  .transform(({ amountInput, ...input }) => ({ ...input, amountPaise: amountInput }));

export type CreateExpenseRequest = z.output<typeof createExpenseContract>;
