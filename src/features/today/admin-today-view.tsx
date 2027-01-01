"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ErrorState, PageHeader, PageSkeleton } from "@/components/shared";
import { Button } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { adminDashboardService } from "@/services";
import { formatBusinessDate } from "@shared/utils/dates";
import { TodayEntries } from "./today-entries";

export function AdminTodayView() {
  const { data, error, reload } = useLiveData("today:admin", () => adminDashboardService.getAdminTodayTransactions());
  if (!data) {
    if (!error) return <PageSkeleton kind="list" label="Loading today's entries" />;
    return <ErrorState title="Unable to open today's entries" description={error} onRetry={() => void reload()} />;
  }
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 gap-2 text-[var(--foreground-secondary)]">
        <Link href="/admin">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back</span>
        </Link>
      </Button>
      <PageHeader title="Today's entries" description={formatBusinessDate(data.businessDate)} />
      <TodayEntries
        entries={data.transactions}
        people={data.staffMembers}
        departments={data.departments}
        categories={data.categories}
        types={[
          { value: "cash_in", label: "Cash In" },
          { value: "expense", label: "Expenses" },
          { value: "handover", label: "Handovers" },
          { value: "adjustment", label: "Count differences" },
        ]}
      />
    </div>
  );
}
