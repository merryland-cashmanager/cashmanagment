import type { CurrencyFormatOptions, MoneyAmount, MoneyParseResult } from "@shared/types/money";

const INR_TWO_DECIMAL_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const INR_WHOLE_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats integer paise in Indian Rupee (en-IN) notation, e.g. ₹1,25,000.00.
 */
export function formatINR(
  paise: MoneyAmount,
  options: CurrencyFormatOptions = {}
): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError("Monetary amount must be a safe integer in paise.");
  }

  const { showPlus = false, fractionDigits = 2 } = options;
  const isNegative = paise < 0;
  const absoluteRupees = Math.abs(paise) / 100;
  const formatter =
    fractionDigits === 0 ? INR_WHOLE_FORMATTER : INR_TWO_DECIMAL_FORMATTER;
  const formatted = formatter.format(absoluteRupees);

  if (isNegative) {
    return `-${formatted}`;
  }
  if (showPlus && paise > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Technical safe ceiling for JS integer paise storage (₹99,99,99,999.99 = 99,999,999,999 paise),
 * well below Number.MAX_SAFE_INTEGER (9,007,199,254,740,991) to prevent summation overflow.
 */
export const MAX_SAFE_PAISE_LIMIT = 99_999_999_999;

const RUPEE_INPUT_PATTERN =
  /^([+-])?(?:(\d+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?|\.(\d{1,2}))$/;

/**
 * Safely parses a rupee string or number into integer paise using exact string/BigInt
 * arithmetic without binary floating-point multiplication.
 */
export function parseRupeesToPaise(
  rawInput: string | number,
  options: { allowZero?: boolean; allowNegative?: boolean } = {}
): MoneyParseResult {
  const { allowZero = false, allowNegative = false } = options;

  if (typeof rawInput === "number") {
    if (!Number.isFinite(rawInput)) {
      return { ok: false, error: "Enter a valid finite monetary amount." };
    }
  }

  const rawText = String(rawInput).trim();
  if (!rawText) {
    return { ok: false, error: "Amount is required." };
  }

  // Reject scientific notation or unexpected whitespace explicitly.
  if (/[eE\s]/.test(rawText)) {
    return {
      ok: false,
      error: "Enter a valid INR amount with up to 2 decimal places.",
    };
  }

  const match = RUPEE_INPUT_PATTERN.exec(rawText);
  if (!match) {
    return {
      ok: false,
      error: "Enter a valid INR amount with up to 2 decimal places.",
    };
  }

  const sign = match[1] === "-" ? BigInt(-1) : BigInt(1);
  const wholeDigits = (match[2] ?? "0").replaceAll(",", "");
  const fracDigits = (match[3] ?? match[4] ?? "").padEnd(2, "0");

  const paiseMagnitude =
    BigInt(wholeDigits) * BigInt(100) + BigInt(fracDigits);
  const signedPaise = sign * paiseMagnitude;

  if (
    signedPaise > BigInt(MAX_SAFE_PAISE_LIMIT) ||
    signedPaise < -BigInt(MAX_SAFE_PAISE_LIMIT)
  ) {
    return { ok: false, error: "Amount exceeds safe numeric range." };
  }

  const paise = Number(signedPaise);
  if (!Number.isSafeInteger(paise)) {
    return { ok: false, error: "Amount exceeds safe numeric range." };
  }

  if (!allowNegative && paise < 0) {
    return { ok: false, error: "Amount cannot be negative." };
  }

  if (!allowZero && paise === 0) {
    return { ok: false, error: "Amount must be greater than zero." };
  }

  return { ok: true, paise };
}

/** Paise as a person would type them, for filling a field. Blank for nothing. */
export function formatPaiseAsEditableRupees(paise: MoneyAmount): string {
  if (!Number.isSafeInteger(paise) || paise <= 0) return "";
  const cents = paise % 100;
  return `${Math.trunc(paise / 100)}${cents ? `.${String(cents).padStart(2, "0")}` : ""}`;
}
