import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const ICON_COLOUR = {
  warning: "text-[var(--warning)]",
  info: "text-[var(--primary)]",
  success: "text-[var(--success)]",
  destructive: "text-[var(--destructive)]",
};

export interface NoticeProps {
  icon: LucideIcon;
  tone?: keyof typeof ICON_COLOUR;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}

/** Something the person should know before they go on, with at most one thing to press. */
export function Notice({ icon: Icon, tone = "warning", title, children, action }: NoticeProps) {
  return (
    <Card variant="alert" tone={tone} role={tone === "warning" || tone === "destructive" ? "alert" : "status"}>
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Icon className={cn("mt-0.5 size-5 shrink-0", ICON_COLOUR[tone])} aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">{title}</h2>
            {children ? <div className="text-sm break-words text-[var(--foreground-secondary)]">{children}</div> : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </CardContent>
    </Card>
  );
}
