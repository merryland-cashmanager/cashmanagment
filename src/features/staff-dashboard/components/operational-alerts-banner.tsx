import * as React from "react";
import { AlertTriangle, Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { OperationalAlert } from "@shared/types/closing";

export interface OperationalAlertsBannerProps {
  alerts: readonly OperationalAlert[];
  /** Shown beside the first warning, for people who can act on it. */
  action?: React.ReactNode;
  /** For pages where an unverified opening changes nothing the reader can do. */
  hideProvisional?: boolean;
}

export function OperationalAlertsBanner({
  alerts: allAlerts,
  action,
  hideProvisional = false,
}: OperationalAlertsBannerProps) {
  // An open day is the normal state, already shown by the status badge.
  const alerts = allAlerts.filter(
    (alert) =>
      !alert.id.startsWith("alert_closing_pending_") &&
      !(hideProvisional && alert.id.startsWith("alert_prev_unresolved_"))
  );
  if (alerts.length === 0) {
    return null;
  }

  return (
    <section aria-label="Operational status alerts" className="space-y-3">
      {alerts.map((alert, index) => {
        const isWarning = alert.severity === "warning";
        const Icon = isWarning ? AlertTriangle : Info;

        return (
          <Card
            key={alert.id}
            variant="alert"
            tone={isWarning ? "warning" : "info"}
            role={isWarning ? "status" : undefined}
          >
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <Icon
                className={
                  isWarning
                    ? "size-5 shrink-0 self-start text-[var(--warning)]"
                    : "size-5 shrink-0 self-start text-[var(--primary)]"
                }
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 basis-60 space-y-0.5">
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {alert.title}
                </p>
                <p className="text-xs leading-relaxed text-[var(--foreground-secondary)] sm:text-sm">
                  {alert.message}
                </p>
              </div>
              {index === 0 ? action : null}
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
