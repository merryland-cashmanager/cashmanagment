import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const iconButtonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center select-none cursor-pointer",
    "transition-[box-shadow,background-color,color,transform] duration-150 ease-out",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]",
    "disabled:pointer-events-none disabled:bg-[var(--disabled-bg)] disabled:text-[var(--disabled-fg)] disabled:shadow-none disabled:border disabled:border-[var(--border)]",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      shape: {
        square: "rounded-[14px]",
        circle: "rounded-full",
      },
      variant: {
        secondary: [
          "bg-[var(--surface)] text-[var(--foreground-secondary)] border border-white/55",
          "shadow-[var(--shadow-raised)]",
          "hover:text-[var(--foreground)] hover:shadow-[var(--shadow-hover)]",
          "active:shadow-[var(--shadow-pressed)] active:translate-y-[0.5px]",
        ].join(" "),
        primary: [
          "bg-[var(--primary)] text-[var(--primary-foreground)]",
          "shadow-[var(--shadow-primary-raised)]",
          "hover:bg-[var(--primary-hover)]",
          "active:bg-[var(--primary-active)] active:shadow-[var(--shadow-primary-pressed)]",
        ].join(" "),
        pressed: [
          "bg-[var(--surface)] text-[var(--foreground)] border border-[var(--border)]/60",
          "shadow-[var(--shadow-pressed)]",
        ].join(" "),
        selected: [
          "bg-[#287653]/10 text-[var(--primary)] border-2 border-[var(--primary)]/55",
          "shadow-[var(--shadow-selected)]",
        ].join(" "),
        destructive: [
          "bg-[var(--destructive)] text-[var(--destructive-foreground)]",
          "shadow-[var(--shadow-destructive-raised)]",
          "active:shadow-[var(--shadow-destructive-pressed)]",
        ].join(" "),
        ghost: [
          "bg-transparent text-[var(--foreground-secondary)]",
          "hover:bg-[var(--surface)] hover:text-[var(--foreground)] hover:shadow-[var(--shadow-raised-sm)]",
          "active:shadow-[var(--shadow-pressed)]",
        ].join(" "),
      },
      size: {
        sm: "size-11 [&_svg]:size-4",
        default: "size-11 [&_svg]:size-5",
        lg: "size-12 [&_svg]:size-5",
      },
    },
    defaultVariants: {
      shape: "square",
      variant: "secondary",
      size: "default",
    },
  }
);

export interface IconButtonProps
  extends Omit<React.ComponentProps<"button">, "aria-label">,
    VariantProps<typeof iconButtonVariants> {
  "aria-label": string;
}

export function IconButton({
  className,
  shape = "square",
  variant = "secondary",
  size = "default",
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      data-slot="icon-button"
      type={type}
      className={cn(iconButtonVariants({ shape, variant, size, className }))}
      {...props}
    />
  );
}

export { iconButtonVariants };
