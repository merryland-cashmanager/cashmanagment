import * as React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-[var(--radius-input)] bg-[var(--surface-recessed)] shadow-[var(--shadow-recessed-sm)]",
        className
      )}
      {...props}
    />
  );
}
