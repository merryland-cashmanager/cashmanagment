import { z } from "zod";
import { EXPENSE_LIMITS } from "@shared/utils/limits";
import { parseRupeesToPaise } from "@shared/utils/money";

export const expenseFormSchema = z.object({
  categoryId: z.string().trim().min(1, "Select an Expense category."),
  amountInput: z.string().superRefine((value, ctx) => {
    const parsed = parseRupeesToPaise(value);
    if (!parsed.ok) {
      ctx.addIssue({
        code: "custom",
        message: parsed.error,
      });
    }
  }),
  purpose: z
    .string()
    .trim()
    .min(1, "Expense purpose is required.")
    .max(
      EXPENSE_LIMITS.PURPOSE_MAX,
      `Expense purpose must be ${EXPENSE_LIMITS.PURPOSE_MAX} characters or fewer.`
    ),
  recipient: z
    .string()
    .max(
      EXPENSE_LIMITS.RECIPIENT_MAX,
      `Paid To / recipient must be ${EXPENSE_LIMITS.RECIPIENT_MAX} characters or fewer.`
    ),
  remarks: z
    .string()
    .max(
      EXPENSE_LIMITS.REMARKS_MAX,
      `Remarks must be ${EXPENSE_LIMITS.REMARKS_MAX} characters or fewer.`
    ),
});

export type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export function createEmptyExpenseValues(
  defaultCategoryId = ""
): ExpenseFormValues {
  return {
    categoryId: defaultCategoryId,
    amountInput: "",
    purpose: "",
    recipient: "",
    remarks: "",
  };
}
