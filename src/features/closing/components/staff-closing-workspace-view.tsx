"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  AmountDisplay,
  ErrorState,
  PageHeader,
  PageSkeleton,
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
import { AmountInput } from "@/components/ui/amount-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useStaffClosingWorkspace } from "@/features/closing/hooks/use-staff-closing-workspace";
import { OperationalAlertsBanner } from "@/features/staff-dashboard/components/operational-alerts-banner";
import { CLOSING_LIMITS } from "@shared/utils/limits";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { formatINR } from "@shared/utils/money";
import { cn } from "@/lib/utils";
import { useErrorToast } from "@/hooks/use-error-toast";

function renderDifferenceBadge(diffPaise: number) {
  if (diffPaise === 0) {
    return (
      <Badge variant="success" className="gap-1">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        <span>Cash Matched</span>
      </Badge>
    );
  }
  if (diffPaise < 0) {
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

export function StaffClosingWorkspaceView() {
  const {
    form,
    watchedValues,
    data,
    openedBusinessDate,
    liveBusinessDate,
    hasDateRollover,
    isLoading,
    loadError,
    isSubmitting,
    submitError,
    submitErrorCode,
    parsedCount,
    expectedCashPaise,
    differencePreviewPaise,
    reviewSnapshot,
    isReviewSnapshotStale,
    setReviewSnapshot,
    dismissStaleReview,
    reload,
    setActualCashInputWithReset,
    setRemarksValue,
    setPhysicalCountConfirmed,
    acknowledgeDateRollover,
    openConfirmationDialog,
    confirmSubmitClosing,
  } = useStaffClosingWorkspace();
  useErrorToast("Closing not submitted", submitError);

  if (isLoading) {
    return (
      <PageSkeleton kind="form" label="Loading Daily Closing" />
    );
  }

  if (loadError || !data) {
    return (
      <ErrorState
        title="Unable to load Daily Closing"
        description={
          loadError ?? "Could not retrieve today's daily closing workspace."
        }
        onRetry={() => void reload()}
      />
    );
  }

  const remarksLength = (watchedValues.remarks ?? "").length;
  const countError = form.formState.errors.actualCashInput?.message;
  const remarksError = form.formState.errors.remarks?.message;
  const ackError = form.formState.errors.physicalCountConfirmed?.message;

  const canSubmit =
    data.closingLifecycle === "open" ||
    data.closingLifecycle === "recount_required";

  const statusBadgeProps =
    data.closingLifecycle === "locked"
      ? { status: "locked" as const, label: "Locked" }
      : data.closingLifecycle === "recount_required"
        ? { status: "recount" as const, label: "Recount Required" }
        : data.closingLifecycle === "submitted"
          ? { status: "submitted" as const, label: "Pending Admin Verification" }
          : { status: "open" as const, label: "Open" };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 min-h-11 gap-2 text-[var(--foreground-secondary)]"
        >
          <Link href="/staff">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back</span>
          </Link>
        </Button>

        <StatusBadge
          status={statusBadgeProps.status}
          label={statusBadgeProps.label}
        />
      </div>

      <PageHeader
        title="Daily Closing"
        description={`${data.user.name} · ${formatBusinessDate(
          data.businessDate
        )} (IST).`}
      />

      {hasDateRollover ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[16px] border border-[var(--warning)]/35 bg-[var(--warning-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CalendarClock
              className="mt-0.5 size-5 shrink-0 text-[var(--warning)]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                Business date rolled over (IST)
              </p>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Workspace opened on {formatBusinessDate(openedBusinessDate)};
                current business date is {formatBusinessDate(liveBusinessDate)}.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={acknowledgeDateRollover}
            className="min-h-11 shrink-0"
          >
            Refresh Closing Date
          </Button>
        </div>
      ) : null}

      <OperationalAlertsBanner alerts={data.operationalStatus.safeAlerts} hideProvisional />

      {/* Shared Expected & Opening Cash Summary (Staff-safe only) */}
      <Card>
        <CardContent className="space-y-1 p-5">
          <p className="text-sm font-medium text-[var(--foreground-secondary)]">
            Cash that should be in the counter
          </p>
          <AmountDisplay
            paise={expectedCashPaise}
            size="xl"
            tone={expectedCashPaise < 0 ? "negative" : "default"}
            className="text-3xl"
          />
          <p className="tabular-nums-inr text-sm text-[var(--foreground-secondary)]">
            Opened at {formatINR(data.sharedCounter.openingBalancePaise)}
            {data.sharedCounter.isProvisionalOpening ? " (provisional)" : ""}
          </p>
        </CardContent>
      </Card>

      {/* Recount Banner if Admin requested a fresh count */}
      {data.closingLifecycle === "recount_required" && data.recountRequest ? (
        <Card variant="alert" tone="warning">
          <CardContent className="space-y-2 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--foreground)]">
                <RefreshCw
                  className="size-4 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <span>Admin Requested a Fresh Physical Count</span>
              </div>
              <Badge variant="warning" className="text-xs">
                Revision #{data.submissionCount + 1}
              </Badge>
            </div>
            <p className="text-sm text-[var(--foreground)]">
              {data.recountRequest.reason}
            </p>
            <p className="text-xs text-[var(--muted-foreground)]">
              Requested by {data.recountRequest.requestedByName} ·{" "}
              {formatDateTimeIST(data.recountRequest.requestedAt)}
            </p>
          </CardContent>
        </Card>
      ) : null}

      {/* Form when Open or Recount Required */}
      {canSubmit ? (
        <Card>
          <CardContent className="p-5 sm:p-6">
            <form
              onSubmit={openConfirmationDialog}
              noValidate
              className="space-y-6"
            >
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  {data.closingLifecycle === "recount_required"
                    ? "Submit Revised Physical Cash Count"
                    : "Count the cash"}
                </h2>
                <p className="text-xs text-[var(--foreground-secondary)]">
                  Count everything in the counter box. Submitting pauses new
                  entries until the Owner checks the day.
                </p>
              </div>

              {submitError ? (
                <div
                  role="alert"
                  data-error-code={submitErrorCode ?? undefined}
                  className="flex items-start gap-2.5 rounded-[14px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3.5 text-sm text-[var(--foreground)]"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                    aria-hidden="true"
                  />
                  <span>{submitError}</span>
                </div>
              ) : null}

              {/* Actual Physical Cash Input */}
              <div className="space-y-2">
                <Label htmlFor="staff-closing-actual-cash">
                  Cash counted (INR)
                </Label>
                <AmountInput
                    id="staff-closing-actual-cash"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(countError)}
                    aria-describedby={
                      countError
                        ? "staff-closing-cash-error"
                        : "staff-closing-cash-hint"
                    }
                    value={watchedValues.actualCashInput ?? ""}
                    onChange={(e) =>
                      setActualCashInputWithReset(e.target.value)
                    }
                  />
                {countError ? (
                  <p
                    id="staff-closing-cash-error"
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {countError}
                  </p>
                ) : (
                  <p
                    id="staff-closing-cash-hint"
                    className="text-xs text-[var(--muted-foreground)]"
                  >
                    Enter 0 if all the cash was handed over.
                  </p>
                )}
              </div>

              {/* Difference */}
              <div
                aria-label="Cash difference preview"
                className="space-y-3 rounded-[14px] bg-[var(--surface-subtle)] p-4 shadow-[var(--shadow-recessed-sm)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted-foreground)]">
                    Difference
                  </span>
                  {differencePreviewPaise !== null ? (
                    renderDifferenceBadge(differencePreviewPaise)
                  ) : (
                    <Badge variant="outline" className="text-xs">
                      Enter count to compare
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="block text-[var(--muted-foreground)]">
                      Expected
                    </span>
                    <AmountDisplay
                      paise={expectedCashPaise}
                      size="sm"
                      className="mt-0.5 font-semibold"
                    />
                  </div>
                  <div>
                    <span className="block text-[var(--muted-foreground)]">
                      Counted
                    </span>
                    {parsedCount !== null ? (
                      <AmountDisplay
                        paise={parsedCount}
                        size="sm"
                        className="mt-0.5 font-semibold"
                      />
                    ) : (
                      <span className="mt-0.5 block font-medium text-[var(--muted-foreground)]">
                        —
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="block text-[var(--muted-foreground)]">
                      Difference
                    </span>
                    {differencePreviewPaise !== null ? (
                      <AmountDisplay
                        paise={differencePreviewPaise}
                        showPlus={differencePreviewPaise > 0}
                        tone={
                          differencePreviewPaise === 0
                            ? "positive"
                            : differencePreviewPaise < 0
                              ? "negative"
                              : "default"
                        }
                        size="sm"
                        className="mt-0.5 font-semibold"
                      />
                    ) : (
                      <span className="mt-0.5 block font-medium text-[var(--muted-foreground)]">
                        —
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Remarks (Required if difference != 0) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="staff-closing-remarks">
                    Remarks{" "}
                    <span className="font-normal text-[var(--muted-foreground)]">
                      {differencePreviewPaise !== null &&
                      differencePreviewPaise !== 0
                        ? "(required for shortage / excess)"
                        : "(optional for exact match)"}
                    </span>
                  </Label>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {remarksLength}/{CLOSING_LIMITS.REMARKS_MAX}
                  </span>
                </div>
                <Textarea
                  id="staff-closing-remarks"
                  rows={2}
                  maxLength={CLOSING_LIMITS.REMARKS_MAX}
                  disabled={isSubmitting}
                  placeholder={
                    differencePreviewPaise !== null &&
                    differencePreviewPaise !== 0
                      ? "Explain why physical cash differs from expected cash..."
                      : "Optional closing note..."
                  }
                  value={watchedValues.remarks ?? ""}
                  onChange={(e) => setRemarksValue(e.target.value)}
                  aria-invalid={Boolean(remarksError)}
                />
                {remarksError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {remarksError}
                  </p>
                ) : null}
              </div>

              {/* Physical Count Acknowledgement */}
              <div className="space-y-1.5">
                <label
                  htmlFor="staff-closing-ack"
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border p-3.5 transition-[box-shadow,border-color,background-color] duration-150",
                    watchedValues.physicalCountConfirmed
                      ? "border-[var(--primary)]/40 bg-[#287653]/8 shadow-[var(--shadow-selected)]"
                      : "border-white/60 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]"
                  )}
                >
                  <Checkbox
                    id="staff-closing-ack"
                    checked={Boolean(watchedValues.physicalCountConfirmed)}
                    disabled={isSubmitting}
                    onCheckedChange={(checked) =>
                      setPhysicalCountConfirmed(checked === true)
                    }
                  />
                  <span className="text-sm font-medium text-[var(--foreground)]">
                    I have physically counted the cash in the shared counter.
                  </span>
                </label>

                {ackError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {ackError}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-11 gap-2"
                >
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  <span>
                    {data.closingLifecycle === "recount_required"
                      ? "Review & Resubmit Recount"
                      : "Review & Submit Daily Closing"}
                  </span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Submitted / Pending Admin Verification State */}
      {data.closingLifecycle === "submitted" && data.currentSubmission ? (
        <Card>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-9 items-center justify-center rounded-[10px] bg-[#855312]/12 text-[var(--warning)] shadow-[var(--shadow-raised-sm)]">
                  <ClipboardCheck className="size-4.5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[var(--foreground)]">
                    Pending Admin Verification
                  </h2>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    Financial entries are paused until Owner / Admin verifies
                    and locks today&apos;s closing.
                  </p>
                </div>
              </div>
              {renderDifferenceBadge(data.currentSubmission.differencePaise)}
            </div>

            <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">Submitted By</dt>
                <dd className="font-semibold text-[var(--foreground)]">
                  {data.currentSubmission.submittedByName} (Rev #
                  {data.currentSubmission.revisionNumber})
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">Submitted At</dt>
                <dd className="font-medium text-[var(--foreground)]">
                  {formatDateTimeIST(data.currentSubmission.submittedAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Expected Cash Snapshot
                </dt>
                <dd>
                  <AmountDisplay
                    paise={data.currentSubmission.expectedBalanceSnapshotPaise}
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
                    paise={data.currentSubmission.actualCountedPaise}
                    size="sm"
                    className="font-semibold"
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">Difference</dt>
                <dd>
                  <AmountDisplay
                    paise={data.currentSubmission.differencePaise}
                    showPlus={data.currentSubmission.differencePaise > 0}
                    tone={
                      data.currentSubmission.differencePaise === 0
                        ? "positive"
                        : data.currentSubmission.differencePaise < 0
                          ? "negative"
                          : "default"
                    }
                    size="sm"
                  />
                </dd>
              </div>
              {data.currentSubmission.remarks ? (
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">Remarks</dt>
                  <dd className="text-right font-medium text-[var(--foreground)]">
                    {data.currentSubmission.remarks}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      ) : null}

      {/* Locked Read-Only State */}
      {data.closingLifecycle === "locked" && data.finalSummary ? (
        <Card>
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-9 items-center justify-center rounded-[10px] bg-[#1F6D47]/12 text-[var(--success)] shadow-[var(--shadow-raised-sm)]">
                  <Lock className="size-4.5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[var(--foreground)]">
                    Daily Closing Verified &amp; Locked
                  </h2>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    Reconciliation completed for{" "}
                    {formatBusinessDate(data.businessDate)}. New entries are
                    locked for today.
                  </p>
                </div>
              </div>
              <StatusBadge status="locked" label="Locked" />
            </div>

            <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[var(--muted-foreground)]">
                  Verified Final Closing Balance
                </dt>
                <dd>
                  <AmountDisplay
                    paise={data.finalSummary.finalClosingBalancePaise}
                    tone="positive"
                    size="md"
                  />
                </dd>
              </div>
              {data.finalSummary.verifiedAt ? (
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Verified &amp; Locked At
                  </dt>
                  <dd className="font-medium text-[var(--foreground)]">
                    {formatDateTimeIST(data.finalSummary.verifiedAt)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      ) : null}

      {/* Final Staff Closing Review & Submit Dialog */}
      <AlertDialog
        open={Boolean(reviewSnapshot)}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) {
            setReviewSnapshot(null);
          }
        }}
      >
        <AlertDialogContent className="max-h-[90dvh] overflow-y-auto max-[375px]:p-3 max-[375px]:[&_dl>div]:flex-wrap max-[375px]:[&_dl>div]:gap-1 [overflow-wrap:anywhere]">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {reviewSnapshot?.isRecountSubmission
                ? "Submit Physical Cash Recount"
                : "Submit Daily Closing"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Submitting the closing temporarily blocks new financial entries
              (Cash In, Expenses, and Handovers) until Admin review.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {reviewSnapshot ? (
            <div className="mt-4 space-y-3">
              {isReviewSnapshotStale ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[12px] border border-[var(--warning)]/40 bg-[var(--warning-soft)] p-3 text-xs text-[var(--foreground)]"
                >
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
                    aria-hidden="true"
                  />
                  <span>
                    Expected balance changed to{" "}
                    {formatINR(data.sharedCounter.sharedCashBalancePaise)} while
                    reviewing. Return to the form and review again.
                  </span>
                </div>
              ) : null}

              <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Business Date
                  </dt>
                  <dd className="font-semibold text-[var(--foreground)]">
                    {formatBusinessDate(reviewSnapshot.businessDate)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Expected Cash
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={reviewSnapshot.reviewedExpectedPaise}
                      size="sm"
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Actual Counted Cash
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={reviewSnapshot.actualCountedPaise}
                      size="md"
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">Difference</dt>
                  <dd className="flex items-center gap-2">
                    {renderDifferenceBadge(reviewSnapshot.differencePaise)}
                    <AmountDisplay
                      paise={reviewSnapshot.differencePaise}
                      showPlus={reviewSnapshot.differencePaise > 0}
                      tone={
                        reviewSnapshot.differencePaise === 0
                          ? "positive"
                          : reviewSnapshot.differencePaise < 0
                            ? "negative"
                            : "default"
                      }
                      size="sm"
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Submitting User
                  </dt>
                  <dd className="font-medium text-[var(--foreground)]">
                    {reviewSnapshot.submittingUserName}
                  </dd>
                </div>
                {reviewSnapshot.remarks ? (
                  <div className="flex items-start justify-between gap-4 py-2.5">
                    <dt className="text-[var(--muted-foreground)]">Remarks</dt>
                    <dd className="text-right font-medium text-[var(--foreground)]">
                      {reviewSnapshot.remarks}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {submitError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[12px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-3 text-xs text-[var(--foreground)]"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                    aria-hidden="true"
                  />
                  <span>{submitError}</span>
                </div>
              ) : null}
            </div>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isSubmitting}
              onClick={() => {
                if (isReviewSnapshotStale) dismissStaleReview();
                else setReviewSnapshot(null);
              }}
              className="min-h-11"
            >
              Keep Editing
            </AlertDialogCancel>

            {isReviewSnapshotStale ? (
              <Button
                type="button"
                variant="secondary"
                onClick={dismissStaleReview}
                className="min-h-11"
              >
                Review Updated Balance
              </Button>
            ) : (
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={() => void confirmSubmitClosing()}
                className="min-h-11 gap-2"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                <span>
                  {isSubmitting ? "Submitting..." : "Submit Daily Closing"}
                </span>
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
