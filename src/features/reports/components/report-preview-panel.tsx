"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileBarChart2,
  Info,
  RefreshCw,
} from "lucide-react";
import {
  AmountDisplay,
  EmptyState,
  LoadingState,
  SectionHeader,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { reportRecordingTime } from "@/lib/reports";
import { formatINR } from "@/lib/money";
import type {
  ReportData,
  ReportSectionId,
  ReportTransactionRow,
} from "@/types";

export interface ReportPreviewPanelProps {
  report: ReportData | null;
  isLoading: boolean;
  isStale: boolean;
  staleReason: string | null;
  onRegenerate: () => void;
}

const PREVIEW_ROWS_PAGE_SIZE = 25;

function formatPeriodDisplay(fromDate: string, toDate: string): string {
  if (fromDate === toDate) {
    return `${formatBusinessDate(fromDate)} (IST)`;
  }
  return `${formatBusinessDate(fromDate)} to ${formatBusinessDate(toDate)} (IST)`;
}

function TransactionPreviewTable({
  title,
  rows,
  kind,
}: {
  title: string;
  rows: readonly ReportTransactionRow[];
  kind: "cash_in" | "expense" | "handover";
}) {
  const [visibleCount, setVisibleCount] = React.useState(PREVIEW_ROWS_PAGE_SIZE);

  const shownRows = rows.slice(0, visibleCount);
  const remaining = Math.max(0, rows.length - shownRows.length);

  return (
    <Card>
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            {title}
          </h3>
          <Badge variant="neutral">{rows.length} record(s)</Badge>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title={`No matching ${kind === "cash_in" ? "Cash In" : kind === "expense" ? "Expense" : "Handover"} records`}
            description="No effective transactions matched your selected period and filters."
          />
        ) : (
          <>
            {/* Mobile card list */}
            <div className="space-y-2.5 [overflow-wrap:anywhere] md:hidden">
              {shownRows.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-[12px] border border-white/55 bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-[var(--foreground)]">
                        {tx.referenceCode}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {formatBusinessDate(tx.businessDate)} ·{" "}
                        {reportRecordingTime(tx)}
                      </p>
                    </div>
                    <AmountDisplay
                      paise={tx.amountPaise}
                      tone={kind === "cash_in" ? "positive" : "negative"}
                      size="sm"
                    />
                  </div>

                  <div className="mt-2 space-y-1 text-xs text-[var(--foreground-secondary)]">
                    {kind === "handover" ? (
                      <>
                        <p className="font-medium text-[var(--foreground)]">
                          {tx.handoverTransferLabel ?? "Recorded Transfer"} ·{" "}
                          {tx.sourceReference ?? "Source not recorded"}
                        </p>
                        <p>Confirmed by: {tx.receivedByName ?? tx.actorName}</p>
                        {tx.remarks ? <p>Remarks: {tx.remarks}</p> : null}
                      </>
                    ) : (
                      <>
                        <p className="font-medium text-[var(--foreground)]">
                          {tx.categoryName} ({tx.departmentName}) · {tx.actorName}
                        </p>
                        {kind === "cash_in" ? (
                          <p>
                            {tx.collectionMode === "consolidated"
                              ? `Batch: ${tx.consolidatedReference ?? "—"}${
                                  typeof tx.salesCount === "number"
                                    ? ` (${tx.salesCount} sales)`
                                    : ""
                                }`
                              : `Customer: ${tx.customerName ?? "—"}`}
                          </p>
                        ) : (
                          <p>
                            {tx.purpose ?? "—"}
                            {tx.recipient ? ` · To: ${tx.recipient}` : ""} ·{" "}
                            {tx.hasReceipt ? "Receipt reference (unverified)" : "No receipt reference"}
                          </p>
                        )}
                      </>
                    )}
                    {kind !== "handover" && tx.remarks ? <p>{tx.remarks}</p> : null}
                    {tx.entryRole === "replacement" ? (
                      <p className="text-[11px] font-medium text-[var(--primary)]">
                        Replacement for {tx.replacesReferenceCode ?? "prior entry"}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop / Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Date / Time</th>
                    {kind === "handover" ? (
                      <>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Source Attribution</th>
                        <th className="py-2 pr-3">Confirmed By / Remarks</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2 pr-3">Actor</th>
                        <th className="py-2 pr-3">Dept / Category</th>
                        <th className="py-2 pr-3">
                          {kind === "cash_in"
                            ? "Customer / Batch"
                            : "Purpose / Recipient / Receipt"}
                        </th>
                      </>
                    )}
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/50">
                  {shownRows.map((tx) => (
                    <tr key={tx.id} className="align-top">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[var(--foreground)]">
                        <div>{tx.referenceCode}</div>
                        {tx.entryRole === "replacement" ? (
                          <div className="font-sans text-[10px] font-normal text-[var(--primary)]">
                            Repl. {tx.replacesReferenceCode ?? ""}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--foreground-secondary)]">
                        <div>{formatBusinessDate(tx.businessDate)}</div>
                        <div className="text-[11px] text-[var(--muted-foreground)]">
                          {reportRecordingTime(tx)}
                        </div>
                      </td>
                      {kind === "handover" ? (
                        <>
                          <td className="py-2.5 pr-3 text-[var(--foreground)]">
                            {tx.handoverTransferLabel ?? "Recorded Transfer"}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--foreground)]">
                            {tx.sourceReference ?? "Source not recorded"}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                            <div>{tx.receivedByName ?? tx.actorName}</div>
                            {tx.remarks ? (
                              <div className="text-[11px] text-[var(--muted-foreground)]">
                                {tx.remarks}
                              </div>
                            ) : null}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 pr-3 text-[var(--foreground)]">
                            {tx.actorName}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-[var(--foreground)]">
                              {tx.categoryName}
                            </div>
                            <div className="text-[11px] text-[var(--muted-foreground)]">
                              {tx.departmentName}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                            {kind === "cash_in" ? (
                              tx.collectionMode === "consolidated" ? (
                                <div>
                                  <span className="font-mono">
                                    {tx.consolidatedReference}
                                  </span>
                                  {typeof tx.salesCount === "number" ? (
                                    <span className="ml-1.5 text-[11px] text-[var(--muted-foreground)]">
                                      ({tx.salesCount} reported sales)
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <span>{tx.customerName ?? "—"}</span>
                              )
                            ) : (
                              <div>
                                <div>{tx.purpose ?? "—"}</div>
                                <div className="text-[11px] text-[var(--muted-foreground)]">
                                  {[
                                    tx.recipient ? `To: ${tx.recipient}` : null,
                                    tx.hasReceipt
                                      ? "Receipt reference (unverified)"
                                      : "No receipt reference",
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </div>
                              </div>
                            )}
                            {tx.remarks ? <div>{tx.remarks}</div> : null}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <AmountDisplay
                          paise={tx.amountPaise}
                          tone={kind === "cash_in" ? "positive" : "negative"}
                          size="sm"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {remaining > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-xs text-[var(--muted-foreground)]">
                  Showing {shownRows.length} of {rows.length} rows in screen
                  preview. The PDF row limit applies to the full selection.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setVisibleCount((prev) => prev + PREVIEW_ROWS_PAGE_SIZE)
                  }
                  className="min-h-11"
                >
                  Show {Math.min(PREVIEW_ROWS_PAGE_SIZE, remaining)} More Rows
                </Button>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function ReportPreviewPanel({
  report,
  isLoading,
  isStale,
  staleReason,
  onRegenerate,
}: ReportPreviewPanelProps) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-5 sm:p-6">
          <LoadingState
            label="Compiling consistent financial snapshot..."
            rows={4}
          />
        </CardContent>
      </Card>
    );
  }

  if (!report) {
    return (
      <EmptyState
        icon={<FileBarChart2 className="size-6" aria-hidden="true" />}
        title="Ready to build report preview"
        description="Choose a report preset, date range, filters, and sections above, then select Generate Preview to inspect live ledger figures before exporting PDF."
      />
    );
  }

  const selected = new Set<ReportSectionId>(report.configuration.selectedSections);
  const periodLabel = formatPeriodDisplay(
    report.resolvedFromDate,
    report.resolvedToDate
  );

  return (
    <section
      aria-label="Report preview"
      data-testid="report-preview-panel"
      className="space-y-5"
    >
      <SectionHeader
        title="Report Preview"
        description="Preview and PDF download use this exact ledger snapshot."
        actions={
          <Badge variant={isStale ? "warning" : "success"}>
            {isStale ? "Preview Outdated" : "Snapshot Ready"}
          </Badge>
        }
      />

      {isStale ? (
        <Card variant="alert" tone="warning">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-[var(--foreground)]">
                  Preview Outdated — PDF Download Disabled
                </p>
                <p className="text-[var(--foreground-secondary)]">
                  {staleReason ??
                    "Configuration or ledger data changed. Regenerate the preview to refresh figures and enable PDF download."}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={onRegenerate}
              className="min-h-11 shrink-0 gap-1.5"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Regenerate Preview</span>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Report Identification Header */}
      <Card variant="elevated">
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral">CashTrack Demo Report</Badge>
                <Badge variant="outline">
                  {report.configuration.detailLevel === "summary_only"
                    ? "Summary Only"
                    : report.configuration.detailLevel === "detailed_only"
                      ? "Detailed Transactions"
                      : "Summary + Detailed"}
                </Badge>
              </div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--foreground)] sm:text-xl">
                {report.reportTitle}
              </h2>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Period: <strong className="text-[var(--foreground)]">{periodLabel}</strong>
              </p>
            </div>
            <div className="rounded-[12px] bg-[var(--surface)] px-3.5 py-2.5 text-xs shadow-[var(--shadow-recessed-sm)]">
              <p className="text-[var(--muted-foreground)]">
                Generated:{" "}
                <span className="font-medium text-[var(--foreground)]">
                  {formatDateTimeIST(report.generatedAt)}
                </span>
              </p>
              <p className="text-[var(--muted-foreground)]">
                Admin:{" "}
                <span className="font-medium text-[var(--foreground)]">
                  {report.generatedByAdminName}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-[var(--foreground-secondary)]">
            <Badge variant="outline">
              Dept: {report.appliedFilterLabels.department}
            </Badge>
            <Badge variant="outline">
              Category: {report.appliedFilterLabels.category}
            </Badge>
            <Badge variant="outline">
              Staff: {report.appliedFilterLabels.staff}
            </Badge>
            <Badge variant="outline">
              Type: {report.appliedFilterLabels.transactionType}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Operational & Coverage Warnings */}
      {report.warnings.map((w, idx) => (
        <Card
          key={`${w.code}_${idx}`}
          variant="alert"
          tone={w.severity === "warning" ? "warning" : "info"}
        >
          <CardContent className="flex items-start gap-2.5 p-3.5 text-xs">
            {w.severity === "warning" ? (
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
                aria-hidden="true"
              />
            ) : (
              <Info
                className="mt-0.5 size-4 shrink-0 text-[var(--primary)]"
                aria-hidden="true"
              />
            )}
            <div>
              <p className="font-semibold text-[var(--foreground)]">{w.title}</p>
              <p className="text-[var(--foreground-secondary)]">{w.message}</p>
            </div>
          </CardContent>
        </Card>
      ))}

      {/* Global Financial Summary */}
      {selected.has("global_financial_summary") ? (
        <Card>
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--foreground)]">
                  Global Financial Summary (Shared Physical Counter)
                </h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Unfiltered physical counter totals across {periodLabel}
                </p>
              </div>
              <Badge
                variant={
                  report.globalSummary.isEndingVerified ? "success" : "warning"
                }
              >
                {report.globalSummary.isEndingVerified
                  ? "Verified Closing"
                  : report.globalSummary.periodEndingAvailable
                    ? "Provisional / Expected"
                    : "Coverage Unavailable"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Period Opening Balance
                </p>
                {report.globalSummary.periodOpeningAvailable &&
                report.globalSummary.periodOpeningBalancePaise !== null ? (
                  <AmountDisplay
                    paise={report.globalSummary.periodOpeningBalancePaise}
                    size="lg"
                    className="mt-1"
                  />
                ) : (
                  <p className="mt-1 text-base font-bold text-[var(--warning)]">
                    Unavailable
                  </p>
                )}
              </div>

              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Global Cash In ({report.globalSummary.globalCashInCount})
                </p>
                <AmountDisplay
                  paise={report.globalSummary.globalCashInPaise}
                  tone="positive"
                  size="lg"
                  className="mt-1"
                />
              </div>

              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Global Expenses ({report.globalSummary.globalExpenseCount})
                </p>
                <AmountDisplay
                  paise={report.globalSummary.globalExpensePaise}
                  tone="negative"
                  size="lg"
                  className="mt-1"
                />
              </div>

              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Global Handover ({report.globalSummary.globalHandoverCount})
                </p>
                <AmountDisplay
                  paise={report.globalSummary.globalHandoverPaise}
                  tone="negative"
                  size="lg"
                  className="mt-1"
                />
              </div>

              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Signed Adjustments ({report.globalSummary.globalAdjustmentCount})
                </p>
                <AmountDisplay
                  paise={report.globalSummary.globalSignedAdjustmentsPaise}
                  showPlus={report.globalSummary.globalSignedAdjustmentsPaise > 0}
                  tone={
                    report.globalSummary.globalSignedAdjustmentsPaise > 0
                      ? "positive"
                      : report.globalSummary.globalSignedAdjustmentsPaise < 0
                        ? "negative"
                        : "muted"
                  }
                  size="lg"
                  className="mt-1"
                />
              </div>

              <div className="rounded-[12px] border border-[var(--primary)]/30 bg-[#287653]/8 p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                  {report.globalSummary.periodEndingLabel}
                </p>
                {report.globalSummary.periodEndingAvailable &&
                report.globalSummary.periodEndingBalancePaise !== null ? (
                  <AmountDisplay
                    paise={report.globalSummary.periodEndingBalancePaise}
                    tone="positive"
                    size="lg"
                    className="mt-1"
                  />
                ) : (
                  <p className="mt-1 text-base font-bold text-[var(--warning)]">
                    Unavailable
                  </p>
                )}
              </div>
            </div>

            {report.filteredSummary.hasActiveFilters ? (
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-3.5">
                <p className="text-xs font-semibold text-[var(--foreground)]">
                  Filtered Activity Totals (Separate from Global Shared Balance)
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-[var(--muted-foreground)]">
                      Filtered Cash In:{" "}
                    </span>
                    <span className="tabular-nums-inr font-semibold text-[var(--success)]">
                      {formatINR(report.filteredSummary.cashInTotalPaise)}
                    </span>{" "}
                    ({report.filteredSummary.cashInCount})
                  </div>
                  <div>
                    <span className="text-[var(--muted-foreground)]">
                      Filtered Expenses:{" "}
                    </span>
                    <span className="tabular-nums-inr font-semibold text-[var(--destructive)]">
                      {formatINR(report.filteredSummary.expenseTotalPaise)}
                    </span>{" "}
                    ({report.filteredSummary.expenseCount})
                  </div>
                  <div>
                    <span className="text-[var(--muted-foreground)]">
                      Net Activity (not balance):{" "}
                    </span>
                    <span className="tabular-nums-inr font-semibold text-[var(--foreground)]">
                      {formatINR(report.filteredSummary.netActivityPaise, {
                        showPlus: report.filteredSummary.netActivityPaise > 0,
                      })}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Cash In Summary */}
      {selected.has("cash_in_summary") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Cash In Summary{" "}
              {report.filteredSummary.hasActiveFilters ? "(Filtered)" : ""}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Effective Cash In
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.cashInTotalPaise}
                  tone="positive"
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {report.filteredSummary.cashInCount} effective transaction(s)
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Individual Collections
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.cashInIndividualTotalPaise}
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {report.filteredSummary.cashInIndividualCount} ledger entry(s)
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Consolidated Batches
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.cashInConsolidatedTotalPaise}
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {report.filteredSummary.cashInConsolidatedCount} batch(es) ·{" "}
                  {report.filteredSummary.consolidatedSalesCount} reported sales
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Expense Summary */}
      {selected.has("expense_summary") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Expense Summary{" "}
              {report.filteredSummary.hasActiveFilters ? "(Filtered)" : ""}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Effective Expenses
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.expenseTotalPaise}
                  tone="negative"
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {report.filteredSummary.expenseCount} effective expense(s) ·
                  Closing shortages excluded
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Receipt Indicators
                </p>
                <p className="mt-1 text-base font-bold text-[var(--foreground)]">
                  {report.expenseRows.filter((e) => e.hasReceipt).length} of{" "}
                  {report.expenseRows.length} with receipt references
                </p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  Image availability is unverified. Check History.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Handover Summary */}
      {selected.has("handover_summary") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Cash Handover Summary
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Effective Handover Total
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.handoverTotalPaise}
                  tone="negative"
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {report.filteredSummary.handoverCount} confirmed owner
                  transfer(s)
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Accounting Treatment
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">
                  Shared Counter Transfer to Owner
                </p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  Shared-source handovers are counted once and never treated as
                  expenses.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Department Breakdown */}
      {selected.has("department_breakdown") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                Department Breakdown
              </h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                Net Activity = Cash In - Expenses (not an independent department
                cash balance).
              </p>
            </div>
            {report.departmentSummaries.length === 0 ? (
              <EmptyState
                title="No department activity"
                description="No department transactions matched the active filters."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Cash In</th>
                      <th className="py-2 pr-3 text-right">Expenses</th>
                      <th className="py-2 pr-3 text-right">Tx Count</th>
                      <th className="py-2 text-right">Net Activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.departmentSummaries.map((d) => (
                      <tr key={d.departmentId}>
                        <td className="py-2.5 pr-3 font-medium text-[var(--foreground)]">
                          {d.departmentName}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--success)]">
                          {formatINR(d.cashInTotalPaise)} ({d.cashInCount})
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--destructive)]">
                          {formatINR(d.expenseTotalPaise)} ({d.expenseCount})
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr">
                          {d.totalCount}
                        </td>
                        <td className="py-2.5 text-right tabular-nums-inr font-semibold">
                          {formatINR(d.netActivityPaise, {
                            showPlus: d.netActivityPaise > 0,
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Category Breakdown */}
      {selected.has("category_breakdown") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Category Breakdown
            </h3>
            {report.categorySummaries.length === 0 ? (
              <EmptyState
                title="No category activity"
                description="No category transactions matched the active filters."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3">Classification</th>
                      <th className="py-2 pr-3 text-right">Cash In</th>
                      <th className="py-2 pr-3 text-right">Expenses</th>
                      <th className="py-2 text-right">Tx / Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.categorySummaries.map((c) => (
                      <tr key={c.categoryId}>
                        <td className="py-2.5 pr-3 font-medium text-[var(--foreground)]">
                          {c.categoryName}
                          {c.isProvisional ? (
                            <Badge variant="warning" className="ml-1.5 text-[10px]">
                              Provisional
                            </Badge>
                          ) : null}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                          {c.departmentName}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--muted-foreground)]">
                          {c.classificationLabel}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--success)]">
                          {formatINR(c.cashInTotalPaise)}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--destructive)]">
                          {formatINR(c.expenseTotalPaise)}
                        </td>
                        <td className="py-2.5 text-right tabular-nums-inr">
                          {c.consolidatedSalesCount > 0
                            ? `${c.cashInCount + c.expenseCount} tx · ${c.consolidatedSalesCount} sales`
                            : `${c.cashInCount + c.expenseCount} tx`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Staff Breakdown */}
      {selected.has("staff_breakdown") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                Staff Breakdown
              </h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                Retains original Staff attribution across Admin corrections. Net
                Activity is not a cash wallet.
              </p>
            </div>
            {report.staffSummaries.length === 0 ? (
              <EmptyState
                title="No Staff activity"
                description="No Staff transactions matched the active filters."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Staff</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Cash In</th>
                      <th className="py-2 pr-3 text-right">Expenses</th>
                      <th className="py-2 text-right">Net Activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.staffSummaries.map((s) => (
                      <tr key={s.userId}>
                        <td className="py-2.5 pr-3 font-medium text-[var(--foreground)]">
                          {s.staffName}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                          {s.departmentName}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--success)]">
                          {formatINR(s.cashInTotalPaise)} ({s.cashInCount})
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--destructive)]">
                          {formatINR(s.expenseTotalPaise)} ({s.expenseCount})
                        </td>
                        <td className="py-2.5 text-right tabular-nums-inr font-semibold">
                          {formatINR(s.netActivityPaise, {
                            showPlus: s.netActivityPaise > 0,
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Daily Closing & Balance Movement */}
      {selected.has("daily_closing_details") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--foreground)]">
                  Daily Closing &amp; Shared Counter Movement
                </h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Unverified expected cash is never labeled as a verified
                  physical count.
                </p>
              </div>
              {report.missingClosingDatesCount > 0 ? (
                <Badge variant="outline">
                  {report.missingClosingDatesCount} date(s) without records
                </Badge>
              ) : null}
            </div>
            {report.closingRows.length === 0 ? (
              <EmptyState
                title="No daily closing records in period"
                description="No daily closings or ledger activity exist for dates in the selected range."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2 text-right">Opening</th>
                      <th className="py-2 pr-2 text-right">Cash In</th>
                      <th className="py-2 pr-2 text-right">Expenses</th>
                      <th className="py-2 pr-2 text-right">Handover</th>
                      <th className="py-2 pr-2 text-right">Expected</th>
                      <th className="py-2 pr-2 text-right">Submitted</th>
                      <th className="py-2 pr-2 text-right">Verified</th>
                      <th className="py-2 pr-2 text-right">Adj</th>
                      <th className="py-2 pr-2 text-right">Final / Ending</th>
                      <th className="py-2">Status &amp; Actors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.closingRows.map((c) => (
                      <tr key={c.businessDate} className="align-top">
                        <td className="py-2.5 pr-2 font-medium whitespace-nowrap text-[var(--foreground)]">
                          {formatBusinessDate(c.businessDate)}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr">
                          {c.openingBalanceAvailable &&
                          c.openingBalancePaise !== null
                            ? formatINR(c.openingBalancePaise)
                            : "Unavailable"}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr text-[var(--success)]">
                          {formatINR(c.cashInPaise)}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr text-[var(--destructive)]">
                          {formatINR(c.expensePaise)}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr text-[var(--destructive)]">
                          {formatINR(c.handoverPaise)}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr">
                          {c.expectedBeforeAdjustmentPaise !== null
                            ? formatINR(c.expectedBeforeAdjustmentPaise)
                            : "Unavailable"}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr">
                          {c.submittedCountPaise !== null
                            ? formatINR(c.submittedCountPaise)
                            : "—"}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr font-medium text-[var(--success)]">
                          {c.verifiedCountPaise !== null
                            ? formatINR(c.verifiedCountPaise)
                            : "—"}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr">
                          {c.closingAdjustmentPaise !== null
                            ? formatINR(c.closingAdjustmentPaise, {
                                showPlus: c.closingAdjustmentPaise > 0,
                              })
                            : "—"}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums-inr font-semibold">
                          {c.finalVerifiedBalancePaise !== null
                            ? formatINR(c.finalVerifiedBalancePaise)
                            : c.endingLedgerBalancePaise !== null
                              ? `${formatINR(c.endingLedgerBalancePaise)} (Exp.)`
                              : "Unavailable"}
                        </td>
                        <td className="py-2.5">
                          <Badge
                            variant={
                              c.lifecycle === "locked"
                                ? "success"
                                : c.lifecycle === "open"
                                  ? "neutral"
                                  : "warning"
                            }
                            className="text-[10px]"
                          >
                            {c.statusLabel}
                          </Badge>
                          <div className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                            {c.submittedByName
                              ? `Sub: ${c.submittedByName}`
                              : "Not submitted"}
                            {c.verifiedByName
                              ? ` · Ver: ${c.verifiedByName}`
                              : ""}
                            {c.lockedAt
                              ? ` · ${formatDateTimeIST(c.lockedAt)}`
                              : ""}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Signed Adjustments */}
      {selected.has("signed_adjustments") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Signed Closing Adjustments
            </h3>
            {report.adjustmentRows.length === 0 ? (
              <EmptyState
                title="No signed adjustments in period"
                description="No closing variance adjustments were recorded during this date range."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Reference</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Linked Closing</th>
                      <th className="py-2 pr-3">Admin</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.adjustmentRows.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold">
                          {a.referenceCode}
                        </td>
                        <td className="py-2.5 pr-3">
                          {formatBusinessDate(a.businessDate)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--muted-foreground)]">
                          {a.linkedClosingId ?? "—"}
                        </td>
                        <td className="py-2.5 pr-3">{a.actorName}</td>
                        <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                          {a.adjustmentReason ?? a.remarks ?? "—"}
                        </td>
                        <td className="py-2.5 text-right">
                          <AmountDisplay
                            paise={a.amountPaise}
                            showPlus={a.amountPaise > 0}
                            tone={a.amountPaise >= 0 ? "positive" : "negative"}
                            size="sm"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Correction Summary */}
      {selected.has("correction_summary") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Correction Summary (Audit Metrics — Never Double-Counted)
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Committed Operations
                </p>
                <p className="mt-1 text-lg font-bold text-[var(--foreground)]">
                  {report.correctionSummary.committedOperationCount}
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {report.correctionSummary.reversalAndReplacementCount}{" "}
                  replacement · {report.correctionSummary.reversalOnlyCount}{" "}
                  reversal-only
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Net Accounting Impact
                </p>
                <AmountDisplay
                  paise={report.correctionSummary.totalNetBalanceDeltaPaise}
                  showPlus={
                    report.correctionSummary.totalNetBalanceDeltaPaise > 0
                  }
                  tone={
                    report.correctionSummary.totalNetBalanceDeltaPaise > 0
                      ? "positive"
                      : report.correctionSummary.totalNetBalanceDeltaPaise < 0
                        ? "negative"
                        : "muted"
                  }
                  size="lg"
                  className="mt-1"
                />
                <p className="text-xs text-[var(--muted-foreground)]">
                  Already reflected in effective totals
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Uncommitted Requests
                </p>
                <p className="mt-1 text-base font-bold text-[var(--foreground)]">
                  {report.correctionSummary.pendingRequestCount} Pending ·{" "}
                  {report.correctionSummary.rejectedRequestCount} Rejected
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  No effect on financial totals
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Detailed Effective Transactions */}
      {selected.has("cash_in_details") ? (
        <TransactionPreviewTable
          key={`${report.reportId}-cash_in`}
          title="Cash In Detailed Transactions"
          rows={report.cashInRows}
          kind="cash_in"
        />
      ) : null}

      {selected.has("expense_details") ? (
        <TransactionPreviewTable
          key={`${report.reportId}-expense`}
          title="Expense Detailed Transactions"
          rows={report.expenseRows}
          kind="expense"
        />
      ) : null}

      {selected.has("handover_details") ? (
        <TransactionPreviewTable
          key={`${report.reportId}-handover`}
          title="Cash Handover Detailed Transactions"
          rows={report.handoverRows}
          kind="handover"
        />
      ) : null}

      {/* Correction Audit Details */}
      {selected.has("correction_audit_details") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Correction Audit Details
            </h3>
            {report.correctionRows.length === 0 ? (
              <EmptyState
                title="No committed corrections in period"
                description="No audited reversal or replacement operations were committed for dates in this period."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Corr Ref</th>
                      <th className="py-2 pr-3">Original / Linked</th>
                      <th className="py-2 pr-3">Amount Change</th>
                      <th className="py-2 pr-3">Correcting Admin</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 text-right">Net Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.correctionRows.map((c) => (
                      <tr key={c.operationId} className="align-top">
                        <td className="py-2.5 pr-3 font-mono font-semibold">
                          <div>{c.referenceCode}</div>
                          <div className="font-sans text-[10px] font-normal text-[var(--muted-foreground)]">
                            {c.kind === "reversal_only"
                              ? "Reversal-Only"
                              : "Replacement"}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>
                            {c.originalTransactionRef} (
                            {formatBusinessDate(c.originalBusinessDate)})
                          </div>
                          <div className="font-mono text-[11px] text-[var(--muted-foreground)]">
                            {c.replacementTransactionRef
                              ? `${c.reversalTransactionRef} / ${c.replacementTransactionRef}`
                              : c.reversalTransactionRef}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums-inr">
                          {formatINR(c.originalAmountPaise)} →{" "}
                          {c.correctedAmountPaise !== null
                            ? formatINR(c.correctedAmountPaise)
                            : "₹0.00"}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>{c.correctingAdminName}</div>
                          <div className="text-[11px] text-[var(--muted-foreground)]">
                            {formatDateTimeIST(c.correctionTimestamp)}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                          {c.reason}
                        </td>
                        <td className="py-2.5 text-right">
                          <AmountDisplay
                            paise={c.netBalanceDeltaPaise}
                            showPlus={c.netBalanceDeltaPaise > 0}
                            tone={
                              c.netBalanceDeltaPaise > 0
                                ? "positive"
                                : c.netBalanceDeltaPaise < 0
                                  ? "negative"
                                  : "muted"
                            }
                            size="sm"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {report.uncommittedCorrectionRequests.length > 0 ? (
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                <p className="font-semibold text-[var(--foreground)]">
                  Uncommitted Correction Requests (Excluded from Financial Totals)
                </p>
                <ul className="mt-1.5 space-y-1 text-[var(--foreground-secondary)]">
                  {report.uncommittedCorrectionRequests.map((req) => (
                    <li key={req.requestId} className="flex items-start gap-1.5">
                      <CheckCircle2
                        className="mt-0.5 size-3.5 shrink-0 text-[var(--muted-foreground)]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{req.referenceCode}</strong> (
                        {req.originalTransactionRef},{" "}
                        {req.status.toUpperCase()}) by {req.requestedByName}:{" "}
                        {req.reason}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}
