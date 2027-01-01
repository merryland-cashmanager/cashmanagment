"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck2, FileEdit, Lock, Minus, Plus, RotateCcw } from "lucide-react";
import { AmountDisplay, EmptyState, ErrorState, Notice, PageSkeleton, SectionHeader } from "@/components/shared";
import { Button, Card, CardContent } from "@/components/ui";
import { LifecycleBadge } from "@/features/closing/closing-parts";
import { EntryList } from "@/features/transactions/entry-list";
import { useLiveData } from "@/hooks/use-live-data";
import { staffWorkspaceService } from "@/services";
import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";

const entries = (count: number) => `${count} ${count === 1 ? "entry" : "entries"}`;

/** What is in the counter, and the two things staff do all day. */
export function StaffHomeView() {
  const { data, error, reload } = useLiveData("home:staff", () => staffWorkspaceService.getStaffDashboardData());
  if (!data) {
    if (!error) return <PageSkeleton kind="dashboard" label="Loading Home" />;
    return <ErrorState title="Unable to open Home" description={error} onRetry={() => void reload()} />;
  }
  const { sharedCounter: counter, operationalStatus: status, personalSummary: mine } = data;
  const lifecycle = status.closingLifecycle;
  const isOpen = status.closingStatus === "open";
  return (
    <div className="space-y-6">
      <h1 className="sr-only">Home</h1>
      {lifecycle === "recount_required" ? (
        <Notice
          icon={RotateCcw}
          title="Count the cash again"
          action={
            <Button asChild>
              <Link href="/staff/closing">Count now</Link>
            </Button>
          }
        >
          {status.recountReason ?? "The expected cash changed after the count."}
        </Notice>
      ) : !isOpen ? (
        <Notice icon={Lock} tone="info" title={status.closingStatus === "locked" ? "Today is closed" : "Today's cash is counted"}>
          {status.closingStatus === "locked" ? "New entries start tomorrow." : "If something is missing, ask the owner to reopen the day."}
        </Notice>
      ) : null}

      {data.earlierRequestCount > 0 ? (
        <Notice icon={FileEdit} tone="info" title="Still waiting for the owner">
          {data.earlierRequestCount === 1 ? "1 request you sent on an earlier day isn't answered yet." : `${data.earlierRequestCount} requests you sent on earlier days aren't answered yet.`}
        </Notice>
      ) : null}

      <Card>
        <CardContent className="@container space-y-5 p-5 sm:p-6">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[var(--foreground-secondary)]">Cash in counter</p>
              <LifecycleBadge lifecycle={lifecycle} />
            </div>
            <AmountDisplay paise={counter.sharedCashBalancePaise} className="text-[clamp(1.25rem,11cqw,3rem)] font-semibold tracking-tight" />
            <p className="tabular-nums-inr text-sm text-[var(--foreground-secondary)]">
              {formatBusinessDate(counter.businessDate)} · opened with {formatINR(counter.openingBalancePaise)}
            </p>
          </div>
          {isOpen ? (
            <div className="grid grid-cols-2 gap-3">
              <Button asChild size="lg" className="min-h-14 px-3 whitespace-nowrap">
                <Link href="/staff/cash-in">
                  <Plus aria-hidden="true" />
                  <span>Cash In</span>
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary" className="min-h-14 px-3 whitespace-nowrap">
                <Link href="/staff/expense">
                  <Minus aria-hidden="true" />
                  <span>Expense</span>
                </Link>
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <section aria-label="My entries today" className="space-y-3">
        <SectionHeader
          title="My entries today"
          actions={
            mine.transactionCount > data.recentTransactions.length ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/staff/today">
                  <span>See all {mine.transactionCount}</span>
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : undefined
          }
        />
        {mine.transactionCount > 0 ? (
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <div>
              <dt className="text-xs text-[var(--foreground-secondary)]">Cash in · {entries(mine.cashInCount)}</dt>
              <dd>
                <AmountDisplay paise={mine.cashInTotalPaise} size="lg" />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--foreground-secondary)]">Expenses · {entries(mine.expenseCount)}</dt>
              <dd>
                <AmountDisplay paise={mine.expenseTotalPaise} size="lg" />
              </dd>
            </div>
          </dl>
        ) : null}
        {data.recentTransactions.length > 0 ? <EntryList entries={data.recentTransactions} /> : <EmptyState title="Nothing recorded yet" description="Your entries for today show here." />}
      </section>

      {lifecycle === "open" ? (
        <Button asChild variant="secondary" size="lg" className="w-full justify-between text-left">
          <Link href="/staff/closing">
            <span className="flex items-center gap-2.5">
              <CalendarCheck2 className="text-[var(--primary)]" aria-hidden="true" />
              Count the cash
            </span>
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
