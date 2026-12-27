"use client";

import * as React from "react";
import { CalendarClock } from "lucide-react";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useStaffClosing } from "@/features/staff-dashboard/hooks/use-staff-closing";
import { formatBusinessDate } from "@/lib/dates";
import { ClosingStatusCard } from "./closing-status-card";
import { OperationalAlertsBanner } from "./operational-alerts-banner";
import { SharedBalanceCard } from "./shared-balance-card";

export function StaffClosingView() {
  const { data, isLoading, error, reload } = useStaffClosing();

  if (isLoading) {
    return (
      <div className="space-y-5" aria-label="Loading daily closing status">
        <LoadingState label="Loading daily closing status..." rows={3} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load closing status"
        description={error ?? "Could not retrieve today's closing status."}
        onRetry={() => void reload()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Closing Status"
        description={`Read-only shared counter reconciliation status for ${formatBusinessDate(
          data.businessDate
        )} (IST)`}
        badge={<StatusBadge status="demo" label="Submission · Phase 08" />}
      />

      <OperationalAlertsBanner alerts={data.operationalStatus.safeAlerts} />

      <SharedBalanceCard
        sharedCounter={data.sharedCounter}
        closingStatus={data.operationalStatus.closingStatus}
      />

      <ClosingStatusCard
        operationalStatus={data.operationalStatus}
        showLinkToClosing={false}
      />

      <Card variant="recessed">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2.5">
            <CalendarClock
              className="size-4.5 text-[var(--primary)]"
              aria-hidden="true"
            />
            <CardTitle className="text-base">
              Phase 08 Closing Workflow Notice
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-[var(--foreground-secondary)]">
          <p>
            Physical cash count submission and end-of-day reconciliation will be
            enabled in <strong>Phase 08 — Daily Closing &amp; Opening Balance</strong>.
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            Only Owner / Admin can verify discrepancies, record reasoned signed
            adjustments, and lock a business day.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
