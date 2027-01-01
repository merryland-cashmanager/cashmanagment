"use client";

import { ErrorState, PageHeader, PageSkeleton } from "@/components/shared";
import { useLiveData } from "@/hooks/use-live-data";
import { staffWorkspaceService } from "@/services";
import { formatBusinessDate } from "@shared/utils/dates";
import { TodayEntries } from "./today-entries";

export function StaffTodayView() {
  const { data, error, reload } = useLiveData("today:staff", () => staffWorkspaceService.getStaffTodayWorkspace());
  if (!data) {
    if (!error) return <PageSkeleton kind="list" label="Loading today's entries" />;
    return <ErrorState title="Unable to open today's entries" description={error} onRetry={() => void reload()} />;
  }
  return (
    <div className="space-y-6">
      <PageHeader title="My entries today" description={formatBusinessDate(data.businessDate)} />
      <TodayEntries
        entries={data.transactions}
        categories={data.assignedCategories}
        types={[
          { value: "cash_in", label: "Cash In" },
          { value: "expense", label: "Expenses" },
        ]}
      />
    </div>
  );
}
