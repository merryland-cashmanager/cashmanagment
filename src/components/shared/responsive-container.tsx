import * as React from "react";
import { cn } from "@/lib/utils";

export interface ResponsiveContainerProps extends React.ComponentProps<"div"> {
  maxWidth?: "sm" | "md" | "lg" | "xl" | "full";
}

const MAX_WIDTH_MAP: Record<
  NonNullable<ResponsiveContainerProps["maxWidth"]>,
  string
> = {
  sm: "max-w-xl",
  md: "max-w-3xl",
  lg: "max-w-5xl",
  xl: "max-w-6xl",
  full: "max-w-none",
};

export function ResponsiveContainer({
  maxWidth = "xl",
  className,
  ...props
}: ResponsiveContainerProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 sm:px-6 lg:px-8",
        MAX_WIDTH_MAP[maxWidth],
        className
      )}
      {...props}
    />
  );
}
