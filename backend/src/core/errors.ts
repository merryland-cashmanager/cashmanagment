import "server-only";
import type { AccessManagementErrorCode, ServiceErrorCode } from "@shared/types/service-result";

export type AppErrorCode = ServiceErrorCode | AccessManagementErrorCode;

const STATUS: Partial<Record<AppErrorCode, number>> = {
  invalid_input: 400,
  validation_error: 400,
  unauthenticated: 401,
  session_invalidated: 401,
  forbidden: 403,
  unauthorized: 403,
  not_found: 404,
  too_many_requests: 429,
  receipt_storage_failed: 502,
  unavailable: 503,
};

/** An expected refusal, with a message written for the person using the app. Everything else becomes a generic 503. */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly retryAfterSeconds?: number;

  constructor(code: AppErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code] ?? 409;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** The app isn't set up right. Its message names settings, never values, so it may be logged. People see a generic error. */
export class SetupError extends Error {}

export const appError = (code: AppErrorCode, message: string, retryAfterSeconds?: number) =>
  new AppError(code, message, retryAfterSeconds);

export const invalidInput = (message: string) => appError("invalid_input", message);
export const notFound = (what: string) => appError("not_found", `${what} not found.`);
export const unauthenticated = () => appError("unauthenticated", "Please sign in again to continue.");
