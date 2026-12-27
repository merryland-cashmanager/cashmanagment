import { z } from "zod";
import {
  CATEGORY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  STAFF_NAME_MAX_LENGTH,
  USERNAME_ALLOWED_REGEX,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
} from "@/lib/access-management";

const usernameSchema = z
  .string()
  .transform((value) => value.trim())
  .pipe(
    z
      .string()
      .min(USERNAME_MIN_LENGTH, `Username must be at least ${USERNAME_MIN_LENGTH} characters.`)
      .max(USERNAME_MAX_LENGTH, `Username must not exceed ${USERNAME_MAX_LENGTH} characters.`)
      .regex(
        USERNAME_ALLOWED_REGEX,
        "Username may contain only letters, numbers, underscores, hyphens, and periods.",
      ),
  );

const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`);

export const categoryAssignmentSchema = z.object({
  categoryId: z.string().min(1),
  canCashIn: z.boolean(),
  canExpense: z.boolean(),
});

export const createStaffAccountSchema = z
  .object({
    name: z
      .string()
      .transform((v) => v.trim().replace(/\s+/g, " "))
      .pipe(
        z
          .string()
          .min(2, "Full name must be at least 2 characters.")
          .max(STAFF_NAME_MAX_LENGTH, `Full name must not exceed ${STAFF_NAME_MAX_LENGTH} characters.`),
      ),
    username: usernameSchema,
    initialPassword: passwordSchema,
    confirmPassword: z.string(),
    departmentId: z.string().min(1, "Department is required."),
    categoryAssignments: z.array(categoryAssignmentSchema),
    active: z.boolean().optional(),
  })
  .refine((data) => data.initialPassword === data.confirmPassword, {
    message: "Password confirmation does not match.",
    path: ["confirmPassword"],
  });

export const editStaffAccountSchema = z.object({
  userId: z.string().min(1),
  name: z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(2, "Full name must be at least 2 characters.")
        .max(STAFF_NAME_MAX_LENGTH, `Full name must not exceed ${STAFF_NAME_MAX_LENGTH} characters.`),
    ),
  username: usernameSchema,
  departmentId: z.string().min(1, "Department is required."),
  categoryAssignments: z.array(categoryAssignmentSchema),
  confirmDepartmentChange: z.boolean().optional(),
});

export const resetStaffPasswordSchema = z
  .object({
    userId: z.string().min(1),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
    confirmed: z.literal(true, {
      error: "Please confirm the password reset.",
    }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Password confirmation does not match.",
    path: ["confirmPassword"],
  });

export const createCategorySchema = z.object({
  name: z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(2, "Category name must be at least 2 characters.")
        .max(CATEGORY_NAME_MAX_LENGTH, `Category name must not exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`),
    ),
  departmentId: z.string().min(1, "Department is required."),
  usage: z.enum(["cash_in", "expense", "both"]),
  active: z.boolean().optional(),
});

export const updateCategorySchema = z.object({
  categoryId: z.string().min(1),
  name: z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(2, "Category name must be at least 2 characters.")
        .max(CATEGORY_NAME_MAX_LENGTH, `Category name must not exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`),
    ),
  departmentId: z.string().optional(),
  usage: z.enum(["cash_in", "expense", "both"]),
  confirmedAccessImpact: z.boolean().optional(),
});
