import { z } from "zod";
import { PASSWORD_MAX_LENGTH } from "@shared/utils/access-rules";
import { PASSWORDS_DIFFER, newPassword } from "./staff";

const REQUIRED = "Username and password are required.";

export const signInContract = z.object({
  username: z.string(REQUIRED).trim().min(1, REQUIRED).max(64, "Check your username."),
  password: z.string(REQUIRED).min(1, REQUIRED).max(PASSWORD_MAX_LENGTH, "Check your password."),
});

export const changePasswordContract = z
  .object({
    currentPassword: z.string("Enter your current password.").min(1, "Enter your current password.").max(PASSWORD_MAX_LENGTH, "Check your current password."),
    newPassword,
    confirmPassword: z.string(PASSWORDS_DIFFER),
  })
  .refine((input) => input.newPassword === input.confirmPassword, { message: PASSWORDS_DIFFER, path: ["confirmPassword"] })
  .refine((input) => input.newPassword !== input.currentPassword, { message: "Choose a password you aren't using now.", path: ["newPassword"] });

export type ChangePasswordRequest = z.output<typeof changePasswordContract>;
