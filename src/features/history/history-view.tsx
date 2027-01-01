"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { AmountDisplay, PageHeader } from "@/components/shared";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui";
import { useLiveData } from "@/hooks/use-live-data";
import { adminDashboardService, correctionService } from "@/services";
import { AuditTab } from "./audit-tab";
import { ClosingsTab } from "./closings-tab";
import { EntriesTab } from "./entries-tab";
import { RequestsTab } from "./requests-tab";

const TABS = [
  { value: "entries", label: "Entries", Content: EntriesTab },
  { value: "closings", label: "Closings", Content: ClosingsTab },
  { value: "corrections", label: "Requests", Content: RequestsTab },
  { value: "audit", label: "Activity", Content: AuditTab },
];

export function HistoryView() {
  const router = useRouter();
  const asked = useSearchParams().get("tab");
  const active = TABS.some((tab) => tab.value === asked) ? (asked as string) : "entries";
  const { data: requests } = useLiveData("history:requests", () => correctionService.getAdminCorrectionRequests());
  const { data: home } = useLiveData("home:admin", () => adminDashboardService.getAdminDashboardData());
  const waiting = requests?.pendingCount ?? 0;
  return (
    <div className="space-y-6">
      <PageHeader
        title="History"
        actions={
          home ? (
            <p className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
              <span className="text-xs font-medium text-[var(--foreground-secondary)]">Cash in counter now</span>
              <AmountDisplay paise={home.sharedCounter.sharedCashBalancePaise} size="sm" className="font-semibold text-[var(--primary)]" />
            </p>
          ) : undefined
        }
      />
      <Tabs value={active} onValueChange={(tab) => router.replace(tab === "entries" ? "/admin/history" : `/admin/history?tab=${tab}`, { scroll: false })}>
        <TabsList className="w-full sm:w-fit">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="max-sm:flex-1 max-sm:px-1.5">
              {tab.label}
              {tab.value === "corrections" && waiting > 0 ? <span className="tabular-nums-inr inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--warning)] px-1 py-0.5 text-xs leading-none font-semibold text-white">{waiting}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map(({ value, Content }) => (
          <TabsContent key={value} value={value} className="mt-2">
            <Content />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
