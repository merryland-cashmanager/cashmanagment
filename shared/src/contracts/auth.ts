import { z } from "zod";
import { PASSWORD_MAX_LENGTH } from "@shared/utils/access-rules";

const REQUIRED = "Username and password are required.";

export const signInContract = z.object({
  username: z.string(REQUIRED).trim().min(1, REQUIRED).max(64, "Check your username."),
  password: z.string(REQUIRED).min(1, REQUIRED).max(PASSWORD_MAX_LENGTH, "Check your password."),
});
