"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck2, Eye, History, Lock } from "lucide-react";
import {
  AmountDisplay,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { historyService } from "@/services";
import { DEMO_LEDGER_EVENT, DEMO_LEDGER_STORAGE_KEY } from "@/stores";
import type { AdminClosingHistoryResult, AdminClosingRecordView } from "@/types";

export function HistoryClosingsTab() {
  const [reloadTick, setReloadTick] = React.useState(0);
  const [settled, setSettled] = React.useState<{
    tick: number;
    data: AdminClosingHistoryResult | null;
    error: string | null;
  } | null>(null);
  const [selectedRecord, setSelectedRecord] =
    React.useState<AdminClosingRecordView | null>(null);

  const triggerReload = React.useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    void historyService.getAdminDailyClosingHistory().then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setSettled({ tick: reloadTick, data: null, error: res.error.message });
        return;
      }
      setSettled({ tick: reloadTick, data: res.data, error: null });
    });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const isLoading = !settled;
  const data = settled?.data ?? null;
  const error = settled?.error ?? null;

  React.useEffect(() => {
    function handleUpdate() {
      triggerReload();
    }
    function handleStorage(e: StorageEvent) {
      if (e.key === DEMO_LEDGER_STORAGE_KEY || e.key === null) {
        triggerReload();
      }
    }
    window.addEventListener(DEMO_LEDGER_EVENT, handleUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DEMO_LEDGER_EVENT, handleUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [triggerReload]);

  if (isLoading) {
    return <LoadingState label="Loading daily closing history..." rows={4} />;
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load daily closing history"
        description={error ?? "Could not load historical closings."}
        onRetry={triggerReload}
      />
    );
  }

  if (data.records.length === 0) {
    return (
      <EmptyState
        title="No closing records recorded"
        description="Consolidated daily closings and verified carry-forward records will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[var(--surface)] px-4 py-3 text-xs shadow-[var(--shadow-recessed-sm)]">
        <span className="text-[var(--foreground-secondary)]">
          Locked closing snapshots remain immutable and cannot be generically
          unlocked. Unresolved dates can be finalized in Daily Closing.
        </span>
        <Button asChild variant="secondary" size="sm" className="min-h-11 gap-1.5">
          <Link href="/admin/closing">
            <CalendarCheck2 className="size-4 text-[var(--primary)]" aria-hidden="true" />
            <span>Open Daily Closing</span>
          </Link>
        </Button>
      </div>

      <div className="space-y-3">
        {data.records.map((rec) => {
          const closing = rec.closing;
          const badgeStatus =
            rec.lifecycle === "locked"
              ? "locked"
              : rec.lifecycle === "recount_required"
                ? "recount"
                : rec.lifecycle === "submitted"
                  ? "submitted"
                  : "open";
          const badgeLabel =
            rec.lifecycle === "locked"
              ? "Locked"
              : rec.lifecycle === "recount_required"
                ? "Recount Required"
                : rec.lifecycle === "submitted"
                  ? "Pending Verification"
                  : "Open";

          const verifiedOrFinal =
            closing.finalClosingBalancePaise ?? closing.verifiedCountPaise;

          return (
            <Card key={closing.businessDate}>
              <CardContent className="space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">
                        {formatBusinessDate(closing.businessDate)}
                      </h3>
                      <StatusBadge status={badgeStatus} label={badgeLabel} />
                      {rec.counterSnapshot.isProvisionalOpening ? (
                        <Badge variant="warning" className="text-[10px]">
                          Provisional Opening
                        </Badge>
                      ) : null}
                      {rec.isMissedUnclosedDay ? (
                        <Badge variant="destructive" className="text-[10px]">
                          Missed Closing
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--foreground-secondary)]">
                      {rec.submittedByName
                        ? `Submitted by ${rec.submittedByName}`
                        : "No Staff submission yet"}
                      {rec.verifiedByName
                        ? ` · Verified by ${rec.verifiedByName}`
                        : ""}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedRecord(rec)}
                    className="min-h-11 gap-1.5 text-xs"
                  >
                    <Eye className="size-3.5" aria-hidden="true" />
                    <span>Inspect Details</span>
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-[14px] bg-[var(--surface)] p-3 text-xs shadow-[var(--shadow-recessed-sm)] sm:grid-cols-5">
                  <div>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Opening
                    </p>
                    <AmountDisplay
                      paise={rec.counterSnapshot.openingBalancePaise}
                      size="sm"
                    />
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Expected
                    </p>
                    <AmountDisplay
                      paise={closing.expectedClosingPaise}
                      size="sm"
                    />
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Submitted Count
                    </p>
                    {typeof closing.actualCountedPaise === "number" ? (
                      <AmountDisplay paise={closing.actualCountedPaise} size="sm" />
                    ) : (
                      <span className="font-medium text-[var(--muted-foreground)]">
                        —
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Signed Adjustment
                    </p>
                    {typeof closing.adjustmentPaise === "number" ? (
                      <AmountDisplay
                        paise={closing.adjustmentPaise}
                        showPlus={closing.adjustmentPaise > 0}
                        tone={
                          closing.adjustmentPaise > 0
                            ? "positive"
                            : closing.adjustmentPaise < 0
                              ? "negative"
                              : "muted"
                        }
                        size="sm"
                      />
                    ) : (
                      <span className="font-medium text-[var(--muted-foreground)]">
                        —
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Final Closing
                    </p>
                    {typeof verifiedOrFinal === "number" ? (
                      <AmountDisplay
                        paise={verifiedOrFinal}
                        tone="positive"
                        size="sm"
                      />
                    ) : (
                      <span className="font-medium text-[var(--muted-foreground)]">
                        Pending Lock
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Read-Only Closing Detail Dialog */}
      <Dialog
        open={Boolean(selectedRecord)}
        onOpenChange={(open) => {
          if (!open) setSelectedRecord(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              Daily Closing Record —{" "}
              {selectedRecord
                ? formatBusinessDate(selectedRecord.closing.businessDate)
                : ""}
            </DialogTitle>
            <DialogDescription>
              Read-only closing snapshot, submission revisions, recount notes,
              and opening carry-forward reconciliation.
            </DialogDescription>
          </DialogHeader>

          {selectedRecord ? (
            <div className="mt-2 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2.5 rounded-[14px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)] sm:grid-cols-3">
                <div>
                  <span className="text-[10px] uppercase text-[var(--muted-foreground)]">
                    Opening
                  </span>
                  <p className="tabular-nums-inr font-semibold">
                    {formatINR(selectedRecord.counterSnapshot.openingBalancePaise)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--muted-foreground)]">
                    Cash In
                  </span>
                  <p className="tabular-nums-inr font-semibold text-[var(--success)]">
                    +{formatINR(selectedRecord.counterSnapshot.totalCashInPaise)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--muted-foreground)]">
                    Expenses
                  </span>
                  <p className="tabular-nums-inr font-semibold text-[var(--destructive)]">
                    {formatINR(selectedRecord.counterSnapshot.totalExpensesPaise)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--muted-foreground)]">
                    Handover
                  </span>
                  <p className="tabular-nums-inr font-semibold">
                    {formatINR(selectedRecord.counterSnapshot.totalHandoversPaise)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--muted-foreground)]">
                    Signed Adjustments
                  </span>
                  <p className="tabular-nums-inr font-semibold">
                    {formatINR(
                      selectedRecord.counterSnapshot.totalSignedAdjustmentsPaise
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[var(--muted-foreground)]">
                    Verified Balance
                  </span>
                  <p className="tabular-nums-inr font-semibold text-[var(--primary)]">
                    {typeof selectedRecord.closing.finalClosingBalancePaise ===
                    "number"
                      ? formatINR(
                          selectedRecord.closing.finalClosingBalancePaise
                        )
                      : "Pending Lock"}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface)] px-4 py-1 shadow-[var(--shadow-recessed-sm)]">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">Status</dt>
                  <dd className="font-semibold capitalize">
                    {selectedRecord.lifecycle.replace("_", " ")}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">
                    Submitted By
                  </dt>
                  <dd className="font-medium">
                    {selectedRecord.submittedByName ?? "—"}
                    {selectedRecord.closing.submittedAt
                      ? ` · ${formatDateTimeIST(selectedRecord.closing.submittedAt)}`
                      : ""}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-[var(--muted-foreground)]">Verified By</dt>
                  <dd className="font-medium">
                    {selectedRecord.verifiedByName ?? "—"}
                    {selectedRecord.closing.verifiedAt
                      ? ` · ${formatDateTimeIST(selectedRecord.closing.verifiedAt)}`
                      : ""}
                  </dd>
                </div>
                {selectedRecord.closing.adjustmentReferenceCode ? (
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[var(--muted-foreground)]">
                      Linked Adjustment
                    </dt>
                    <dd className="font-mono font-semibold">
                      {selectedRecord.closing.adjustmentReferenceCode} (
                      {formatINR(selectedRecord.closing.adjustmentPaise ?? 0)})
                    </dd>
                  </div>
                ) : null}
                {selectedRecord.closing.adjustmentReason ? (
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[var(--muted-foreground)]">
                      Adjustment Reason
                    </dt>
                    <dd className="text-right font-medium">
                      {selectedRecord.closing.adjustmentReason}
                    </dd>
                  </div>
                ) : null}
                {selectedRecord.closing.recountRequest ? (
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-[var(--muted-foreground)]">
                      Recount Instruction
                    </dt>
                    <dd className="text-right font-medium text-[var(--warning)]">
                      {selectedRecord.closing.recountRequest.reason}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {selectedRecord.closing.submissionRevisions &&
              selectedRecord.closing.submissionRevisions.length > 0 ? (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                    <History className="size-3.5 text-[var(--primary)]" aria-hidden="true" />
                    <span>
                      Submission Revisions (
                      {selectedRecord.closing.submissionRevisions.length})
                    </span>
                  </p>
                  <div className="space-y-2 rounded-[14px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]">
                    {selectedRecord.closing.submissionRevisions.map((rev) => (
                      <div
                        key={rev.revisionNumber}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)]/40 pb-2 last:border-0 last:pb-0"
                      >
                        <div>
                          <p className="font-semibold">
                            Rev #{rev.revisionNumber} · {rev.submittedByName}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">
                            {formatDateTimeIST(rev.submittedAt)}
                            {rev.remarks ? ` · "${rev.remarks}"` : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="tabular-nums-inr font-semibold">
                            {formatINR(rev.actualCountedPaise)}
                          </p>
                          <p className="text-[11px] text-[var(--muted-foreground)]">
                            Diff {formatINR(rev.differencePaise)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {selectedRecord.closing.openingReconciliation ? (
                <div className="rounded-[12px] border border-[var(--primary)]/25 bg-[#287653]/8 p-3">
                  <p className="font-semibold text-[var(--foreground)]">
                    Opening Carry-Forward Reconciliation
                  </p>
                  <p className="text-[var(--foreground-secondary)]">
                    Reconciled from{" "}
                    {formatBusinessDate(
                      selectedRecord.closing.openingReconciliation
                        .sourceClosingDate
                    )}
                    :{" "}
                    {formatINR(
                      selectedRecord.closing.openingReconciliation
                        .previousOpeningPaise
                    )}{" "}
                    →{" "}
                    {formatINR(
                      selectedRecord.closing.openingReconciliation
                        .reconciledOpeningPaise
                    )}{" "}
                    ({selectedRecord.closing.openingReconciliation.reason})
                  </p>
                </div>
              ) : null}

              {selectedRecord.closing.status === "locked" ? (
                <div className="flex items-center gap-2 text-[11px] text-[var(--muted-foreground)]">
                  <Lock className="size-3.5" aria-hidden="true" />
                  <span>
                    Locked closing record preserved immutably. No unrestricted
                    unlock exists.
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSelectedRecord(null)}
              className="min-h-11"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
