import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface LoadingStateProps {
  label?: string;
  rows?: number;
  className?: string;
}

export function LoadingState({
  label = "Loading workspace...",
  rows = 3,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn("space-y-4", className)}
    >
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="space-y-2.5">
            {Array.from({ length: rows }).map((_, index) => (
              <Skeleton
                key={index}
                className={cn("h-4", index === rows - 1 ? "w-2/3" : "w-full")}
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
