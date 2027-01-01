import { z } from "zod";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  STAFF_NAME_MAX_LENGTH,
  USERNAME_ALLOWED_REGEX,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
} from "@shared/utils/access-rules";

export const catalogRevision = z.number().int().optional();
export const confirmed = (message: string) => z.literal(true, { error: message });

const personName = z
  .string("Full name is required.")
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(2, "Full name must be at least 2 characters.")
      .max(STAFF_NAME_MAX_LENGTH, `Full name must not exceed ${STAFF_NAME_MAX_LENGTH} characters.`),
  );

const username = z
  .string("Username is required.")
  .trim()
  .min(USERNAME_MIN_LENGTH, `Username must be at least ${USERNAME_MIN_LENGTH} characters.`)
  .max(USERNAME_MAX_LENGTH, `Username must not exceed ${USERNAME_MAX_LENGTH} characters.`)
  .regex(USERNAME_ALLOWED_REGEX, "Username may contain only letters, numbers, underscores, hyphens, and periods.");

// Never trimmed: spaces at either end are part of the password.
export const newPassword = z
  .string("Password is required.")
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`);

export const PASSWORDS_DIFFER = "The two passwords are different.";

const accessDetails = {
  name: personName,
  username,
  departmentId: z.uuid("Department is required."),
  categoryAssignments: z
    .array(z.object({ categoryId: z.uuid("Choose a valid category."), canCashIn: z.boolean(), canExpense: z.boolean() }))
    .max(200, "Too many categories."),
};

export const createStaffContract = z
  .object({ ...accessDetails, initialPassword: newPassword, confirmPassword: z.string(PASSWORDS_DIFFER), active: z.boolean().optional() })
  .refine((input) => input.initialPassword === input.confirmPassword, { message: PASSWORDS_DIFFER, path: ["confirmPassword"] });

export const updateStaffContract = z.object({
  ...accessDetails,
  confirmDepartmentChange: z.boolean().optional(),
  expectedUpdatedAt: z.string().nullish(),
  expectedCatalogRevision: catalogRevision,
});

export const resetPasswordContract = z
  .object({
    newPassword,
    confirmPassword: z.string(PASSWORDS_DIFFER),
    confirmed: confirmed("Please confirm the password reset."),
    expectedCatalogRevision: catalogRevision,
  })
  .refine((input) => input.newPassword === input.confirmPassword, { message: PASSWORDS_DIFFER, path: ["confirmPassword"] });

export const activationContract = z.object({
  active: z.boolean("Choose active or inactive."),
  confirmed: confirmed("Please confirm the change."),
  expectedCatalogRevision: catalogRevision,
});

export type CreateStaffRequest = z.output<typeof createStaffContract>;
export type UpdateStaffRequest = z.output<typeof updateStaffContract>;
export type ResetPasswordRequest = z.output<typeof resetPasswordContract>;
export type ActivationRequest = z.output<typeof activationContract>;
