"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck2,
  FileEdit,
  History,
  ShieldCheck,
} from "lucide-react";
import { AmountDisplay, PageHeader } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminDashboardService, correctionService } from "@/services";
import { DEMO_LEDGER_EVENT, DEMO_LEDGER_STORAGE_KEY } from "@/stores";
import type { MoneyAmount } from "@/types";
import { HistoryAuditTab } from "./history-audit-tab";
import { HistoryClosingsTab } from "./history-closings-tab";
import { HistoryCorrectionsTab } from "./history-corrections-tab";
import { HistoryTransactionsTab } from "./history-transactions-tab";

type HistoryTabKey = "transactions" | "closings" | "corrections" | "audit";

export function AdminHistoryView() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const paramTab = searchParams.get("tab");
  const activeTab: HistoryTabKey =
    paramTab === "closings" ||
    paramTab === "corrections" ||
    paramTab === "audit"
      ? paramTab
      : "transactions";

  const [liveBalancePaise, setLiveBalancePaise] =
    React.useState<MoneyAmount | null>(null);
  const [pendingCorrectionCount, setPendingCorrectionCount] = React.useState(0);
  const [headerTick, setHeaderTick] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    void adminDashboardService.getAdminDashboardData().then((res) => {
      if (cancelled || !res.ok) return;
      setLiveBalancePaise(res.data.sharedCounter.sharedCashBalancePaise);
      setPendingCorrectionCount(
        res.data.operationalStatus.pendingCorrectionCount ?? 0
      );
    });
    void correctionService.getAdminCorrectionRequests().then((res) => {
      if (cancelled || !res.ok) return;
      setPendingCorrectionCount(res.data.pendingCount);
    });
    return () => {
      cancelled = true;
    };
  }, [headerTick]);

  React.useEffect(() => {
    function handleUpdate() {
      setHeaderTick((t) => t + 1);
    }
    function handleStorage(e: StorageEvent) {
      if (e.key === DEMO_LEDGER_STORAGE_KEY || e.key === null) {
        setHeaderTick((t) => t + 1);
      }
    }
    window.addEventListener(DEMO_LEDGER_EVENT, handleUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  function handleTabChange(next: string) {
    const valid = next as HistoryTabKey;
    router.replace(
      valid === "transactions" ? "/admin/history" : `/admin/history?tab=${valid}`
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 min-h-11 gap-2 text-[var(--foreground-secondary)]"
        >
          <Link href="/admin">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </Button>

        {liveBalancePaise !== null ? (
          <div className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
            <span className="text-xs font-medium text-[var(--foreground-secondary)]">
              Live Shared Counter (Unaffected by Filters)
            </span>
            <AmountDisplay
              paise={liveBalancePaise}
              size="sm"
              className="font-semibold text-[var(--primary)]"
            />
          </div>
        ) : null}
      </div>

      <PageHeader
        title="Transaction History & Audit Trail"
        description="Inspect historical counter records, daily closings, Staff correction requests, and immutable operational audit logs."
      />

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="transactions" className="min-h-11 gap-1.5">
            <History className="size-3.5" aria-hidden="true" />
            <span>Transactions</span>
          </TabsTrigger>
          <TabsTrigger value="closings" className="min-h-11 gap-1.5">
            <CalendarCheck2 className="size-3.5" aria-hidden="true" />
            <span>Daily Closings</span>
          </TabsTrigger>
          <TabsTrigger value="corrections" className="min-h-11 gap-1.5">
            <FileEdit className="size-3.5" aria-hidden="true" />
            <span>Correction Requests</span>
            {pendingCorrectionCount > 0 ? (
              <Badge variant="warning" className="ml-1 px-1.5 py-0 text-[10px]">
                {pendingCorrectionCount}
              </Badge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="audit" className="min-h-11 gap-1.5">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>Audit Trail</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="mt-4">
          <HistoryTransactionsTab
            onSharedBalanceRefresh={(bal) => setLiveBalancePaise(bal)}
          />
        </TabsContent>

        <TabsContent value="closings" className="mt-4">
          <HistoryClosingsTab />
        </TabsContent>

        <TabsContent value="corrections" className="mt-4">
          <HistoryCorrectionsTab
            onPendingCountChange={(count) => setPendingCorrectionCount(count)}
          />
        </TabsContent>

        <TabsContent value="audit" className="mt-4">
          <HistoryAuditTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
