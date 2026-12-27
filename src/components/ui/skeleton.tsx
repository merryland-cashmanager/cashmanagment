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
        "animate-pulse rounded-[var(--radius-input)] bg-[#DCE1E7] shadow-[var(--shadow-recessed-sm)]",
        className
      )}
      {...props}
    />
  );
}
