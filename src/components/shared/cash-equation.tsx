import * as React from "react";
import { AmountDisplay } from "@/components/shared/amount-display";
import { cn } from "@/lib/utils";
import type { MoneyAmount } from "@shared/types/money";

export interface CashEquationProps {
  /** Null when the ledger does not cover the period. */
  openingPaise: MoneyAmount | null;
  cashInPaise: MoneyAmount;
  expensesPaise: MoneyAmount;
  handoversPaise: MoneyAmount;
  adjustmentsPaise: MoneyAmount;
  totalPaise: MoneyAmount | null;
  totalLabel?: string;
  notes?: Partial<Record<"opening" | "cashIn" | "expenses" | "handovers" | "adjustments" | "total", string>>;
  className?: string;
}

/**
 * The counter's sum, written the way a cash book is ruled:
 * opening + cash in - expenses - handover + adjustments = cash in counter.
 */
export function CashEquation({
  openingPaise,
  cashInPaise,
  expensesPaise,
  handoversPaise,
  adjustmentsPaise,
  totalPaise,
  totalLabel = "Cash in counter",
  notes = {},
  className,
}: CashEquationProps) {
  const terms = [
    { sign: "", word: "", label: "Opening", paise: openingPaise, note: notes.opening },
    { sign: "+", word: "plus ", label: "Cash in", paise: cashInPaise, note: notes.cashIn, tone: "positive" as const },
    { sign: "−", word: "minus ", label: "Expenses", paise: expensesPaise, note: notes.expenses, tone: "negative" as const },
    { sign: "−", word: "minus ", label: "Handover", paise: handoversPaise, note: notes.handovers },
    {
      sign: adjustmentsPaise < 0 ? "−" : "+",
      word: adjustmentsPaise < 0 ? "minus " : "plus ",
      label: "Adjustments",
      paise: Math.abs(adjustmentsPaise),
      note: notes.adjustments,
    },
  ];

  return (
    <div
      role="group"
      aria-label="How the cash adds up"
      data-testid="cash-equation"
      className={cn("flex flex-col gap-4 xl:flex-row xl:items-stretch xl:gap-6", className)}
    >
      <div className="flex min-w-0 flex-col rounded-[14px] bg-[var(--primary)] px-5 py-4 text-white shadow-[var(--shadow-primary-raised)] xl:order-last xl:min-w-56 xl:justify-center">
        <p className="text-sm font-medium">
          <span className="sr-only">equals </span>
          {totalLabel}
        </p>
        <div>
          {totalPaise === null ? (
            <span className="text-xl font-semibold">Unavailable</span>
          ) : (
            <AmountDisplay
              paise={totalPaise}
              className="text-3xl font-semibold tracking-tight text-white sm:text-4xl xl:text-3xl"
            />
          )}
          {notes.total ? <span className="mt-1 block text-xs text-white/90">{notes.total}</span> : null}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col divide-y divide-[var(--hairline)] xl:flex-row xl:items-center xl:divide-y-0">
        {terms.map((term) => (
          <div
            key={term.label}
            className="flex min-w-0 flex-1 items-start gap-3 py-2.5 xl:gap-2.5 xl:py-1"
          >
            <span
              aria-hidden="true"
              className="w-4 shrink-0 text-center text-lg leading-6 text-[var(--muted-foreground)] xl:mt-5"
            >
              {term.sign}
            </span>
            <div className="flex min-w-0 flex-1 items-start justify-between gap-3 xl:block">
              <p className="text-sm text-[var(--foreground-secondary)]">
                <span className="sr-only">{term.word}</span>
                {term.label}
              </p>
              <div className="text-right xl:text-left">
                {term.paise === null ? (
                  <span className="text-base font-semibold text-[var(--warning)]">Unavailable</span>
                ) : (
                  <AmountDisplay paise={term.paise} tone={term.tone} className="xl:text-lg" />
                )}
                {term.note ? (
                  <span className="block text-xs text-[var(--muted-foreground)]">{term.note}</span>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
