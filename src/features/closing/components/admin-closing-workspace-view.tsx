"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  AmountDisplay,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useAdminClosingWorkspace } from "@/features/closing/hooks/use-admin-closing-workspace";
import { formatPaiseAsEditableRupees } from "@/features/handover/hooks/use-handover";
import { OperationalAlertsBanner } from "@/features/staff-dashboard/components/operational-alerts-banner";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CLOSING_LIMITS } from "@/services/closing-service";

function DifferenceBadge({ paise }: { paise: number }) {
  if (paise === 0) {
    return (
      <Badge variant="success" className="gap-1">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        <span>Cash Matched</span>
      </Badge>
    );
  }
  if (paise < 0) {
    return (
      <Badge variant="destructive" className="gap-1">
        <TrendingDown className="size-3.5" aria-hidden="true" />
        <span>Cash Shortage</span>
      </Badge>
    );
  }
  return (
    <Badge variant="warning" className="gap-1">
      <TrendingUp className="size-3.5" aria-hidden="true" />
      <span>Cash Excess</span>
    </Badge>
  );
}

export function AdminClosingWorkspaceView() {
  const {
    data,
    isLoading,
    loadError,
    isMutating,
    actionError,
    verifyForm,
    watchedVerify,
    parsedVerifiedPaise,
    verifyAdjustmentPreviewPaise,
    verifyDiffersFromSubmitted,
    adminSubmitForm,
    watchedAdminSubmit,
    parsedAdminSubmitPaise,
    recountForm,
    recountOpen,
    setRecountOpen,
    lockReview,
    setLockReview,
    adminSubmitReview,
    setAdminSubmitReview,
    reload,
    selectBusinessDate,
    setVerifiedCashInputWithReset,
    setAdminSubmitCashWithReset,
    submitRecountRequest,
    openLockConfirmation,
    confirmAndLockClosing,
    openAdminInitiatedConfirmation,
    confirmAdminInitiatedSubmit,
  } = useAdminClosingWorkspace();

  if (isLoading) {
    return (
      <div className="space-y-5" aria-label="Loading Admin Daily Closing">
        <LoadingState label="Loading Admin Daily Closing workspace..." rows={4} />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <ErrorState
        title="Unable to load Daily Closing workspace"
        description={
          loadError ?? "Could not load closing reconciliation details right now."
        }
        onRetry={() => void reload()}
      />
    );
  }

  const rec = data.selectedRecord;
  const closing = rec.closing;
  const snap = rec.counterSnapshot;
  const isHistoricalSelected =
    rec.closing.businessDate < data.currentBusinessDate;
  const revisions = closing.submissionRevisions ?? [];

  const statusBadge =
    rec.lifecycle === "locked"
      ? { status: "locked" as const, label: "Locked" }
      : rec.lifecycle === "recount_required"
        ? { status: "recount" as const, label: "Recount Required" }
        : rec.lifecycle === "submitted"
          ? { status: "submitted" as const, label: "Pending Verification" }
          : { status: "open" as const, label: "Open" };

  const verifiedError = verifyForm.formState.errors.verifiedCashInput?.message;
  const differsReasonError =
    verifyForm.formState.errors.verifiedDiffersReason?.message;
  const adjReasonError = verifyForm.formState.errors.adjustmentReason?.message;
  const verifyAckError =
    verifyForm.formState.errors.physicalCashVerified?.message;

  const adminCountError =
    adminSubmitForm.formState.errors.actualCashInput?.message;
  const adminRemarksError = adminSubmitForm.formState.errors.remarks?.message;
  const adminAckError =
    adminSubmitForm.formState.errors.physicalCountConfirmed?.message;

  const recountError = recountForm.formState.errors.reason?.message;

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

        <div className="flex flex-wrap items-center gap-2">
          {data.outstandingDates.length > 0 ? (
            <Badge variant="warning" className="gap-1">
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              <span>
                {data.outstandingDates.length} Outstanding{" "}
                {data.outstandingDates.length === 1 ? "Closing" : "Closings"}
              </span>
            </Badge>
          ) : null}
          <StatusBadge
            status={statusBadge.status}
            label={statusBadge.label}
          />
        </div>
      </div>

      <PageHeader
        title="Daily Closing Management"
        description={`Verify physical cash counts, reconcile discrepancies chronologically, and lock daily balances · Viewing ${formatBusinessDate(
          rec.closing.businessDate
        )} (IST).`}
      />

      {/* Chronological Outstanding Closings Switcher */}
      {data.outstandingRecords.length > 0 || isHistoricalSelected ? (
        <Card variant="recessed">
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--foreground)]">
                <History
                  className="size-4 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <span>Chronological Reconciliation Queue</span>
              </div>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                Verify &amp; lock oldest unresolved day first
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {data.outstandingRecords.map((item) => {
                const active = data.selectedBusinessDate === item.businessDate;
                return (
                  <Button
                    key={item.businessDate}
                    type="button"
                    variant={active ? "selected" : "secondary"}
                    size="sm"
                    onClick={() => selectBusinessDate(item.businessDate)}
                    className="min-h-11 gap-2 text-xs"
                  >
                    <span>{formatBusinessDate(item.businessDate)}</span>
                    <Badge
                      variant={
                        item.lifecycle === "open" ? "destructive" : "warning"
                      }
                      className="text-[10px]"
                    >
                      {item.lifecycle === "open"
                        ? "Missed / Open"
                        : item.lifecycle === "recount_required"
                          ? "Recount"
                          : "Submitted"}
                    </Badge>
                  </Button>
                );
              })}

              <Button
                type="button"
                variant={
                  data.selectedBusinessDate === data.currentBusinessDate
                    ? "selected"
                    : "secondary"
                }
                size="sm"
                onClick={() => selectBusinessDate(data.currentBusinessDate)}
                className="min-h-11 gap-2 text-xs"
              >
                <span>
                  Today ({formatBusinessDate(data.currentBusinessDate)})
                </span>
                <Badge variant="neutral" className="text-[10px]">
                  Current
                </Badge>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Chronological Lock Guard Banner */}
      {!rec.canFinalizeChronologically && rec.lifecycle !== "locked" ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[16px] border border-[var(--warning)]/40 bg-[var(--warning-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 size-5 shrink-0 text-[var(--warning)]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                Earlier unresolved closing requires verification first
              </p>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Finalize{" "}
                {rec.blockingEarlierDates
                  .map((d) => formatBusinessDate(d))
                  .join(", ")}{" "}
                before locking {formatBusinessDate(rec.closing.businessDate)}.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => selectBusinessDate(rec.blockingEarlierDates[0])}
            className="min-h-11 shrink-0"
          >
            Review {formatBusinessDate(rec.blockingEarlierDates[0])}
          </Button>
        </div>
      ) : null}

      {/* Negative Expected Balance Integrity Warning */}
      {rec.negativeExpectedBalance ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[16px] border border-[var(--destructive)]/40 bg-[var(--destructive-soft)] p-4"
        >
          <ShieldAlert
            className="mt-0.5 size-5 shrink-0 text-[var(--destructive)]"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[var(--foreground)]">
              Negative Expected Cash Balance ({formatINR(snap.sharedCashBalancePaise)})
            </p>
            <p className="text-xs text-[var(--foreground-secondary)]">
              Actual physical cash cannot be negative. Finalizing this closing is
              blocked until an Admin resolves the underlying ledger discrepancy.
            </p>
          </div>
        </div>
      ) : null}

      {/* Opening Reconciliation History Notice (if carry-forward updated this day) */}
      {closing.openingReconciliation ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-[16px] border border-[var(--primary)]/30 bg-[#287653]/8 p-4"
        >
          <CalendarCheck2
            className="mt-0.5 size-5 shrink-0 text-[var(--primary)]"
            aria-hidden="true"
          />
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-[var(--foreground)]">
              Opening balance updated by chronological reconciliation
            </p>
            <p className="text-[var(--foreground-secondary)]">
              Prior closing verification ({formatBusinessDate(closing.openingReconciliation.sourceClosingDate)})
              reconciled opening balance from{" "}
              {formatINR(closing.openingReconciliation.previousOpeningPaise)} to{" "}
              {formatINR(closing.openingReconciliation.reconciledOpeningPaise)} (
              {formatINR(closing.openingReconciliation.deltaPaise, {
                showPlus: true,
              })}
              ). Reason: {closing.openingReconciliation.reason}
            </p>
          </div>
        </div>
      ) : null}

      {!isHistoricalSelected ? (
        <OperationalAlertsBanner alerts={data.operationalStatus.safeAlerts} />
      ) : null}

      {/* Authoritative Counter Breakdown Card */}
      <Card variant="elevated">
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Counter Cash Reconciliation Breakdown
              </p>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Formula: Opening + Cash In − Expenses − Handover + Signed
                Adjustments
              </p>
            </div>
            {snap.isProvisionalOpening ? (
              <Badge variant="warning" className="text-[10px]">
                Provisional Opening
              </Badge>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-3 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Opening
              </span>
              <AmountDisplay
                paise={snap.openingBalancePaise}
                size="sm"
                className="mt-0.5 font-semibold"
              />
            </div>
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-3 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Cash In
              </span>
              <AmountDisplay
                paise={snap.totalCashInPaise}
                tone="positive"
                showPlus
                size="sm"
                className="mt-0.5 font-semibold"
              />
            </div>
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-3 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Expenses
              </span>
              <AmountDisplay
                paise={snap.totalExpensesPaise}
                tone="negative"
                size="sm"
                className="mt-0.5 font-semibold"
              />
            </div>
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-3 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[var(--muted-foreground)] text-[11px]">
                Handover
              </span>
              <AmountDisplay
                paise={snap.totalHandoversPaise}
                tone="negative"
                size="sm"
                className="mt-0.5 font-semibold"
              />
            </div>
            <div className="rounded-[12px] bg-[var(--surface-subtle)] p-3 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] text-[var(--muted-foreground)]">
                Signed Adjustments
              </span>
              <AmountDisplay
                paise={snap.totalSignedAdjustmentsPaise}
                showPlus={snap.totalSignedAdjustmentsPaise > 0}
                tone={
                  snap.totalSignedAdjustmentsPaise > 0
                    ? "positive"
                    : snap.totalSignedAdjustmentsPaise < 0
                      ? "negative"
                      : "muted"
                }
                size="sm"
                className="mt-0.5 font-semibold"
              />
            </div>
            <div className="rounded-[12px] border border-[var(--primary)]/30 bg-[#287653]/8 p-3 shadow-[var(--shadow-recessed-sm)]">
              <span className="block text-[11px] font-semibold text-[var(--primary)]">
                {rec.lifecycle === "locked"
                  ? "Final Closing"
                  : "Expected Balance"}
              </span>
              <AmountDisplay
                paise={
                  rec.lifecycle === "locked"
                    ? closing.finalClosingBalancePaise ??
                      snap.sharedCashBalancePaise
                    : snap.sharedCashBalancePaise
                }
                tone={
                  snap.sharedCashBalancePaise < 0 ? "negative" : "positive"
                }
                size="md"
                className="mt-0.5"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Submitted Count Summary & Immutable Submission Revisions */}
      {rec.lifecycle !== "open" && closing.actualCountedPaise !== null ? (
        <Card>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  Submitted Physical Cash Count
                </h2>
                <p className="text-xs text-[var(--foreground-secondary)]">
                  Original counts and recount revisions are preserved
                  immutably.
                </p>
              </div>
              {closing.differencePaise !== null ? (
                <DifferenceBadge paise={closing.differencePaise} />
              ) : null}
            </div>

            <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Submitted By
                </dt>
                <dd className="font-semibold text-[var(--foreground)]">
                  {rec.submittedByName ?? "Staff Member"}
                  {closing.currentRevisionNumber
                    ? ` · Revision #${closing.currentRevisionNumber}`
                    : ""}
                </dd>
              </div>
              {closing.submittedAt ? (
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Submitted At
                  </dt>
                  <dd className="font-medium text-[var(--foreground)]">
                    {formatDateTimeIST(closing.submittedAt)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Expected Cash Snapshot
                </dt>
                <dd>
                  <AmountDisplay
                    paise={closing.expectedClosingPaise}
                    size="sm"
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Submitted Physical Cash
                </dt>
                <dd>
                  <AmountDisplay
                    paise={closing.actualCountedPaise}
                    size="md"
                    className="font-semibold"
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Submitted Difference
                </dt>
                <dd>
                  <AmountDisplay
                    paise={closing.differencePaise ?? 0}
                    showPlus={(closing.differencePaise ?? 0) > 0}
                    tone={
                      (closing.differencePaise ?? 0) === 0
                        ? "positive"
                        : (closing.differencePaise ?? 0) < 0
                          ? "negative"
                          : "default"
                    }
                    size="sm"
                  />
                </dd>
              </div>
              {closing.remarks ? (
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">Remarks</dt>
                  <dd className="text-right font-medium text-[var(--foreground)]">
                    {closing.remarks}
                  </dd>
                </div>
              ) : null}
            </dl>

            {revisions.length > 1 ? (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-[var(--foreground)]">
                  Submission Revision History ({revisions.length})
                </p>
                <div className="divide-y divide-[var(--border)]/50 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-xs">
                  {revisions.map((rev) => (
                    <div
                      key={rev.revisionNumber}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[var(--foreground)]">
                          Rev #{rev.revisionNumber} · {rev.submittedByName}
                        </p>
                        <p className="text-[11px] text-[var(--muted-foreground)]">
                          {formatDateTimeIST(rev.submittedAt)}
                          {rev.remarks ? ` · "${rev.remarks}"` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <AmountDisplay
                          paise={rev.actualCountedPaise}
                          size="sm"
                        />
                        <span className="block text-[11px] text-[var(--muted-foreground)]">
                          Diff{" "}
                          {formatINR(rev.differencePaise, {
                            showPlus: rev.differencePaise > 0,
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Admin-Initiated Submission Form (when selected date is OPEN) */}
      {rec.lifecycle === "open" ? (
        <Card>
          <CardContent className="p-5 sm:p-6">
            <form
              onSubmit={openAdminInitiatedConfirmation}
              noValidate
              className="space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <h2 className="text-base font-semibold text-[var(--foreground)]">
                    Admin-Initiated Physical Cash Count
                  </h2>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    No Staff count has been submitted yet for{" "}
                    {formatBusinessDate(rec.closing.businessDate)}. Record the
                    physical count below when Staff is unavailable, then verify
                    and lock.
                  </p>
                </div>
                <Badge variant="neutral" className="text-[10px]">
                  Recorded as {data.adminUser.name}
                </Badge>
              </div>

              {actionError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[14px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3.5 text-sm text-[var(--foreground)]"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                    aria-hidden="true"
                  />
                  <span>{actionError}</span>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="admin-submit-cash">
                  Counted Physical Cash (INR)
                </Label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-base font-semibold text-[var(--muted-foreground)]"
                  >
                    ₹
                  </span>
                  <Input
                    id="admin-submit-cash"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    disabled={isMutating}
                    value={watchedAdminSubmit.actualCashInput ?? ""}
                    onChange={(e) =>
                      setAdminSubmitCashWithReset(e.target.value)
                    }
                    className="tabular-nums-inr pl-9 text-lg font-semibold"
                  />
                </div>
                {adminCountError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {adminCountError}
                  </p>
                ) : null}
              </div>

              {parsedAdminSubmitPaise !== null ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[var(--surface-subtle)] px-4 py-3 text-xs">
                  <span className="text-[var(--muted-foreground)]">
                    Preview Difference:
                  </span>
                  <div className="flex items-center gap-2">
                    <DifferenceBadge
                      paise={
                        parsedAdminSubmitPaise - snap.sharedCashBalancePaise
                      }
                    />
                    <AmountDisplay
                      paise={
                        parsedAdminSubmitPaise - snap.sharedCashBalancePaise
                      }
                      showPlus={
                        parsedAdminSubmitPaise - snap.sharedCashBalancePaise > 0
                      }
                      size="sm"
                    />
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="admin-submit-remarks">
                  Remarks{" "}
                  <span className="font-normal text-[var(--muted-foreground)]">
                    (required for shortage / excess)
                  </span>
                </Label>
                <Textarea
                  id="admin-submit-remarks"
                  rows={2}
                  maxLength={CLOSING_LIMITS.REMARKS_MAX}
                  disabled={isMutating}
                  placeholder="Optional note or discrepancy explanation..."
                  {...adminSubmitForm.register("remarks")}
                />
                {adminRemarksError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {adminRemarksError}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-submit-ack"
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border border-white/60 bg-[var(--surface)] p-3.5 shadow-[var(--shadow-raised-sm)]"
                >
                  <Checkbox
                    id="admin-submit-ack"
                    checked={Boolean(watchedAdminSubmit.physicalCountConfirmed)}
                    disabled={isMutating}
                    onCheckedChange={(checked) =>
                      adminSubmitForm.setValue(
                        "physicalCountConfirmed",
                        checked === true,
                        { shouldValidate: true }
                      )
                    }
                  />
                  <span className="text-sm font-medium text-[var(--foreground)]">
                    I have physically counted the cash in the shared counter.
                  </span>
                </label>
                {adminAckError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {adminAckError}
                  </p>
                ) : null}
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={isMutating}
                  className="min-h-11 gap-2"
                >
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  <span>Submit Physical Cash Count</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Admin Verification & Lock Section (when SUBMITTED or RECOUNT_REQUIRED) */}
      {(rec.lifecycle === "submitted" ||
        rec.lifecycle === "recount_required") && (
        <Card>
          <CardContent className="space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  Admin Physical Cash Verification &amp; Lock
                </h2>
                <p className="text-xs text-[var(--foreground-secondary)]">
                  Confirm the submitted count, request a Staff recount, or
                  record a verified count with a reasoned closing adjustment.
                </p>
              </div>

              {rec.lifecycle === "submitted" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isMutating}
                  onClick={() => setRecountOpen(true)}
                  className="min-h-11 gap-2"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  <span>Request Recount</span>
                </Button>
              ) : null}
            </div>

            {rec.lifecycle === "recount_required" && closing.recountRequest ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-[14px] border border-[var(--warning)]/35 bg-[var(--warning-soft)] p-3.5 text-xs"
              >
                <RefreshCw
                  className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="font-semibold text-[var(--foreground)]">
                    Recount pending from Staff
                  </p>
                  <p className="text-[var(--foreground-secondary)]">
                    Reason: &ldquo;{closing.recountRequest.reason}&rdquo; · Final
                    locking resumes once a fresh physical count is submitted.
                  </p>
                </div>
              </div>
            ) : null}

            {actionError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[14px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3.5 text-sm text-[var(--foreground)]"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                  aria-hidden="true"
                />
                <span>{actionError}</span>
              </div>
            ) : null}

            <form
              onSubmit={openLockConfirmation}
              noValidate
              className="space-y-5"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="admin-verified-cash">
                    Admin-Verified Physical Cash (INR)
                  </Label>
                  {typeof closing.actualCountedPaise === "number" ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={
                        isMutating || rec.lifecycle === "recount_required"
                      }
                      onClick={() =>
                        setVerifiedCashInputWithReset(
                          formatPaiseAsEditableRupees(
                            closing.actualCountedPaise!
                          ) || "0"
                        )
                      }
                      className="min-h-11 text-xs"
                    >
                      Use Submitted ({formatINR(closing.actualCountedPaise)})
                    </Button>
                  ) : null}
                </div>

                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-base font-semibold text-[var(--muted-foreground)]"
                  >
                    ₹
                  </span>
                  <Input
                    id="admin-verified-cash"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    disabled={
                      isMutating || rec.lifecycle === "recount_required"
                    }
                    value={watchedVerify.verifiedCashInput ?? ""}
                    onChange={(e) =>
                      setVerifiedCashInputWithReset(e.target.value)
                    }
                    className="tabular-nums-inr pl-9 text-lg font-semibold"
                  />
                </div>
                {verifiedError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {verifiedError}
                  </p>
                ) : null}
              </div>

              {/* Independent Override Explanation if Admin verified != Staff submitted */}
              {verifyDiffersFromSubmitted ? (
                <div className="space-y-1.5">
                  <Label htmlFor="admin-differs-reason">
                    Reason Verified Cash Differs from Staff Submission (Required)
                  </Label>
                  <Textarea
                    id="admin-differs-reason"
                    rows={2}
                    maxLength={CLOSING_LIMITS.REASON_MAX}
                    disabled={
                      isMutating || rec.lifecycle === "recount_required"
                    }
                    placeholder="Explain why Admin physical count differs from Staff submitted count..."
                    {...verifyForm.register("verifiedDiffersReason")}
                  />
                  {differsReasonError ? (
                    <p
                      role="alert"
                      className="text-xs font-medium text-[var(--destructive)]"
                    >
                      {differsReasonError}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Adjustment & Carry-Forward Preview */}
              <div className="space-y-3 rounded-[14px] bg-[var(--surface-subtle)] p-4 shadow-[var(--shadow-recessed-sm)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Verification &amp; Adjustment Preview
                  </span>
                  {verifyAdjustmentPreviewPaise !== null ? (
                    <DifferenceBadge paise={verifyAdjustmentPreviewPaise} />
                  ) : null}
                </div>

                <div className="grid gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="block text-[var(--muted-foreground)]">
                      Expected Before Adjustment
                    </span>
                    <AmountDisplay
                      paise={snap.sharedCashBalancePaise}
                      size="sm"
                      className="mt-0.5 font-semibold"
                    />
                  </div>
                  <div>
                    <span className="block text-[var(--muted-foreground)]">
                      Closing Adjustment Required
                    </span>
                    {verifyAdjustmentPreviewPaise !== null ? (
                      verifyAdjustmentPreviewPaise === 0 ? (
                        <span className="mt-0.5 block font-semibold text-[var(--success)]">
                          ₹0.00 (No Adjustment Transaction)
                        </span>
                      ) : (
                        <AmountDisplay
                          paise={verifyAdjustmentPreviewPaise}
                          showPlus={verifyAdjustmentPreviewPaise > 0}
                          tone={
                            verifyAdjustmentPreviewPaise < 0
                              ? "negative"
                              : "positive"
                          }
                          size="sm"
                          className="mt-0.5 font-semibold"
                        />
                      )
                    ) : (
                      <span className="mt-0.5 block text-[var(--muted-foreground)]">
                        —
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="block text-[var(--muted-foreground)]">
                      Next Opening ({formatBusinessDate(rec.nextCarryForwardDate)})
                    </span>
                    {parsedVerifiedPaise !== null ? (
                      <AmountDisplay
                        paise={parsedVerifiedPaise}
                        tone="positive"
                        size="sm"
                        className="mt-0.5 font-semibold"
                      />
                    ) : (
                      <span className="mt-0.5 block text-[var(--muted-foreground)]">
                        —
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Mandatory Reason for Shortage / Excess Closing Adjustment */}
              {verifyAdjustmentPreviewPaise !== null &&
              verifyAdjustmentPreviewPaise !== 0 ? (
                <div className="space-y-1.5">
                  <Label htmlFor="admin-adjustment-reason">
                    Closing Adjustment Reason (Required for{" "}
                    {verifyAdjustmentPreviewPaise < 0 ? "Shortage" : "Excess"})
                  </Label>
                  <Textarea
                    id="admin-adjustment-reason"
                    rows={2}
                    maxLength={CLOSING_LIMITS.REASON_MAX}
                    disabled={
                      isMutating || rec.lifecycle === "recount_required"
                    }
                    placeholder={
                      verifyAdjustmentPreviewPaise < 0
                        ? "e.g., Minor cash shortage reconciled at end of day"
                        : "e.g., Excess loose change counted during verification"
                    }
                    {...verifyForm.register("adjustmentReason")}
                  />
                  {adjReasonError ? (
                    <p
                      role="alert"
                      className="text-xs font-medium text-[var(--destructive)]"
                    >
                      {adjReasonError}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-verify-ack"
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border p-3.5 transition-[box-shadow,border-color,background-color] duration-150",
                    watchedVerify.physicalCashVerified
                      ? "border-[var(--primary)]/40 bg-[#287653]/8 shadow-[var(--shadow-selected)]"
                      : "border-white/60 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]",
                    rec.lifecycle === "recount_required" &&
                      "cursor-not-allowed opacity-60"
                  )}
                >
                  <Checkbox
                    id="admin-verify-ack"
                    checked={Boolean(watchedVerify.physicalCashVerified)}
                    disabled={
                      isMutating || rec.lifecycle === "recount_required"
                    }
                    onCheckedChange={(checked) =>
                      verifyForm.setValue(
                        "physicalCashVerified",
                        checked === true,
                        { shouldValidate: true }
                      )
                    }
                  />
                  <span className="text-sm font-medium text-[var(--foreground)]">
                    I have verified the physical cash count and authorize locking
                    this business date.
                  </span>
                </label>
                {verifyAckError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {verifyAckError}
                  </p>
                ) : null}
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={
                    isMutating ||
                    rec.lifecycle === "recount_required" ||
                    !rec.canFinalizeChronologically ||
                    rec.negativeExpectedBalance
                  }
                  className="min-h-11 gap-2"
                >
                  <Lock className="size-4" aria-hidden="true" />
                  <span>Review &amp; Lock Business Day</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Read-Only Locked Closing Audit Summary */}
      {rec.lifecycle === "locked" ? (
        <Card>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-9 items-center justify-center rounded-[10px] bg-[#1F6D47]/12 text-[var(--success)] shadow-[var(--shadow-raised-sm)]">
                  <Lock className="size-4.5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[var(--foreground)]">
                    Locked Closing Verification Record
                  </h2>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    Immutable final closing record. Historical corrections
                    belong to Phase 09.
                  </p>
                </div>
              </div>
              <StatusBadge status="locked" label="Locked" />
            </div>

            <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Verified By Admin
                </dt>
                <dd className="font-semibold text-[var(--foreground)]">
                  {rec.verifiedByName ?? "Owner / Admin"}
                </dd>
              </div>
              {closing.verifiedAt ? (
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">Locked At</dt>
                  <dd className="font-medium text-[var(--foreground)]">
                    {formatDateTimeIST(closing.verifiedAt)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Admin-Verified Physical Cash
                </dt>
                <dd>
                  <AmountDisplay
                    paise={
                      closing.verifiedCountPaise ??
                      closing.finalClosingBalancePaise ??
                      0
                    }
                    size="sm"
                    className="font-semibold"
                  />
                </dd>
              </div>
              {closing.verifiedCountOverrideReason ? (
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Count Variance Explanation
                  </dt>
                  <dd className="text-right font-medium text-[var(--foreground)]">
                    {closing.verifiedCountOverrideReason}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Signed Closing Adjustment
                </dt>
                <dd className="flex items-center gap-2">
                  {closing.adjustmentReferenceCode ? (
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {closing.adjustmentReferenceCode}
                    </Badge>
                  ) : null}
                  <AmountDisplay
                    paise={closing.adjustmentPaise ?? 0}
                    showPlus={(closing.adjustmentPaise ?? 0) > 0}
                    tone={
                      (closing.adjustmentPaise ?? 0) === 0
                        ? "muted"
                        : (closing.adjustmentPaise ?? 0) < 0
                          ? "negative"
                          : "positive"
                    }
                    size="sm"
                  />
                </dd>
              </div>
              {closing.adjustmentReason ? (
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Adjustment Reason
                  </dt>
                  <dd className="text-right font-medium text-[var(--foreground)]">
                    {closing.adjustmentReason}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="font-semibold text-[var(--foreground)]">
                  Final Verified Closing Balance (Carried Forward to{" "}
                  {formatBusinessDate(rec.nextCarryForwardDate)})
                </dt>
                <dd>
                  <AmountDisplay
                    paise={closing.finalClosingBalancePaise ?? 0}
                    tone="positive"
                    size="md"
                  />
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      ) : null}

      {/* Request Recount Dialog */}
      <Dialog
        open={recountOpen}
        onOpenChange={(open) => {
          if (!isMutating) setRecountOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Physical Cash Recount</DialogTitle>
            <DialogDescription>
              Preserve the current submission and instruct Staff to recount the
              shared cash counter for {formatBusinessDate(closing.businessDate)}.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={submitRecountRequest}
            noValidate
            className="mt-4 space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="admin-recount-reason">
                Recount Reason (Required)
              </Label>
              <Textarea
                id="admin-recount-reason"
                rows={3}
                maxLength={CLOSING_LIMITS.REASON_MAX}
                disabled={isMutating}
                placeholder="e.g., Please count the counter cash again and verify afternoon handover envelope."
                {...recountForm.register("reason")}
              />
              {recountError ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-[var(--destructive)]"
                >
                  {recountError}
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={isMutating}
                onClick={() => setRecountOpen(false)}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isMutating}
                className="min-h-11 gap-2"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>
                  {isMutating ? "Sending..." : "Send Recount Request"}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Final Confirm & Lock AlertDialog */}
      <AlertDialog
        open={Boolean(lockReview)}
        onOpenChange={(open) => {
          if (!open && !isMutating) setLockReview(null);
        }}
      >
        <AlertDialogContent className="max-h-[90dvh] overflow-y-auto max-[375px]:p-3 max-[375px]:[&_dl>div]:flex-wrap max-[375px]:[&_dl>div]:gap-1 [overflow-wrap:anywhere]">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm &amp; Lock Daily Closing</AlertDialogTitle>
            <AlertDialogDescription>
              Confirming this closing will lock the business day and carry the
              verified balance forward as the next day&apos;s opening balance.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {lockReview ? (
            <div className="mt-4 space-y-3">
              <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Business Date
                  </dt>
                  <dd className="font-semibold text-[var(--foreground)]">
                    {formatBusinessDate(lockReview.businessDate)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Expected Cash
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={lockReview.expectedBeforeAdjustmentPaise}
                      size="sm"
                    />
                  </dd>
                </div>
                {lockReview.submittedCountPaise !== null ? (
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-[var(--muted-foreground)]">
                      Staff-Submitted Cash
                    </dt>
                    <dd>
                      <AmountDisplay
                        paise={lockReview.submittedCountPaise}
                        size="sm"
                      />
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Admin-Verified Cash
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={lockReview.verifiedCountPaise}
                      size="md"
                      className="font-semibold"
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Cash Difference / Adjustment
                  </dt>
                  <dd className="flex items-center gap-2">
                    <DifferenceBadge paise={lockReview.adjustmentPaise} />
                    <AmountDisplay
                      paise={lockReview.adjustmentPaise}
                      showPlus={lockReview.adjustmentPaise > 0}
                      tone={
                        lockReview.adjustmentPaise === 0
                          ? "muted"
                          : lockReview.adjustmentPaise < 0
                            ? "negative"
                            : "positive"
                      }
                      size="sm"
                    />
                  </dd>
                </div>
                {lockReview.adjustmentReason ? (
                  <div className="flex items-start justify-between gap-4 py-2.5">
                    <dt className="text-[var(--muted-foreground)]">
                      Adjustment Reason
                    </dt>
                    <dd className="text-right font-medium text-[var(--foreground)]">
                      {lockReview.adjustmentReason}
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="font-semibold text-[var(--foreground)]">
                    Final Verified Closing Balance
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={lockReview.verifiedCountPaise}
                      tone="positive"
                      size="md"
                    />
                  </dd>
                </div>
              </dl>

              {lockReview.adjustmentPaise !== 0 ? (
                <div className="flex items-center gap-2 rounded-[12px] bg-[#855312]/10 px-3 py-2 text-xs text-[var(--foreground)]">
                  <SlidersHorizontal
                    className="size-3.5 shrink-0 text-[var(--warning)]"
                    aria-hidden="true"
                  />
                  <span>
                    One signed closing adjustment of{" "}
                    {formatINR(lockReview.adjustmentPaise, {
                      showPlus: lockReview.adjustmentPaise > 0,
                    })}{" "}
                    will be recorded atomically with the lock.
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isMutating} className="min-h-11">
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={isMutating}
              onClick={() => void confirmAndLockClosing()}
              className="min-h-11 gap-2"
            >
              <Lock className="size-4" aria-hidden="true" />
              <span>{isMutating ? "Locking..." : "Confirm & Lock Day"}</span>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Admin-Initiated Closing Submission Confirmation */}
      <AlertDialog
        open={Boolean(adminSubmitReview)}
        onOpenChange={(open) => {
          if (!open && !isMutating) setAdminSubmitReview(null);
        }}
      >
        <AlertDialogContent className="max-h-[90dvh] overflow-y-auto max-[375px]:p-3 max-[375px]:[&_dl>div]:flex-wrap max-[375px]:[&_dl>div]:gap-1 [overflow-wrap:anywhere]">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Admin-Initiated Count</AlertDialogTitle>
            <AlertDialogDescription>
              Recording this physical cash count moves{" "}
              {formatBusinessDate(closing.businessDate)} to Pending
              Verification before final lock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {adminSubmitReview ? (
            <dl className="mt-4 divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">Expected Cash</dt>
                <dd>
                  <AmountDisplay paise={adminSubmitReview.expectedPaise} size="sm" />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">Counted Cash</dt>
                <dd>
                  <AmountDisplay
                    paise={adminSubmitReview.actualCountedPaise}
                    size="md"
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">Difference</dt>
                <dd>
                  <AmountDisplay
                    paise={adminSubmitReview.differencePaise}
                    showPlus={adminSubmitReview.differencePaise > 0}
                    size="sm"
                  />
                </dd>
              </div>
            </dl>
          ) : null}
          <Separator className="mt-4" />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isMutating} className="min-h-11">
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={isMutating}
              onClick={() => void confirmAdminInitiatedSubmit()}
              className="min-h-11 gap-2"
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              <span>
                {isMutating ? "Submitting..." : "Submit Count"}
              </span>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
