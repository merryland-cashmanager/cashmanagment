import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2 max-w-full whitespace-normal text-center",
    "rounded-[var(--radius-button)] font-medium select-none cursor-pointer",
    "transition-[box-shadow,background-color,color,transform] duration-150 ease-out",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]",
    "disabled:pointer-events-none disabled:bg-[var(--disabled-bg)] disabled:text-[var(--disabled-fg)] disabled:shadow-none disabled:border disabled:border-[var(--border)]",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ].join(" "),
  {
    variants: {
      variant: {
        primary: [
          "bg-[var(--primary)] text-[var(--primary-foreground)]",
          "shadow-[var(--shadow-primary-raised)]",
          "hover:bg-[var(--primary-hover)] hover:shadow-[var(--shadow-primary-hover)]",
          "active:bg-[var(--primary-active)] active:shadow-[var(--shadow-primary-pressed)] active:translate-y-[0.5px]",
        ].join(" "),
        default: [
          "bg-[var(--primary)] text-[var(--primary-foreground)]",
          "shadow-[var(--shadow-primary-raised)]",
          "hover:bg-[var(--primary-hover)] hover:shadow-[var(--shadow-primary-hover)]",
          "active:bg-[var(--primary-active)] active:shadow-[var(--shadow-primary-pressed)] active:translate-y-[0.5px]",
        ].join(" "),
        secondary: [
          "bg-[var(--surface)] text-[var(--foreground)] border border-white/50",
          "shadow-[var(--shadow-raised)]",
          "hover:shadow-[var(--shadow-hover)]",
          "active:shadow-[var(--shadow-pressed)] active:translate-y-[0.5px]",
        ].join(" "),
        pressed: [
          "bg-[var(--surface)] text-[var(--foreground)] border border-[var(--border)]/60",
          "shadow-[var(--shadow-pressed)]",
        ].join(" "),
        selected: [
          "bg-[#287653]/10 text-[var(--primary)] border-2 border-[var(--primary)]/55 font-semibold",
          "shadow-[var(--shadow-selected)]",
        ].join(" "),
        destructive: [
          "bg-[var(--destructive)] text-[var(--destructive-foreground)]",
          "shadow-[var(--shadow-destructive-raised)]",
          "hover:bg-[#a13a2e]",
          "active:bg-[#8f3328] active:shadow-[var(--shadow-destructive-pressed)] active:translate-y-[0.5px]",
        ].join(" "),
        outline: [
          "bg-transparent text-[var(--foreground)] border border-[var(--border)]",
          "hover:bg-white/40 hover:shadow-[var(--shadow-raised-sm)]",
          "active:shadow-[var(--shadow-pressed)]",
        ].join(" "),
        ghost: [
          "bg-transparent text-[var(--foreground-secondary)]",
          "hover:bg-[var(--surface)] hover:text-[var(--foreground)] hover:shadow-[var(--shadow-raised-sm)]",
          "active:shadow-[var(--shadow-pressed)]",
        ].join(" "),
      },
      size: {
        sm: "min-h-11 px-3.5 text-xs",
        default: "min-h-11 px-5 text-sm",
        lg: "min-h-12 px-6 text-base",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ComponentProps<"button">,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant = "primary",
  size = "default",
  asChild = false,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { buttonVariants };
