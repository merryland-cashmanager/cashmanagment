import { parseRupeesToPaise } from "@shared/utils/money";

export interface CountCheck {
  countedPaise: number | null;
  /** Counted minus expected. Null until an amount is typed. */
  differencePaise: number | null;
  errors: { cash?: string; reason?: string };
}

/** Checks a count. A reason is needed when it doesn't match the expected cash, or the count someone else gave. */
export function checkCount(input: { cash: string; reason: string; expectedPaise: number; submittedPaise?: number | null }): CountCheck {
  const cash = parseRupeesToPaise(input.cash, { allowZero: true });
  if (!cash.ok) return { countedPaise: null, differencePaise: null, errors: { cash: input.cash.trim() ? cash.error : "Enter the cash you counted. Use 0 if there is none." } };
  const differencePaise = cash.paise - input.expectedPaise;
  const changed = typeof input.submittedPaise === "number" && cash.paise !== input.submittedPaise;
  const needsReason = differencePaise !== 0 || changed;
  return {
    countedPaise: cash.paise,
    differencePaise,
    errors: needsReason && !input.reason.trim() ? { reason: differencePaise === 0 ? "Say why your count is different." : "Say why the cash doesn't match." } : {},
  };
}
