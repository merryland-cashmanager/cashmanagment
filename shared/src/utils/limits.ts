/** Largest receipt photo the server accepts. Vercel cuts request bodies off at 4.5 MB. */
export const RECEIPT_MAX_BYTES = 4 * 1024 * 1024;

export const CASH_IN_LIMITS = {
  CUSTOMER_NAME_MAX: 120,
  CONSOLIDATED_REF_MAX: 64,
  REMARKS_MAX: 300,
  SALES_COUNT_MAX: 100_000,
} as const;

export const EXPENSE_LIMITS = {
  PURPOSE_MAX: 160,
  RECIPIENT_MAX: 120,
  REMARKS_MAX: 300,
  RECEIPT_MAX_BYTES,
} as const;

export const HANDOVER_LIMITS = {
  REMARKS_MAX: 300,
} as const;

export const CLOSING_LIMITS = {
  REMARKS_MAX: 300,
  REASON_MAX: 300,
} as const;

export const CORRECTION_LIMITS = {
  REASON_MAX: 300,
  CUSTOMER_NAME_MAX: 120,
  CONSOLIDATED_REF_MAX: 64,
  PURPOSE_MAX: 160,
  RECIPIENT_MAX: 120,
  REMARKS_MAX: 300,
  MAX_SALES_COUNT: 100_000,
} as const;
