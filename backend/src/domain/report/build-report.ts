import type { ReportGenerationResult, ReportWarning } from "@shared/types/report";
import { formatBusinessDate, resolveIstDateRange } from "@shared/utils/dates";
import { buildReportPdfFilename, getReportPresetById } from "@shared/utils/report-options";
import type { BuildReportParams } from "../../types/report";
import { buildBreakdowns } from "./breakdowns";
import { buildDayChain } from "./chain";
import { buildClosingRows, getClosingStatusLabel } from "./closings";
import { buildCorrections } from "./corrections";
import { buildDetails } from "./details";
import { buildPeriodSummary } from "./summary";
import { createTextTracker } from "./text-tracker";

/** One report from one reading of the ledger. The screen preview and the PDF show exactly this. */
export function buildFinancialReportData(params: BuildReportParams): ReportGenerationResult {
  const { ledger, configuration, currentBusinessDate, generatedByAdmin, departments, categories, users, generatedAt } = params;
  const resolved = resolveIstDateRange({
    preset: configuration.dateRange.preset,
    currentBusinessDate,
    customFrom: configuration.dateRange.fromDate,
    customTo: configuration.dateRange.toDate,
  });
  if (!resolved.ok) throw new Error(resolved.message);
  const { fromDate, toDate } = resolved;
  const range = { fromDate, toDate };

  const presetMeta = getReportPresetById(configuration.reportType);
  const directory = {
    usersById: new Map(users.map((u) => [u.id, u])),
    categoriesById: new Map(categories.map((c) => [c.id, c])),
    departmentsById: new Map(departments.map((d) => [d.id, d])),
  };
  const { usersById, categoriesById, departmentsById } = directory;
  const { departmentId, categoryId, actorUserId, transactionType } = configuration.filters;
  const text = createTextTracker();
  const trackText = text.track;

  const chain = buildDayChain(ledger, range);
  const { earliestCoveredDate } = chain;
  const { globalSummary, periodOpeningAvailable, isProvisionalChain, toDateClosingLifecycle } = buildPeriodSummary(ledger, chain, range, currentBusinessDate);
  const { filteredEffective, filteredSummary, hasActiveFilters, cashInRows, expenseRows, handoverRows, adjustmentRows } = buildDetails(
    ledger, chain, range, configuration, directory,
  );
  const { departmentSummaries, categorySummaries, staffSummaries } = buildBreakdowns(
    filteredEffective, hasActiveFilters, configuration, { departments, categories, users }, directory,
  );
  const { closingRows, missingClosingDatesCount } = buildClosingRows(chain, range, usersById, trackText);
  const { correctionRows, uncommittedCorrectionRequests, correctionSummary } = buildCorrections(ledger, range, configuration, directory, trackText);

  // 9. Compile Operational & Coverage Warnings
  const warnings: ReportWarning[] = [];

  if (!periodOpeningAvailable) {
    warnings.push({
      code: "coverage_unavailable",
      severity: "warning",
      title: "No cash balance for these dates",
      message: earliestCoveredDate
        ? `The books began on ${formatBusinessDate(earliestCoveredDate)}, after these dates. Opening and closing cash are left out.`
        : "The books haven't been started yet. Opening and closing cash are left out.",
    });
  } else if (isProvisionalChain) {
    warnings.push({
      code: "provisional_opening",
      severity: "warning",
      title: "Some days aren't closed yet",
      message:
        "At least one day up to the end of this period isn't closed yet, so balances can still change.",
    });
  }

  if (
    periodOpeningAvailable &&
    toDate < currentBusinessDate &&
    toDateClosingLifecycle !== "locked"
  ) {
    warnings.push({
      code: "unresolved_closing",
      severity: "warning",
      title: "The last day isn't closed",
      message: `${formatBusinessDate(toDate)} isn't closed yet (${getClosingStatusLabel(toDateClosingLifecycle)}).`,
    });
  }

  if (hasActiveFilters) {
    warnings.push({
      code: "filtered_scope",
      severity: "info",
      title: "Filters are on",
      message:
        "Filters change the totals, breakdowns and entry lists. The opening and closing cash are always for the whole counter.",
    });
  }

  const isEmptyActivity =
    filteredSummary.effectiveTransactionCount === 0 &&
    closingRows.length === 0 &&
    correctionRows.length === 0;

  if (filteredSummary.effectiveTransactionCount === 0) {
    warnings.push({
      code: "empty_results",
      severity: "info",
      title: "No matching entries",
      message: hasActiveFilters
        ? "Nothing matched these filters. This doesn't mean the counter was empty."
        : "Nothing was recorded on these dates.",
    });
  }

  for (const row of [...cashInRows, ...expenseRows, ...handoverRows, ...adjustmentRows]) {
    for (const value of [row.receivedByName, row.actorName, row.departmentName, row.categoryName, row.customerName, row.consolidatedReference, row.purpose, row.recipient, row.sourceReference, row.adjustmentReason, row.remarks]) trackText(value);
  }
  trackText(generatedByAdmin.name);
  for (const row of staffSummaries) trackText(row.staffName);
  for (const row of categorySummaries) trackText(row.categoryName);
  if (text.hasUnsupported()) {
    warnings.push({
      code: "unsupported_characters",
      severity: "warning",
      title: "Some letters won't print",
      message:
        "Some names use letters the PDF can't print. They will show as '?' in the download.",
    });
  }

  // 10. Resolve Applied Filter Labels
  const selectedDeptName =
    departmentId === "all"
      ? "All Departments"
      : departmentsById.get(departmentId)?.name ?? departmentId;
  const selectedCatName =
    categoryId === "all"
      ? "All Categories"
      : categoriesById.get(categoryId)?.name ?? categoryId;
  const selectedStaffName =
    actorUserId === "all"
      ? "Everyone"
      : usersById.get(actorUserId)?.name ?? actorUserId;
  const selectedTypeLabel =
    transactionType === "all"
      ? "All Types"
      : transactionType === "cash_in"
        ? "Cash In"
        : transactionType === "expense"
          ? "Expenses"
          : transactionType === "handover"
            ? "Cash Handover"
            : "Signed Adjustments";

  const selectedSectionsSet = new Set(configuration.selectedSections);
  const totalDetailRowsCount =
    cashInRows.length + expenseRows.length + handoverRows.length + adjustmentRows.length +
    (selectedSectionsSet.has("correction_audit_details")
      ? correctionRows.length
      : 0);

  const reportId = `rpt_${ledger.snapshotRevisionId.length}_${fromDate}_${toDate}`;

  return {
    report: {
      reportId,
      snapshotRevisionId: ledger.snapshotRevisionId,
      generatedAt,
      generatedByAdminId: generatedByAdmin.id,
      generatedByAdminName: generatedByAdmin.name,
      currentBusinessDate,
      configuration: {
        ...configuration,
        selectedSections: [...configuration.selectedSections],
        filters: { ...configuration.filters },
        dateRange: { ...configuration.dateRange },
      },
      presetLabel: presetMeta.label,
      reportTitle: presetMeta.label,
      resolvedFromDate: fromDate,
      resolvedToDate: toDate,
      appliedFilterLabels: {
        department: selectedDeptName,
        category: selectedCatName,
        staff: selectedStaffName,
        transactionType: selectedTypeLabel,
      },
      warnings,
      globalSummary,
      filteredSummary,
      cashInRows,
      expenseRows,
      handoverRows,
      adjustmentRows,
      departmentSummaries,
      categorySummaries,
      staffSummaries,
      closingRows,
      missingClosingDatesCount,
      correctionSummary,
      correctionRows,
      uncommittedCorrectionRequests,
      hasUnsupportedPdfCharacters: text.hasUnsupported(),
      totalDetailRowsCount,
      suggestedFileName: buildReportPdfFilename({
        reportType: configuration.reportType,
        fromDate,
        toDate,
      }),
    },
    isEmptyActivity,
  };
}
