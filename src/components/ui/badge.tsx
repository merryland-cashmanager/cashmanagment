import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 py-1 text-xs font-medium whitespace-nowrap select-none",
  {
    variants: {
      variant: {
        neutral:
          "bg-[var(--surface)] text-[var(--foreground-secondary)] border border-white/55 shadow-[var(--shadow-raised-sm)]",
        primary:
          "bg-[#287653]/12 text-[var(--primary)] border border-[#287653]/25 shadow-[var(--shadow-recessed-sm)]",
        success:
          "bg-[#1F6D47]/12 text-[var(--success)] border border-[#1F6D47]/25",
        warning:
          "bg-[#855312]/12 text-[var(--warning)] border border-[#855312]/25",
        destructive:
          "bg-[#B64336]/12 text-[var(--destructive)] border border-[#B64336]/25",
        outline:
          "bg-transparent text-[var(--foreground-secondary)] border border-[var(--border)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

export function Badge({
  className,
  variant = "neutral",
  ...props
}: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant, className }))}
      {...props}
    />
  );
}

export { badgeVariants };
