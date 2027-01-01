/**
 * Monetary amount represented internally as an integer count of paise (1 INR = 100 paise).
 * Financial calculations and storage must never use floating-point rupee amounts.
 */
export type MoneyAmount = number;

export interface CurrencyFormatOptions {
  /** Prefix positive non-zero values with "+" (useful for signed adjustments). */
  showPlus?: boolean;
  /** Number of fraction digits to display (defaults to 2, e.g., ₹1,250.00). */
  fractionDigits?: 0 | 2;
}

export type MoneyParseResult =
  | { ok: true; paise: MoneyAmount }
  | { ok: false; error: string };
