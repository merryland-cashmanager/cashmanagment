import { formatDateTimeIST, formatTimeIST, getCurrentBusinessDateIST } from "@shared/utils/dates";
import type {
  ReportConfiguration,
  ReportDetailLevel,
  ReportPreset,
  ReportSectionId,
  ReportTransactionRow,
  ReportType,
} from "@shared/types/report";

export const REPORT_PDF_MAX_DETAIL_ROWS = 500;
/** About 3 MB. The host refuses to send answers over 4.5 MB. */
export const REPORT_MAX_DETAIL_ROWS = 5000;

export const REPORT_PRESETS: readonly ReportPreset[] = [
  {
    id: "complete_financial",
    label: "Complete Financial Report",
    shortLabel: "Complete",
    description:
      "Full shared counter reconciliation, inflows, outflows, handovers, signed adjustments, department/category/staff summaries, closing status, and corrections.",
    defaultDetailLevel: "summary_and_details",
    defaultTransactionType: "all",
    defaultSummarySections: [
      "global_financial_summary",
      "cash_in_summary",
      "expense_summary",
      "handover_summary",
      "signed_adjustments",
      "department_breakdown",
      "category_breakdown",
      "staff_breakdown",
      "daily_closing_details",
      "correction_summary",
    ],
    defaultDetailSections: [
      "cash_in_details",
      "expense_details",
      "handover_details",
    ],
  },
  {
    id: "cash_collection",
    label: "Cash Collection Report",
    shortLabel: "Collections",
    description:
      "Effective Cash In totals, individual vs consolidated Pharmacy batches, reported sales counts, and department/category/staff collection breakdowns.",
    defaultDetailLevel: "summary_and_details",
    defaultTransactionType: "cash_in",
    defaultSummarySections: [
      "cash_in_summary",
      "department_breakdown",
      "category_breakdown",
      "staff_breakdown",
    ],
    defaultDetailSections: ["cash_in_details"],
  },
  {
    id: "expense",
    label: "Expense Report",
    shortLabel: "Expenses",
    description:
      "Effective cash expenses, purpose, recipient, receipt reference indicators, and category/staff breakdowns without closing shortages.",
    defaultDetailLevel: "summary_and_details",
    defaultTransactionType: "expense",
    defaultSummarySections: [
      "expense_summary",
      "department_breakdown",
      "category_breakdown",
      "staff_breakdown",
    ],
    defaultDetailSections: ["expense_details"],
  },
  {
    id: "balance_on_hand",
    label: "Balance on Hand Report",
    shortLabel: "Balance",
    description:
      "Authoritative shared physical counter opening, global movements, signed adjustments, daily movement table, and ending balance.",
    defaultDetailLevel: "summary_only",
    defaultTransactionType: "all",
    defaultSummarySections: [
      "global_financial_summary",
      "signed_adjustments",
      "daily_closing_details",
    ],
    defaultDetailSections: [],
  },
  {
    id: "handover",
    label: "Cash Handover Report",
    shortLabel: "Handovers",
    description:
      "Owner cash handover transfers, full/partial transfer classification, source attribution, confirming Admin, and remarks.",
    defaultDetailLevel: "summary_and_details",
    defaultTransactionType: "handover",
    defaultSummarySections: ["handover_summary"],
    defaultDetailSections: ["handover_details"],
  },
  {
    id: "department",
    label: "Department-wise Report",
    shortLabel: "Departments",
    description:
      "Effective inflows, outflows, transaction counts, and net cash activity per department (distinct from physical counter balances).",
    defaultDetailLevel: "summary_only",
    defaultTransactionType: "all",
    defaultSummarySections: ["department_breakdown", "category_breakdown"],
    defaultDetailSections: ["cash_in_details", "expense_details"],
  },
  {
    id: "category",
    label: "Category-wise Report",
    shortLabel: "Categories",
    description:
      "Effective Cash In and Expense totals by category, transaction classification, provisional status, and consolidated sales count.",
    defaultDetailLevel: "summary_only",
    defaultTransactionType: "all",
    defaultSummarySections: ["category_breakdown"],
    defaultDetailSections: ["cash_in_details", "expense_details"],
  },
  {
    id: "staff",
    label: "Staff-wise Report",
    shortLabel: "Staff",
    description:
      "Effective Cash In and Expense activity attributed to each Staff member (preserving original Staff attribution across corrections).",
    defaultDetailLevel: "summary_only",
    defaultTransactionType: "all",
    defaultSummarySections: ["staff_breakdown"],
    defaultDetailSections: ["cash_in_details", "expense_details"],
  },
  {
    id: "daily_closing",
    label: "Daily Closing Report",
    shortLabel: "Daily Closing",
    description:
      "Daily closing reconciliation across the period: opening, expected cash, submitted & verified counts, variances, adjustments, and lock status.",
    defaultDetailLevel: "summary_only",
    defaultTransactionType: "all",
    defaultSummarySections: ["daily_closing_details", "signed_adjustments"],
    defaultDetailSections: [],
  },
  {
    id: "custom",
    label: "Custom Report",
    shortLabel: "Custom",
    description:
      "Select the exact combination of summary breakdowns, reconciliation tables, and detailed transaction sections you need.",
    defaultDetailLevel: "summary_and_details",
    defaultTransactionType: "all",
    defaultSummarySections: [
      "global_financial_summary",
      "department_breakdown",
      "daily_closing_details",
    ],
    defaultDetailSections: ["cash_in_details", "expense_details"],
  },
];

export interface ReportSectionDefinition {
  id: ReportSectionId;
  label: string;
  description: string;
  kind: "summary" | "hybrid" | "detail";
}

export const REPORT_SECTION_DEFINITIONS: readonly ReportSectionDefinition[] = [
  {
    id: "global_financial_summary",
    label: "Global Financial Summary",
    description:
      "Unfiltered shared counter opening, inflows, outflows, adjustments, and ending balance.",
    kind: "summary",
  },
  {
    id: "cash_in_summary",
    label: "Cash In Summary",
    description:
      "Effective Cash In total, Individual vs Consolidated breakdown, and reported sales count.",
    kind: "summary",
  },
  {
    id: "cash_in_details",
    label: "Cash In Details",
    description:
      "Detailed effective Cash In transaction rows with customer or consolidated batch reference.",
    kind: "detail",
  },
  {
    id: "expense_summary",
    label: "Expense Summary",
    description:
      "Effective Expense total and transaction count (excluding closing adjustments).",
    kind: "summary",
  },
  {
    id: "expense_details",
    label: "Expense Details",
    description:
      "Detailed effective Expense rows with purpose, recipient, and receipt indicator.",
    kind: "detail",
  },
  {
    id: "handover_summary",
    label: "Handover Summary",
    description:
      "Effective Cash Handover total and transfer count transferred to Owner.",
    kind: "summary",
  },
  {
    id: "handover_details",
    label: "Handover Details",
    description:
      "Detailed effective Handover rows with source attribution, confirming Admin, and remarks.",
    kind: "detail",
  },
  {
    id: "signed_adjustments",
    label: "Signed Adjustment Details",
    description:
      "Signed closing variance adjustments linked to verified daily closings.",
    kind: "hybrid",
  },
  {
    id: "department_breakdown",
    label: "Department Breakdown",
    description:
      "Effective Cash In, Expenses, counts, and Net Activity per department.",
    kind: "summary",
  },
  {
    id: "category_breakdown",
    label: "Category Breakdown",
    description:
      "Effective Cash In, Expenses, counts, and consolidated sales count per category.",
    kind: "summary",
  },
  {
    id: "staff_breakdown",
    label: "Staff Breakdown",
    description:
      "Effective Cash In, Expenses, counts, and Net Activity per Staff member.",
    kind: "summary",
  },
  {
    id: "daily_closing_details",
    label: "Daily Closing & Balance Movement",
    description:
      "Per-day opening, inflows, outflows, expected cash, submitted/verified counts, and status.",
    kind: "hybrid",
  },
  {
    id: "correction_summary",
    label: "Correction Summary",
    description:
      "Committed correction counts, uncommitted request counts, and net accounting impact.",
    kind: "summary",
  },
  {
    id: "correction_audit_details",
    label: "Correction Audit Details",
    description:
      "Linked reversal/replacement operations, original references, reasons, and Admin actors.",
    kind: "detail",
  },
];

export const DETAIL_ONLY_SECTION_SET = new Set<ReportSectionId>(
  REPORT_SECTION_DEFINITIONS.filter((s) => s.kind === "detail").map((s) => s.id)
);

export const DETAIL_CAPABLE_SECTION_SET = new Set<ReportSectionId>(
  REPORT_SECTION_DEFINITIONS.filter(
    (s) => s.kind === "detail" || s.kind === "hybrid"
  ).map((s) => s.id)
);

export const VALID_SECTION_ID_SET = new Set<ReportSectionId>(
  REPORT_SECTION_DEFINITIONS.map((s) => s.id)
);

export function getReportPresetById(reportType: ReportType): ReportPreset {
  return (
    REPORT_PRESETS.find((preset) => preset.id === reportType) ??
    REPORT_PRESETS[0]
  );
}

export function resolveSectionsForPresetAndDetailLevel(
  reportType: ReportType,
  detailLevel: ReportDetailLevel
): ReportSectionId[] {
  const preset = getReportPresetById(reportType);
  if (detailLevel === "summary_only") {
    return [...preset.defaultSummarySections];
  }
  if (detailLevel === "detailed_only") {
    if (preset.defaultDetailSections.length > 0) {
      return [...preset.defaultDetailSections];
    }
    // Presets focused on daily closings / balance on hand keep their reconciliation tables
    const hybrid = preset.defaultSummarySections.filter((s) =>
      DETAIL_CAPABLE_SECTION_SET.has(s)
    );
    return hybrid.length > 0
      ? hybrid
      : [...preset.defaultSummarySections];
  }
  return Array.from(
    new Set([...preset.defaultSummarySections, ...preset.defaultDetailSections])
  );
}

export function buildDefaultReportConfiguration(
  reportType: ReportType = "complete_financial"
): ReportConfiguration {
  const preset = getReportPresetById(reportType);
  const selectedSections = resolveSectionsForPresetAndDetailLevel(
    reportType,
    preset.defaultDetailLevel
  );
  return {
    reportType: preset.id,
    dateRange: {
      preset: "today",
      fromDate: "",
      toDate: "",
    },
    filters: {
      departmentId: "all",
      categoryId: "all",
      actorUserId: "all",
      transactionType: preset.defaultTransactionType,
    },
    detailLevel: preset.defaultDetailLevel,
    selectedSections,
  };
}

export function applyDetailLevelToSections(params: {
  reportType: ReportType;
  nextDetailLevel: ReportDetailLevel;
  currentSections: readonly ReportSectionId[];
}): ReportSectionId[] {
  const { reportType, nextDetailLevel, currentSections } = params;
  if (reportType !== "custom") {
    return resolveSectionsForPresetAndDetailLevel(reportType, nextDetailLevel);
  }
  if (nextDetailLevel === "summary_only") {
    const kept = currentSections.filter((s) => !DETAIL_ONLY_SECTION_SET.has(s));
    return kept.length > 0 ? kept : ["global_financial_summary"];
  }
  if (nextDetailLevel === "detailed_only") {
    const hasDetailCapable = currentSections.some((s) =>
      DETAIL_CAPABLE_SECTION_SET.has(s)
    );
    return hasDetailCapable
      ? [...currentSections]
      : Array.from(new Set([...currentSections, "cash_in_details", "expense_details"]));
  }
  return [...currentSections];
}

/**
 * Checks whether a Unicode code point is supported by the bundled Geist-Regular.ttf PDF font.
 * Replaces unsupported non-Latin characters cleanly to prevent missing-glyph boxes.
 */
export function isPdfSupportedCodePoint(cp: number): boolean {
  if (cp === 0x09 || cp === 0x0a || cp === 0x0d) return true;
  if (cp >= 0x20 && cp <= 0x7e) return true; // Basic Latin
  if (cp >= 0xa0 && cp <= 0x017f) return true; // Latin-1 Supplement & Latin Extended-A
  if (
    cp === 0x2013 || // –
    cp === 0x2014 || // —
    cp === 0x2018 || // ‘
    cp === 0x2019 || // ’
    cp === 0x201c || // “
    cp === 0x201d || // ”
    cp === 0x2022 || // •
    cp === 0x2026 || // …
    cp === 0x20b9 || // ₹
    cp === 0x2192 // →
  ) {
    return true;
  }
  return false;
}

export function sanitizePdfText(input: string): {
  text: string;
  hadUnsupported: boolean;
} {
  let hadUnsupported = false;
  let out = "";
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isPdfSupportedCodePoint(cp)) {
      out += ch;
    } else {
      hadUnsupported = true;
      out += "?";
    }
  }
  return { text: out, hadUnsupported };
}

const REPORT_FILENAME_SLUGS: Record<ReportType, string> = {
  complete_financial: "Complete_Report",
  cash_collection: "Cash_Collection_Report",
  expense: "Expense_Report",
  balance_on_hand: "Balance_On_Hand_Report",
  handover: "Cash_Handover_Report",
  department: "Department_Report",
  category: "Category_Report",
  staff: "Staff_Report",
  daily_closing: "Daily_Closing",
  custom: "Custom_Report",
};

export function buildReportPdfFilename(params: {
  reportType: ReportType;
  fromDate: string;
  toDate: string;
}): string {
  const slug = REPORT_FILENAME_SLUGS[params.reportType] ?? "Financial_Report";
  const safeFrom = params.fromDate.replace(/[^0-9-]/g, "");
  const safeTo = params.toDate.replace(/[^0-9-]/g, "");
  if (safeFrom === safeTo) {
    return `CashTrack_${slug}_${safeFrom}.pdf`;
  }
  return `CashTrack_${slug}_${safeFrom}_to_${safeTo}.pdf`;
}


/** The adjacent date is the business date. Show the recording date when it differs. */
export function reportRecordingTime(tx: ReportTransactionRow): string {
  return getCurrentBusinessDateIST(new Date(tx.createdAt)) === tx.businessDate
    ? formatTimeIST(tx.createdAt)
    : "Recorded " + formatDateTimeIST(tx.createdAt);
}
