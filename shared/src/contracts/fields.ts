import { z } from "zod";
import { isValidBusinessDate } from "@shared/utils/dates";
import { parseRupeesToPaise } from "@shared/utils/money";

/** A rupee amount as typed, for example "1,50,000.50". Comes out as whole paise. */
export const rupees = (options: { allowZero?: boolean } = {}) =>
  z.string("Amount is required.").transform((text, ctx) => {
    const result = parseRupeesToPaise(text, options);
    if (result.ok) return result.paise;
    ctx.addIssue({ code: "custom", message: result.error });
    return z.NEVER;
  });

/** Text that may be left out. Blank counts as left out. */
export const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .nullish()
    .transform((text) => text || undefined);

export const requiredText = (label: string, max: number) =>
  z.string(`${label} is required.`).trim().min(1, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);

export const businessDate = z.string("Choose a date.").refine(isValidBusinessDate, "Choose a valid date.");

export const recordId = (message: string) => z.uuid(message);

/** Shared by cash in and expense. */
export const entryFields = {
  departmentId: recordId("Choose a department.").optional(),
  categoryId: recordId("Choose a category."),
  amountInput: rupees(),
  businessDate: businessDate.optional(),
  backdateReason: optionalText("Reason", 300),
  previewRevision: z.string().max(100).optional(),
  openedBusinessDate: businessDate,
};
