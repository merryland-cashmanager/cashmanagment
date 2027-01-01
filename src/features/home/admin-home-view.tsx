"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarCheck2, FileBarChart2, HandCoins, History } from "lucide-react";
import { CashEquation, EmptyState, ErrorState, PageHeader, PageSkeleton, SectionHeader } from "@/components/shared";
import { Badge, Button, Card, CardContent, Skeleton } from "@/components/ui";
import { LifecycleBadge } from "@/features/closing/closing-parts";
import { EntryList } from "@/features/transactions/entry-list";
import { useLiveData } from "@/hooks/use-live-data";
import { adminDashboardService } from "@/services";
import { formatBusinessDate, formatTimeIST } from "@shared/utils/dates";
import { FlowSummaryCard } from "./flow-summary-card";
import { HomeActions } from "./home-actions";

// The chart library is large, so the page shows first and the charts follow in boxes of their final size.
const WeeklyFlowChart = dynamic(() => import("./weekly-flow-chart").then((module) => module.WeeklyFlowChart), {
  ssr: false,
  loading: () => <Skeleton className="h-96 w-full rounded-[var(--radius-card)]" />,
});
const CategoryBreakdown = dynamic(() => import("./category-breakdown-section").then((module) => module.CategoryBreakdownSection), {
  ssr: false,
  loading: () => <Skeleton className="h-80 w-full rounded-[var(--radius-card)]" />,
});

const ACTIONS = [
  { href: "/admin/cash-in", label: "Cash In", icon: ArrowDownLeft },
  { href: "/admin/expense", label: "Expense", icon: ArrowUpRight },
  { href: "/admin/handover", label: "Handover", icon: HandCoins },
  { href: "/admin/closing", label: "Closing", icon: CalendarCheck2 },
];

const entries = (count: number) => `${count} ${count === 1 ? "entry" : "entries"}`;

export function AdminHomeView() {
  const { data, error, reload } = useLiveData("home:admin", () => adminDashboardService.getAdminDashboardData());
  if (!data) {
    if (!error) return <PageSkeleton kind="dashboard" label="Loading Home" />;
    return <ErrorState title="Unable to open Home" description={error} onRetry={() => void reload()} />;
  }
  const { sharedCounter: counter, operationalStatus: status } = data;
  const shortcuts = [
    { href: "/admin/handover", label: "Cash Handover", icon: HandCoins },
    { href: "/admin/closing", label: "Daily Closing", icon: CalendarCheck2, waiting: status.outstandingClosingCount > 0 ? `${status.outstandingClosingCount} to close` : null },
    { href: "/admin/history", label: "History", icon: History, waiting: status.pendingCorrectionCount ? `${status.pendingCorrectionCount} waiting` : null },
    { href: "/admin/reports", label: "Reports and PDF", icon: FileBarChart2 },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title="Home" description={formatBusinessDate(data.businessDate)} badge={<LifecycleBadge lifecycle={status.closingLifecycle} />} />
      <HomeActions status={status} />

      <Card>
        <CardContent className="p-4 sm:p-5">
          <CashEquation
            openingPaise={counter.openingBalancePaise}
            cashInPaise={counter.totalCashInPaise}
            expensesPaise={counter.totalExpensesPaise}
            handoversPaise={counter.totalHandoversPaise}
            adjustmentsPaise={counter.totalSignedAdjustmentsPaise}
            totalPaise={counter.sharedCashBalancePaise}
            notes={{
              opening: counter.isProvisionalOpening ? "Until earlier days close" : undefined,
              total: counter.lastUpdatedAt ? `Last entry ${formatTimeIST(counter.lastUpdatedAt)}` : "No entries today",
            }}
          />
        </CardContent>
      </Card>

      {/* The sidebar already carries these on desktop; the phone bottom bar does not. */}
      <nav aria-label="Record" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:hidden">
        {ACTIONS.map(({ href, label, icon: Icon }, index) => (
          <Button key={href} asChild size="lg" variant={index === 0 ? "primary" : "secondary"}>
            <Link href={href}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </Link>
          </Button>
        ))}
      </nav>

      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <WeeklyFlowChart days={data.weeklyFlow} />
        <div className="grid content-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <FlowSummaryCard
            title="Departments today"
            testId="admin-department-overview"
            rows={data.departmentSummaries.map((item) => ({
              id: item.departmentId,
              name: item.departmentName,
              note: entries(item.cashInCount + item.expenseCount),
              cashInPaise: item.cashInTotalPaise,
              expensePaise: item.expenseTotalPaise,
            }))}
          />
          <FlowSummaryCard
            title="Staff today"
            testId="admin-staff-overview"
            rows={data.staffSummaries.map((item) => ({
              id: item.userId,
              name: item.name,
              note: [entries(item.cashInCount + item.expenseCount), item.lastTransactionAt ? `last at ${formatTimeIST(item.lastTransactionAt)}` : null, item.active ? null : "account off"].filter(Boolean).join(" · "),
              cashInPaise: item.cashInTotalPaise,
              expensePaise: item.expenseTotalPaise,
            }))}
          />
        </div>
      </div>

      <section aria-label="Latest entries" className="space-y-3">
        <SectionHeader
          title="Latest entries"
          actions={
            data.allTodayTransactionsCount > data.recentTransactions.length ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/admin/today">
                  <span>See all {data.allTodayTransactionsCount} today</span>
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : undefined
          }
        />
        {data.recentTransactions.length > 0 ? <EntryList entries={data.recentTransactions} /> : <EmptyState title="Nothing recorded today" description="Entries show here as soon as they are saved." />}
      </section>

      <CategoryBreakdown categories={data.categorySummaries} />

      <section aria-label="Shortcuts" className="space-y-3">
        <SectionHeader title="Shortcuts" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {shortcuts.map(({ href, label, icon: Icon, waiting }) => (
            <Button key={href} asChild variant="secondary" className="min-h-12 justify-between px-4 text-left">
              <Link href={href}>
                <span className="flex items-center gap-2.5">
                  <Icon className="text-[var(--primary)]" aria-hidden="true" />
                  {label}
                </span>
                <span className="flex items-center gap-2">
                  {waiting ? <Badge variant="warning">{waiting}</Badge> : null}
                  <ArrowRight className="text-[var(--primary)]" aria-hidden="true" />
                </span>
              </Link>
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}
