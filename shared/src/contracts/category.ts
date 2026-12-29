import { z } from "zod";
import { CATEGORY_NAME_MAX_LENGTH } from "@shared/utils/access-rules";
import { catalogRevision } from "./staff";

const name = z
  .string("Category name is required.")
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(2, "Category name must be at least 2 characters.")
      .max(CATEGORY_NAME_MAX_LENGTH, `Category name must not exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`),
  );
const usage = z.enum(["cash_in", "expense", "both"], "Choose Cash In, Expense or both.");

export const createCategoryContract = z.object({
  name,
  usage,
  departmentId: z.uuid("Department is required."),
  supportsConsolidatedCollection: z.boolean().optional(),
  active: z.boolean().optional(),
  isProvisional: z.boolean().optional(),
});

export const updateCategoryContract = z.object({
  name,
  usage,
  departmentId: z.uuid("Department is required.").optional(),
  confirmedAccessImpact: z.boolean().optional(),
  expectedCatalogRevision: catalogRevision,
});

export type CreateCategoryRequest = z.output<typeof createCategoryContract>;
export type UpdateCategoryRequest = z.output<typeof updateCategoryContract>;
