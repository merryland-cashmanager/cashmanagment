"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";
import {
  AmountDisplay,
  CashEquation,
  EmptyState,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatBusinessDate, formatDateTimeIST } from "@shared/utils/dates";
import { reportRecordingTime } from "@shared/utils/report-options";
import { formatINR } from "@shared/utils/money";
import type { ReportData, ReportSectionId, ReportTransactionRow } from "@shared/types/report";

export interface ReportPreviewPanelProps {
  report: ReportData;
}

const PREVIEW_ROWS_PAGE_SIZE = 25;

function formatPeriodDisplay(fromDate: string, toDate: string): string {
  if (fromDate === toDate) {
    return `${formatBusinessDate(fromDate)} `;
  }
  return `${formatBusinessDate(fromDate)} to ${formatBusinessDate(toDate)} `;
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
          <Badge variant="neutral">{count(rows.length, "entry", "entries")}</Badge>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title={`No matching ${kind === "cash_in" ? "Cash In" : kind === "expense" ? "Expense" : "Handover"} records`}
            description="Try other dates or fewer filters."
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
                          {tx.handoverTransferLabel ?? "Handover"} ·{" "}
                          {tx.sourceReference ?? "Not recorded"}
                        </p>
                        <p>Received by: {tx.receivedByName ?? tx.actorName}</p>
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
                            {tx.recipient ? ` · To: ${tx.recipient}` : ""}
                          </p>
                        )}
                      </>
                    )}
                    {kind !== "handover" && tx.remarks ? <p>{tx.remarks}</p> : null}
                    {tx.entryRole === "replacement" ? (
                      <p className="text-xs font-medium text-[var(--primary)]">
                        Replaces {tx.replacesReferenceCode ?? "prior entry"}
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
                  <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)]">
                    <th className="py-2 pr-3">Ref</th>
                    <th className="py-2 pr-3">Date / Time</th>
                    {kind === "handover" ? (
                      <>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Handed over by</th>
                        <th className="py-2 pr-3">Received by / remarks</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2 pr-3">Actor</th>
                        <th className="py-2 pr-3">Dept / Category</th>
                        <th className="py-2 pr-3">
                          {kind === "cash_in"
                            ? "Customer / Batch"
                            : "Purpose / Recipient"}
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
                          <div className="font-sans text-xs font-normal text-[var(--primary)]">
                            Replaces  {tx.replacesReferenceCode ?? ""}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--foreground-secondary)]">
                        <div>{formatBusinessDate(tx.businessDate)}</div>
                        <div className="text-xs text-[var(--muted-foreground)]">
                          {reportRecordingTime(tx)}
                        </div>
                      </td>
                      {kind === "handover" ? (
                        <>
                          <td className="py-2.5 pr-3 text-[var(--foreground)]">
                            {tx.handoverTransferLabel ?? "Handover"}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--foreground)]">
                            {tx.sourceReference ?? "Not recorded"}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                            <div>{tx.receivedByName ?? tx.actorName}</div>
                            {tx.remarks ? (
                              <div className="text-xs text-[var(--muted-foreground)]">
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
                            <div className="text-xs text-[var(--muted-foreground)]">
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
                                    <span className="ml-1.5 text-xs text-[var(--muted-foreground)]">
                                      ({tx.salesCount} sales)
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <span>{tx.customerName ?? "—"}</span>
                              )
                            ) : (
                              <div>
                                <div>{tx.purpose ?? "—"}</div>
                                {tx.recipient ? (
                                  <div className="text-xs text-[var(--muted-foreground)]">
                                    To: {tx.recipient}
                                  </div>
                                ) : null}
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

const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;

export function ReportPreviewPanel({
  report,
}: ReportPreviewPanelProps) {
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
      <header className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)] sm:text-xl">{report.reportTitle}</h2>
        <p className="text-sm text-[var(--foreground-secondary)]">{periodLabel}</p>
      </header>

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
                  Cash in the counter
                </h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Everyone&apos;s entries, {periodLabel}
                </p>
              </div>
              <Badge
                variant={
                  report.globalSummary.isEndingVerified ? "success" : "warning"
                }
              >
                {report.globalSummary.isEndingVerified
                  ? "Closed"
                  : report.globalSummary.periodEndingAvailable
                    ? "Not closed yet"
                    : "Not recorded"}
              </Badge>
            </div>

            <CashEquation
              openingPaise={
                report.globalSummary.periodOpeningAvailable
                  ? report.globalSummary.periodOpeningBalancePaise
                  : null
              }
              cashInPaise={report.globalSummary.globalCashInPaise}
              expensesPaise={report.globalSummary.globalExpensePaise}
              handoversPaise={report.globalSummary.globalHandoverPaise}
              adjustmentsPaise={report.globalSummary.globalSignedAdjustmentsPaise}
              totalPaise={
                report.globalSummary.periodEndingAvailable
                  ? report.globalSummary.periodEndingBalancePaise
                  : null
              }
              totalLabel={report.globalSummary.periodEndingLabel}
              notes={{
                cashIn: count(report.globalSummary.globalCashInCount, "entry", "entries"),
                expenses: count(report.globalSummary.globalExpenseCount, "entry", "entries"),
                handovers: count(report.globalSummary.globalHandoverCount, "handover", "handovers"),
              }}
            />

            {report.filteredSummary.hasActiveFilters ? (
              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-subtle)]/70 p-3.5">
                <p className="text-xs font-semibold text-[var(--foreground)]">
                  Only the entries you filtered
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-[var(--muted-foreground)]">
                      Cash in:{" "}
                    </span>
                    <span className="tabular-nums-inr font-semibold text-[var(--success)]">
                      {formatINR(report.filteredSummary.cashInTotalPaise)}
                    </span>{" "}
                    ({report.filteredSummary.cashInCount})
                  </div>
                  <div>
                    <span className="text-[var(--muted-foreground)]">
                      Expenses:{" "}
                    </span>
                    <span className="tabular-nums-inr font-semibold text-[var(--destructive)]">
                      {formatINR(report.filteredSummary.expenseTotalPaise)}
                    </span>{" "}
                    ({report.filteredSummary.expenseCount})
                  </div>
                  <div>
                    <span className="text-[var(--muted-foreground)]">
                      Cash in minus expenses:{" "}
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

      {/* Cash in */}
      {selected.has("cash_in_summary") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Cash in{" "}
              {report.filteredSummary.hasActiveFilters ? "(Filtered)" : ""}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                  Total cash in
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.cashInTotalPaise}
                  tone="positive"
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {count(report.filteredSummary.cashInCount, "entry", "entries")}
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                  One customer at a time
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.cashInIndividualTotalPaise}
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {count(report.filteredSummary.cashInIndividualCount, "entry", "entries")}
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                  Batches of sales
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.cashInConsolidatedTotalPaise}
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {report.filteredSummary.cashInConsolidatedCount} batches ·{" "}
                  {report.filteredSummary.consolidatedSalesCount} sales
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Expenses */}
      {selected.has("expense_summary") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Expenses{" "}
              {report.filteredSummary.hasActiveFilters ? "(Filtered)" : ""}
            </h3>
            <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
              <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                Total expenses
              </p>
              <AmountDisplay
                paise={report.filteredSummary.expenseTotalPaise}
                tone="negative"
                size="lg"
                className="mt-1"
              />
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                {count(report.filteredSummary.expenseCount, "expense", "expenses")}. Shortages are not included.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Handover Summary */}
      {selected.has("handover_summary") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Handovers
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                  Total handed over
                </p>
                <AmountDisplay
                  paise={report.filteredSummary.handoverTotalPaise}
                  size="lg"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {count(report.filteredSummary.handoverCount, "handover", "handovers")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* By department */}
      {selected.has("department_breakdown") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                By department
              </h3>
            </div>
            {report.departmentSummaries.length === 0 ? (
              <EmptyState
                title="No department activity"
                description="No entries for these dates."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Cash In</th>
                      <th className="py-2 pr-3 text-right">Expenses</th>
                      <th className="py-2 pr-3 text-right">Entries</th>
                      <th className="py-2 text-right">Cash in minus expenses</th>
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

      {/* By category */}
      {selected.has("category_breakdown") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              By category
            </h3>
            {report.categorySummaries.length === 0 ? (
              <EmptyState
                title="No category activity"
                description="No entries for these dates."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Cash In</th>
                      <th className="py-2 pr-3 text-right">Expenses</th>
                      <th className="py-2 text-right">Entries</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.categorySummaries.map((c) => (
                      <tr key={c.categoryId}>
                        <td className="py-2.5 pr-3 font-medium text-[var(--foreground)]">
                          {c.categoryName}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--foreground-secondary)]">
                          {c.departmentName}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--success)]">
                          {formatINR(c.cashInTotalPaise)}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums-inr text-[var(--destructive)]">
                          {formatINR(c.expenseTotalPaise)}
                        </td>
                        <td className="py-2.5 text-right tabular-nums-inr">
                          {c.consolidatedSalesCount > 0
                            ? `${c.cashInCount + c.expenseCount} entries, ${c.consolidatedSalesCount} sales`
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

      {/* By person */}
      {selected.has("staff_breakdown") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                By person
              </h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                Retains original Staff attribution across Admin corrections. Cash in minus expenses is not a cash wallet.
              </p>
            </div>
            {report.staffSummaries.length === 0 ? (
              <EmptyState
                title="No Staff activity"
                description="No entries for these dates."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[500px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Staff</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Cash In</th>
                      <th className="py-2 pr-3 text-right">Expenses</th>
                      <th className="py-2 text-right">Cash in minus expenses</th>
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
                title="No days to show"
                description="Nothing was recorded in these dates."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)]">
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2 text-right">Opening</th>
                      <th className="py-2 pr-2 text-right">Cash In</th>
                      <th className="py-2 pr-2 text-right">Expenses</th>
                      <th className="py-2 pr-2 text-right">Handover</th>
                      <th className="py-2 pr-2 text-right">Expected</th>
                      <th className="py-2 pr-2 text-right">Counted</th>
                      <th className="py-2 pr-2 text-right">Final count</th>
                      <th className="py-2 pr-2 text-right">Adj</th>
                      <th className="py-2 pr-2 text-right">Final cash</th>
                      <th className="py-2">Status</th>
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
                            className="text-xs"
                          >
                            {c.statusLabel}
                          </Badge>
                          <div className="mt-1 text-xs text-[var(--muted-foreground)]">
                            {c.submittedByName
                              ? `Sub: ${c.submittedByName}`
                              : "Not counted"}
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
              Count differences
            </h3>
            {report.adjustmentRows.length === 0 ? (
              <EmptyState
                title="No differences"
                description="Every closed day matched."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Reference</th>
                      <th className="py-2 pr-3">Date</th>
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
              Fixed and cancelled entries
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                  Fixed or cancelled
                </p>
                <p className="mt-1 text-lg font-semibold text-[var(--foreground)]">
                  {report.correctionSummary.committedOperationCount}
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {report.correctionSummary.reversalAndReplacementCount}{" "}
                  fixed · {report.correctionSummary.reversalOnlyCount}{" "}
                  cancelled
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                  Effect on cash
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
                  Already in the totals
                </p>
              </div>
              <div className="rounded-[12px] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                <p className="text-xs font-semibold text-[var(--muted-foreground)]">
                  Requests from staff
                </p>
                <p className="mt-1 text-base font-semibold text-[var(--foreground)]">
                  {report.correctionSummary.pendingRequestCount} Pending ·{" "}
                  {report.correctionSummary.rejectedRequestCount} Rejected
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Not in the totals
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
          title="Every cash in"
          rows={report.cashInRows}
          kind="cash_in"
        />
      ) : null}

      {selected.has("expense_details") ? (
        <TransactionPreviewTable
          key={`${report.reportId}-expense`}
          title="Every expense"
          rows={report.expenseRows}
          kind="expense"
        />
      ) : null}

      {selected.has("handover_details") ? (
        <TransactionPreviewTable
          key={`${report.reportId}-handover`}
          title="Every handover"
          rows={report.handoverRows}
          kind="handover"
        />
      ) : null}

      {/* Every fix */}
      {selected.has("correction_audit_details") ? (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--foreground)]">
              Every fix
            </h3>
            {report.correctionRows.length === 0 ? (
              <EmptyState
                title="Nothing was fixed"
                description="No entry was fixed or cancelled in these dates."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)]">
                      <th className="py-2 pr-3">Fix</th>
                      <th className="py-2 pr-3">Entries</th>
                      <th className="py-2 pr-3">Amount Change</th>
                      <th className="py-2 pr-3">Fixed by</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 text-right">Effect on cash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/50">
                    {report.correctionRows.map((c) => (
                      <tr key={c.operationId} className="align-top">
                        <td className="py-2.5 pr-3 font-mono font-semibold">
                          <div>{c.referenceCode}</div>
                          <div className="font-sans text-xs font-normal text-[var(--muted-foreground)]">
                            {c.kind === "reversal_only"
                              ? "Cancelled"
                              : "Replaced"}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>
                            {c.originalTransactionRef} (
                            {formatBusinessDate(c.originalBusinessDate)})
                          </div>
                          <div className="font-mono text-xs text-[var(--muted-foreground)]">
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
                          <div className="text-xs text-[var(--muted-foreground)]">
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
