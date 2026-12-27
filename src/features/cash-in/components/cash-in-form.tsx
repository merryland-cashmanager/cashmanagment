"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Lock,
  PlusCircle,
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
  Button,
  Card,
  CardContent,
  Checkbox,
  Input,
  Label,
  Separator,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@/components/ui";
import { useCashInForm } from "@/features/cash-in/hooks/use-cash-in-form";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CASH_IN_LIMITS } from "@/services/cash-in-service";

export function CashInForm() {
  const {
    form,
    isLoading,
    loadError,
    reloadContext,
    dashboardData,
    cashInCategories,
    selectedCategory,
    supportsAnyConsolidated,
    canUseConsolidatedForCategory,
    activeCollectionMode,
    openedBusinessDate,
    liveBusinessDate,
    hasDateRollover,
    acknowledgeDateRollover,
    closingStatus,
    isDayBlocked,
    blockedMessage,
    parsedAmountPreview,
    isSubmitting,
    submitError,
    clearSubmitError,
    leaveConfirmOpen,
    setLeaveConfirmOpen,
    handleSelectCategory,
    handleModeChange,
    handleCancelNavigation,
    confirmLeavePage,
    submitForm,
  } = useCashInForm();

  const watchedCategoryId = useWatch({
    control: form.control,
    name: "categoryId",
  });
  const watchedConfirmNoOverlap = useWatch({
    control: form.control,
    name: "confirmNoOverlap",
  });
  const watchedRemarks = useWatch({
    control: form.control,
    name: "remarks",
  });

  const { errors } = form.formState;

  if (isLoading && !dashboardData) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Record Cash In"
          description="Preparing your assigned department categories and counter balance..."
        />
        <LoadingState label="Loading Cash In form" rows={5} />
      </div>
    );
  }

  if (loadError && !dashboardData) {
    return (
      <div className="space-y-6">
        <PageHeader title="Record Cash In" />
        <ErrorState
          title="Unable to load Cash In form"
          description={loadError}
          onRetry={reloadContext}
        />
      </div>
    );
  }

  if (!dashboardData) {
    return (
      <div className="space-y-6">
        <PageHeader title="Record Cash In" />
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
          <span>Back to Dashboard</span>
        </Button>

        <div className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
          <span className="text-xs font-medium text-[var(--foreground-secondary)]">
            Shared Counter
          </span>
          <AmountDisplay
            paise={dashboardData.sharedCounter.sharedCashBalancePaise}
            size="sm"
            className="font-semibold text-[var(--primary)]"
          />
        </div>
      </div>

      <PageHeader
        title="Record Cash In"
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
        <Card
          variant="alert"
          tone="warning"
          role="status"
          aria-live="polite"
        >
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
                  ? " Cash In recording remains available."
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

      {cashInCategories.length === 0 ? (
        <ErrorState
          title="No Cash In categories assigned"
          description="Your account currently has no active Cash In categories assigned. Contact your Administrator if you expected counter access."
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
                  <Label id="cash-in-category-label" required>
                    Category
                  </Label>
                  <span className="text-xs text-[var(--foreground-secondary)]">
                    {departmentName}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-labelledby="cash-in-category-label"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                >
                  {cashInCategories.map((category) => {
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
                          "group flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-[16px] px-4 py-3 text-left",
                          "border transition-[box-shadow,border-color,background-color] duration-150 ease-out",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]",
                          "disabled:cursor-not-allowed disabled:opacity-60",
                          isSelected
                            ? "border-[var(--primary)]/50 bg-[var(--surface)] shadow-[var(--shadow-selected)]"
                            : "border-white/60 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)] hover:border-[var(--primary)]/25"
                        )}
                      >
                        <div className="min-w-0">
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
                          <div className="truncate text-[11px] text-[var(--foreground-secondary)]">
                            {category.supportsConsolidatedCollection
                              ? "Individual or Consolidated"
                              : "Individual collection"}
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

              {/* Conditional Collection Mode Selector (Pharmacy only) */}
              {supportsAnyConsolidated ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label id="collection-mode-label" required>
                      Collection Mode
                    </Label>
                    <span className="text-xs text-[var(--foreground-secondary)]">
                      {activeCollectionMode === "consolidated"
                        ? "End-of-shift or batch settlement"
                        : "Single patient or counter bill"}
                    </span>
                  </div>

                  <Tabs filter
                    value={activeCollectionMode}
                    onValueChange={(value) => {
                      if (value === "individual" || value === "consolidated") {
                        handleModeChange(value);
                      }
                    }}
                  >
                    <TabsList
                      aria-labelledby="collection-mode-label"
                      className="grid w-full grid-cols-2"
                    >
                      <TabsTrigger
                        value="individual"
                        disabled={inputsDisabled}
                        className="min-h-11"
                      >
                        Individual
                      </TabsTrigger>
                      <TabsTrigger
                        value="consolidated"
                        disabled={
                          inputsDisabled || !canUseConsolidatedForCategory
                        }
                        className="min-h-11"
                      >
                        Consolidated
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
              ) : null}

              <Separator />

              {/* Prominent Amount Input */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Label htmlFor="cash-in-amount" required>
                    Cash Amount (INR)
                  </Label>
                  {parsedAmountPreview !== null ? (
                    <span className="tabular-nums-inr text-xs font-semibold text-[var(--primary)]">
                      Preview: {formatINR(parsedAmountPreview)}
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--foreground-secondary)]">
                      Up to 2 decimal places
                    </span>
                  )}
                </div>

                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-semibold text-[var(--foreground-secondary)]"
                  >
                    ₹
                  </span>
                  <Input
                    id="cash-in-amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    disabled={inputsDisabled}
                    aria-invalid={Boolean(errors.amountInput)}
                    aria-describedby={
                      errors.amountInput
                        ? "cash-in-amount-error"
                        : "cash-in-amount-help"
                    }
                    className="tabular-nums-inr h-14 pl-9 text-xl font-semibold"
                    {...form.register("amountInput", {
                      onChange: clearSubmitError,
                    })}
                  />
                </div>
                {errors.amountInput ? (
                  <p
                    id="cash-in-amount-error"
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {errors.amountInput.message}
                  </p>
                ) : (
                  <p
                    id="cash-in-amount-help"
                    className="text-xs text-[var(--foreground-secondary)]"
                  >
                    Enter the exact physical cash amount received at the counter.
                  </p>
                )}
              </div>

              {/* Conditional Individual vs Consolidated Fields */}
              {activeCollectionMode === "individual" ? (
                <div className="space-y-2">
                  <Label htmlFor="cash-in-customer-name" required>
                    Customer / Patient Name
                  </Label>
                  <Input
                    id="cash-in-customer-name"
                    type="text"
                    autoComplete="off"
                    maxLength={CASH_IN_LIMITS.CUSTOMER_NAME_MAX}
                    placeholder="Enter customer or patient name"
                    disabled={inputsDisabled}
                    aria-invalid={Boolean(errors.customerName)}
                    aria-describedby={
                      errors.customerName
                        ? "cash-in-customer-name-error"
                        : undefined
                    }
                    {...form.register("customerName", {
                      onChange: clearSubmitError,
                    })}
                  />
                  {errors.customerName ? (
                    <p
                      id="cash-in-customer-name-error"
                      role="alert"
                      className="text-xs font-medium text-[var(--destructive)]"
                    >
                      {errors.customerName.message}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-5 rounded-[18px] border border-white/50 bg-[var(--surface-subtle)] p-4 shadow-[var(--shadow-recessed)] sm:p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="cash-in-consolidated-reference" required>
                        Collection Reference
                      </Label>
                      <Input
                        id="cash-in-consolidated-reference"
                        type="text"
                        autoComplete="off"
                        maxLength={CASH_IN_LIMITS.CONSOLIDATED_REF_MAX}
                        placeholder="e.g. PHARM-CS-EOD-01"
                        disabled={inputsDisabled}
                        aria-invalid={Boolean(errors.consolidatedReference)}
                        aria-describedby={
                          errors.consolidatedReference
                            ? "cash-in-consolidated-reference-error"
                            : "cash-in-consolidated-reference-help"
                        }
                        {...form.register("consolidatedReference", {
                          onChange: clearSubmitError,
                        })}
                      />
                      {errors.consolidatedReference ? (
                        <p
                          id="cash-in-consolidated-reference-error"
                          role="alert"
                          className="text-xs font-medium text-[var(--destructive)]"
                        >
                          {errors.consolidatedReference.message}
                        </p>
                      ) : (
                        <p
                          id="cash-in-consolidated-reference-help"
                          className="text-xs text-[var(--foreground-secondary)]"
                        >
                          Must be unique in Pharmacy for this business date.
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="cash-in-sales-count">
                        Sales Count (Optional)
                      </Label>
                      <Input
                        id="cash-in-sales-count"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="e.g. 12"
                        disabled={inputsDisabled}
                        aria-invalid={Boolean(errors.salesCountInput)}
                        aria-describedby={
                          errors.salesCountInput
                            ? "cash-in-sales-count-error"
                            : "cash-in-sales-count-help"
                        }
                        {...form.register("salesCountInput", {
                          onChange: clearSubmitError,
                        })}
                      />
                      {errors.salesCountInput ? (
                        <p
                          id="cash-in-sales-count-error"
                          role="alert"
                          className="text-xs font-medium text-[var(--destructive)]"
                        >
                          {errors.salesCountInput.message}
                        </p>
                      ) : (
                        <p
                          id="cash-in-sales-count-help"
                          className="text-xs text-[var(--foreground-secondary)]"
                        >
                          Number of receipts covered in this batch.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="cash-in-no-overlap"
                      className={cn(
                        "flex min-h-[48px] cursor-pointer items-start gap-3 rounded-[14px] border p-3.5 transition-colors",
                        watchedConfirmNoOverlap
                          ? "border-[var(--primary)]/40 bg-[var(--surface)] shadow-[var(--shadow-raised-sm)]"
                          : "border-white/50 bg-[var(--surface)]/80",
                        inputsDisabled && "cursor-not-allowed opacity-60"
                      )}
                    >
                      <Checkbox
                        id="cash-in-no-overlap"
                        checked={Boolean(watchedConfirmNoOverlap)}
                        disabled={inputsDisabled}
                        aria-invalid={Boolean(errors.confirmNoOverlap)}
                        aria-describedby={
                          errors.confirmNoOverlap
                            ? "cash-in-no-overlap-error"
                            : "cash-in-no-overlap-help"
                        }
                        onCheckedChange={(checked) => {
                          form.setValue("confirmNoOverlap", checked === true, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          clearSubmitError();
                        }}
                        className="mt-0.5"
                      />
                      <span className="space-y-1 text-sm">
                        <span className="block font-medium text-[var(--foreground)]">
                          I confirm these sales were not already entered
                          individually
                          <span
                            className="ml-0.5 text-[var(--destructive)]"
                            aria-hidden="true"
                          >
                            *
                          </span>
                        </span>
                        <span
                          id="cash-in-no-overlap-help"
                          className="block text-xs text-[var(--foreground-secondary)]"
                        >
                          Avoids double-counting individual Pharmacy bills inside
                          a consolidated cash batch.
                        </span>
                      </span>
                    </label>
                    {errors.confirmNoOverlap ? (
                      <p
                        id="cash-in-no-overlap-error"
                        role="alert"
                        className="text-xs font-medium text-[var(--destructive)]"
                      >
                        {errors.confirmNoOverlap.message}
                      </p>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Remarks */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="cash-in-remarks">Remarks (Optional)</Label>
                  <span className="tabular-nums-inr text-xs text-[var(--foreground-secondary)]">
                    {remarksLength}/{CASH_IN_LIMITS.REMARKS_MAX}
                  </span>
                </div>
                <Textarea
                  id="cash-in-remarks"
                  rows={3}
                  maxLength={CASH_IN_LIMITS.REMARKS_MAX}
                  placeholder="Optional notes for audit clarity (e.g., bill range or customer note)"
                  disabled={inputsDisabled}
                  aria-invalid={Boolean(errors.remarks)}
                  aria-describedby={
                    errors.remarks ? "cash-in-remarks-error" : undefined
                  }
                  {...form.register("remarks", {
                    onChange: clearSubmitError,
                  })}
                />
                {errors.remarks ? (
                  <p
                    id="cash-in-remarks-error"
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {errors.remarks.message}
                  </p>
                ) : null}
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
                  disabled={inputsDisabled}
                  className="w-full sm:min-w-[190px] sm:w-auto"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Saving Cash In...</span>
                    </>
                  ) : (
                    <>
                      <PlusCircle className="size-4" aria-hidden="true" />
                      <span>Save Cash In</span>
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
        title="Discard unsaved Cash In entry?"
        description="You have unsaved details in this Cash In form. Leaving now will discard your entered values."
        confirmLabel="Discard & Leave"
        cancelLabel="Keep Editing"
        destructive
        onConfirm={confirmLeavePage}
      />
    </div>
  );
}
