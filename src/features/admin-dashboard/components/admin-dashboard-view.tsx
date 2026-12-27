"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarCheck2,
  Clock,
  FileBarChart2,
  HandCoins,
  History,
  Landmark,
  SlidersHorizontal,
} from "lucide-react";
import {
  AmountDisplay,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SectionHeader,
  StatusBadge,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { OperationalAlertsBanner } from "@/features/staff-dashboard/components/operational-alerts-banner";
import { useAdminDashboard } from "@/features/admin-dashboard/hooks/use-admin-dashboard";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { adminDashboardService } from "@/services";
import { useSessionStore } from "@/stores";
import type { AdminSafeTransaction } from "@/types";
import { AdminTransactionDetailDialog } from "./admin-transaction-detail-dialog";
import { AdminTransactionListItem } from "./admin-transaction-list-item";
import { CategoryBreakdownSection } from "./category-breakdown-section";
import { DepartmentOverviewSection } from "./department-overview-section";
import { StaffOverviewSection } from "./staff-overview-section";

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
    return (
      <div className="space-y-5" aria-label="Loading Admin dashboard">
        <Card variant="elevated">
          <CardContent className="space-y-4 p-6">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-10 w-56" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          </CardContent>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <LoadingState label="Loading opening balance..." rows={2} />
          <LoadingState label="Loading counter totals..." rows={2} />
        </div>
      </div>
    );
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
        description={`${data.adminUser.name} · Current business day ${formatBusinessDate(
          data.businessDate
        )} (IST)`}
        badge={
          <StatusBadge
            status={closingBadgeStatus}
            label={closingBadgeLabel}
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild><Link href="/admin/cash-in">Cash In</Link></Button>
            <Button asChild variant="secondary"><Link href="/admin/expense">Expense</Link></Button>
            <Button asChild size="default" className="min-h-11 gap-2">
              <Link href="/admin/handover">
                <HandCoins className="size-4" aria-hidden="true" />
                <span>Cash Handover</span>
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              size="default"
              className="min-h-11 gap-2"
            >
              <Link href="/admin/closing">
                <CalendarCheck2
                  className="size-4 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <span>Daily Closing</span>
                {data.operationalStatus.outstandingClosingCount > 0 ? (
                  <Badge
                    variant="warning"
                    className="ml-0.5 px-1.5 py-0 text-[10px]"
                  >
                    {data.operationalStatus.outstandingClosingCount}
                  </Badge>
                ) : null}
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              size="default"
              className="min-h-11 gap-2"
            >
              <Link href="/admin/notifications">
                <Bell className="size-4 text-[var(--primary)]" aria-hidden="true" />
                <span>Notifications</span>
                {data.unreadNotificationCount > 0 ? (
                  <Badge
                    variant="destructive"
                    className="ml-0.5 px-1.5 py-0 text-[10px]"
                  >
                    {data.unreadNotificationCount}
                  </Badge>
                ) : null}
              </Link>
            </Button>
          </div>
        }
      />

      {/* 1. Prominent Shared Cash Balance Card */}
      <Card variant="elevated">
        <CardContent className="space-y-5 p-5 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-[11px] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-primary-raised)]">
                  <Landmark className="size-4.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Shared Physical Cash Balance
                  </p>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    Single shared counter · {formatBusinessDate(data.businessDate)}
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <AmountDisplay
                  paise={data.sharedCounter.sharedCashBalancePaise}
                  size="xl"
                  className="text-3xl sm:text-4xl"
                />
                {data.sharedCounter.isProvisionalOpening ? (
                  <p className="mt-1.5 text-xs font-medium text-[var(--warning)]">
                    Includes provisional opening balance pending previous-day closing lock.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-[14px] bg-[var(--surface)] px-4 py-3 text-xs shadow-[var(--shadow-recessed-sm)] sm:items-end">
              <span className="font-medium text-[var(--muted-foreground)]">
                Last Counter Activity
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                <Clock className="size-3.5 text-[var(--primary)]" aria-hidden="true" />
                {data.sharedCounter.lastUpdatedAt
                  ? formatDateTimeIST(data.sharedCounter.lastUpdatedAt)
                  : "No transactions today"}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Authoritative Current-Day Financial Summary Cards */}
      <section aria-label="Current-day financial summary" className="space-y-3">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {/* Opening Balance */}
          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Opening
                </span>
                {data.sharedCounter.isProvisionalOpening ? (
                  <Badge variant="warning" className="text-[10px]">
                    Provisional
                  </Badge>
                ) : null}
              </div>
              <AmountDisplay
                paise={data.sharedCounter.openingBalancePaise}
                size="lg"
              />
              <p className="text-[11px] text-[var(--foreground-secondary)]">
                {data.sharedCounter.isProvisionalOpening
                  ? "Unverified carry-forward"
                  : "Carried forward"}
              </p>
            </CardContent>
          </Card>

          {/* Total Cash In */}
          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Total Cash In
                </span>
                <span className="flex size-7 items-center justify-center rounded-[8px] bg-[#1F6D47]/12 text-[var(--success)]">
                  <ArrowDownLeft className="size-4" aria-hidden="true" />
                </span>
              </div>
              <AmountDisplay
                paise={data.sharedCounter.totalCashInPaise}
                tone="positive"
                size="lg"
              />
              <p className="text-[11px] text-[var(--foreground-secondary)]">
                {totalCashInCount}{" "}
                {totalCashInCount === 1 ? "collection" : "collections"} today
              </p>
            </CardContent>
          </Card>

          {/* Total Expenses */}
          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Total Expenses
                </span>
                <span className="flex size-7 items-center justify-center rounded-[8px] bg-[#B64336]/12 text-[var(--destructive)]">
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </span>
              </div>
              <AmountDisplay
                paise={data.sharedCounter.totalExpensesPaise}
                tone="negative"
                size="lg"
              />
              <p className="text-[11px] text-[var(--foreground-secondary)]">
                {totalExpenseCount}{" "}
                {totalExpenseCount === 1 ? "expense" : "expenses"} today
              </p>
            </CardContent>
          </Card>

          {/* Handover */}
          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Handover
                </span>
                <span className="flex size-7 items-center justify-center rounded-[8px] bg-[#855312]/12 text-[var(--warning)]">
                  <HandCoins className="size-4" aria-hidden="true" />
                </span>
              </div>
              <AmountDisplay
                paise={data.sharedCounter.totalHandoversPaise}
                tone={
                  data.sharedCounter.totalHandoversPaise > 0
                    ? "negative"
                    : "muted"
                }
                size="lg"
              />
              <p className="text-[11px] text-[var(--foreground-secondary)]">
                Transferred to Owner
              </p>
            </CardContent>
          </Card>

          {/* Signed Adjustments */}
          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Adjustments
                </span>
                <span className="flex size-7 items-center justify-center rounded-[8px] bg-[var(--surface-subtle)] text-[var(--foreground-secondary)]">
                  <SlidersHorizontal className="size-4" aria-hidden="true" />
                </span>
              </div>
              <AmountDisplay
                paise={data.sharedCounter.totalSignedAdjustmentsPaise}
                tone={
                  data.sharedCounter.totalSignedAdjustmentsPaise > 0
                    ? "positive"
                    : data.sharedCounter.totalSignedAdjustmentsPaise < 0
                      ? "negative"
                      : "muted"
                }
                showPlus={data.sharedCounter.totalSignedAdjustmentsPaise > 0}
                size="lg"
              />
              <p className="text-[11px] text-[var(--foreground-secondary)]">
                Signed closing variance
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 3. Operational Warnings */}
      <OperationalAlertsBanner alerts={data.operationalStatus.safeAlerts} />

      {/* 4. Department & Staff Summaries */}
      <DepartmentOverviewSection departments={data.departmentSummaries} />
      <StaffOverviewSection staffSummaries={data.staffSummaries} />

      {/* 5. Category Breakdown */}
      <CategoryBreakdownSection categories={data.categorySummaries} />

      {/* 6. Recent Current-Day Activity */}
      <section aria-label="Recent counter activity" className="space-y-3">
        <SectionHeader
          title="Recent Counter Activity"
          description={`Latest ${data.recentTransactions.length} of ${data.allTodayTransactionsCount} current-day records across the shared counter.`}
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
            description="Transactions recorded by Staff 01 or Staff 02 today will appear here immediately."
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

      {/* 7. Scheduled Operations Navigation */}
      <section aria-label="Upcoming operations" className="space-y-3">
        <SectionHeader
          title="Operations & Scheduled Modules"
          description="Upcoming Admin workflows preserving approved phase boundaries."
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4">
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
                  <Badge variant="warning" className="text-[10px]">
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
                  <Badge variant="warning" className="text-[10px]">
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

