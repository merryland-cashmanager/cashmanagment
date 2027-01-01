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

/** Ready-made starting points. Any section can still be added or removed. */
export const REPORT_PRESETS: readonly ReportPreset[] = [
  {
    id: "complete_financial",
    label: "Complete Report",
    shortLabel: "Complete",
    description: "Everything: the cash in the counter, money in and out, handovers, closings and corrections.",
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
    defaultDetailSections: ["cash_in_details", "expense_details", "handover_details"],
  },
  {
    id: "cash_collection",
    label: "Cash In Report",
    shortLabel: "Cash In",
    description: "Money collected, with totals by department, category and person.",
    defaultDetailLevel: "summary_and_details",
    defaultTransactionType: "cash_in",
    defaultSummarySections: ["cash_in_summary", "department_breakdown", "category_breakdown", "staff_breakdown"],
    defaultDetailSections: ["cash_in_details"],
  },
  {
    id: "expense",
    label: "Expense Report",
    shortLabel: "Expenses",
    description: "Money spent, what it was for, and totals by department, category and person.",
    defaultDetailLevel: "summary_and_details",
    defaultTransactionType: "expense",
    defaultSummarySections: ["expense_summary", "department_breakdown", "category_breakdown", "staff_breakdown"],
    defaultDetailSections: ["expense_details"],
  },
  {
    id: "breakdown",
    label: "Breakdown Report",
    shortLabel: "Breakdown",
    description: "Cash in and expenses side by side for each department, category and person.",
    defaultDetailLevel: "summary_only",
    defaultTransactionType: "all",
    defaultSummarySections: ["department_breakdown", "category_breakdown", "staff_breakdown"],
    defaultDetailSections: ["cash_in_details", "expense_details"],
  },
  {
    id: "daily_closing",
    label: "Daily Closing Report",
    shortLabel: "Daily Closing",
    description: "Each day's opening, expected and counted cash, handovers, and any shortage or excess.",
    defaultDetailLevel: "summary_only",
    defaultTransactionType: "all",
    defaultSummarySections: ["global_financial_summary", "handover_summary", "signed_adjustments", "daily_closing_details"],
    defaultDetailSections: [],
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
    description: "Total collected, one by one or in batches, and the number of sales.",
    kind: "summary",
  },
  {
    id: "cash_in_details",
    label: "Cash In Details",
    description: "Every cash in entry, with the customer or batch reference.",
    kind: "detail",
  },
  {
    id: "expense_summary",
    label: "Expense Summary",
    description: "Total spent and how many expenses.",
    kind: "summary",
  },
  {
    id: "expense_details",
    label: "Expense Details",
    description: "Every expense, with what it was for and who was paid.",
    kind: "detail",
  },
  {
    id: "handover_summary",
    label: "Handover Summary",
    description: "Total cash the owner took.",
    kind: "summary",
  },
  {
    id: "handover_details",
    label: "Handover Details",
    description: "Every handover, who gave the cash and any remarks.",
    kind: "detail",
  },
  {
    id: "signed_adjustments",
    label: "Shortages & Excesses",
    description: "Shortages and excesses found when closing a day.",
    kind: "hybrid",
  },
  {
    id: "department_breakdown",
    label: "Department Breakdown",
    description: "Cash in, expenses and entries for each department.",
    kind: "summary",
  },
  {
    id: "category_breakdown",
    label: "Category Breakdown",
    description: "Cash in, expenses and entries for each category.",
    kind: "summary",
  },
  {
    id: "staff_breakdown",
    label: "People Breakdown",
    description: "Cash in, expenses and entries for each person.",
    kind: "summary",
  },
  {
    id: "daily_closing_details",
    label: "Daily Closings",
    description: "Each day's opening, money in and out, counted cash and status.",
    kind: "hybrid",
  },
  {
    id: "correction_summary",
    label: "Correction Summary",
    description: "How many entries were corrected and what it changed.",
    kind: "summary",
  },
  {
    id: "correction_audit_details",
    label: "Correction Details",
    description: "Each correction, with the reason and who made it.",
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
    // A report without entry lists keeps its day tables.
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
  cash_collection: "Cash_In_Report",
  expense: "Expense_Report",
  breakdown: "Breakdown_Report",
  daily_closing: "Daily_Closing",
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
