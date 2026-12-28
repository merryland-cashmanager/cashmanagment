import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const cardVariants = cva(
  "rounded-[var(--radius-card)] bg-[var(--card)] text-[var(--card-foreground)] transition-[box-shadow,transform] duration-150 ease-out",
  {
    variants: {
      variant: {
        standard: "border border-white/55 shadow-[var(--shadow-raised)]",
        elevated: "border border-white/60 shadow-[var(--shadow-elevated)]",
        recessed: "border border-white/40 shadow-[var(--shadow-recessed)]",
        interactive: [
          "border border-white/55 shadow-[var(--shadow-raised)] cursor-pointer",
          "hover:shadow-[var(--shadow-hover)]",
          "active:shadow-[var(--shadow-pressed)]",
        ].join(" "),
        alert: "border border-white/50 shadow-[var(--shadow-raised-sm)]",
      },
      tone: {
        neutral: "",
        success: "bg-[var(--success-soft)] border-[#1F6D47]/25",
        warning: "bg-[var(--warning-soft)] border-[#855312]/25",
        destructive: "bg-[var(--destructive-soft)] border-[#B64336]/25",
        info: "bg-[#E2EBE8] border-[#287653]/25",
      },
    },
    defaultVariants: {
      variant: "standard",
      tone: "neutral",
    },
  }
);

export interface CardProps
  extends React.ComponentProps<"div">,
    VariantProps<typeof cardVariants> {}

export function Card({
  className,
  variant = "standard",
  tone = "neutral",
  ...props
}: CardProps) {
  return (
    <div
      data-slot="card"
      data-variant={variant}
      className={cn(cardVariants({ variant, tone, className }))}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex flex-col gap-1.5 p-5 sm:p-6", className)}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.ComponentProps<"h3">) {
  return (
    <h3
      data-slot="card-title"
      className={cn(
        "text-base font-semibold tracking-tight text-[var(--foreground)] sm:text-lg",
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-sm text-[var(--foreground-secondary)]", className)}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-5 pb-5 sm:px-6 sm:pb-6", className)}
      {...props}
    />
  );
}

export function CardFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center gap-3 px-5 pb-5 sm:px-6 sm:pb-6", className)}
      {...props}
    />
  );
}

export { cardVariants };
