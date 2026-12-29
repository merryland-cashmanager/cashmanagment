"use client";

import * as React from "react";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Loader2,
  Lock,
  MinusCircle,
} from "lucide-react";
import { useWatch } from "react-hook-form";
import {
  AmountDisplay,
  ConfirmActionDialog,
  ErrorState,
  FormActions,
  PageHeader,
  PageSkeleton,
  StatusBadge,
} from "@/components/shared";
import {
  AmountInput,
  Button,
  Card,
  CardContent,
  ChoiceGroup,
  FilePicker,
  Input,
  Label,
  Textarea,
} from "@/components/ui";
import { useExpenseForm } from "@/features/expense/hooks/use-expense-form";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { EXPENSE_LIMITS } from "@/services/expense-service";
import { formatReceiptFileSize } from "@/stores/receipt-storage";
import { useErrorToast } from "@/hooks/use-error-toast";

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
  useErrorToast("Expense not saved", submitError);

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
      <PageSkeleton kind="form" label="Loading Expense form" />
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
          <span>Back</span>
        </Button>

        <div className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
          <span className="text-xs font-medium text-[var(--foreground-secondary)]">
            Cash in counter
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

              {/* Prominent Outgoing Amount Input */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="expense-amount" required>
                    Expense Amount (INR)
                  </Label>
                </div>

                <AmountInput
                    id="expense-amount"
                    disabled={inputsDisabled}
                    aria-invalid={Boolean(
                      errors.amountInput || exceedsAvailableBalancePreview
                    )}
                    aria-describedby={
                      errors.amountInput
                        ? "expense-amount-error"
                        : "expense-amount-help"
                    }
                    {...form.register("amountInput", {
                      onChange: clearSubmitError,
                    })}
                  />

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
                    Cash already spent from the counter.
                  </p>
                )}

                {/* Informational Balance Preview */}
                {availableSharedBalancePaise !== null && parsedAmountPreview !== null ? (
                  <div
                    className={cn(
                      "flex flex-col gap-1 rounded-[14px] border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between",
                      exceedsAvailableBalancePreview
                        ? "border-[var(--destructive)]/35 bg-[var(--destructive-soft)]"
                        : "border-white/50 bg-[var(--surface-subtle)] shadow-[var(--shadow-recessed)]"
                    )}
                  >
                    <span className="text-[var(--foreground-secondary)]">
                      Left in counter after this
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

              {/* Category Selection */}
              <div className="space-y-2.5">
                <Label id="expense-category-label" required>
                  Category
                </Label>
                <ChoiceGroup
                  aria-labelledby="expense-category-label"
                                   disabled={inputsDisabled}
                  value={watchedCategoryId || selectedCategory?.id}
                  onValueChange={handleSelectCategory}
                  choices={expenseCategories.map((category) => ({
                    value: category.id,
                    label: category.name,
                    note: category.isProvisional ? "Provisional" : undefined,
                  }))}
                />
                {errors.categoryId ? (
                  <p role="alert" className="text-xs font-medium text-[var(--destructive)]">
                    {errors.categoryId.message}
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

                <FilePicker
                  id="expense-receipt-input"
                  accept="image/jpeg,image/png,image/webp"
                  hint={`JPEG, PNG or WebP, up to ${formatReceiptFileSize(EXPENSE_LIMITS.RECEIPT_MAX_BYTES)}`}
                  busy={isValidatingReceipt}
                  disabled={inputsDisabled}
                  selected={
                    activeReceipt
                      ? {
                          previewUrl: activeReceipt.previewUrl,
                          fileName: activeReceipt.fileName,
                          detail: formatReceiptFileSize(activeReceipt.sizeBytes),
                        }
                      : null
                  }
                  onSelect={(file) => void handleSelectReceipt(file)}
                  onRemove={handleRemoveReceipt}
                />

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
                  rows={2}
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

              <p className="text-xs text-[var(--foreground-secondary)]">
                Saving takes the cash out of the counter straight away and
                alerts the Owner. No approval is needed.
              </p>

              <FormActions>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={handleCancelNavigation}
                  disabled={isSubmitting}
                  
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={inputsDisabled || isValidatingReceipt}
                  className="sm:min-w-48"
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
              </FormActions>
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
