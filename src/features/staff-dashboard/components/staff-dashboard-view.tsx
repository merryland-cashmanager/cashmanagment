"use client";

import * as React from "react";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useStaffDashboard } from "@/features/staff-dashboard/hooks/use-staff-dashboard";
import { formatBusinessDate } from "@/lib/dates";
import { staffWorkspaceService } from "@/services";
import { useSessionStore } from "@/stores";
import type { StaffSafeTransaction } from "@/types";
import { AssignedCategoriesCard } from "./assigned-categories-card";
import { ClosingStatusCard } from "./closing-status-card";
import { OperationalAlertsBanner } from "./operational-alerts-banner";
import { PersonalSummaryCards } from "./personal-summary-cards";
import { QuickActionsRow } from "./quick-actions-row";
import { RecentActivityCard } from "./recent-activity-card";
import { SharedBalanceCard } from "./shared-balance-card";
import { TransactionDetailDialog } from "./transaction-detail-dialog";

export function StaffDashboardView() {
  const sessionUserId = useSessionStore((state) => state.session?.user.id ?? null);
  const { data, businessDate, isLoading, error, reload } = useStaffDashboard();
  const scopeKey = sessionUserId ? `${sessionUserId}:${businessDate}` : "";

  const [scopedDetail, setScopedDetail] = React.useState<{
    scopeKey: string;
    open: boolean;
    isLoading: boolean;
    transaction: StaffSafeTransaction | null;
    error: string | null;
  }>({
    scopeKey: "",
    open: false,
    isLoading: false,
    transaction: null,
    error: null,
  });
  const detailRequestRef = React.useRef(0);

  async function handleSelectTransaction(transactionId: string) {
    const reqId = ++detailRequestRef.current;
    const expectedUserId = sessionUserId;
    const currentScope = scopeKey;
    setScopedDetail({
      scopeKey: currentScope,
      open: true,
      isLoading: true,
      transaction: null,
      error: null,
    });

    const result = await staffWorkspaceService.getAuthorizedTransactionDetail(
      transactionId,
      businessDate
    );

    if (reqId !== detailRequestRef.current) return;
    if (useSessionStore.getState().session?.user.id !== expectedUserId) return;

    setScopedDetail({
      scopeKey: currentScope,
      open: true,
      isLoading: false,
      transaction: result.ok ? result.data : null,
      error: result.ok ? null : result.error.message,
    });
  }

  const activeDetail =
    scopedDetail.scopeKey === scopeKey ? scopedDetail : null;

  if (isLoading) {
    return (
      <div className="space-y-5" aria-label="Loading Staff dashboard">
        <Card variant="elevated">
          <CardContent className="space-y-4 p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-10 w-52" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          </CardContent>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <LoadingState label="Loading Cash In summary..." rows={2} />
          <LoadingState label="Loading Expense summary..." rows={2} />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load counter dashboard"
        description={
          error ?? "Your counter summary could not be loaded right now."
        }
        onRetry={() => void reload()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${data.department?.name ?? "Counter"} Dashboard`}
        description={`${data.user.name} · Current business day ${formatBusinessDate(
          data.sharedCounter.businessDate
        )} (IST)`}
        badge={
          <StatusBadge
            status="active"
            label={data.department?.name ?? "Staff Counter"}
          />
        }
      />

      {/* 1 & 2. Shared Counter Balance & Opening Balance */}
      <SharedBalanceCard
        sharedCounter={data.sharedCounter}
        closingStatus={data.operationalStatus.closingStatus}
      />

      {/* 3. Safe Operational Alerts (Provisional opening / closing reminders) */}
      <OperationalAlertsBanner alerts={data.operationalStatus.safeAlerts} />

      {/* 4. Personal Current-Day Cash In & Expense Summaries */}
      <PersonalSummaryCards summary={data.personalSummary} />

      {/* 5. Quick Actions (disabled when day submitted or locked + Admin-only Handover indicator) */}
      <QuickActionsRow
        departmentCode={data.department?.code ?? null}
        departmentName={data.department?.name ?? null}
        categories={data.assignedCategories}
        closingStatus={data.operationalStatus.closingStatus}
      />

      {/* 6. Recent Personal Activity */}
      <RecentActivityCard
        transactions={data.recentTransactions}
        totalTodayCount={data.personalSummary.transactionCount}
        onSelectTransaction={(txId) => void handleSelectTransaction(txId)}
      />

      {/* 7. Assigned Categories & Daily Closing Status */}
      <div className="grid gap-5 lg:grid-cols-2">
        <AssignedCategoriesCard
          departmentName={data.department?.name ?? null}
          categories={data.assignedCategories}
        />
        <ClosingStatusCard operationalStatus={data.operationalStatus} />
      </div>

      <TransactionDetailDialog
        open={activeDetail?.open ?? false}
        onOpenChange={(open) => {
          if (!open) {
            detailRequestRef.current += 1;
            setScopedDetail({
              scopeKey,
              open: false,
              isLoading: false,
              transaction: null,
              error: null,
            });
          }
        }}
        isLoading={activeDetail?.isLoading ?? false}
        transaction={activeDetail?.transaction ?? null}
        error={activeDetail?.error ?? null}
        assignedCategories={data.assignedCategories}
        onCorrectionSubmitted={() => void reload()}
      />
    </div>
  );
}
