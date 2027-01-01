"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Choice {
  value: string;
  label: string;
  note?: React.ReactNode;
  testId?: string;
}

export interface ChoiceGroupProps {
  choices: readonly Choice[];
  value: string | undefined;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

/** Pick one from a short list, shown as tappable tiles. */
export function ChoiceGroup({
  choices,
  value,
  onValueChange,
  disabled,
  className,
  ...aria
}: ChoiceGroupProps) {
  return (
    <div role="radiogroup" className={cn("grid grid-cols-2 gap-2.5", className)} {...aria}>
      {choices.map((choice) => {
        const selected = choice.value === value;
        return (
          <button
            key={choice.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            data-testid={choice.testId}
            onClick={() => onValueChange(choice.value)}
            className={cn(
              "flex min-h-12 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[12px] border px-3.5 py-2.5 text-left",
              "transition-[box-shadow,border-color,background-color] duration-150 ease-out",
              "disabled:cursor-not-allowed disabled:opacity-60",
              selected
                ? "border-[var(--primary)] bg-[var(--success-soft)] text-[var(--primary)] shadow-[var(--shadow-selected)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--primary)]/50"
            )}
          >
            <span className="min-w-0">
              <span className="block text-sm font-medium break-words">{choice.label}</span>
              {choice.note ? (
                <span className="block text-xs text-[var(--foreground-secondary)]">{choice.note}</span>
              ) : null}
            </span>
            {selected ? <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}
