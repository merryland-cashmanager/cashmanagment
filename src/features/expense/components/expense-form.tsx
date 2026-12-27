"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarClock,
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  MinusCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useWatch } from "react-hook-form";
import {
  AmountDisplay,
  ConfirmActionDialog,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
} from "@/components/shared";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Separator,
  Textarea,
} from "@/components/ui";
import { useExpenseForm } from "@/features/expense/hooks/use-expense-form";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { EXPENSE_LIMITS } from "@/services/expense-service";
import { formatReceiptFileSize } from "@/stores/receipt-storage";

export function ExpenseForm() {
  const {
    form,
    isLoading,
    loadError,
    reloadContext,
    dashboardData,
    expenseCategories,
    selectedCategory,
    openedBusinessDate,
    liveBusinessDate,
    hasDateRollover,
    acknowledgeDateRollover,
    closingStatus,
    isDayBlocked,
    blockedMessage,
    parsedAmountPreview,
    availableSharedBalancePaise,
    estimatedRemainingBalancePaise,
    exceedsAvailableBalancePreview,
    activeReceipt,
    receiptError,
    isValidatingReceipt,
    isSubmitting,
    submitError,
    clearSubmitError,
    leaveConfirmOpen,
    setLeaveConfirmOpen,
    handleSelectCategory,
    handleSelectReceipt,
    handleRemoveReceipt,
    handleCancelNavigation,
    confirmLeavePage,
    submitForm,
  } = useExpenseForm();

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const watchedCategoryId = useWatch({
    control: form.control,
    name: "categoryId",
  });
  const watchedRemarks = useWatch({
    control: form.control,
    name: "remarks",
  });

  const { errors } = form.formState;

  if (isLoading && !dashboardData) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <PageHeader
          title="Add Expense"
          description="Preparing your assigned expense categories and shared counter balance..."
        />
        <LoadingState label="Loading Expense form" rows={5} />
      </div>
    );
  }

  if (loadError && !dashboardData) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <PageHeader title="Add Expense" />
        <ErrorState
          title="Unable to load Expense form"
          description={loadError}
          onRetry={reloadContext}
        />
      </div>
    );
  }

  if (!dashboardData) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <PageHeader title="Add Expense" />
        <ErrorState
          title="Workspace context unavailable"
          description="Unable to load your assigned counter details. Please return to the dashboard and try again."
          onRetry={reloadContext}
        />
      </div>
    );
  }

  const departmentName =
    dashboardData.department?.name ?? "Assigned Department";
  const remarksLength = watchedRemarks?.length ?? 0;
  const inputsDisabled = isSubmitting || isDayBlocked || hasDateRollover;

  function triggerFilePicker() {
    if (inputsDisabled || isValidatingReceipt) return;
    fileInputRef.current?.click();
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (file) {
      void handleSelectReceipt(file);
    }
    // Reset native input value so choosing the same file again triggers onChange cleanly
    event.target.value = "";
  }

  function clearReceiptAndResetInput() {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    handleRemoveReceipt();
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCancelNavigation}
          disabled={isSubmitting}
          className="-ml-2 gap-2 text-[var(--foreground-secondary)]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Button>

        <div className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
          <span className="text-xs font-medium text-[var(--foreground-secondary)]">
            Available Cash
          </span>
          <AmountDisplay
            paise={dashboardData.sharedCounter.sharedCashBalancePaise}
            size="sm"
            className="font-semibold text-[var(--primary)]"
          />
        </div>
      </div>

      <PageHeader
        title="Add Expense"
        badge={
          <StatusBadge
            status={
              closingStatus === "locked"
                ? "locked"
                : closingStatus === "submitted"
                  ? "submitted"
                  : "open"
            }
          />
        }
        description={`${departmentName} · ${formatBusinessDate(
          openedBusinessDate
        )} (IST)`}
      />

      {dashboardData.operationalStatus.isProvisionalOpening ? (
        <Card variant="alert" tone="warning" role="status" aria-live="polite">
          <CardContent className="flex items-start gap-3 p-4">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
              aria-hidden="true"
            />
            <div className="space-y-0.5 text-sm">
              <p className="font-medium text-[var(--foreground)]">
                Provisional Opening Balance Notice
              </p>
              <p className="text-[var(--foreground-secondary)]">
                {dashboardData.operationalStatus.safeAlerts.find(
                  (alert) => alert.severity === "warning"
                )?.message ?? dashboardData.operationalStatus.statusSummary}
                {!isDayBlocked && !hasDateRollover
                  ? " Expense recording remains available."
                  : ""}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {isDayBlocked && blockedMessage ? (
        <Card variant="alert" tone="warning" role="alert">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Lock
                className="mt-0.5 size-5 shrink-0 text-[var(--warning)]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--foreground)]">
                  {closingStatus === "locked"
                    ? "Business Day Locked"
                    : "Daily Closing Submitted"}
                </h2>
                <p className="text-sm text-[var(--foreground-secondary)]">
                  {blockedMessage}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="default"
              onClick={handleCancelNavigation}
              className="shrink-0"
            >
              Return to Dashboard
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {hasDateRollover ? (
        <Card variant="alert" tone="warning" role="alert">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CalendarClock
                className="mt-0.5 size-5 shrink-0 text-[var(--warning)]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--foreground)]">
                  Business Date Changed (IST)
                </h2>
                <p className="text-sm text-[var(--foreground-secondary)]">
                  This form opened for{" "}
                  <span className="font-medium text-[var(--foreground)]">
                    {formatBusinessDate(openedBusinessDate)}
                  </span>
                  , and it is now{" "}
                  <span className="font-medium text-[var(--foreground)]">
                    {formatBusinessDate(liveBusinessDate)}
                  </span>
                  . Update to today&apos;s date before saving.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              size="default"
              onClick={acknowledgeDateRollover}
              className="shrink-0"
            >
              Update to Today
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {expenseCategories.length === 0 ? (
        <ErrorState
          title="No Expense categories assigned"
          description="Your account currently has no active Expense categories assigned. Contact your Administrator if you expected spending access."
        />
      ) : (
        <Card className="w-full">
          <CardContent className="p-5 sm:p-7">
            <form onSubmit={submitForm} noValidate className="space-y-6">
              {submitError ? (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-[16px] border border-[var(--destructive)]/30 bg-[var(--destructive-soft)] p-4 text-sm text-[var(--foreground)] shadow-[var(--shadow-raised-sm)]"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                    aria-hidden="true"
                  />
                  <span>{submitError}</span>
                </div>
              ) : null}

              {/* Category Selection */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label id="expense-category-label" required>
                    Expense Category
                  </Label>
                  <span className="text-xs text-[var(--foreground-secondary)]">
                    {departmentName}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-labelledby="expense-category-label"
                  className={cn(
                    "grid grid-cols-1 gap-3",
                    expenseCategories.length === 2
                      ? "sm:grid-cols-2"
                      : "sm:grid-cols-3"
                  )}
                >
                  {expenseCategories.map((category) => {
                    const isSelected =
                      (watchedCategoryId || selectedCategory?.id) ===
                      category.id;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={inputsDisabled}
                        onClick={() => handleSelectCategory(category.id)}
                        className={cn(
                          "group flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-[16px] px-4 py-3 text-left",
                          "border transition-[box-shadow,border-color,background-color] duration-150 ease-out",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]",
                          "disabled:cursor-not-allowed disabled:opacity-60",
                          isSelected
                            ? "border-[var(--primary)]/50 bg-[var(--surface)] shadow-[var(--shadow-selected)]"
                            : "border-white/60 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)] hover:border-[var(--primary)]/25"
                        )}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div
                            className={cn(
                              "truncate text-sm font-semibold",
                              isSelected
                                ? "text-[var(--primary)]"
                                : "text-[var(--foreground)]"
                            )}
                          >
                            {category.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--foreground-secondary)]">
                            {category.isProvisional ? (
                              <Badge
                                variant="warning"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                Provisional
                              </Badge>
                            ) : (
                              <span>Cash expense</span>
                            )}
                          </div>
                        </div>
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                            isSelected
                              ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "border-[var(--border-strong)] bg-[var(--surface-recessed)] text-transparent"
                          )}
                        >
                          <CheckCircle2 className="size-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
                {errors.categoryId ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {errors.categoryId.message}
                  </p>
                ) : null}
              </div>

              <Separator />

              {/* Prominent Outgoing Amount Input */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="expense-amount" required>
                    Expense Amount (INR)
                  </Label>
                  <Badge variant="destructive" className="gap-1">
                    <MinusCircle className="size-3" aria-hidden="true" />
                    <span>Cash Outflow</span>
                  </Badge>
                </div>

                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-semibold text-[var(--destructive)]"
                  >
                    ₹
                  </span>
                  <Input
                    id="expense-amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    disabled={inputsDisabled}
                    aria-invalid={Boolean(
                      errors.amountInput || exceedsAvailableBalancePreview
                    )}
                    aria-describedby={
                      errors.amountInput
                        ? "expense-amount-error"
                        : "expense-amount-help"
                    }
                    className="tabular-nums-inr h-14 pl-9 text-xl font-semibold text-[var(--destructive)]"
                    {...form.register("amountInput", {
                      onChange: clearSubmitError,
                    })}
                  />
                </div>

                {errors.amountInput ? (
                  <p
                    id="expense-amount-error"
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {errors.amountInput.message}
                  </p>
                ) : (
                  <p
                    id="expense-amount-help"
                    className="text-xs text-[var(--foreground-secondary)]"
                  >
                    Record only physical cash already spent from the counter.
                  </p>
                )}

                {/* Informational Balance Preview */}
                {availableSharedBalancePaise !== null ? (
                  <div
                    className={cn(
                      "flex flex-col gap-1 rounded-[14px] border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between",
                      exceedsAvailableBalancePreview
                        ? "border-[var(--destructive)]/35 bg-[var(--destructive-soft)]"
                        : "border-white/50 bg-[var(--surface-subtle)] shadow-[var(--shadow-recessed)]"
                    )}
                  >
                    <span className="text-[var(--foreground-secondary)]">
                      {parsedAmountPreview !== null
                        ? "Estimated balance after expense (preview only):"
                        : "Current shared counter balance:"}
                    </span>
                    <span
                      className={cn(
                        "tabular-nums-inr font-semibold",
                        exceedsAvailableBalancePreview
                          ? "text-[var(--destructive)]"
                          : "text-[var(--foreground)]"
                      )}
                    >
                      {estimatedRemainingBalancePaise !== null
                        ? formatINR(estimatedRemainingBalancePaise)
                        : formatINR(availableSharedBalancePaise)}
                    </span>
                  </div>
                ) : null}

                {exceedsAvailableBalancePreview && !errors.amountInput ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    Expense amount exceeds the available shared cash balance.
                  </p>
                ) : null}
              </div>

              {/* Required Purpose & Optional Paid To */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="expense-purpose" required>
                    Expense Purpose
                  </Label>
                  <Input
                    id="expense-purpose"
                    type="text"
                    autoComplete="off"
                    maxLength={EXPENSE_LIMITS.PURPOSE_MAX}
                    placeholder="e.g. Fresh kitchen herbs or urgent medicine stock"
                    disabled={inputsDisabled}
                    aria-invalid={Boolean(errors.purpose)}
                    aria-describedby={
                      errors.purpose ? "expense-purpose-error" : undefined
                    }
                    {...form.register("purpose", {
                      onChange: clearSubmitError,
                    })}
                  />
                  {errors.purpose ? (
                    <p
                      id="expense-purpose-error"
                      role="alert"
                      className="text-xs font-medium text-[var(--destructive)]"
                    >
                      {errors.purpose.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="expense-recipient">
                    Paid To / Recipient (Optional)
                  </Label>
                  <Input
                    id="expense-recipient"
                    type="text"
                    autoComplete="off"
                    maxLength={EXPENSE_LIMITS.RECIPIENT_MAX}
                    placeholder="e.g. Vendor name, pharmacy supplier, or runner"
                    disabled={inputsDisabled}
                    aria-invalid={Boolean(errors.recipient)}
                    aria-describedby={
                      errors.recipient ? "expense-recipient-error" : undefined
                    }
                    {...form.register("recipient", {
                      onChange: clearSubmitError,
                    })}
                  />
                  {errors.recipient ? (
                    <p
                      id="expense-recipient-error"
                      role="alert"
                      className="text-xs font-medium text-[var(--destructive)]"
                    >
                      {errors.recipient.message}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Optional Receipt Photo Attachment */}
              <div className="space-y-2.5">
                <Label htmlFor="expense-receipt-input">
                  Receipt Photo (Optional)
                </Label>

                <input
                  ref={fileInputRef}
                  id="expense-receipt-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={inputsDisabled || isValidatingReceipt}
                  onChange={handleFileChange}
                  className="sr-only"
                />

                {!activeReceipt ? (
                  <div className="rounded-[16px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4 shadow-[var(--shadow-recessed)]">
                    <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-[var(--foreground)]">
                          Attach bill or receipt image
                        </p>
                        <p className="text-xs text-[var(--foreground-secondary)]">
                          Optional · JPEG, PNG, or WebP up to{" "}
                          {formatReceiptFileSize(
                            EXPENSE_LIMITS.RECEIPT_MAX_BYTES
                          )}
                          . Device camera or gallery supported.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="default"
                        disabled={inputsDisabled || isValidatingReceipt}
                        onClick={triggerFilePicker}
                        className="w-full shrink-0 gap-2 sm:w-auto"
                      >
                        {isValidatingReceipt ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Camera className="size-4" aria-hidden="true" />
                        )}
                        <span>
                          {isValidatingReceipt
                            ? "Checking image..."
                            : "Choose Photo"}
                        </span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-[16px] border border-white/60 bg-[var(--surface)] p-4 shadow-[var(--shadow-raised-sm)]">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activeReceipt.previewUrl}
                          alt={`Selected receipt ${activeReceipt.fileName}`}
                          className="size-16 shrink-0 rounded-[10px] border border-[var(--border)] object-cover"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                            {activeReceipt.fileName}
                          </p>
                          <p className="text-xs text-[var(--foreground-secondary)]">
                            {activeReceipt.mimeType} ·{" "}
                            {formatReceiptFileSize(activeReceipt.sizeBytes)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={inputsDisabled || isValidatingReceipt}
                          onClick={triggerFilePicker}
                          className="min-h-11 gap-1.5 px-3"
                        >
                          <RefreshCw className="size-3.5" aria-hidden="true" />
                          <span>Replace</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={inputsDisabled}
                          onClick={clearReceiptAndResetInput}
                          className="min-h-11 gap-1.5 px-3 text-[var(--destructive)]"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {receiptError ? (
                  <p
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {receiptError}
                  </p>
                ) : null}
              </div>

              {/* Remarks */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="expense-remarks">Remarks (Optional)</Label>
                  <span className="tabular-nums-inr text-xs text-[var(--foreground-secondary)]">
                    {remarksLength}/{EXPENSE_LIMITS.REMARKS_MAX}
                  </span>
                </div>
                <Textarea
                  id="expense-remarks"
                  rows={3}
                  maxLength={EXPENSE_LIMITS.REMARKS_MAX}
                  placeholder="Optional audit note or bill number context"
                  disabled={inputsDisabled}
                  aria-invalid={Boolean(errors.remarks)}
                  aria-describedby={
                    errors.remarks ? "expense-remarks-error" : undefined
                  }
                  {...form.register("remarks", {
                    onChange: clearSubmitError,
                  })}
                />
                {errors.remarks ? (
                  <p
                    id="expense-remarks-error"
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {errors.remarks.message}
                  </p>
                ) : null}
              </div>

              {/* Informational Admin Notification Notice */}
              <div className="flex items-start gap-3 rounded-[14px] border border-white/50 bg-[var(--surface-subtle)] p-3.5 text-xs text-[var(--foreground-secondary)] shadow-[var(--shadow-recessed)]">
                <Bell
                  className="mt-0.5 size-4 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <p>
                  Saving immediately deducts physical cash from the shared
                  counter and records an informational alert for Owner / Admin.
                  No Admin approval is required.
                </p>
              </div>

              <Separator />

              {/* Action Buttons */}
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={handleCancelNavigation}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={inputsDisabled || isValidatingReceipt}
                  className="w-full sm:min-w-[190px] sm:w-auto"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Saving Expense...</span>
                    </>
                  ) : (
                    <>
                      <MinusCircle className="size-4" aria-hidden="true" />
                      <span>Save Expense</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <ConfirmActionDialog
        open={leaveConfirmOpen}
        onOpenChange={setLeaveConfirmOpen}
        title="Discard unsaved Expense entry?"
        description="You have entered expense details or selected a receipt image that have not been saved yet. Leaving now will discard them."
        confirmLabel="Discard & Leave"
        cancelLabel="Keep Editing"
        destructive
        onConfirm={confirmLeavePage}
      />
    </div>
  );
}
