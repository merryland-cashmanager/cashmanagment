import { z } from "zod";
import { HANDOVER_LIMITS } from "@shared/utils/limits";
import { businessDate, optionalText, rupees } from "./fields";

const WHO = "Select who physically handed over this cash.";

export const createHandoverContract = z
  .object({
    amountInput: rupees(),
    /** "shared_counter" or "staff:<user id>". */
    sourceKey: z.string(WHO).trim(),
    remarks: optionalText("Remarks", HANDOVER_LIMITS.REMARKS_MAX),
    physicalReceiptConfirmed: z.literal(true, { error: "Confirm physical receipt and counting of the cash before saving." }),
    reviewedBalancePaise: z.number().int().optional(),
    businessDate: businessDate.optional(),
    openedBusinessDate: businessDate,
  })
  .transform(({ amountInput, sourceKey, ...input }, ctx) => {
    const staff = /^staff:(.+)$/.exec(sourceKey)?.[1];
    if (sourceKey === "shared_counter") return { ...input, amountPaise: amountInput, sourceUserId: null };
    if (staff && z.uuid().safeParse(staff).success) return { ...input, amountPaise: amountInput, sourceUserId: staff };
    ctx.addIssue({ code: "custom", message: WHO });
    return z.NEVER;
  });

export type CreateHandoverRequest = z.output<typeof createHandoverContract>;
