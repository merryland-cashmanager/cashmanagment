"use client";

import * as React from "react";
import {
  ErrorState,
  PageHeader,
  PageSkeleton,
} from "@/components/shared";
import { useStaffDashboard } from "@/features/staff-dashboard/hooks/use-staff-dashboard";
import { formatBusinessDate } from "@shared/utils/dates";
import { staffWorkspaceService } from "@/services";
import { useSessionStore } from "@/stores";
import type { StaffSafeTransaction } from "@shared/types/transaction";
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
    return <PageSkeleton kind="dashboard" label="Loading Staff dashboard" />;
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
        description={`${data.user.name} · ${formatBusinessDate(
          data.sharedCounter.businessDate
        )} (IST)`}
      />

      {/* Shared Counter Balance & Opening Balance */}
      <SharedBalanceCard
        sharedCounter={data.sharedCounter}
        closingStatus={data.operationalStatus.closingStatus}
      />

      {/* Quick Actions (disabled when day submitted or locked + Admin-only Handover indicator) */}
      <QuickActionsRow
        departmentCode={data.department?.code ?? null}
        departmentName={data.department?.name ?? null}
        categories={data.assignedCategories}
        closingStatus={data.operationalStatus.closingStatus}
      />

      {/* Safe Operational Alerts (Provisional opening / closing reminders) */}
      <OperationalAlertsBanner alerts={data.operationalStatus.safeAlerts} />

      {/* Personal Current-Day Cash In & Expense Summaries */}
      <PersonalSummaryCards summary={data.personalSummary} />

      {/* Recent Personal Activity */}
      <RecentActivityCard
        transactions={data.recentTransactions}
        totalTodayCount={data.personalSummary.transactionCount}
        onSelectTransaction={(txId) => void handleSelectTransaction(txId)}
      />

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
