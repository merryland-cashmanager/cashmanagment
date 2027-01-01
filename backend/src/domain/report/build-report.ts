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
      title: "Historical opening balance unavailable",
      message: earliestCoveredDate
        ? `Selected period begins on ${formatBusinessDate(
            fromDate
          )}, before earliest reliable ledger coverage (${formatBusinessDate(
            earliestCoveredDate
          )}). Period opening and ending balances are marked unavailable rather than substituted with ₹0.00.`
        : "No authoritative opening balance coverage exists for the selected period. Balances are marked unavailable.",
    });
  } else if (isProvisionalChain) {
    warnings.push({
      code: "provisional_opening",
      severity: "warning",
      title: "Provisional closing chain",
      message:
        "One or more daily closings in or prior to this period are unverified/open. Unverified expected balances are provisional and are not labeled as verified physical counts.",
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
      title: "Unresolved historical closing",
      message: `Ending date ${formatBusinessDate(
        toDate
      )} does not have a verified & locked daily closing (${getClosingStatusLabel(
        toDateClosingLifecycle
      )}).`,
    });
  }

  if (hasActiveFilters) {
    warnings.push({
      code: "filtered_scope",
      severity: "info",
      title: "Filtered activity vs shared physical counter",
      message:
        "Active Department, Category, Staff, or Type filters apply only to filtered totals, breakdowns, and transaction tables. Global opening/ending cash balances always represent the unfiltered shared physical counter.",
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
      title: "No matching transactions",
      message: hasActiveFilters
        ? "No effective transactions matched the active filters in this date range. Filtered activity totals are ₹0.00; this does not mean the shared counter cash balance is ₹0.00."
        : "No effective transactions were recorded during the selected date range.",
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
      title: "Non-Latin PDF characters detected",
      message:
        "Some text contains characters outside the bundled Latin + Rupee PDF font and will be substituted with '?' in downloaded PDFs to prevent missing-glyph boxes.",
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
      ? configuration.reportType === "staff" ? "All Staff" : "No Staff filter"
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
