import { z } from "zod";
import { CLOSING_LIMITS } from "@shared/utils/limits";
import { parseRupeesToPaise } from "@shared/utils/money";
import type { MoneyAmount } from "@shared/types/money";

export interface ClosingSubmissionFormValues {
  actualCashInput: string;
  remarks: string;
  physicalCountConfirmed: boolean;
}

export function createEmptyClosingSubmissionValues(): ClosingSubmissionFormValues {
  return {
    actualCashInput: "",
    remarks: "",
    physicalCountConfirmed: false,
  };
}

export function buildClosingSubmissionSchema(expectedBalancePaise: MoneyAmount) {
  return z
    .object({
      actualCashInput: z.string().superRefine((value, ctx) => {
        const parsed = parseRupeesToPaise(value, { allowZero: true });
        if (!parsed.ok) {
          ctx.addIssue({
            code: "custom",
            message: parsed.error,
          });
        }
      }),
      remarks: z
        .string()
        .max(
          CLOSING_LIMITS.REMARKS_MAX,
          `Remarks must be ${CLOSING_LIMITS.REMARKS_MAX} characters or fewer.`
        ),
      physicalCountConfirmed: z
        .boolean()
        .refine(
          (v) => v === true,
          "Confirm that you have physically counted the cash in the shared counter."
        ),
    })
    .superRefine((values, ctx) => {
      const parsed = parseRupeesToPaise(values.actualCashInput, {
        allowZero: true,
      });
      if (parsed.ok) {
        const diff = parsed.paise - expectedBalancePaise;
        if (diff !== 0 && values.remarks.trim().length === 0) {
          ctx.addIssue({
            code: "custom",
            path: ["remarks"],
            message: "Explain the cash discrepancy in remarks before submitting.",
          });
        }
      }
    });
}

export const recountRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Provide a reason for requesting a physical cash recount.")
    .max(
      CLOSING_LIMITS.REASON_MAX,
      `Recount reason must be ${CLOSING_LIMITS.REASON_MAX} characters or fewer.`
    ),
});

export type RecountRequestFormValues = z.infer<typeof recountRequestSchema>;

export interface AdminVerificationFormValues {
  verifiedCashInput: string;
  verifiedDiffersReason: string;
  adjustmentReason: string;
  physicalCashVerified: boolean;
}

export function createEmptyAdminVerificationValues(
  initialAmountInput = ""
): AdminVerificationFormValues {
  return {
    verifiedCashInput: initialAmountInput,
    verifiedDiffersReason: "",
    adjustmentReason: "",
    physicalCashVerified: false,
  };
}

export function buildAdminVerificationSchema(params: {
  expectedBeforeAdjustmentPaise: MoneyAmount;
  submittedCountPaise: MoneyAmount | null;
}) {
  return z
    .object({
      verifiedCashInput: z.string().superRefine((value, ctx) => {
        const parsed = parseRupeesToPaise(value, { allowZero: true });
        if (!parsed.ok) {
          ctx.addIssue({
            code: "custom",
            message: parsed.error,
          });
        }
      }),
      verifiedDiffersReason: z
        .string()
        .max(
          CLOSING_LIMITS.REASON_MAX,
          `Verification note must be ${CLOSING_LIMITS.REASON_MAX} characters or fewer.`
        ),
      adjustmentReason: z
        .string()
        .max(
          CLOSING_LIMITS.REASON_MAX,
          `Adjustment reason must be ${CLOSING_LIMITS.REASON_MAX} characters or fewer.`
        ),
      physicalCashVerified: z
        .boolean()
        .refine(
          (v) => v === true,
          "Confirm physical cash verification before locking the business day."
        ),
    })
    .superRefine((values, ctx) => {
      const parsed = parseRupeesToPaise(values.verifiedCashInput, {
        allowZero: true,
      });
      if (!parsed.ok) return;

      if (
        params.submittedCountPaise !== null &&
        parsed.paise !== params.submittedCountPaise &&
        values.verifiedDiffersReason.trim().length === 0
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["verifiedDiffersReason"],
          message:
            "Explain why Admin-verified cash differs from the submitted count.",
        });
      }

      if (
        parsed.paise !== params.expectedBeforeAdjustmentPaise &&
        values.adjustmentReason.trim().length === 0
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["adjustmentReason"],
          message:
            "Provide a mandatory reason for recording the closing cash shortage or excess adjustment.",
        });
      }
    });
}
