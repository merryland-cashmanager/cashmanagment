export const BUSINESS_TIMEZONE = "Asia/Kolkata";

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const IST_DISPLAY_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: BUSINESS_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const IST_DISPLAY_DATETIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: BUSINESS_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const IST_DISPLAY_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: BUSINESS_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Returns the current business date (YYYY-MM-DD) in Asia/Kolkata regardless of browser timezone.
 */
export function getCurrentBusinessDateIST(referenceDate: Date = new Date()): string {
  return IST_DATE_FORMATTER.format(referenceDate);
}

/**
 * Validates strict YYYY-MM-DD calendar date syntax and calendar validity.
 */
export function isValidBusinessDate(isoDate: string): boolean {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcCheck = new Date(Date.UTC(year, month - 1, day));

  return (
    utcCheck.getUTCFullYear() === year &&
    utcCheck.getUTCMonth() === month - 1 &&
    utcCheck.getUTCDate() === day
  );
}

/**
 * Adds or subtracts whole calendar days from an IST YYYY-MM-DD business date safely.
 */
export function addDaysToBusinessDate(isoDate: string, deltaDays: number): string {
  if (!isValidBusinessDate(isoDate)) {
    throw new RangeError(`Invalid business date: ${isoDate}`);
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays, 6, 30, 0));
  return IST_DATE_FORMATTER.format(shifted);
}

/**
 * Builds an ISO UTC timestamp corresponding to an IST wall-clock time on a YYYY-MM-DD date.
 */
export function createIstTimestamp(
  isoDate: string,
  hour24: number,
  minute: number
): string {
  if (!isValidBusinessDate(isoDate)) {
    throw new RangeError(`Invalid business date: ${isoDate}`);
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  // IST is UTC+05:30 -> subtract 330 minutes from UTC date components.
  const utcMs =
    Date.UTC(year, month - 1, day, hour24, minute, 0) - 330 * 60 * 1000;
  return new Date(utcMs).toISOString();
}

/**
 * Formats a YYYY-MM-DD business date for display in IST without local-timezone date shifting.
 */
export function formatBusinessDate(isoDate: string): string {
  if (!isValidBusinessDate(isoDate)) {
    return isoDate;
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  const stableInstant = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  return IST_DISPLAY_DATE_FORMATTER.format(stableInstant);
}

/**
 * Formats an ISO timestamp in Asia/Kolkata local display format.
 */
export function formatDateTimeIST(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp;
  }
  return IST_DISPLAY_DATETIME_FORMATTER.format(date);
}

/**
 * Formats an ISO timestamp's clock time in Asia/Kolkata (e.g., "09:45 am").
 */
export function formatTimeIST(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp;
  }
  return IST_DISPLAY_TIME_FORMATTER.format(date);
}

/**
 * Returns the first day (YYYY-MM-01) of the calendar month for an IST YYYY-MM-DD date.
 */
export function getStartOfMonthIST(isoDate: string): string {
  if (!isValidBusinessDate(isoDate)) {
    throw new RangeError(`Invalid business date: ${isoDate}`);
  }
  return `${isoDate.slice(0, 7)}-01`;
}

/**
 * Resolves and validates an inclusive IST business-date range preset or custom bounds.
 */
export function resolveIstDateRange(params: {
  preset: "today" | "yesterday" | "last_7_days" | "this_month" | "custom";
  currentBusinessDate: string;
  customFrom?: string;
  customTo?: string;
}):
  | { ok: true; fromDate: string; toDate: string }
  | { ok: false; message: string } {
  const { preset, currentBusinessDate, customFrom, customTo } = params;
  if (preset === "today") {
    return { ok: true, fromDate: currentBusinessDate, toDate: currentBusinessDate };
  }
  if (preset === "yesterday") {
    const yest = addDaysToBusinessDate(currentBusinessDate, -1);
    return { ok: true, fromDate: yest, toDate: yest };
  }
  if (preset === "last_7_days") {
    return {
      ok: true,
      fromDate: addDaysToBusinessDate(currentBusinessDate, -6),
      toDate: currentBusinessDate,
    };
  }
  if (preset === "this_month") {
    return {
      ok: true,
      fromDate: getStartOfMonthIST(currentBusinessDate),
      toDate: currentBusinessDate,
    };
  }

  const from = (customFrom ?? "").trim();
  const to = (customTo ?? "").trim();
  if (!from || !to) {
    return { ok: false, message: "Select both From Date and To Date." };
  }
  if (!isValidBusinessDate(from) || !isValidBusinessDate(to)) {
    return {
      ok: false,
      message: "Enter valid calendar dates in YYYY-MM-DD format.",
    };
  }
  if (from > to) {
    return {
      ok: false,
      message: "From Date cannot be later than To Date.",
    };
  }
  if (from > currentBusinessDate || to > currentBusinessDate) {
    return {
      ok: false,
      message: "Future business dates are not supported.",
    };
  }
  return { ok: true, fromDate: from, toDate: to };
}
