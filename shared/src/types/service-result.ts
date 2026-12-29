export type ServiceErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "invalid_input"
  | "not_found"
  | "duplicate_reference"
  | "duplicate_submission"
  | "insufficient_balance"
  | "receipt_storage_failed"
  | "closed_day"
  | "policy_blocked"
  | "date_rollover"
  | "conflict"
  | "session_changed"
  | "too_many_requests"
  | "unavailable";

export interface ServiceError {
  code: ServiceErrorCode;
  message: string;
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ServiceError };

export type AccessManagementErrorCode =
  | "unauthorized"
  | "session_invalidated"
  | "validation_error"
  | "duplicate_username"
  | "duplicate_category"
  | "not_found"
  | "admin_account_protected"
  | "department_change_requires_confirmation"
  | "category_department_locked"
  | "usage_change_requires_confirmation"
  | "stale_revision"
  | "credential_unavailable"
  | "storage_failure";
