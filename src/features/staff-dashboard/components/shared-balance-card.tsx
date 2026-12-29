import * as React from "react";
import { IndianRupee } from "lucide-react";
import { AmountDisplay, StatusBadge } from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";
import { formatTimeIST } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import type { SharedCounterSnapshot } from "@shared/types/balance";
import type { ClosingStatus } from "@shared/types/closing";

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
    <Card aria-label="Shared Cash Counter Summary">
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-primary-raised)]">
              <IndianRupee className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium text-[var(--foreground-secondary)]">
                Cash in counter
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
        </div>

        <p className="tabular-nums-inr text-sm text-[var(--foreground-secondary)]">
          Opened at {formatINR(sharedCounter.openingBalancePaise)}
          {sharedCounter.isProvisionalOpening ? " (provisional)" : ""}
          {" · "}
          {sharedCounter.lastUpdatedAt
            ? `Last entry ${formatTimeIST(sharedCounter.lastUpdatedAt)}`
            : "No entries today"}
        </p>
      </CardContent>
    </Card>
  );
}
