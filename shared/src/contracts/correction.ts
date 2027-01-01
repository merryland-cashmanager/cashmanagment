import { z } from "zod";
import { CORRECTION_LIMITS } from "@shared/utils/limits";
import { businessDate, recordId, requiredText } from "./fields";

// Left as typed: a field that is left out keeps the original value, an empty one clears it.
const text = z.string().max(400, "That is too long.").optional();

const changes = {
  kind: z.enum(["reversal_and_replacement", "reversal_only"], "Choose what to correct."),
  amountInput: text,
  categoryId: recordId("Choose a category.").optional(),
  customerName: text,
  consolidatedReference: text,
  salesCountInput: text,
  purpose: text,
  recipient: text,
  handoverSourceKey: text,
  remarks: text,
};

export const createRequestContract = z.object({
  ...changes,
  transactionId: recordId("Choose an entry."),
  reason: requiredText("A reason for the correction", CORRECTION_LIMITS.REASON_MAX),
  openedBusinessDate: businessDate,
});

export const rejectRequestContract = z.object({ reason: requiredText("A reason for rejecting", CORRECTION_LIMITS.REASON_MAX) });

export const previewCorrectionContract = z.object({ ...changes, originalTransactionId: recordId("Choose an entry.") });

export const commitCorrectionContract = z.object({
  ...changes,
  originalTransactionId: recordId("Choose an entry."),
  reason: requiredText("A reason for the correction", CORRECTION_LIMITS.REASON_MAX),
  requestId: recordId("Choose a request.").optional(),
  reviewRevision: z.string().max(100).optional(),
  openedBusinessDate: businessDate.optional(),
});

export type CreateRequestInput = z.output<typeof createRequestContract>;
export type RejectRequestInput = z.output<typeof rejectRequestContract>;
export type PreviewCorrectionRequest = z.output<typeof previewCorrectionContract>;
export type CommitCorrectionRequest = z.output<typeof commitCorrectionContract>;
