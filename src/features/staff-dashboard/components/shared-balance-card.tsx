import * as React from "react";
import { Clock, IndianRupee } from "lucide-react";
import { AmountDisplay, StatusBadge } from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatBusinessDate, formatTimeIST } from "@/lib/dates";
import type { ClosingStatus, SharedCounterSnapshot } from "@/types";

export interface SharedBalanceCardProps {
  sharedCounter: SharedCounterSnapshot;
  closingStatus: ClosingStatus;
}

export function SharedBalanceCard({
  sharedCounter,
  closingStatus,
}: SharedBalanceCardProps) {
  const statusMap: Record<ClosingStatus, { status: "open" | "submitted" | "locked"; label: string }> = {
    open: { status: "open", label: "Counter Open" },
    submitted: { status: "submitted", label: "Closing Submitted" },
    locked: { status: "locked", label: "Day Locked" },
  };
  const badgeInfo = statusMap[closingStatus];

  return (
    <Card variant="elevated" aria-label="Shared Cash Counter Summary">
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-primary-raised)]">
              <IndianRupee className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Shared Cash Balance
              </p>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Single shared counter · {formatBusinessDate(sharedCounter.businessDate)}
              </p>
            </div>
          </div>

          <StatusBadge status={badgeInfo.status} label={badgeInfo.label} />
        </div>

        <div>
          <AmountDisplay
            paise={sharedCounter.sharedCashBalancePaise}
            size="xl"
            className="text-3xl sm:text-4xl"
          />
          {sharedCounter.isProvisionalOpening ? (
            <p className="mt-1 text-xs font-medium text-[var(--warning)]">
              Includes provisional opening balance pending previous-day closing verification.
            </p>
          ) : null}
        </div>

        <Separator />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-recessed-sm)]">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">
              Today&apos;s Opening Balance
              {sharedCounter.isProvisionalOpening ? " (Provisional)" : ""}
            </p>
            <AmountDisplay
              paise={sharedCounter.openingBalancePaise}
              size="md"
              className="mt-0.5"
            />
          </div>

          <div className="rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 shadow-[var(--shadow-recessed-sm)]">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">
              Counter Activity Timestamp
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-[var(--foreground)]">
              <Clock
                className="size-3.5 shrink-0 text-[var(--foreground-secondary)]"
                aria-hidden="true"
              />
              <span>
                {sharedCounter.lastUpdatedAt
                  ? `Updated ${formatTimeIST(sharedCounter.lastUpdatedAt)} IST`
                  : "No entries recorded today"}
              </span>
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
