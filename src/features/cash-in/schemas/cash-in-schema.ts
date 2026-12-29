import { z } from "zod";
import { CASH_IN_LIMITS } from "@shared/utils/limits";
import { parseRupeesToPaise } from "@shared/utils/money";

export const cashInFormSchema = z
  .object({
    categoryId: z.string().trim().min(1, "Select a Cash In category."),
    collectionMode: z.enum(["individual", "consolidated"]),
    amountInput: z.string().superRefine((value, ctx) => {
      const parsed = parseRupeesToPaise(value);
      if (!parsed.ok) {
        ctx.addIssue({
          code: "custom",
          message: parsed.error,
        });
      }
    }),
    customerName: z.string(),
    consolidatedReference: z.string(),
    salesCountInput: z.string(),
    confirmNoOverlap: z.boolean(),
    remarks: z
      .string()
      .max(
        CASH_IN_LIMITS.REMARKS_MAX,
        `Remarks must be ${CASH_IN_LIMITS.REMARKS_MAX} characters or fewer.`
      ),
  })
  .superRefine((data, ctx) => {
    if (data.collectionMode === "individual") {
      const trimmedCustomer = data.customerName.trim();
      if (!trimmedCustomer) {
        ctx.addIssue({
          code: "custom",
          path: ["customerName"],
          message:
            "Customer or patient name is required for individual collections.",
        });
      } else if (trimmedCustomer.length > CASH_IN_LIMITS.CUSTOMER_NAME_MAX) {
        ctx.addIssue({
          code: "custom",
          path: ["customerName"],
          message: `Customer or patient name must be ${CASH_IN_LIMITS.CUSTOMER_NAME_MAX} characters or fewer.`,
        });
      }
      return;
    }

    const trimmedReference = data.consolidatedReference.trim();
    if (!trimmedReference) {
      ctx.addIssue({
        code: "custom",
        path: ["consolidatedReference"],
        message: "Collection reference is required for consolidated entries.",
      });
    } else if (trimmedReference.length > CASH_IN_LIMITS.CONSOLIDATED_REF_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["consolidatedReference"],
        message: `Collection reference must be ${CASH_IN_LIMITS.CONSOLIDATED_REF_MAX} characters or fewer.`,
      });
    }

    const trimmedCount = data.salesCountInput.trim();
    if (trimmedCount) {
      if (!/^\d+$/.test(trimmedCount)) {
        ctx.addIssue({
          code: "custom",
          path: ["salesCountInput"],
          message: "Sales count must be a positive whole number.",
        });
      } else {
        const parsedCount = Number.parseInt(trimmedCount, 10);
        if (
          !Number.isSafeInteger(parsedCount) ||
          parsedCount < 1 ||
          parsedCount > CASH_IN_LIMITS.SALES_COUNT_MAX
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["salesCountInput"],
            message: `Sales count must be between 1 and ${CASH_IN_LIMITS.SALES_COUNT_MAX.toLocaleString("en-IN")}.`,
          });
        }
      }
    }

    if (!data.confirmNoOverlap) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmNoOverlap"],
        message:
          "Confirm that these sales are not already logged as individual entries.",
      });
    }
  });

export type CashInFormValues = z.infer<typeof cashInFormSchema>;

export function createEmptyCashInValues(defaultCategoryId = ""): CashInFormValues {
  return {
    categoryId: defaultCategoryId,
    collectionMode: "individual",
    amountInput: "",
    customerName: "",
    consolidatedReference: "",
    salesCountInput: "",
    confirmNoOverlap: false,
    remarks: "",
  };
}
