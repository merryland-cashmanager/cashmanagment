import * as React from "react";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** The one rupee field used by every form that takes an amount. */
export function AmountInput({ className, ...props }: Omit<InputProps, "type" | "inputMode">) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xl font-semibold text-[var(--foreground-secondary)]"
      >
        ₹
      </span>
      <Input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        {...props}
        className={cn("tabular-nums-inr h-14 pl-10 !text-2xl font-semibold", className)}
      />
    </div>
  );
}
