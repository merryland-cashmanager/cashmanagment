import { z } from "zod";
import { CASH_IN_LIMITS } from "@shared/utils/limits";
import { entryFields, optionalText } from "./fields";

/** Reads the fields that belong to the chosen way of collecting, and drops the others. */
export const createCashInContract = z
  .object({
    ...entryFields,
    collectionMode: z.enum(["individual", "consolidated"], "Select a valid collection mode."),
    customerName: optionalText("Customer or patient name", CASH_IN_LIMITS.CUSTOMER_NAME_MAX),
    consolidatedReference: optionalText("Collection reference", CASH_IN_LIMITS.CONSOLIDATED_REF_MAX),
    salesCountInput: z.string().trim().nullish(),
    confirmNoOverlap: z.boolean().nullish(),
    remarks: optionalText("Remarks", CASH_IN_LIMITS.REMARKS_MAX),
  })
  .transform(({ amountInput, salesCountInput, confirmNoOverlap, customerName, consolidatedReference, ...input }, ctx) => {
    const refuse = (message: string) => {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    const base = { ...input, amountPaise: amountInput };
    if (input.collectionMode === "individual") {
      if (!customerName) return refuse("Customer or patient name is required.");
      return { ...base, customerName, consolidatedReference: undefined, salesCount: undefined };
    }
    if (!consolidatedReference) return refuse("Consolidated collection reference is required.");
    if (!confirmNoOverlap) return refuse("Confirm that no previously recorded collections are included.");
    const salesCount = parseSalesCount(salesCountInput);
    if (salesCount === null) return refuse(`Number of sales must be a whole number between 1 and ${CASH_IN_LIMITS.SALES_COUNT_MAX.toLocaleString("en-IN")}.`);
    return { ...base, customerName: undefined, consolidatedReference, salesCount };
  });

/** Undefined when left blank, null when it isn't a usable number. */
export function parseSalesCount(text: string | null | undefined): number | undefined | null {
  if (!text) return undefined;
  const count = /^\d{1,7}$/.test(text) ? Number(text) : 0;
  return count >= 1 && count <= CASH_IN_LIMITS.SALES_COUNT_MAX ? count : null;
}

export type CreateCashInRequest = z.output<typeof createCashInContract>;
