import * as React from "react";
import { AlertTriangle, Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { OperationalAlert } from "@/types";

export interface OperationalAlertsBannerProps {
  alerts: readonly OperationalAlert[];
}

export function OperationalAlertsBanner({
  alerts,
}: OperationalAlertsBannerProps) {
  if (alerts.length === 0) {
    return null;
  }

  return (
    <section aria-label="Operational status alerts" className="space-y-3">
      {alerts.map((alert) => {
        const isWarning = alert.severity === "warning";
        const Icon = isWarning ? AlertTriangle : Info;

        return (
          <Card
            key={alert.id}
            variant="alert"
            tone={isWarning ? "warning" : "info"}
            role={isWarning ? "status" : undefined}
          >
            <CardContent className="flex items-start gap-3 p-4">
              <Icon
                className={
                  isWarning
                    ? "mt-0.5 size-5 shrink-0 text-[var(--warning)]"
                    : "mt-0.5 size-5 shrink-0 text-[var(--primary)]"
                }
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {alert.title}
                </p>
                <p className="text-xs leading-relaxed text-[var(--foreground-secondary)] sm:text-sm">
                  {alert.message}
                </p>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
