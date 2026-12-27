import React from "react";
import {
  Document,
  Font,
  Page,
  StyleSheet,
  Text,
  View,
  type DocumentProps,
} from "@react-pdf/renderer";
import { formatBusinessDate, formatDateTimeIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { reportRecordingTime, sanitizePdfText } from "@/lib/reports";
import type { ReportData, ReportSectionId } from "@/types";

let fontRegistered = false;

export function ensureReportPdfFontRegistered(): void {
  if (fontRegistered) return;
  const fontSrc =
    typeof window !== "undefined"
      ? `${window.location.origin}/fonts/Geist-Regular.ttf`
      : `${process.cwd()}/public/fonts/Geist-Regular.ttf`;

  Font.register({
    family: "GeistLocal",
    fonts: [
      { src: fontSrc, fontWeight: 400 },
      { src: fontSrc, fontWeight: 600 },
      { src: fontSrc, fontWeight: 700 },
    ],
  });
  // Avoid breaking reference codes or INR numbers across lines mid-token
  Font.registerHyphenationCallback((word) => word.length > 20 ? word.match(/.{1,9}/gu) ?? [word] : [word]);
  fontRegistered = true;
}

function pdfText(value: string | null | undefined): string {
  if (!value) return "";
  return sanitizePdfText(value).text;
}

function pdfINR(
  paise: number | null | undefined,
  options?: { showPlus?: boolean }
): string {
  if (paise === null || paise === undefined) return "Unavailable";
  return formatINR(paise, options);
}

const COLORS = {
  bg: "#FFFFFF",
  surface: "#F5F7F8",
  surfaceGreen: "#EDF5F1",
  surfaceWarn: "#FDF6EB",
  border: "#D4DCE0",
  borderStrong: "#B8C4CC",
  text: "#1D2924",
  textSecondary: "#465257",
  muted: "#5D6970",
  primary: "#287653",
  success: "#1F6D47",
  destructive: "#B64336",
  warning: "#855312",
};

const styles = StyleSheet.create({
  page: {
    fontFamily: "GeistLocal",
    fontSize: 8.5,
    color: COLORS.text,
    backgroundColor: COLORS.bg,
    paddingTop: 56,
    paddingBottom: 46,
    paddingHorizontal: 30,
  },
  runningHeader: {
    position: "absolute",
    top: 16,
    left: 30,
    right: 30,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 0.75,
    borderBottomColor: COLORS.border,
    paddingBottom: 6,
  },
  runningHeaderLeft: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    color: COLORS.primary,
  },
  runningHeaderRight: {
    fontSize: 7.5,
    color: COLORS.muted,
  },
  runningFooter: {
    position: "absolute",
    bottom: 16,
    left: 30,
    right: 30,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 0.75,
    borderTopColor: COLORS.border,
    paddingTop: 6,
  },
  footerText: {
    fontSize: 7,
    color: COLORS.muted,
  },
  titleBlock: {
    backgroundColor: COLORS.surface,
    borderWidth: 0.75,
    borderColor: COLORS.border,
    borderRadius: 4,
    padding: 12,
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  brandEyebrow: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.5,
    color: COLORS.primary,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  reportTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 15,
    color: COLORS.text,
    marginBottom: 4,
  },
  demoBadge: {
    backgroundColor: COLORS.surfaceGreen,
    borderWidth: 0.75,
    borderColor: COLORS.primary,
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    color: COLORS.primary,
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 6,
    borderTopWidth: 0.5,
    borderTopColor: COLORS.border,
    paddingTop: 6,
    gap: 6,
  },
  metaCell: {
    width: "48%",
    marginBottom: 2,
  },
  metaLabel: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    color: COLORS.muted,
    textTransform: "uppercase",
  },
  metaValue: {
    fontSize: 8.2,
    color: COLORS.text,
    marginTop: 1,
  },
  warningBox: {
    backgroundColor: COLORS.surfaceWarn,
    borderWidth: 0.75,
    borderColor: "#E4C590",
    borderRadius: 4,
    padding: 7,
    marginBottom: 8,
  },
  infoBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 0.75,
    borderColor: COLORS.border,
    borderRadius: 4,
    padding: 7,
    marginBottom: 8,
  },
  noticeTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    color: COLORS.text,
    marginBottom: 2,
  },
  noticeBody: {
    fontSize: 7.8,
    color: COLORS.textSecondary,
    lineHeight: 1.35,
  },
  section: {
    marginTop: 10,
    marginBottom: 4,
  },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    color: COLORS.primary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.primary,
    paddingBottom: 3,
    marginBottom: 6,
  },
  sectionSubtitle: {
    fontSize: 7.5,
    color: COLORS.muted,
    marginBottom: 5,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  kpiCard: {
    width: "31.8%",
    backgroundColor: COLORS.surface,
    borderWidth: 0.75,
    borderColor: COLORS.border,
    borderRadius: 4,
    padding: 7,
  },
  kpiCardHighlight: {
    width: "31.8%",
    backgroundColor: COLORS.surfaceGreen,
    borderWidth: 0.75,
    borderColor: COLORS.primary,
    borderRadius: 4,
    padding: 7,
  },
  kpiLabel: {
    fontFamily: "Helvetica-Bold",
    fontSize: 6.8,
    color: COLORS.muted,
    textTransform: "uppercase",
  },
  kpiValue: {
    fontSize: 10.5,
    color: COLORS.text,
    marginTop: 2,
  },
  kpiValueGreen: {
    fontSize: 10.5,
    color: COLORS.success,
    marginTop: 2,
  },
  kpiValueRed: {
    fontSize: 10.5,
    color: COLORS.destructive,
    marginTop: 2,
  },
  kpiMeta: {
    fontSize: 7,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  table: {
    marginBottom: 6,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderTopWidth: 0.75,
    borderLeftWidth: 0.75,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: COLORS.borderStrong,
    paddingVertical: 5,
    paddingHorizontal: 5,
  },
  tableHeaderText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.2,
    color: COLORS.text,
  },
  tableRow: {
    flexDirection: "row",
    borderLeftWidth: 0.75,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.5,
    borderColor: COLORS.border,
    paddingVertical: 4.5,
    paddingHorizontal: 5,
  },
  tableRowAlt: {
    flexDirection: "row",
    backgroundColor: "#FAFBFB",
    borderLeftWidth: 0.75,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.5,
    borderColor: COLORS.border,
    paddingVertical: 4.5,
    paddingHorizontal: 5,
  },
  cell: {
    fontSize: 7.5,
    color: COLORS.text,
    paddingRight: 4,
  },
  cellMuted: {
    fontSize: 7,
    color: COLORS.muted,
    paddingRight: 4,
  },
  cellRight: {
    fontSize: 7.5,
    color: COLORS.text,
    textAlign: "right",
    paddingLeft: 3,
  },
  cellRightGreen: {
    fontSize: 7.5,
    color: COLORS.success,
    textAlign: "right",
    paddingLeft: 3,
  },
  cellRightRed: {
    fontSize: 7.5,
    color: COLORS.destructive,
    textAlign: "right",
    paddingLeft: 3,
  },
  emptyNote: {
    fontSize: 8,
    color: COLORS.muted,
    backgroundColor: COLORS.surface,
    borderWidth: 0.5,
    borderColor: COLORS.border,
    borderRadius: 3,
    padding: 8,
  },
});

function formatPeriodDisplay(fromDate: string, toDate: string): string {
  if (fromDate === toDate) {
    return `${formatBusinessDate(fromDate)} (IST)`;
  }
  return `${formatBusinessDate(fromDate)} to ${formatBusinessDate(toDate)} (IST)`;
}

function detailLevelLabel(level: ReportData["configuration"]["detailLevel"]): string {
  switch (level) {
    case "summary_only":
      return "Summary Only";
    case "detailed_only":
      return "Detailed Transactions";
    case "summary_and_details":
      return "Summary + Detailed Transactions";
  }
}

export function createReportPdfElement(
  report: ReportData
): React.ReactElement<DocumentProps> {
  return <ReportPdfDocument report={report} /> as React.ReactElement<DocumentProps>;
}

export function ReportPdfDocument({ report }: { report: ReportData }) {
  const selected = new Set<ReportSectionId>(report.configuration.selectedSections);
  const periodLabel = formatPeriodDisplay(
    report.resolvedFromDate,
    report.resolvedToDate
  );

  return (
    <Document
      title={pdfText(`CashTrack - ${report.reportTitle}`)}
      author={pdfText(report.generatedByAdminName)}
      subject={pdfText(`Financial report for ${periodLabel}`)}
    >
      <Page size="A4" style={styles.page}>
        {/* Fixed Repeating Running Header */}
        <View style={styles.runningHeader} fixed>
          <Text style={styles.runningHeaderLeft}>
            {pdfText(`CashTrack · ${report.reportTitle}`)}
          </Text>
          <Text style={styles.runningHeaderRight}>
            {pdfText(periodLabel)}
          </Text>
        </View>

        {/* Fixed Repeating Running Footer */}
        <View style={styles.runningFooter} fixed>
          <Text style={styles.footerText}>
            Internal Cash Counter Report · Demo Data (Not for Tax or Statutory Audit)
          </Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} of ${totalPages}`
            }
          />
        </View>

        {/* Report Identification Block */}
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandEyebrow}>
                CashTrack · Shared Physical Cash Counter
              </Text>
              <Text style={styles.reportTitle}>
                {pdfText(report.reportTitle)}
              </Text>
            </View>
            <Text style={styles.demoBadge}>INTERNAL DEMO REPORT</Text>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaCell}>
              <Text style={styles.metaLabel}>Reporting Period</Text>
              <Text style={styles.metaValue}>{pdfText(periodLabel)}</Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.metaLabel}>Generated (IST)</Text>
              <Text style={styles.metaValue}>
                {pdfText(formatDateTimeIST(report.generatedAt))}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.metaLabel}>Generated By</Text>
              <Text style={styles.metaValue}>
                {pdfText(`${report.generatedByAdminName} (Owner / Admin)`)}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.metaLabel}>Detail Level</Text>
              <Text style={styles.metaValue}>
                {detailLevelLabel(report.configuration.detailLevel)}
              </Text>
            </View>
            <View style={{ width: "100%", marginTop: 2 }}>
              <Text style={styles.metaLabel}>Applied Filters</Text>
              <Text style={styles.metaValue}>
                {pdfText(
                  `Department: ${report.appliedFilterLabels.department}  |  Category: ${report.appliedFilterLabels.category}  |  Staff: ${report.appliedFilterLabels.staff}  |  Type: ${report.appliedFilterLabels.transactionType}`
                )}
              </Text>
            </View>
          </View>
        </View>

        {/* Operational / Coverage Warnings */}
        {report.warnings.map((w, idx) => (
          <View
            key={`${w.code}_${idx}`}
            style={w.severity === "warning" ? styles.warningBox : styles.infoBox}
            wrap={false}
          >
            <Text style={styles.noticeTitle}>{pdfText(w.title)}</Text>
            <Text style={styles.noticeBody}>{pdfText(w.message)}</Text>
          </View>
        ))}

        {/* 1. Global Financial Summary */}
        {selected.has("global_financial_summary") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={50}>
              Global Financial Summary (Shared Physical Counter — Unfiltered)
            </Text>
            <Text style={styles.sectionSubtitle}>
              Formula: Period Ending = Period Opening + Cash In - Expenses - Handover + Signed Adjustments
            </Text>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Period Opening Balance</Text>
                <Text style={styles.kpiValue}>
                  {report.globalSummary.periodOpeningAvailable
                    ? pdfINR(report.globalSummary.periodOpeningBalancePaise)
                    : "Unavailable"}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.globalSummary.periodOpeningAvailable
                    ? report.globalSummary.isProvisionalOpening
                      ? "Provisional carry-forward"
                      : "Authoritative opening"
                    : "Before ledger coverage"}
                </Text>
              </View>

              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Global Cash In</Text>
                <Text style={styles.kpiValueGreen}>
                  {pdfINR(report.globalSummary.globalCashInPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.globalSummary.globalCashInCount} effective txn(s)
                </Text>
              </View>

              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Global Expenses</Text>
                <Text style={styles.kpiValueRed}>
                  {pdfINR(report.globalSummary.globalExpensePaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.globalSummary.globalExpenseCount} effective txn(s)
                </Text>
              </View>

              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Global Handover</Text>
                <Text style={styles.kpiValueRed}>
                  {pdfINR(report.globalSummary.globalHandoverPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.globalSummary.globalHandoverCount} transfer(s) to Owner
                </Text>
              </View>

              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Global Signed Adjustments</Text>
                <Text style={styles.kpiValue}>
                  {pdfINR(report.globalSummary.globalSignedAdjustmentsPaise, {
                    showPlus: true,
                  })}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.globalSummary.globalAdjustmentCount} closing variance(s)
                </Text>
              </View>

              <View style={styles.kpiCardHighlight} wrap={false}>
                <Text style={styles.kpiLabel}>
                  {pdfText(report.globalSummary.periodEndingLabel)}
                </Text>
                <Text style={styles.kpiValueGreen}>
                  {report.globalSummary.periodEndingAvailable
                    ? pdfINR(report.globalSummary.periodEndingBalancePaise)
                    : "Unavailable"}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.globalSummary.isEndingVerified
                    ? "Verified & Locked"
                    : report.globalSummary.periodEndingAvailable
                      ? "Unverified / Provisional"
                      : "Coverage gap"}
                </Text>
              </View>
            </View>

            {report.filteredSummary.hasActiveFilters ? (
              <View style={styles.infoBox} wrap={false}>
                <Text style={styles.noticeTitle}>
                  Filtered Activity Totals (Distinct from Global Shared Balance)
                </Text>
                <Text style={styles.noticeBody}>
                  {pdfText(
                    `Effective Cash In: ${pdfINR(report.filteredSummary.cashInTotalPaise)} (${report.filteredSummary.cashInCount})  |  Expenses: ${pdfINR(report.filteredSummary.expenseTotalPaise)} (${report.filteredSummary.expenseCount})  |  Net Activity (not cash balance): ${pdfINR(report.filteredSummary.netActivityPaise, { showPlus: true })}`
                  )}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 2. Cash In Summary */}
        {selected.has("cash_in_summary") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={45}>
              Cash In Summary {report.filteredSummary.hasActiveFilters ? "(Filtered)" : ""}
            </Text>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Effective Cash In</Text>
                <Text style={styles.kpiValueGreen}>
                  {pdfINR(report.filteredSummary.cashInTotalPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.filteredSummary.cashInCount} effective transaction(s)
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Individual Collections</Text>
                <Text style={styles.kpiValue}>
                  {pdfINR(report.filteredSummary.cashInIndividualTotalPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.filteredSummary.cashInIndividualCount} ledger entry(s)
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Consolidated Pharmacy Batches</Text>
                <Text style={styles.kpiValue}>
                  {pdfINR(report.filteredSummary.cashInConsolidatedTotalPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {`${report.filteredSummary.cashInConsolidatedCount} batch(es) · ${report.filteredSummary.consolidatedSalesCount} reported sales`}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 3. Expense Summary */}
        {selected.has("expense_summary") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={45}>
              Expense Summary {report.filteredSummary.hasActiveFilters ? "(Filtered)" : ""}
            </Text>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Effective Expenses</Text>
                <Text style={styles.kpiValueRed}>
                  {pdfINR(report.filteredSummary.expenseTotalPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.filteredSummary.expenseCount} effective expense(s)
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Closing Shortages</Text>
                <Text style={styles.kpiValue}>Excluded</Text>
                <Text style={styles.kpiMeta}>
                  Reported separately as signed adjustments
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Receipt Images</Text>
                <Text style={styles.kpiValue}>Reference Only</Text>
                <Text style={styles.kpiMeta}>
                  Availability unverified. Check History.
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 4. Handover Summary */}
        {selected.has("handover_summary") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={45}>
              Cash Handover Summary
            </Text>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Effective Handover Total</Text>
                <Text style={styles.kpiValueRed}>
                  {pdfINR(report.filteredSummary.handoverTotalPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.filteredSummary.handoverCount} confirmed transfer(s)
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Classification</Text>
                <Text style={styles.kpiValue}>Owner Transfer</Text>
                <Text style={styles.kpiMeta}>
                  Not counted as an ordinary expense
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Global Shared Handovers</Text>
                <Text style={styles.kpiValue}>
                  {pdfINR(report.globalSummary.globalHandoverPaise)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {report.globalSummary.globalHandoverCount} total in period
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 5. Department Breakdown */}
        {selected.has("department_breakdown") ? (
          <View style={styles.section} wrap={report.departmentSummaries.length > 8}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Department Summary (Net Activity — Not Independent Cash Balances)
            </Text>
            {report.departmentSummaries.length === 0 ? (
              <Text style={styles.emptyNote}>
                No department activity matched the selected filters.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "28%" }]}>
                    Department
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "18%", textAlign: "right" },
                    ]}
                  >
                    Cash In
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "10%", textAlign: "right" },
                    ]}
                  >
                    In Ct
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "18%", textAlign: "right" },
                    ]}
                  >
                    Expenses
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "10%", textAlign: "right" },
                    ]}
                  >
                    Exp Ct
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "16%", textAlign: "right" },
                    ]}
                  >
                    Net Activity
                  </Text>
                </View>
                {report.departmentSummaries.map((d, i) => (
                  <View
                    key={d.departmentId}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <Text style={[styles.cell, { width: "28%" }]}>
                      {pdfText(d.departmentName)}
                    </Text>
                    <Text style={[styles.cellRightGreen, { width: "18%" }]}>
                      {pdfINR(d.cashInTotalPaise)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "10%" }]}>
                      {String(d.cashInCount)}
                    </Text>
                    <Text style={[styles.cellRightRed, { width: "18%" }]}>
                      {pdfINR(d.expenseTotalPaise)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "10%" }]}>
                      {String(d.expenseCount)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "16%" }]}>
                      {pdfINR(d.netActivityPaise, { showPlus: true })}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 6. Category Breakdown */}
        {selected.has("category_breakdown") ? (
          <View style={styles.section} wrap={report.categorySummaries.length > 10}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Category Breakdown
            </Text>
            {report.categorySummaries.length === 0 ? (
              <Text style={styles.emptyNote}>
                No category activity matched the selected filters.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "24%" }]}>
                    Category
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "20%" }]}>
                    Department
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "14%" }]}>
                    Type
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "15%", textAlign: "right" },
                    ]}
                  >
                    Cash In
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "15%", textAlign: "right" },
                    ]}
                  >
                    Expenses
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "12%", textAlign: "right" },
                    ]}
                  >
                    Tx / Sales
                  </Text>
                </View>
                {report.categorySummaries.map((c, i) => (
                  <View
                    key={c.categoryId}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <Text style={[styles.cell, { width: "24%" }]}>
                      {pdfText(
                        c.isProvisional
                          ? `${c.categoryName} (Prov.)`
                          : c.categoryName
                      )}
                    </Text>
                    <Text style={[styles.cellMuted, { width: "20%" }]}>
                      {pdfText(c.departmentName)}
                    </Text>
                    <Text style={[styles.cellMuted, { width: "14%" }]}>
                      {pdfText(c.classificationLabel)}
                    </Text>
                    <Text style={[styles.cellRightGreen, { width: "15%" }]}>
                      {pdfINR(c.cashInTotalPaise)}
                    </Text>
                    <Text style={[styles.cellRightRed, { width: "15%" }]}>
                      {pdfINR(c.expenseTotalPaise)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "12%" }]}>
                      {c.consolidatedSalesCount > 0
                        ? `${c.cashInCount + c.expenseCount} (${c.consolidatedSalesCount}s)`
                        : String(c.cashInCount + c.expenseCount)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 7. Staff Breakdown */}
        {selected.has("staff_breakdown") ? (
          <View style={styles.section} wrap={report.staffSummaries.length > 8}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Staff Summary (Original Attribution Preserved — Not Cash Balances)
            </Text>
            {report.staffSummaries.length === 0 ? (
              <Text style={styles.emptyNote}>
                No Staff activity matched the selected filters.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "24%" }]}>
                    Staff Member
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "22%" }]}>
                    Department
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "16%", textAlign: "right" },
                    ]}
                  >
                    Cash In
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "16%", textAlign: "right" },
                    ]}
                  >
                    Expenses
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "8%", textAlign: "right" },
                    ]}
                  >
                    Tx
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "14%", textAlign: "right" },
                    ]}
                  >
                    Net Activity
                  </Text>
                </View>
                {report.staffSummaries.map((s, i) => (
                  <View
                    key={s.userId}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <Text style={[styles.cell, { width: "24%" }]}>
                      {pdfText(s.staffName)}
                    </Text>
                    <Text style={[styles.cellMuted, { width: "22%" }]}>
                      {pdfText(s.departmentName)}
                    </Text>
                    <Text style={[styles.cellRightGreen, { width: "16%" }]}>
                      {pdfINR(s.cashInTotalPaise)}
                    </Text>
                    <Text style={[styles.cellRightRed, { width: "16%" }]}>
                      {pdfINR(s.expenseTotalPaise)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "8%" }]}>
                      {String(s.cashInCount + s.expenseCount)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "14%" }]}>
                      {pdfINR(s.netActivityPaise, { showPlus: true })}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 8. Daily Closing & Balance Movement */}
        {selected.has("daily_closing_details") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Daily Closing &amp; Shared Counter Movement
            </Text>
            {report.missingClosingDatesCount > 0 ? (
              <Text style={styles.sectionSubtitle}>
                {`${report.missingClosingDatesCount} date(s) in range have no recorded ledger activity or closing record.`}
              </Text>
            ) : null}
            {report.closingRows.length === 0 ? (
              <Text style={styles.emptyNote}>
                No closing records or counter activity found for dates in this range.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "11%" }]}>
                    Date
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "11%", textAlign: "right" },
                    ]}
                  >
                    Opening
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "10%", textAlign: "right" },
                    ]}
                  >
                    Cash In
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "10%", textAlign: "right" },
                    ]}
                  >
                    Exp + HO
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "11%", textAlign: "right" },
                    ]}
                  >
                    Expected
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "10%", textAlign: "right" },
                    ]}
                  >
                    Submitted
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "10%", textAlign: "right" },
                    ]}
                  >
                    Verified
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "9%", textAlign: "right" },
                    ]}
                  >
                    Adj
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "18%", textAlign: "right" },
                    ]}
                  >
                    Status / Final
                  </Text>
                </View>
                {report.closingRows.map((c, i) => (
                  <View
                    key={c.businessDate}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <Text style={[styles.cell, { width: "11%" }]}>
                      {pdfText(formatBusinessDate(c.businessDate))}
                    </Text>
                    <Text style={[styles.cellRight, { width: "11%" }]}>
                      {c.openingBalanceAvailable
                        ? pdfINR(c.openingBalancePaise)
                        : "N/A"}
                    </Text>
                    <Text style={[styles.cellRightGreen, { width: "10%" }]}>
                      {pdfINR(c.cashInPaise)}
                    </Text>
                    <Text style={[styles.cellRightRed, { width: "10%" }]}>
                      {pdfINR(c.expensePaise + c.handoverPaise)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "11%" }]}>
                      {c.expectedBeforeAdjustmentPaise !== null
                        ? pdfINR(c.expectedBeforeAdjustmentPaise)
                        : "N/A"}
                    </Text>
                    <Text style={[styles.cellRight, { width: "10%" }]}>
                      {c.submittedCountPaise !== null
                        ? pdfINR(c.submittedCountPaise)
                        : "—"}
                    </Text>
                    <Text style={[styles.cellRightGreen, { width: "10%" }]}>
                      {c.verifiedCountPaise !== null
                        ? pdfINR(c.verifiedCountPaise)
                        : "—"}
                    </Text>
                    <Text style={[styles.cellRight, { width: "9%" }]}>
                      {c.closingAdjustmentPaise !== null
                        ? pdfINR(c.closingAdjustmentPaise, { showPlus: true })
                        : "—"}
                    </Text>
                    <View style={{ width: "18%", alignItems: "flex-end" }}>
                      <Text style={styles.cellRight}>
                        {c.finalVerifiedBalancePaise !== null
                          ? pdfINR(c.finalVerifiedBalancePaise)
                          : c.endingLedgerBalancePaise !== null
                            ? `${pdfINR(c.endingLedgerBalancePaise)} (Exp.)`
                            : "N/A"}
                      </Text>
                      <Text style={[styles.cellMuted, { textAlign: "right", paddingRight: 0 }]}>
                        {pdfText(c.statusLabel)}
                      </Text>
                      {c.submittedByName ? <Text style={styles.cellMuted}>{pdfText("Sub: " + c.submittedByName)}</Text> : null}
                      {c.verifiedByName ? <Text style={styles.cellMuted}>{pdfText("Ver: " + c.verifiedByName)}</Text> : null}
                      {c.lockedAt ? <Text style={styles.cellMuted}>{pdfText(formatDateTimeIST(c.lockedAt))}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 9. Signed Adjustments */}
        {selected.has("signed_adjustments") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Signed Closing Adjustments (Excluded from Expenses &amp; Cash In)
            </Text>
            {report.adjustmentRows.length === 0 ? (
              <Text style={styles.emptyNote}>
                No signed closing adjustments recorded in this period.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "15%" }]}>
                    Reference
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "14%" }]}>
                    Business Date
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "17%" }]}>
                    Linked Closing
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "16%" }]}>
                    Admin Actor
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "23%" }]}>
                    Reason
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "15%", textAlign: "right" },
                    ]}
                  >
                    Signed Amount
                  </Text>
                </View>
                {report.adjustmentRows.map((a, i) => (
                  <View
                    key={a.id}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <Text style={[styles.cell, { width: "15%" }]}>
                      {pdfText(a.referenceCode)}
                    </Text>
                    <Text style={[styles.cell, { width: "14%" }]}>
                      {pdfText(formatBusinessDate(a.businessDate))}
                    </Text>
                    <Text style={[styles.cellMuted, { width: "17%" }]}>
                      {pdfText(a.linkedClosingId ?? "—")}
                    </Text>
                    <Text style={[styles.cell, { width: "16%" }]}>
                      {pdfText(a.actorName)}
                    </Text>
                    <Text style={[styles.cellMuted, { width: "23%" }]}>
                      {pdfText(a.adjustmentReason ?? a.remarks ?? "—")}
                    </Text>
                    <Text
                      style={[
                        a.amountPaise >= 0
                          ? styles.cellRightGreen
                          : styles.cellRightRed,
                        { width: "15%" },
                      ]}
                    >
                      {pdfINR(a.amountPaise, { showPlus: true })}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 10. Correction Summary */}
        {selected.has("correction_summary") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={45}>
              Correction &amp; Request Summary (Audit Impact Only)
            </Text>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Committed Corrections</Text>
                <Text style={styles.kpiValue}>
                  {String(report.correctionSummary.committedOperationCount)}
                </Text>
                <Text style={styles.kpiMeta}>
                  {`${report.correctionSummary.reversalAndReplacementCount} replacement · ${report.correctionSummary.reversalOnlyCount} reversal-only`}
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Net Correction Impact</Text>
                <Text style={styles.kpiValue}>
                  {pdfINR(report.correctionSummary.totalNetBalanceDeltaPaise, {
                    showPlus: true,
                  })}
                </Text>
                <Text style={styles.kpiMeta}>
                  Already reflected in effective totals
                </Text>
              </View>
              <View style={styles.kpiCard} wrap={false}>
                <Text style={styles.kpiLabel}>Uncommitted Requests</Text>
                <Text style={styles.kpiValue}>
                  {`${report.correctionSummary.pendingRequestCount} Pending · ${report.correctionSummary.rejectedRequestCount} Rejected`}
                </Text>
                <Text style={styles.kpiMeta}>
                  Zero impact on financial totals
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 11. Detailed Cash In Transactions */}
        {selected.has("cash_in_details") ? (
          // Keep the first transaction off the summary page in a full report.
          // A long table remains splittable, with fixed column labels on continuations.
          <View style={styles.section}
            break={report.cashInRows.length > 0 && selected.has("correction_summary") &&
              selected.has("daily_closing_details") && selected.has("staff_breakdown")}
            wrap={report.cashInRows.length > 1}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Cash In Transactions ({report.cashInRows.length})
            </Text>
            {report.cashInRows.length === 0 ? (
              <Text style={styles.emptyNote}>
                No effective Cash In transactions matched the selected filters.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "13%" }]}>
                    Ref
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "15%" }]}>
                    Date / Time
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "16%" }]}>
                    Actor
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "19%" }]}>
                    Dept / Category
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "23%" }]}>
                    Customer / Batch Ref
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "14%", textAlign: "right" },
                    ]}
                  >
                    Amount
                  </Text>
                </View>
                {report.cashInRows.map((tx, i) => (
                  <View
                    key={tx.id}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <View style={{ width: "13%" }}>
                      <Text style={styles.cell}>{pdfText(tx.referenceCode)}</Text>
                      {tx.entryRole === "replacement" ? (
                        <Text style={styles.cellMuted}>
                          {pdfText(`Repl. ${tx.replacesReferenceCode ?? ""}`)}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ width: "15%" }}>
                      <Text style={styles.cell}>
                        {pdfText(formatBusinessDate(tx.businessDate))}
                      </Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(reportRecordingTime(tx))}
                      </Text>
                    </View>
                    <Text style={[styles.cell, { width: "16%" }]}>
                      {pdfText(tx.actorName)}
                    </Text>
                    <View style={{ width: "19%" }}>
                      <Text style={styles.cell}>{pdfText(tx.categoryName)}</Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(tx.departmentName)}
                      </Text>
                    </View>
                    <View style={{ width: "23%" }}>
                      <Text style={styles.cell}>
                        {pdfText(
                          tx.collectionMode === "consolidated"
                            ? `Batch: ${tx.consolidatedReference ?? "—"}`
                            : tx.customerName ?? "—"
                        )}
                      </Text>
                      {tx.collectionMode === "consolidated" &&
                      typeof tx.salesCount === "number" ? (
                        <Text style={styles.cellMuted}>
                          {`${tx.salesCount} reported sale(s)`}
                        </Text>
                      ) : null}
                      {tx.remarks ? (
                        <Text style={styles.cellMuted}>{pdfText(tx.remarks)}</Text>
                      ) : null}
                    </View>
                    <Text style={[styles.cellRightGreen, { width: "14%" }]}>
                      {pdfINR(tx.amountPaise)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 12. Detailed Expense Transactions */}
        {selected.has("expense_details") ? (
          <View style={styles.section} wrap={report.expenseRows.length > 4}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Expense Transactions ({report.expenseRows.length})
            </Text>
            {report.expenseRows.length === 0 ? (
              <Text style={styles.emptyNote}>
                No effective Expense transactions matched the selected filters.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "13%" }]}>
                    Ref
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "15%" }]}>
                    Date / Time
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "15%" }]}>
                    Actor
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "17%" }]}>
                    Category
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "26%" }]}>
                    Purpose / Recipient / Receipt
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "14%", textAlign: "right" },
                    ]}
                  >
                    Amount
                  </Text>
                </View>
                {report.expenseRows.map((tx, i) => (
                  <View
                    key={tx.id}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <View style={{ width: "13%" }}>
                      <Text style={styles.cell}>{pdfText(tx.referenceCode)}</Text>
                      {tx.entryRole === "replacement" ? (
                        <Text style={styles.cellMuted}>
                          {pdfText(`Repl. ${tx.replacesReferenceCode ?? ""}`)}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ width: "15%" }}>
                      <Text style={styles.cell}>
                        {pdfText(formatBusinessDate(tx.businessDate))}
                      </Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(reportRecordingTime(tx))}
                      </Text>
                    </View>
                    <Text style={[styles.cell, { width: "15%" }]}>
                      {pdfText(tx.actorName)}
                    </Text>
                    <View style={{ width: "17%" }}>
                      <Text style={styles.cell}>{pdfText(tx.categoryName)}</Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(tx.departmentName)}
                      </Text>
                    </View>
                    <View style={{ width: "26%" }}>
                      <Text style={styles.cell}>
                        {pdfText(tx.purpose ?? "—")}
                      </Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(
                          [
                            tx.recipient ? `To: ${tx.recipient}` : null,
                            tx.hasReceipt ? "Receipt reference (unverified)" : "No receipt reference",
                            tx.remarks,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        )}
                      </Text>
                    </View>
                    <Text style={[styles.cellRightRed, { width: "14%" }]}>
                      {pdfINR(tx.amountPaise)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 13. Detailed Handover Transactions */}
        {selected.has("handover_details") ? (
          <View style={styles.section} wrap={report.handoverRows.length > 4}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Cash Handover Transactions ({report.handoverRows.length})
            </Text>
            {report.handoverRows.length === 0 ? (
              <Text style={styles.emptyNote}>
                No effective Handover transactions matched the selected filters.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "13%" }]}>
                    Ref
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "15%" }]}>
                    Date / Time
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "15%" }]}>
                    Transfer Type
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "21%" }]}>
                    Source Attribution
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "22%" }]}>
                    Confirmed By / Remarks
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "14%", textAlign: "right" },
                    ]}
                  >
                    Amount
                  </Text>
                </View>
                {report.handoverRows.map((tx, i) => (
                  <View
                    key={tx.id}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <Text style={[styles.cell, { width: "13%" }]}>
                      {pdfText(tx.referenceCode)}
                    </Text>
                    <View style={{ width: "15%" }}>
                      <Text style={styles.cell}>
                        {pdfText(formatBusinessDate(tx.businessDate))}
                      </Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(reportRecordingTime(tx))}
                      </Text>
                    </View>
                    <Text style={[styles.cell, { width: "15%" }]}>
                      {pdfText(tx.handoverTransferLabel ?? "Recorded Transfer")}
                    </Text>
                    <Text style={[styles.cell, { width: "21%" }]}>
                      {pdfText(tx.sourceReference ?? "Source not recorded")}
                    </Text>
                    <View style={{ width: "22%" }}>
                      <Text style={styles.cell}>
                        {pdfText(tx.receivedByName ?? tx.actorName)}
                      </Text>
                      {tx.remarks ? (
                        <Text style={styles.cellMuted}>{pdfText(tx.remarks)}</Text>
                      ) : null}
                    </View>
                    <Text style={[styles.cellRightRed, { width: "14%" }]}>
                      {pdfINR(tx.amountPaise)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 14. Correction Audit Details */}
        {selected.has("correction_audit_details") ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} minPresenceAhead={140}>
              Correction Audit Details ({report.correctionRows.length} committed)
            </Text>
            {report.correctionRows.length === 0 ? (
              <Text style={styles.emptyNote}>
                No committed correction operations in the selected range.
              </Text>
            ) : (
              <View style={styles.table}>
                <View style={styles.tableHeader} fixed minPresenceAhead={55}>
                  <Text style={[styles.tableHeaderText, { width: "14%" }]}>
                    Corr Ref
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "17%" }]}>
                    Original / Linked
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "17%" }]}>
                    Amounts
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "17%" }]}>
                    Admin / Time
                  </Text>
                  <Text style={[styles.tableHeaderText, { width: "23%" }]}>
                    Reason
                  </Text>
                  <Text
                    style={[
                      styles.tableHeaderText,
                      { width: "12%", textAlign: "right" },
                    ]}
                  >
                    Net Impact
                  </Text>
                </View>
                {report.correctionRows.map((c, i) => (
                  <View
                    key={c.operationId}
                    style={i % 2 === 1 ? styles.tableRowAlt : styles.tableRow}
                    wrap={false}
                  >
                    <View style={{ width: "14%" }}>
                      <Text style={styles.cell}>{pdfText(c.referenceCode)}</Text>
                      <Text style={styles.cellMuted}>
                        {c.kind === "reversal_only" ? "Reversal-Only" : "Repl."}
                      </Text>
                    </View>
                    <View style={{ width: "17%" }}>
                      <Text style={styles.cell}>
                        {pdfText(
                          `${c.originalTransactionRef} (${formatBusinessDate(c.originalBusinessDate)})`
                        )}
                      </Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(
                          c.replacementTransactionRef
                            ? `${c.reversalTransactionRef} / ${c.replacementTransactionRef}`
                            : c.reversalTransactionRef
                        )}
                      </Text>
                    </View>
                    <Text style={[styles.cell, { width: "17%" }]}>
                      {pdfText(
                        c.correctedAmountPaise !== null
                          ? `${pdfINR(c.originalAmountPaise)} -> ${pdfINR(c.correctedAmountPaise)}`
                          : `${pdfINR(c.originalAmountPaise)} -> ₹0.00`
                      )}
                    </Text>
                    <View style={{ width: "17%" }}>
                      <Text style={styles.cell}>
                        {pdfText(c.correctingAdminName)}
                      </Text>
                      <Text style={styles.cellMuted}>
                        {pdfText(formatDateTimeIST(c.correctionTimestamp))}
                      </Text>
                    </View>
                    <Text style={[styles.cellMuted, { width: "23%" }]}>
                      {pdfText(c.reason)}
                    </Text>
                    <Text style={[styles.cellRight, { width: "12%" }]}>
                      {pdfINR(c.netBalanceDeltaPaise, { showPlus: true })}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {report.uncommittedCorrectionRequests.length > 0 ? (
              <View style={[styles.infoBox, { marginTop: 4 }]} wrap={false}>
                <Text style={styles.noticeTitle}>
                  Uncommitted Correction Requests (Not Applied to Totals)
                </Text>
                {report.uncommittedCorrectionRequests.map((req) => (
                  <Text key={req.requestId} style={styles.noticeBody}>
                    {pdfText(
                      `• ${req.referenceCode} (${req.originalTransactionRef}, ${req.status.toUpperCase()}) by ${req.requestedByName}: ${req.reason}`
                    )}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </Page>
    </Document>
  );
}
