"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck2, FileEdit, Lock, Minus, Plus, RotateCcw, Tag } from "lucide-react";
import { AmountDisplay, EmptyState, ErrorState, Notice, PageSkeleton, SectionHeader } from "@/components/shared";
import { Button, Card, CardContent } from "@/components/ui";
import { LifecycleBadge } from "@/features/closing/closing-parts";
import { EntryList } from "@/features/transactions/entry-list";
import { useLiveData } from "@/hooks/use-live-data";
import { staffWorkspaceService } from "@/services";
import { formatBusinessDate } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";

const CLOSING_NOTE = {
  open: "Count the cash at the end of the day.",
  submitted: "The cash is counted. The owner will check it and close the day.",
  recount_required: "The cash must be counted again.",
  locked: "The owner closed today.",
};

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

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--foreground)]">
              <Tag className="size-4 text-[var(--primary)]" aria-hidden="true" />
              What I can record
            </h2>
            {data.assignedCategories.length === 0 ? <p className="text-sm text-[var(--foreground-secondary)]">Nothing yet. Ask the owner to give you a category.</p> : null}
            <ul className="divide-y divide-[var(--hairline)]">
              {data.assignedCategories.map((category) => (
                <li key={category.id} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2 text-sm">
                  <span className="min-w-0 font-medium break-words text-[var(--foreground)]">{category.name}</span>
                  <span className="text-[var(--foreground-secondary)]">{[category.canCashIn && "Cash In", category.canExpense && "Expense"].filter(Boolean).join(" and ")}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--foreground)]">
                <CalendarCheck2 className="size-4 text-[var(--primary)]" aria-hidden="true" />
                Daily Closing
              </h2>
              <LifecycleBadge lifecycle={lifecycle} />
            </div>
            <p className="text-sm text-[var(--foreground-secondary)]">{CLOSING_NOTE[lifecycle]}</p>
            <Button asChild variant="secondary">
              <Link href="/staff/closing">
                <span>{lifecycle === "open" || lifecycle === "recount_required" ? "Count the cash" : "See the closing"}</span>
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
