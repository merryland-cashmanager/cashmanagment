import { z } from "zod";
import { entryFields } from "./fields";

export const previewEntryContract = z
  .object({ ...entryFields, type: z.enum(["cash_in", "expense"], "Choose cash in or expense.") })
  .transform(({ amountInput, ...input }) => ({ ...input, amountPaise: amountInput }));

export type PreviewEntryRequest = z.output<typeof previewEntryContract>;
