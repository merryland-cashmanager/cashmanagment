import { z } from "zod";
import { CLOSING_LIMITS } from "@shared/utils/limits";
import { businessDate, optionalText, requiredText, rupees } from "./fields";

const paise = z.number("Review the expected cash again.").int();
const revision = z.number("Reload the page and try again.").int().positive();

export const submitCountContract = z
  .object({
    /** Left out for today. */
    targetBusinessDate: businessDate.optional(),
    actualCashInput: rupees({ allowZero: true }),
    remarks: optionalText("Remarks", CLOSING_LIMITS.REMARKS_MAX),
    physicalCountConfirmed: z.literal(true, { error: "Confirm that you have physically counted the cash in the shared counter." }),
    reviewedExpectedPaise: paise,
    openedBusinessDate: businessDate,
  })
  .transform(({ actualCashInput, ...input }) => ({ ...input, countedPaise: actualCashInput }));

export const recountContract = z.object({
  reason: requiredText("Recount reason", CLOSING_LIMITS.REASON_MAX),
  expectedRevisionNumber: revision,
});

export const lockClosingContract = z
  .object({
    verifiedCashInput: rupees({ allowZero: true }),
    verifiedDiffersReason: optionalText("Verification note", CLOSING_LIMITS.REASON_MAX),
    adjustmentReason: optionalText("Adjustment reason", CLOSING_LIMITS.REASON_MAX),
    physicalCashVerified: z.literal(true, { error: "Confirm physical cash verification before locking the business day." }),
    reviewedExpectedPaise: paise,
    reviewedRevisionNumber: revision,
  })
  .transform(({ verifiedCashInput, ...input }) => ({ ...input, verifiedPaise: verifiedCashInput }));

export const closingQueryContract = z.object({ date: businessDate.optional() });

export type SubmitCountRequest = z.output<typeof submitCountContract>;
export type RecountRequest = z.output<typeof recountContract>;
export type LockClosingRequest = z.output<typeof lockClosingContract>;
