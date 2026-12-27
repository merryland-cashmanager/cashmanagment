"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  HandCoins,
  Landmark,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  AmountDisplay,
  ConfirmActionDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SectionHeader,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { AdminTransactionDetailDialog } from "@/features/admin-dashboard/components/admin-transaction-detail-dialog";
import { AdminTransactionListItem } from "@/features/admin-dashboard/components/admin-transaction-list-item";
import { OperationalAlertsBanner } from "@/features/staff-dashboard/components/operational-alerts-banner";
import {
  HANDOVER_QUICK_AMOUNTS_PAISE,
  useHandover,
} from "@/features/handover/hooks/use-handover";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { HANDOVER_LIMITS } from "@/services/handover-service";

export function HandoverWorkspaceView() {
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
    availableBalancePaise,
    parsedAmount,
    remainingAfterPreviewPaise,
    exceedsAvailableBalance,
    isDayBlocked,
    closingStatus,
    reviewSnapshot,
    isReviewSnapshotStale,
    leaveConfirmOpen,
    setLeaveConfirmOpen,
    activeDetail,
    reload,
    setAmountInputWithReset,
    setSourceKeyWithReset,
    setRemarksValue,
    setPhysicalReceiptConfirmed,
    applyQuickAmount,
    applyFullAvailableBalance,
    acknowledgeDateRollover,
    openConfirmationDialog,
    setReviewSnapshot,
    dismissStaleReviewAndReset,
    confirmHandover,
    handleBackNavigation,
    confirmLeave,
    openHandoverDetail,
    closeHandoverDetail,
  } = useHandover();

  if (isLoading) {
    return (
      <div className="space-y-5" aria-label="Loading Cash Handover workspace">
        <LoadingState label="Loading Cash Handover workspace..." rows={4} />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <ErrorState
        title="Unable to load Cash Handover"
        description={
          loadError ??
          "Shared counter balance and handover records could not be loaded right now."
        }
        onRetry={() => void reload()}
      />
    );
  }

  const remarksLength = (watchedValues.remarks ?? "").length;
  const zeroBalance = availableBalancePaise <= 0;
  const formDisabled = isDayBlocked || zeroBalance || isSubmitting;

  const closingBadgeStatus =
    closingStatus === "open"
      ? "open"
      : closingStatus === "submitted"
        ? "submitted"
        : "locked";

  const amountError = form.formState.errors.amountInput?.message;
  const sourceError = form.formState.errors.sourceKey?.message;
  const remarksError = form.formState.errors.remarks?.message;
  const ackError = form.formState.errors.physicalReceiptConfirmed?.message;

  return (
    <div className="space-y-6">
      {/* Back navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleBackNavigation}
          className="-ml-2 min-h-11 gap-2 text-[var(--foreground-secondary)]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Button>

        <StatusBadge
          status={closingBadgeStatus}
          label={
            closingStatus === "open"
              ? "Counter Open"
              : closingStatus === "submitted"
                ? "Closing Submitted"
                : "Day Locked"
          }
        />
      </div>

      <PageHeader
        title="Cash Handover"
        description={`Owner / Admin physical cash collection from the shared counter for ${formatBusinessDate(
          data.businessDate
        )} (IST).`}
      />

      {/* Date Rollover Warning */}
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
                Business date changed (IST)
              </p>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Opened on {formatBusinessDate(openedBusinessDate)}, current
                business date is {formatBusinessDate(liveBusinessDate)}.
                Refresh to review the updated shared balance before confirming a
                handover.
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
            Refresh Business Date
          </Button>
        </div>
      ) : null}

      {/* Closing Restriction Alert */}
      {isDayBlocked ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[16px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-4 shadow-[var(--shadow-raised-sm)]"
        >
          <AlertCircle
            className="mt-0.5 size-5 shrink-0 text-[var(--destructive)]"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[var(--foreground)]">
              {closingStatus === "locked"
                ? "Daily closing is locked for today"
                : "Daily closing is submitted for verification"}
            </p>
            <p className="text-xs text-[var(--foreground-secondary)]">
              {closingStatus === "locked"
                ? "New cash handovers are blocked once the business day is locked."
                : "New cash handovers are paused while closing is submitted unless returned to open."}
            </p>
          </div>
        </div>
      ) : null}

      {/* Operational Alerts (Provisional Opening, etc.) */}
      <OperationalAlertsBanner alerts={data.operationalStatus.safeAlerts} />

      {/* Authoritative Shared Counter & Handover Summary */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card variant="elevated">
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-primary-raised)]">
                  <Landmark className="size-4" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Available Shared Cash
                </span>
              </div>
              {data.sharedCounter.isProvisionalOpening ? (
                <Badge variant="warning" className="text-[10px]">
                  Provisional Opening
                </Badge>
              ) : null}
            </div>
            <AmountDisplay
              paise={availableBalancePaise}
              size="xl"
              tone={availableBalancePaise > 0 ? "positive" : "muted"}
              className="text-2xl sm:text-3xl"
            />
            <p className="text-xs text-[var(--foreground-secondary)]">
              Single shared physical counter · Opening{" "}
              {formatINR(data.sharedCounter.openingBalancePaise)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-[#855312]/12 text-[var(--warning)] shadow-[var(--shadow-raised-sm)]">
                  <HandCoins className="size-4" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Today&apos;s Total Handover
                </span>
              </div>
              <Badge variant="neutral" className="text-[10px]">
                {data.todayHandoverCount}{" "}
                {data.todayHandoverCount === 1 ? "transfer" : "transfers"}
              </Badge>
            </div>
            <AmountDisplay
              paise={data.todayHandoverTotalPaise}
              size="xl"
              tone={data.todayHandoverTotalPaise > 0 ? "negative" : "muted"}
              className="text-2xl sm:text-3xl"
            />
            <p className="text-xs text-[var(--foreground-secondary)]">
              Unlimited partial or full handovers supported per business day.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Handover Form */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <form onSubmit={openConfirmationDialog} noValidate className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  Record Physical Cash Handover
                </h2>
                <p className="text-xs text-[var(--foreground-secondary)]">
                  Count physical cash received first. Recorded &amp; received by{" "}
                  <strong className="font-semibold text-[var(--foreground)]">
                    {data.adminUser.name}
                  </strong>
                  .
                </p>
              </div>
              <Badge variant="neutral" className="text-[10px]">
                No approval needed
              </Badge>
            </div>

            {zeroBalance && !isDayBlocked ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-xs text-[var(--foreground-secondary)]"
              >
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <p>
                  Available shared counter cash is{" "}
                  <strong className="font-semibold text-[var(--foreground)]">
                    ₹0.00
                  </strong>
                  . Record Staff Cash In collections before initiating another
                  cash handover.
                </p>
              </div>
            ) : null}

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

            {/* 1. Handover Amount & Presets */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="handover-amount">Handover Amount (INR)</Label>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={formDisabled}
                  onClick={applyFullAvailableBalance}
                  className="min-h-11 px-3 text-xs"
                >
                  Full Available Balance ({formatINR(availableBalancePaise)})
                </Button>
              </div>

              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-base font-semibold text-[var(--muted-foreground)]"
                >
                  ₹
                </span>
                <Input
                  id="handover-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  disabled={formDisabled}
                  aria-invalid={Boolean(amountError || exceedsAvailableBalance)}
                  aria-describedby={
                    amountError || exceedsAvailableBalance
                      ? "handover-amount-error"
                      : "handover-amount-hint"
                  }
                  value={watchedValues.amountInput ?? ""}
                  onChange={(e) => setAmountInputWithReset(e.target.value)}
                  className="tabular-nums-inr pl-9 text-lg font-semibold"
                />
              </div>

              {/* Quick preset pills */}
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Quick handover amounts"
              >
                {HANDOVER_QUICK_AMOUNTS_PAISE.map((presetPaise) => {
                  const unavailable =
                    formDisabled || presetPaise > availableBalancePaise;
                  const isSelected = parsedAmount === presetPaise;
                  return (
                    <Button
                      key={presetPaise}
                      type="button"
                      variant={isSelected ? "selected" : "secondary"}
                      size="sm"
                      disabled={unavailable}
                      onClick={() => applyQuickAmount(presetPaise)}
                      className="min-h-11 px-3.5 text-xs font-semibold"
                    >
                      {formatINR(presetPaise, { fractionDigits: 0 })}
                    </Button>
                  );
                })}
              </div>

              {amountError || exceedsAvailableBalance ? (
                <p
                  id="handover-amount-error"
                  role="alert"
                  className="text-xs font-medium text-[var(--destructive)]"
                >
                  {amountError ??
                    `Handover exceeds available shared cash (${formatINR(
                      availableBalancePaise
                    )}).`}
                </p>
              ) : (
                <p
                  id="handover-amount-hint"
                  className="text-xs text-[var(--muted-foreground)]"
                >
                  Enter exact rupees with up to 2 decimal places. Supports partial
                  or full available balance.
                </p>
              )}
            </div>

            {/* 2. Source Attribution */}
            <div className="space-y-2.5">
              <div className="space-y-0.5">
                <Label id="handover-source-label">
                  Cash Handed Over By (Source Attribution)
                </Label>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Attribution only — handovers deduct from the single shared
                  counter and never limit or alter Staff personal totals.
                </p>
              </div>

              <RadioGroup
                aria-labelledby="handover-source-label"
                value={watchedValues.sourceKey ?? ""}
                onValueChange={setSourceKeyWithReset}
                disabled={formDisabled}
                className="grid gap-2.5 sm:grid-cols-3"
              >
                {data.sourceOptions.map((option) => {
                  const selected = watchedValues.sourceKey === option.key;
                  const radioId = `handover-source-${option.key.replace(
                    /[^a-zA-Z0-9_-]/g,
                    "_"
                  )}`;
                  return (
                    <label
                      key={option.key}
                      htmlFor={radioId}
                      className={cn(
                        "flex min-h-14 cursor-pointer items-start gap-3 rounded-[14px] border p-3.5 transition-[box-shadow,border-color,background-color] duration-150",
                        selected
                          ? "border-[var(--primary)]/40 bg-[#287653]/8 shadow-[var(--shadow-selected)]"
                          : "border-white/60 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)] hover:bg-white/40",
                        formDisabled && "cursor-not-allowed opacity-60"
                      )}
                    >
                      <RadioGroupItem
                        id={radioId}
                        value={option.key}
                        disabled={formDisabled}
                        className="mt-0.5"
                      />
                      <span className="min-w-0 space-y-0.5">
                        <span className="block text-sm font-semibold text-[var(--foreground)]">
                          {option.label}
                        </span>
                        <span className="block text-[11px] text-[var(--muted-foreground)]">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </RadioGroup>

              {sourceError ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-[var(--destructive)]"
                >
                  {sourceError}
                </p>
              ) : null}
            </div>

            {/* 3. Optional Remarks */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="handover-remarks">
                  Remarks{" "}
                  <span className="font-normal text-[var(--muted-foreground)]">
                    (optional)
                  </span>
                </Label>
                <span className="text-[11px] text-[var(--muted-foreground)]">
                  {remarksLength}/{HANDOVER_LIMITS.REMARKS_MAX}
                </span>
              </div>
              <Textarea
                id="handover-remarks"
                rows={2}
                maxLength={HANDOVER_LIMITS.REMARKS_MAX}
                disabled={formDisabled}
                placeholder="e.g., Afternoon counter cash transfer, end-of-shift safe deposit"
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

            {/* 4. Remaining Balance Informational Preview */}
            <div
              aria-label="Remaining balance preview"
              className="space-y-2.5 rounded-[14px] bg-[var(--surface-subtle)] p-4 shadow-[var(--shadow-recessed-sm)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Handover Preview (Not Yet Committed)
                </span>
                <Badge variant="outline" className="text-[10px]">
                  Informational Preview
                </Badge>
              </div>
              <div className="grid gap-2 text-xs sm:grid-cols-3 sm:gap-4">
                <div>
                  <span className="block text-[var(--muted-foreground)]">
                    Current Shared Balance
                  </span>
                  <AmountDisplay
                    paise={availableBalancePaise}
                    size="sm"
                    className="mt-0.5 font-semibold"
                  />
                </div>
                <div>
                  <span className="block text-[var(--muted-foreground)]">
                    Proposed Handover
                  </span>
                  <AmountDisplay
                    paise={parsedAmount ?? 0}
                    tone={parsedAmount && parsedAmount > 0 ? "negative" : "muted"}
                    size="sm"
                    className="mt-0.5 font-semibold"
                  />
                </div>
                <div>
                  <span className="block text-[var(--muted-foreground)]">
                    Remaining Cash After Handover
                  </span>
                  {remainingAfterPreviewPaise !== null &&
                  remainingAfterPreviewPaise >= 0 ? (
                    <AmountDisplay
                      paise={remainingAfterPreviewPaise}
                      tone={
                        remainingAfterPreviewPaise === 0 ? "default" : "positive"
                      }
                      size="sm"
                      className="mt-0.5 font-semibold"
                    />
                  ) : remainingAfterPreviewPaise !== null &&
                    remainingAfterPreviewPaise < 0 ? (
                    <span className="mt-0.5 block font-semibold text-[var(--destructive)]">
                      Exceeds available balance
                    </span>
                  ) : (
                    <span className="mt-0.5 block font-medium text-[var(--muted-foreground)]">
                      Enter amount to preview
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 5. Physical Receipt Acknowledgement */}
            <div className="space-y-1.5">
              <label
                htmlFor="handover-physical-ack"
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border p-3.5 transition-[box-shadow,border-color,background-color] duration-150",
                  watchedValues.physicalReceiptConfirmed
                    ? "border-[var(--primary)]/40 bg-[#287653]/8 shadow-[var(--shadow-selected)]"
                    : "border-white/60 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]",
                  formDisabled && "cursor-not-allowed opacity-60"
                )}
              >
                <Checkbox
                  id="handover-physical-ack"
                  checked={Boolean(watchedValues.physicalReceiptConfirmed)}
                  disabled={formDisabled}
                  onCheckedChange={(checked) =>
                    setPhysicalReceiptConfirmed(checked === true)
                  }
                />
                <span className="text-sm font-medium text-[var(--foreground)]">
                  I have physically received and counted this cash.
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
                type="button"
                variant="secondary"
                onClick={handleBackNavigation}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formDisabled}
                className="min-h-11 gap-2"
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
                <span>Review &amp; Confirm Handover</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Today's Handover Records */}
      <section aria-label="Today's handover records" className="space-y-3">
        <SectionHeader
          title="Today's Handover Records"
          description="Immutable current-day cash transfers confirmed by Owner / Admin."
          actions={
            <Badge variant="neutral" className="px-2.5 py-1 text-xs">
              {data.todayHandoverCount}{" "}
              {data.todayHandoverCount === 1 ? "handover" : "handovers"} ·{" "}
              {formatINR(data.todayHandoverTotalPaise)}
            </Badge>
          }
        />

        {data.todayHandovers.length === 0 ? (
          <EmptyState
            title="No handovers recorded today"
            description="Confirmed cash handovers from the shared physical counter will appear here."
          />
        ) : (
          <Card>
            <CardContent className="p-2 sm:p-3">
              <div className="divide-y divide-[var(--border)]/50">
                {data.todayHandovers.map((tx) => (
                  <AdminTransactionListItem
                    key={tx.id}
                    transaction={tx}
                    onSelect={(txId) => void openHandoverDetail(txId)}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Final Confirmation Dialog */}
      <AlertDialog
        open={Boolean(reviewSnapshot)}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) {
            setReviewSnapshot(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Cash Handover</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm that you have physically received this cash. The amount
              will be deducted from the shared cash counter.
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
                  <div className="space-y-1">
                    <p className="font-semibold">
                      Shared balance or counter status changed while reviewing
                    </p>
                    <p className="text-[var(--foreground-secondary)]">
                      Latest available shared balance is{" "}
                      {formatINR(availableBalancePaise)}. Close this dialog and
                      re-verify the amount before confirming.
                    </p>
                  </div>
                </div>
              ) : null}

              <dl className="divide-y divide-[var(--border)]/60 rounded-[14px] bg-[var(--surface-subtle)] px-4 py-1 text-xs shadow-[var(--shadow-recessed-sm)]">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Handover Amount
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={reviewSnapshot.amountPaise}
                      tone="negative"
                      size="md"
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">Cash Source</dt>
                  <dd className="text-right font-semibold text-[var(--foreground)]">
                    {reviewSnapshot.sourceLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Current Shared Balance
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={reviewSnapshot.availableBeforePaise}
                      size="sm"
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Expected Remaining Balance
                  </dt>
                  <dd>
                    <AmountDisplay
                      paise={reviewSnapshot.expectedRemainingPaise}
                      tone={
                        reviewSnapshot.expectedRemainingPaise === 0
                          ? "default"
                          : "positive"
                      }
                      size="sm"
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[var(--muted-foreground)]">
                    Recorded &amp; Received By
                  </dt>
                  <dd className="inline-flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                    <UserCheck
                      className="size-3.5 text-[var(--primary)]"
                      aria-hidden="true"
                    />
                    <span>{reviewSnapshot.adminName} (Owner / Admin)</span>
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
                if (isReviewSnapshotStale) {
                  dismissStaleReviewAndReset();
                } else {
                  setReviewSnapshot(null);
                }
              }}
              className="min-h-11"
            >
              Cancel
            </AlertDialogCancel>

            {isReviewSnapshotStale ? (
              <Button
                type="button"
                variant="secondary"
                onClick={dismissStaleReviewAndReset}
                className="min-h-11"
              >
                Review Updated Balance
              </Button>
            ) : (
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={() => void confirmHandover()}
                className="min-h-11 gap-2"
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                <span>
                  {isSubmitting ? "Confirming..." : "Confirm Handover"}
                </span>
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unsaved draft leave confirmation */}
      <ConfirmActionDialog
        open={leaveConfirmOpen}
        onOpenChange={setLeaveConfirmOpen}
        title="Discard unsaved handover draft?"
        description="You entered handover details that have not been confirmed yet. Leaving now will discard the draft."
        confirmLabel="Discard & Leave"
        cancelLabel="Keep Editing"
        destructive
        onConfirm={confirmLeave}
      />

      {/* Read-only Handover Detail Modal */}
      <AdminTransactionDetailDialog
        open={activeDetail?.open ?? false}
        onOpenChange={(open) => {
          if (!open) closeHandoverDetail();
        }}
        isLoading={activeDetail?.isLoading ?? false}
        transaction={activeDetail?.transaction ?? null}
        error={activeDetail?.error ?? null}
      />
    </div>
  );
}
