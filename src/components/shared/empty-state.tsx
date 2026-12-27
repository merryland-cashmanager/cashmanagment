import * as React from "react";
import { Inbox } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Card variant="recessed" className={cn("text-center", className)}>
      <CardContent className="flex flex-col items-center justify-center px-6 py-10">
        <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-raised-sm)]">
          {icon ?? <Inbox className="size-5" aria-hidden="true" />}
        </div>
        <h3 className="text-base font-semibold text-[var(--foreground)]">
          {title}
        </h3>
        <p className="mt-1.5 max-w-md text-sm text-[var(--foreground-secondary)]">
          {description}
        </p>
        {action ? <div className="mt-5">{action}</div> : null}
      </CardContent>
    </Card>
  );
}
