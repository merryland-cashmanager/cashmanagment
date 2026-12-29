import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.ComponentProps<"textarea">;

export function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-20 w-full resize-none min-w-0 rounded-[var(--radius-input)] bg-[var(--input)] px-3.5 py-2.5 text-sm text-[var(--foreground)]",
        "border border-white/40 shadow-[var(--shadow-recessed)]",
        "placeholder:text-[var(--muted-foreground)]",
        "transition-[box-shadow,border-color] duration-150 ease-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]",
        "aria-invalid:border-[var(--destructive)] aria-invalid:ring-2 aria-invalid:ring-[var(--destructive)]/40",
        "disabled:cursor-not-allowed disabled:bg-[var(--disabled-bg)] disabled:text-[var(--disabled-fg)] disabled:shadow-none disabled:border-[var(--border)]",
        className
      )}
      {...props}
    />
  );
}
