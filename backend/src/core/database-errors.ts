import "server-only";
import { AppError, appError, invalidInput } from "./errors";

interface PgError {
  code?: string;
  constraint?: string;
  message?: string;
}

/** Drizzle wraps the driver's error; the useful part is its cause. */
export function pgError(error: unknown): PgError {
  const outer = error as PgError & { cause?: PgError };
  return outer?.cause?.code ? outer.cause : (outer ?? {});
}

const RAISED: Record<string, () => AppError> = {
  insufficient_cash: () => appError("insufficient_balance", "There isn't enough cash at the counter for this."),
  business_day_closed: () => appError("closed_day", "This day is already counted or closed. No entries can be added."),
};
const UNIQUE: Record<string, () => AppError> = {
  cash_counter_pkey: () => appError("conflict", "The opening cash is already set."),
  cash_transactions_batch_ref_uq: () => appError("duplicate_reference", "This batch reference is already used today in this department."),
  users_username_key_key: () => appError("duplicate_username", "That username is already used. Choose another."),
  categories_department_id_name_key_key: () => appError("duplicate_category", "This department already has a category with that name."),
};
const LOCK_TIMEOUT = "55P03";
const UNSTORABLE_TEXT = "22021";

/** The clear error for a refusal the database made by itself, or null when it is something unexpected. */
export function toKnownError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  const { code, constraint, message } = pgError(error);
  if (code === "P0001" && message && message in RAISED) return RAISED[message]();
  if (code === "23505" && constraint && constraint in UNIQUE) return UNIQUE[constraint]();
  if (code === LOCK_TIMEOUT) return appError("unavailable", "The counter is busy. Try again in a moment.");
  if (code === UNSTORABLE_TEXT) return invalidInput("The text has a character that can't be saved. Type it again.");
  return null;
}
