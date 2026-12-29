"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  FileBarChart2,
  HandCoins,
  History,
} from "lucide-react";
import {
  CashEquation,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  SectionHeader,
  StatusBadge,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { OperationalAlertsBanner } from "@/features/staff-dashboard/components/operational-alerts-banner";
import { useAdminDashboard } from "@/features/admin-dashboard/hooks/use-admin-dashboard";
import { formatBusinessDate, formatTimeIST } from "@shared/utils/dates";
import { adminDashboardService } from "@/services";
import { useSessionStore } from "@/stores";
import type { AdminSafeTransaction } from "@shared/types/transaction";
import { AdminTransactionDetailDialog } from "./admin-transaction-detail-dialog";
import { AdminTransactionListItem } from "./admin-transaction-list-item";
import { CategoryBreakdownSection } from "./category-breakdown-section";
import { DepartmentOverviewSection } from "./department-overview-section";
import { StaffOverviewSection } from "./staff-overview-section";
import { WeeklyFlowChart } from "./weekly-flow-chart";

export function AdminDashboardView() {
  const sessionUserId = useSessionStore((state) =>
    state.session?.user.role === "admin" ? state.session.user.id : null
  );
  const { data, businessDate, isLoading, error, reload } = useAdminDashboard();
  const scopeKey = sessionUserId ? `${sessionUserId}:${businessDate}` : "";

  const [scopedDetail, setScopedDetail] = React.useState<{
    scopeKey: string;
    open: boolean;
    isLoading: boolean;
    transaction: AdminSafeTransaction | null;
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

    const result =
      await adminDashboardService.getAuthorizedAdminTransactionDetail(
        transactionId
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

  const activeDetail = scopedDetail.scopeKey === scopeKey ? scopedDetail : null;

  if (isLoading) {
    return <PageSkeleton kind="dashboard" label="Loading Admin dashboard" />;
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load Admin dashboard"
        description={
          error ?? "Counter financial summaries could not be loaded right now."
        }
        onRetry={() => void reload()}
      />
    );
  }

  const totalCashInCount = data.departmentSummaries.reduce(
    (sum, d) => sum + d.cashInCount,
    0
  );
  const totalExpenseCount = data.departmentSummaries.reduce(
    (sum, d) => sum + d.expenseCount,
    0
  );

  const closingBadgeStatus =
    data.operationalStatus.closingLifecycle === "locked"
      ? "locked"
      : data.operationalStatus.closingLifecycle === "recount_required"
        ? "recount"
        : data.operationalStatus.closingLifecycle === "submitted"
          ? "submitted"
          : "open";
  const closingBadgeLabel =
    closingBadgeStatus === "open"
      ? "Counter Open"
      : closingBadgeStatus === "recount"
        ? "Recount Required"
        : closingBadgeStatus === "submitted"
          ? "Closing Submitted"
          : "Day Locked";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Counter Dashboard"
        description={`${data.adminUser.name} · ${formatBusinessDate(
          data.businessDate
        )} (IST)`}
        badge={
          <StatusBadge
            status={closingBadgeStatus}
            label={closingBadgeLabel}
          />
        }
      />

      <Card>
        <CardContent className="p-4 sm:p-5">
          <CashEquation
            openingPaise={data.sharedCounter.openingBalancePaise}
            cashInPaise={data.sharedCounter.totalCashInPaise}
            expensesPaise={data.sharedCounter.totalExpensesPaise}
            handoversPaise={data.sharedCounter.totalHandoversPaise}
            adjustmentsPaise={data.sharedCounter.totalSignedAdjustmentsPaise}
            totalPaise={data.sharedCounter.sharedCashBalancePaise}
            notes={{
              opening: data.sharedCounter.isProvisionalOpening
                ? "Provisional"
                : "Carried forward",
              cashIn: `${totalCashInCount} ${totalCashInCount === 1 ? "entry" : "entries"}`,
              expenses: `${totalExpenseCount} ${totalExpenseCount === 1 ? "entry" : "entries"}`,
              handovers: "To Owner",
              adjustments: "From closings",
              total: data.sharedCounter.lastUpdatedAt
                ? `Last entry ${formatTimeIST(data.sharedCounter.lastUpdatedAt)}`
                : "No entries today",
            }}
          />
        </CardContent>
      </Card>

      {/* The sidebar already carries these on desktop; the phone bottom bar does not. */}
      <nav aria-label="Counter actions" className="grid grid-cols-2 gap-3 lg:hidden">
        <Button asChild>
          <Link href="/admin/cash-in">
            <ArrowDownLeft aria-hidden="true" />
            <span>Cash In</span>
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/admin/expense">
            <ArrowUpRight aria-hidden="true" />
            <span>Expense</span>
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/admin/handover">
            <HandCoins aria-hidden="true" />
            <span>Handover</span>
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/admin/closing">
            <CalendarCheck2 aria-hidden="true" />
            <span>Closing</span>
          </Link>
        </Button>
      </nav>

      <OperationalAlertsBanner
        alerts={data.operationalStatus.safeAlerts}
        action={
          data.operationalStatus.outstandingClosingCount > 0 ? (
            <Button asChild variant="secondary" size="sm">
              <Link href="/admin/closing">Review closing</Link>
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <WeeklyFlowChart days={data.weeklyFlow} />
        <div className="grid content-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <DepartmentOverviewSection departments={data.departmentSummaries} />
          <StaffOverviewSection staffSummaries={data.staffSummaries} />
        </div>
      </div>

      {/* 6. Recent Current-Day Activity */}
      <section aria-label="Recent counter activity" className="space-y-3">
        <SectionHeader
          title="Recent activity"
          description={`Latest ${data.recentTransactions.length} of ${data.allTodayTransactionsCount} entries today`}
          actions={
            <Button asChild variant="secondary" size="sm" className="gap-1.5">
              <Link href="/admin/today">
                <span>View All Today</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          }
        />

        {data.recentTransactions.length === 0 ? (
          <EmptyState
            title="No counter activity today"
            description="Entries appear here as soon as they are recorded."
          />
        ) : (
          <Card>
            <CardContent className="p-2 sm:p-3">
              <div className="divide-y divide-[var(--border)]/50">
                {data.recentTransactions.map((tx) => (
                  <AdminTransactionListItem
                    key={tx.id}
                    transaction={tx}
                    onSelect={(txId) => void handleSelectTransaction(txId)}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </section>

      {/* 5. Category Breakdown */}
      <CategoryBreakdownSection categories={data.categorySummaries} />

      {/* Shortcuts, with what is waiting on the Owner */}
      <section aria-label="Shortcuts" className="space-y-3">
        <SectionHeader
          title="Shortcuts"
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Button
            asChild
            variant="secondary"
            className="h-auto min-h-12 justify-between px-4 py-3 text-left"
          >
            <Link href="/admin/handover">
              <span className="flex items-center gap-2">
                <HandCoins className="size-4 text-[var(--primary)]" aria-hidden="true" />
                <span className="text-sm font-medium">Cash Handover</span>
              </span>
              <ArrowRight className="size-4 text-[var(--primary)]" aria-hidden="true" />
            </Link>
          </Button>

          <Button
            asChild
            variant="secondary"
            className="h-auto min-h-12 justify-between px-4 py-3 text-left"
          >
            <Link href="/admin/closing">
              <span className="flex items-center gap-2">
                <CalendarCheck2 className="size-4 text-[var(--primary)]" aria-hidden="true" />
                <span className="text-sm font-medium">Daily Closing</span>
              </span>
              <span className="flex items-center gap-1.5">
                {data.operationalStatus.outstandingClosingCount > 0 ? (
                  <Badge variant="warning" className="text-xs">
                    {data.operationalStatus.outstandingClosingCount} Pending
                  </Badge>
                ) : null}
                <ArrowRight className="size-4 text-[var(--primary)]" aria-hidden="true" />
              </span>
            </Link>
          </Button>

          <Button
            asChild
            variant="secondary"
            className="h-auto min-h-12 justify-between px-4 py-3 text-left"
          >
            <Link href="/admin/history">
              <span className="flex items-center gap-2">
                <History className="size-4 text-[var(--primary)]" aria-hidden="true" />
                <span className="text-sm font-medium">History &amp; Audit</span>
              </span>
              <span className="flex items-center gap-1.5">
                {(data.operationalStatus.pendingCorrectionCount ?? 0) > 0 ? (
                  <Badge variant="warning" className="text-xs">
                    {data.operationalStatus.pendingCorrectionCount} Correction
                  </Badge>
                ) : null}
                <ArrowRight className="size-4 text-[var(--primary)]" aria-hidden="true" />
              </span>
            </Link>
          </Button>

          <Button
            asChild
            variant="secondary"
            className="h-auto min-h-12 justify-between px-4 py-3 text-left"
          >
            <Link href="/admin/reports">
              <span className="flex items-center gap-2">
                <FileBarChart2 className="size-4 text-[var(--primary)]" aria-hidden="true" />
                <span className="text-sm font-medium">Reports &amp; PDF</span>
              </span>
              <ArrowRight className="size-4 text-[var(--primary)]" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <AdminTransactionDetailDialog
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
        onSelectRelatedTransaction={(relatedId) =>
          void handleSelectTransaction(relatedId)
        }
        onCorrectionCommitted={() => {
          void reload();
        }}
      />
    </div>
  );
}

