import { z } from "zod";
import { HANDOVER_LIMITS } from "@shared/utils/limits";
import { parseRupeesToPaise } from "@shared/utils/money";

export const handoverFormSchema = z.object({
  amountInput: z.string().superRefine((value, ctx) => {
    const parsed = parseRupeesToPaise(value);
    if (!parsed.ok) {
      ctx.addIssue({
        code: "custom",
        message: parsed.error,
      });
    }
  }),
  sourceKey: z
    .string()
    .trim()
    .min(1, "Select who physically handed over this cash."),
  remarks: z
    .string()
    .max(
      HANDOVER_LIMITS.REMARKS_MAX,
      `Remarks must be ${HANDOVER_LIMITS.REMARKS_MAX} characters or fewer.`
    ),
  physicalReceiptConfirmed: z
    .boolean()
    .refine(
      (checked) => checked === true,
      "Confirm physical receipt and counting of the cash."
    ),
});

export type HandoverFormValues = z.infer<typeof handoverFormSchema>;

export function createEmptyHandoverValues(
  defaultSourceKey = ""
): HandoverFormValues {
  return {
    amountInput: "",
    sourceKey: defaultSourceKey,
    remarks: "",
    physicalReceiptConfirmed: false,
  };
}
