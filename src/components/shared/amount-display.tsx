import * as React from "react";
import { formatINR } from "@shared/utils/money";
import { cn } from "@/lib/utils";
import type { MoneyAmount } from "@shared/types/money";

export interface AmountDisplayProps {
  paise: MoneyAmount;
  tone?: "default" | "positive" | "negative" | "muted";
  size?: "sm" | "md" | "lg" | "xl";
  showPlus?: boolean;
  fractionDigits?: 0 | 2;
  className?: string;
}

const TONE_CLASS: Record<NonNullable<AmountDisplayProps["tone"]>, string> = {
  default: "text-[var(--foreground)]",
  positive: "text-[var(--success)]",
  negative: "text-[var(--destructive)]",
  muted: "text-[var(--foreground-secondary)]",
};

const SIZE_CLASS: Record<NonNullable<AmountDisplayProps["size"]>, string> = {
  sm: "text-sm font-medium",
  md: "text-base font-semibold",
  lg: "text-xl font-semibold tracking-tight sm:text-2xl",
  xl: "text-2xl font-semibold tracking-tight sm:text-3xl",
};

export function AmountDisplay({
  paise,
  tone = "default",
  size = "md",
  showPlus = false,
  fractionDigits = 2,
  className,
}: AmountDisplayProps) {
  return (
    <span
      className={cn(
        "tabular-nums-inr inline-block whitespace-nowrap",
        TONE_CLASS[tone],
        SIZE_CLASS[size],
        className
      )}
    >
      {formatINR(paise, { showPlus, fractionDigits })}
    </span>
  );
}
