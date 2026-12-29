import * as React from "react";
import Link from "next/link";
import { CalendarCheck2, ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBusinessDate } from "@shared/utils/dates";
import type { OperationalStatusSnapshot } from "@shared/types/closing";

export interface ClosingStatusCardProps {
  operationalStatus: OperationalStatusSnapshot;
  showLinkToClosing?: boolean;
}

export function ClosingStatusCard({
  operationalStatus,
  showLinkToClosing = true,
}: ClosingStatusCardProps) {
  const statusMap = {
    open: { status: "open" as const, label: "Open" },
    submitted: {
      status: "submitted" as const,
      label: "Pending Verification",
    },
    recount_required: {
      status: "recount" as const,
      label: "Recount Required",
    },
    locked: { status: "locked" as const, label: "Locked" },
  };
  const badge =
    statusMap[
      operationalStatus.closingLifecycle ?? operationalStatus.closingStatus
    ];
  const lifecycle =
    operationalStatus.closingLifecycle ?? operationalStatus.closingStatus;
  const ctaLabel =
    lifecycle === "recount_required"
      ? "Submit Recount"
      : lifecycle === "open"
        ? "Submit Daily Closing"
        : "View Closing Details";

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-[10px] bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-raised-sm)]">
              <CalendarCheck2 className="size-4" aria-hidden="true" />
            </div>
            <CardTitle className="text-base">Daily Closing Status</CardTitle>
          </div>
          <StatusBadge status={badge.status} label={badge.label} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-recessed-sm)]">
          <p className="text-xs font-medium text-[var(--muted-foreground)]">
            Business Date (IST):{" "}
            <span className="font-semibold text-[var(--foreground)]">
              {formatBusinessDate(operationalStatus.businessDate)}
            </span>
          </p>
          <p className="mt-1 text-sm text-[var(--foreground-secondary)]">
            {operationalStatus.statusSummary}
          </p>
        </div>

        {showLinkToClosing ? (
          <Button asChild variant="secondary" size="sm" className="w-full sm:w-auto">
            <Link href="/staff/closing">
              <span>{ctaLabel}</span>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
