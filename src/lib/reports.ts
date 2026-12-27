import {
  formatDateTimeIST,
  formatTimeIST,
  getCurrentBusinessDateIST,
  formatBusinessDate,
  resolveIstDateRange,
} from "./dates";
import {
  getClosingLifecycleStage,
  getEffectiveTransactionStatus,
} from "./ledger";
import type {
  CashTransaction,
  Category,
  ClosingLifecycleStage,
  DailyClosing,
  Department,
  MoneyAmount,
  ReportCategorySummary,
  ReportClosingRow,
  ReportConfiguration,
  ReportCorrectionRequestSummaryRow,
  ReportCorrectionRow,
  ReportCorrectionSummary,
  ReportDepartmentSummary,
  ReportDetailLevel,
  ReportFilterOptionItem,
  ReportFilteredActivitySummary,
  ReportFinancialSummary,
  ReportGenerationResult,
  ReportLedgerSnapshot,
  ReportPreset,
  ReportSectionId,
  ReportStaffSummary,
  ReportTransactionRow,
  ReportType,
  ReportWarning,
  User,
} from "@/types";

export const REPORT_PDF_MAX_DETAIL_ROWS = 500;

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

const DETAIL_ONLY_SECTION_SET = new Set<ReportSectionId>(
  REPORT_SECTION_DEFINITIONS.filter((s) => s.kind === "detail").map((s) => s.id)
);

const DETAIL_CAPABLE_SECTION_SET = new Set<ReportSectionId>(
  REPORT_SECTION_DEFINITIONS.filter(
    (s) => s.kind === "detail" || s.kind === "hybrid"
  ).map((s) => s.id)
);

const VALID_SECTION_ID_SET = new Set<ReportSectionId>(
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

export interface ReportValidationResult {
  ok: boolean;
  message?: string;
  resolvedFromDate?: string;
  resolvedToDate?: string;
}

export function validateReportConfigurationPure(params: {
  config: ReportConfiguration;
  currentBusinessDate: string;
  categories: readonly Category[];
  users: readonly User[];
  transactions?: readonly CashTransaction[];
}): ReportValidationResult {
  const { config, currentBusinessDate, categories, users, transactions = [] } =
    params;

  const filters = config.filters;
  const selectedActor = users.find(u => u.id === filters.actorUserId);
  const staffKnown = selectedActor
    ? selectedActor.role === "staff"
    : transactions.some(tx => tx.actorUserId === filters.actorUserId);
  if (!REPORT_PRESETS.some(p => p.id === config.reportType) ||
      !["today", "yesterday", "last_7_days", "this_month", "custom"].includes(config.dateRange.preset) ||
      !["summary_only", "summary_and_details", "detailed_only"].includes(config.detailLevel) ||
      !["all", "cash_in", "expense", "handover", "adjustment"].includes(filters.transactionType) ||
      (filters.actorUserId !== "all" && !staffKnown) ||
      (filters.categoryId !== "all" && !categories.some(c => c.id === filters.categoryId) &&
        !transactions.some(tx => tx.categoryId === filters.categoryId)) ||
      (filters.departmentId !== "all" && !categories.some(c => c.departmentId === filters.departmentId) &&
        !transactions.some(tx => tx.departmentId === filters.departmentId))) {
    return { ok: false, message: "Unknown report option. Reset the report filters and try again." };
  }

  const range = resolveIstDateRange({
    preset: config.dateRange.preset,
    currentBusinessDate,
    customFrom: config.dateRange.fromDate,
    customTo: config.dateRange.toDate,
  });
  if (!range.ok) {
    return { ok: false, message: range.message };
  }

  const dedupedSections = Array.from(new Set(config.selectedSections));
  if (dedupedSections.length === 0) {
    return {
      ok: false,
      message: "Select at least one report section before generating a preview.",
    };
  }
  if (dedupedSections.some((id) => !VALID_SECTION_ID_SET.has(id))) {
    return {
      ok: false,
      message: "Report configuration contains an unrecognized section.",
    };
  }

  if (config.detailLevel === "summary_only") {
    const hasDetailOnly = dedupedSections.some((s) =>
      DETAIL_ONLY_SECTION_SET.has(s)
    );
    if (hasDetailOnly) {
      return {
        ok: false,
        message:
          "Summary Only mode cannot include detailed transaction sections. Uncheck detail sections or switch Detail Level to Summary + Detailed Transactions.",
      };
    }
  }

  if (config.detailLevel === "detailed_only") {
    const hasDetailCapable = dedupedSections.some((s) =>
      DETAIL_CAPABLE_SECTION_SET.has(s)
    );
    if (!hasDetailCapable) {
      return {
        ok: false,
        message:
          "Detailed Transactions mode requires at least one detailed transaction, adjustment, daily closing, or correction audit section.",
      };
    }
  }

  const { departmentId, categoryId, actorUserId, transactionType } =
    config.filters;

  if (departmentId !== "all" && categoryId !== "all") {
    const category = categories.find((c) => c.id === categoryId);
    if (category && category.departmentId !== departmentId) {
      return {
        ok: false,
        message:
          "Selected category does not belong to the selected department. Reset or select a compatible category.",
      };
    }
  }

  if (departmentId !== "all" && actorUserId !== "all") {
    const user = users.find((u) => u.id === actorUserId);
    const hasDeptTx = transactions.some(
      (tx) => tx.actorUserId === actorUserId && tx.departmentId === departmentId
    );
    if (user && user.departmentId && user.departmentId !== departmentId && !hasDeptTx) {
      return {
        ok: false,
        message:
          "Selected Staff member does not belong to the selected department.",
      };
    }
  }

  if (
    (transactionType === "handover" || transactionType === "adjustment") &&
    (departmentId !== "all" || categoryId !== "all")
  ) {
    return {
      ok: false,
      message:
        "Handover and Signed Adjustment entries are shared-counter records and cannot be filtered by a specific Department or Category.",
    };
  }

  return {
    ok: true,
    resolvedFromDate: range.fromDate,
    resolvedToDate: range.toDate,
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

function getClosingStatusLabel(
  lifecycle: ClosingLifecycleStage | "no_record"
): string {
  switch (lifecycle) {
    case "open":
      return "Open";
    case "submitted":
      return "Submitted (Pending Verification)";
    case "recount_required":
      return "Recount Required";
    case "locked":
      return "Verified & Locked";
    case "no_record":
      return "Missing / No Closing Record";
  }
}

export interface BuildReportDataParams {
  snapshot: ReportLedgerSnapshot;
  configuration: ReportConfiguration;
  currentBusinessDate: string;
  generatedByAdmin: { id: string; name: string };
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly User[];
  generatedAt?: string;
}

/**
 * Pure, single-snapshot report compiler used identically for on-screen Preview and A4 PDF rendering.
 * Never mutates the ledger and never double-counts reversed or superseded correction versions.
 */
export function buildFinancialReportData(
  params: BuildReportDataParams
): ReportGenerationResult {
  const {
    snapshot,
    configuration,
    currentBusinessDate,
    generatedByAdmin,
    departments,
    categories,
    users,
  } = params;
  const generatedAt = params.generatedAt ?? new Date().toISOString();

  const range = resolveIstDateRange({
    preset: configuration.dateRange.preset,
    currentBusinessDate,
    customFrom: configuration.dateRange.fromDate,
    customTo: configuration.dateRange.toDate,
  });
  if (!range.ok) {
    throw new Error(range.message);
  }
  const { fromDate, toDate } = range;

  const presetMeta = getReportPresetById(configuration.reportType);
  const usersById = new Map(users.map((u) => [u.id, u]));
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const departmentsById = new Map(departments.map((d) => [d.id, d]));
  const transactionsById = new Map(snapshot.transactions.map((t) => [t.id, t]));
  const opsById = new Map(
    snapshot.correctionOperations.map((o) => [o.id, o])
  );

  // 1. Identify earliest covered date in openingBalanceByDate
  const openingDatesSorted = Object.keys(snapshot.openingBalanceByDate).sort();
  const earliestCoveredDate = openingDatesSorted[0] ?? null;

  // 2. Partition transactions into effective vs non-effective and index by businessDate
  const effectiveTransactions: Array<{
    tx: CashTransaction;
    index: number;
  }> = [];

  snapshot.transactions.forEach((tx, index) => {
    const effectiveStatus = getEffectiveTransactionStatus(tx, opsById);
    if (effectiveStatus === "effective") {
      effectiveTransactions.push({ tx, index });
    }
  });

  // Sort chronological ascending for running balance calculations
  const effectiveAsc = [...effectiveTransactions].sort((a, b) => {
    if (a.tx.businessDate !== b.tx.businessDate) {
      return a.tx.businessDate.localeCompare(b.tx.businessDate);
    }
    if (a.tx.createdAt !== b.tx.createdAt) {
      return a.tx.createdAt.localeCompare(b.tx.createdAt);
    }
    return a.index - b.index;
  });

  const effectiveByDate = new Map<string, CashTransaction[]>();
  for (const { tx } of effectiveAsc) {
    const arr = effectiveByDate.get(tx.businessDate);
    if (arr) arr.push(tx);
    else effectiveByDate.set(tx.businessDate, [tx]);
  }

  // 3. Build chronological daily global ledger chain starting from earliestCoveredDate
  const allLedgerDatesSet = new Set<string>([
    ...openingDatesSorted,
    ...Object.keys(snapshot.closingsByDate),
    ...effectiveByDate.keys(),
  ]);

  // Include fromDate and toDate if within coverage or if we need closing inspection
  if (earliestCoveredDate && fromDate >= earliestCoveredDate) {
    allLedgerDatesSet.add(fromDate);
  }
  if (earliestCoveredDate && toDate >= earliestCoveredDate) {
    allLedgerDatesSet.add(toDate);
  }

  const allLedgerDatesSorted = Array.from(allLedgerDatesSet).sort();

  interface DailyGlobalChainEntry {
    businessDate: string;
    openingAvailable: boolean;
    openingBalancePaise: MoneyAmount | null;
    cashInPaise: MoneyAmount;
    cashInCount: number;
    consolidatedSalesCount: number;
    expensePaise: MoneyAmount;
    expenseCount: number;
    handoverPaise: MoneyAmount;
    handoverCount: number;
    existingAdjustmentsBeforeClosingPaise: MoneyAmount;
    closingAdjustmentPaise: MoneyAmount | null;
    totalSignedAdjustmentsPaise: MoneyAmount;
    adjustmentCount: number;
    endingBalancePaise: MoneyAmount | null;
    isProvisional: boolean;
    closing: DailyClosing | null;
    lifecycle: ClosingLifecycleStage | "no_record";
    hasRecordedActivity: boolean;
  }

  const chainByDate = new Map<string, DailyGlobalChainEntry>();
  const handoverTransferLabels = new Map<string, string>();

  let runningCarryPaise: MoneyAmount | null = null;
  let seenUnresolvedPriorClosing = false;

  for (const dateStr of allLedgerDatesSorted) {
    const dayTxs = effectiveByDate.get(dateStr) ?? [];
    const closing = snapshot.closingsByDate[dateStr] ?? null;
    const lifecycle: ClosingLifecycleStage | "no_record" = closing
      ? getClosingLifecycleStage(closing)
      : "no_record";

    let cashInPaise = 0;
    let cashInCount = 0;
    let consolidatedSalesCount = 0;
    let expensePaise = 0;
    let expenseCount = 0;
    let handoverPaise = 0;
    let handoverCount = 0;
    let totalSignedAdjustmentsPaise = 0;
    let adjustmentCount = 0;
    let closingAdjustmentPaise = 0;
    let existingAdjustmentsBeforeClosingPaise = 0;

    for (const tx of dayTxs) {
      if (tx.type === "cash_in") {
        cashInPaise += tx.amountPaise;
        cashInCount += 1;
        if (
          tx.collectionMode === "consolidated" &&
          typeof tx.salesCount === "number"
        ) {
          consolidatedSalesCount += tx.salesCount;
        }
      } else if (tx.type === "expense") {
        expensePaise += tx.amountPaise;
        expenseCount += 1;
      } else if (tx.type === "handover") {
        handoverPaise += tx.amountPaise;
        handoverCount += 1;
      } else if (tx.type === "adjustment") {
        totalSignedAdjustmentsPaise += tx.amountPaise;
        adjustmentCount += 1;
        if (
          closing?.adjustmentTransactionId &&
          tx.id === closing.adjustmentTransactionId
        ) {
          closingAdjustmentPaise += tx.amountPaise;
        } else {
          existingAdjustmentsBeforeClosingPaise += tx.amountPaise;
        }
      }
    }

    const withinCoverage =
      earliestCoveredDate !== null && dateStr >= earliestCoveredDate;
    let openingAvailable = false;
    let openingBalancePaise: MoneyAmount | null = null;

    if (withinCoverage) {
      if (dateStr in snapshot.openingBalanceByDate) {
        openingAvailable = true;
        openingBalancePaise = snapshot.openingBalanceByDate[dateStr];
      } else if (runningCarryPaise !== null) {
        openingAvailable = true;
        openingBalancePaise = runningCarryPaise;
      }
    }

    const hasRecordedActivity =
      dayTxs.length > 0 ||
      Boolean(closing) ||
      dateStr in snapshot.openingBalanceByDate;

    // Classify handover transfers (Full vs Partial) using running balance when opening is known
    if (openingAvailable && openingBalancePaise !== null) {
      let runningIntraDay = openingBalancePaise;
      for (const tx of dayTxs) {
        if (tx.type === "cash_in") runningIntraDay += tx.amountPaise;
        else if (tx.type === "expense") runningIntraDay -= tx.amountPaise;
        else if (tx.type === "adjustment") runningIntraDay += tx.amountPaise;
        else if (tx.type === "handover") {
          runningIntraDay -= tx.amountPaise;
          handoverTransferLabels.set(
            tx.id,
            runningIntraDay === 0 ? "Full Balance Transfer" : "Partial Transfer"
          );
        }
      }
    } else {
      for (const tx of dayTxs) {
        if (tx.type === "handover") {
          handoverTransferLabels.set(tx.id, "Recorded Transfer");
        }
      }
    }

    let endingBalancePaise: MoneyAmount | null = null;
    if (openingAvailable && openingBalancePaise !== null) {
      const computedEnd: MoneyAmount =
        openingBalancePaise +
        cashInPaise -
        expensePaise -
        handoverPaise +
        totalSignedAdjustmentsPaise;

      if (
        closing?.status === "locked" &&
        typeof closing.finalClosingBalancePaise === "number"
      ) {
        endingBalancePaise = closing.finalClosingBalancePaise;
      } else {
        endingBalancePaise = computedEnd;
      }
    } else if (
      closing?.status === "locked" &&
      typeof closing.finalClosingBalancePaise === "number"
    ) {
      endingBalancePaise = closing.finalClosingBalancePaise;
    }

    const isProvisional = seenUnresolvedPriorClosing;

    chainByDate.set(dateStr, {
      businessDate: dateStr,
      openingAvailable,
      openingBalancePaise,
      cashInPaise,
      cashInCount,
      consolidatedSalesCount,
      expensePaise,
      expenseCount,
      handoverPaise,
      handoverCount,
      existingAdjustmentsBeforeClosingPaise,
      closingAdjustmentPaise:
        closing?.status === "locked"
          ? closing.adjustmentPaise ?? closingAdjustmentPaise
          : null,
      totalSignedAdjustmentsPaise,
      adjustmentCount,
      endingBalancePaise,
      isProvisional,
      closing,
      lifecycle,
      hasRecordedActivity,
    });

    if (endingBalancePaise !== null) {
      runningCarryPaise = endingBalancePaise;
    }
    if (hasRecordedActivity && (!closing || closing.status !== "locked")) {
      seenUnresolvedPriorClosing = true;
    }
  }

  // 4. Compute Period Global Financial Summary [fromDate .. toDate]
  const periodOpeningAvailable =
    earliestCoveredDate !== null && fromDate >= earliestCoveredDate;
  const fromChain = chainByDate.get(fromDate);
  let periodOpeningBalancePaise: MoneyAmount | null = null;

  if (periodOpeningAvailable) {
    if (fromChain && fromChain.openingAvailable) {
      periodOpeningBalancePaise = fromChain.openingBalancePaise;
    } else {
      // Derive from latest ledger date strictly before fromDate
      const priorCoveredDates = allLedgerDatesSorted.filter(
        (d) => d < fromDate && chainByDate.get(d)?.endingBalancePaise !== null
      );
      const latestPrior = priorCoveredDates[priorCoveredDates.length - 1];
      if (latestPrior) {
        periodOpeningBalancePaise =
          chainByDate.get(latestPrior)?.endingBalancePaise ?? null;
      }
    }
  }

  let globalCashInPaise = 0;
  let globalCashInCount = 0;
  let globalConsolidatedSalesCount = 0;
  let globalExpensePaise = 0;
  let globalExpenseCount = 0;
  let globalHandoverPaise = 0;
  let globalHandoverCount = 0;
  let globalSignedAdjustmentsPaise = 0;
  let globalAdjustmentCount = 0;

  for (const { tx } of effectiveAsc) {
    if (tx.businessDate < fromDate || tx.businessDate > toDate) continue;
    if (tx.type === "cash_in") {
      globalCashInPaise += tx.amountPaise;
      globalCashInCount += 1;
      if (
        tx.collectionMode === "consolidated" &&
        typeof tx.salesCount === "number"
      ) {
        globalConsolidatedSalesCount += tx.salesCount;
      }
    } else if (tx.type === "expense") {
      globalExpensePaise += tx.amountPaise;
      globalExpenseCount += 1;
    } else if (tx.type === "handover") {
      globalHandoverPaise += tx.amountPaise;
      globalHandoverCount += 1;
    } else if (tx.type === "adjustment") {
      globalSignedAdjustmentsPaise += tx.amountPaise;
      globalAdjustmentCount += 1;
    }
  }

  const periodEndingAvailable =
    periodOpeningAvailable && periodOpeningBalancePaise !== null;
  const periodEndingBalancePaise =
    periodEndingAvailable && periodOpeningBalancePaise !== null
      ? periodOpeningBalancePaise +
        globalCashInPaise -
        globalExpensePaise -
        globalHandoverPaise +
        globalSignedAdjustmentsPaise
      : null;

  const toDateClosing = snapshot.closingsByDate[toDate] ?? null;
  const toDateClosingLifecycle: ClosingLifecycleStage | "no_record" =
    toDateClosing ? getClosingLifecycleStage(toDateClosing) : "no_record";

  // Check if any date <= toDate with recorded activity (within or up to toDate) is unresolved
  const unresolvedInOrBeforeRange = allLedgerDatesSorted.some((d) => {
    if (d > toDate) return false;
    const entry = chainByDate.get(d);
    if (!entry || !entry.hasRecordedActivity) return false;
    return entry.lifecycle !== "locked";
  });

  const isProvisionalChain =
    Boolean(fromChain?.isProvisional) || unresolvedInOrBeforeRange;
  const isEndingVerified =
    periodEndingAvailable &&
    toDateClosingLifecycle === "locked" &&
    !unresolvedInOrBeforeRange;

  const verifiedToDateClosingBalancePaise =
    toDateClosing?.status === "locked"
      ? toDateClosing.finalClosingBalancePaise ??
        toDateClosing.verifiedCountPaise ??
        null
      : null;

  let periodEndingLabel = "Period Ending Ledger Balance";
  if (!periodEndingAvailable) {
    periodEndingLabel = "Period Ending Balance (Unavailable)";
  } else if (isEndingVerified) {
    periodEndingLabel = "Verified Closing Balance";
  } else if (toDate === currentBusinessDate) {
    periodEndingLabel = isProvisionalChain
      ? "Current Expected Ledger Balance (Provisional)"
      : "Current Expected Ledger Balance";
  } else {
    periodEndingLabel =
      toDateClosingLifecycle === "locked"
        ? "Verified Closing Balance (Provisional Prior Chain)"
        : "Provisional Ledger Balance (Unclosed Period)";
  }

  const globalSummary: ReportFinancialSummary = {
    periodOpeningAvailable,
    periodOpeningBalancePaise,
    earliestCoveredDate,
    globalCashInPaise,
    globalCashInCount,
    globalConsolidatedSalesCount,
    globalExpensePaise,
    globalExpenseCount,
    globalHandoverPaise,
    globalHandoverCount,
    globalSignedAdjustmentsPaise,
    globalAdjustmentCount,
    periodEndingAvailable,
    periodEndingBalancePaise,
    periodEndingLabel,
    isEndingVerified,
    // Unclosed activity within the period affects its ending, not its opening.
    isProvisionalOpening: periodOpeningAvailable && allLedgerDatesSorted.some((date) => {
      const entry = chainByDate.get(date);
      return date < fromDate && entry?.hasRecordedActivity && entry.lifecycle !== "locked";
    }),
    isProvisionalChain,
    verifiedToDateClosingBalancePaise,
    toDateClosingLifecycle,
  };

  // 5. Filter effective transactions in [fromDate .. toDate] by configuration.filters
  const { departmentId, categoryId, actorUserId, transactionType } =
    configuration.filters;
  const hasActiveFilters =
    departmentId !== "all" ||
    categoryId !== "all" ||
    actorUserId !== "all" ||
    transactionType !== "all";

  const filteredEffective = effectiveAsc.filter(({ tx }) => {
    if (configuration.reportType === "staff" && usersById.get(tx.actorUserId)?.role === "admin") return false;
    if (tx.businessDate < fromDate || tx.businessDate > toDate) return false;
    if (transactionType !== "all" && tx.type !== transactionType) return false;
    if (departmentId !== "all" && tx.departmentId !== departmentId) return false;
    if (categoryId !== "all" && tx.categoryId !== categoryId) return false;
    if (actorUserId !== "all") {
      if (tx.type === "handover") {
        // Only attribute handovers explicitly sourced to that Staff user; never allocate shared_counter
        if (
          tx.handoverSourceType !== "staff" ||
          tx.handoverSourceUserId !== actorUserId
        ) {
          return false;
        }
      } else if (tx.type === "adjustment") {
        // Closing adjustments are shared counter reconciliations, not Staff activity
        return false;
      } else if (tx.actorUserId !== actorUserId) {
        return false;
      }
    }
    return true;
  });

  // Sort detailed rows newest-first for readable operational reports (matching Admin Today/History)
  const filteredNewestFirst = [...filteredEffective].sort((a, b) => {
    if (a.tx.businessDate !== b.tx.businessDate) {
      return b.tx.businessDate.localeCompare(a.tx.businessDate);
    }
    if (a.tx.createdAt !== b.tx.createdAt) {
      return b.tx.createdAt.localeCompare(a.tx.createdAt);
    }
    return b.index - a.index;
  });

  let cashInTotalPaise = 0;
  let cashInCount = 0;
  let cashInIndividualTotalPaise = 0;
  let cashInIndividualCount = 0;
  let cashInConsolidatedTotalPaise = 0;
  let cashInConsolidatedCount = 0;
  let consolidatedSalesCount = 0;
  let expenseTotalPaise = 0;
  let expenseCount = 0;
  let handoverTotalPaise = 0;
  let handoverCount = 0;
  let signedAdjustmentsTotalPaise = 0;
  let adjustmentCount = 0;

  let hasUnsupportedPdfCharacters = false;
  const trackText = (value?: string | null) => {
    if (!value) return;
    if (sanitizePdfText(value).hadUnsupported) {
      hasUnsupportedPdfCharacters = true;
    }
  };

  const cashInRows: ReportTransactionRow[] = [];
  const expenseRows: ReportTransactionRow[] = [];
  const handoverRows: ReportTransactionRow[] = [];
  const adjustmentRows: ReportTransactionRow[] = [];

  for (const { tx } of filteredNewestFirst) {
    const actor = usersById.get(tx.actorUserId);
    const dept = tx.departmentId
      ? departmentsById.get(tx.departmentId)
      : undefined;
    const cat = tx.categoryId ? categoriesById.get(tx.categoryId) : undefined;
    const receivedBy = tx.receivedByUserId
      ? usersById.get(tx.receivedByUserId)
      : undefined;
    const correctedByAdmin = tx.correctedByAdminUserId
      ? usersById.get(tx.correctedByAdminUserId)
      : undefined;
    const replacesTx = tx.replacesTransactionId
      ? transactionsById.get(tx.replacesTransactionId)
      : undefined;

    const fallbackDept =
      tx.type === "handover" || tx.type === "adjustment"
        ? "Shared Counter"
        : tx.departmentId ?? "Unknown Department";
    const fallbackCat =
      tx.type === "handover"
        ? "Cash Handover"
        : tx.type === "adjustment"
          ? "Signed Adjustment"
          : tx.categoryId ?? "Uncategorized";

    const row: ReportTransactionRow = {
      id: tx.id,
      referenceCode: tx.referenceCode,
      businessDate: tx.businessDate,
      createdAt: tx.createdAt,
      type: tx.type,
      amountPaise: tx.amountPaise,
      actorUserId: tx.actorUserId,
      actorName: tx.actorNameSnapshot ?? actor?.name ?? tx.actorUserId,
      departmentId: tx.departmentId,
      departmentName: tx.departmentNameSnapshot ?? dept?.name ?? fallbackDept,
      categoryId: tx.categoryId,
      categoryName: tx.categoryNameSnapshot ?? cat?.name ?? fallbackCat,
      isProvisionalCategory: Boolean(cat?.isProvisional),
      collectionMode: tx.collectionMode,
      customerName: tx.customerName,
      consolidatedReference: tx.consolidatedReference,
      salesCount: tx.salesCount,
      purpose: tx.purpose,
      recipient: tx.recipient,
      hasReceipt: Boolean(tx.receiptAttachment),
      sourceReference: tx.type === "handover"
        ? tx.sourceReference?.trim() || (tx.handoverSourceType === "shared_counter" ? "Shared Counter" : "Source not recorded")
        : tx.sourceReference,
      handoverSourceType: tx.handoverSourceType,
      handoverSourceUserId: tx.handoverSourceUserId,
      handoverTransferLabel: handoverTransferLabels.get(tx.id),
      receivedByName: receivedBy?.name,
      adjustmentReason: tx.adjustmentReason,
      linkedClosingId: tx.linkedClosingId,
      remarks: tx.remarks,
      entryRole: tx.entryRole ?? "standard",
      replacesReferenceCode: replacesTx?.referenceCode,
      correctedByAdminName: correctedByAdmin?.name,
    };

    trackText(row.receivedByName);
    trackText(row.actorName);
    trackText(row.departmentName);
    trackText(row.categoryName);
    trackText(row.customerName);
    trackText(row.consolidatedReference);
    trackText(row.purpose);
    trackText(row.recipient);
    trackText(row.sourceReference);
    trackText(row.adjustmentReason);
    trackText(row.remarks);

    if (tx.type === "cash_in") {
      cashInTotalPaise += tx.amountPaise;
      cashInCount += 1;
      if (tx.collectionMode === "consolidated") {
        cashInConsolidatedTotalPaise += tx.amountPaise;
        cashInConsolidatedCount += 1;
        if (typeof tx.salesCount === "number") {
          consolidatedSalesCount += tx.salesCount;
        }
      } else {
        cashInIndividualTotalPaise += tx.amountPaise;
        cashInIndividualCount += 1;
      }
      cashInRows.push(row);
    } else if (tx.type === "expense") {
      expenseTotalPaise += tx.amountPaise;
      expenseCount += 1;
      expenseRows.push(row);
    } else if (tx.type === "handover") {
      handoverTotalPaise += tx.amountPaise;
      handoverCount += 1;
      handoverRows.push(row);
    } else if (tx.type === "adjustment") {
      signedAdjustmentsTotalPaise += tx.amountPaise;
      adjustmentCount += 1;
      adjustmentRows.push(row);
    }
  }

  const filteredSummary: ReportFilteredActivitySummary = {
    hasActiveFilters,
    effectiveTransactionCount: filteredNewestFirst.length,
    cashInTotalPaise,
    cashInCount,
    cashInIndividualTotalPaise,
    cashInIndividualCount,
    cashInConsolidatedTotalPaise,
    cashInConsolidatedCount,
    consolidatedSalesCount,
    expenseTotalPaise,
    expenseCount,
    handoverTotalPaise,
    handoverCount,
    signedAdjustmentsTotalPaise,
    adjustmentCount,
    netActivityPaise: cashInTotalPaise - expenseTotalPaise,
  };

  // 6. Build Department, Category, and Staff Summaries from filtered effective records
  // Include all matching catalog entries (plus any historical ones found in transactions)
  const deptIds = new Set<string>(
    departments
      .filter((d) => d.active && (departmentId === "all" || d.id === departmentId))
      .map((d) => d.id)
  );
  for (const { tx } of filteredEffective) {
    if (tx.departmentId) deptIds.add(tx.departmentId);
  }
  const departmentSummaries: ReportDepartmentSummary[] = Array.from(deptIds)
    .map((deptId) => {
      const dept = departmentsById.get(deptId);
      let dCashIn = 0;
      let dExp = 0;
      let dCashInCount = 0;
      let dExpCount = 0;
      for (const { tx } of filteredEffective) {
        if (tx.departmentId !== deptId) continue;
        if (tx.type === "cash_in") {
          dCashIn += tx.amountPaise;
          dCashInCount += 1;
        } else if (tx.type === "expense") {
          dExp += tx.amountPaise;
          dExpCount += 1;
        }
      }
      return {
        departmentId: deptId,
        departmentName: dept?.name ?? deptId,
        cashInTotalPaise: dCashIn,
        expenseTotalPaise: dExp,
        netActivityPaise: dCashIn - dExp,
        cashInCount: dCashInCount,
        expenseCount: dExpCount,
        totalCount: dCashInCount + dExpCount,
      };
    })
    .filter((d) => d.totalCount > 0 || !hasActiveFilters || departmentId === d.departmentId);

  const catIds = new Set<string>(
    categories
      .filter(
        (c) =>
          c.active &&
          (departmentId === "all" || c.departmentId === departmentId) &&
          (categoryId === "all" || c.id === categoryId)
      )
      .map((c) => c.id)
  );
  for (const { tx } of filteredEffective) {
    if (tx.categoryId) catIds.add(tx.categoryId);
  }

  const categorySummaries: ReportCategorySummary[] = Array.from(catIds)
    .map((catId) => {
      const cat = categoriesById.get(catId);
      const deptId = cat?.departmentId ?? "";
      const dept = deptId ? departmentsById.get(deptId) : undefined;
      let cCashIn = 0;
      let cExp = 0;
      let cCashInCount = 0;
      let cExpCount = 0;
      let cSalesCount = 0;
      for (const { tx } of filteredEffective) {
        if (tx.categoryId !== catId) continue;
        if (tx.type === "cash_in") {
          cCashIn += tx.amountPaise;
          cCashInCount += 1;
          if (
            tx.collectionMode === "consolidated" &&
            typeof tx.salesCount === "number"
          ) {
            cSalesCount += tx.salesCount;
          }
        } else if (tx.type === "expense") {
          cExp += tx.amountPaise;
          cExpCount += 1;
        }
      }

      const supportsIn = cat
        ? cat.allowedTransactionTypes.includes("cash_in")
        : cCashInCount > 0;
      const supportsExp = cat
        ? cat.allowedTransactionTypes.includes("expense")
        : cExpCount > 0;
      const classificationLabel =
        supportsIn && supportsExp
          ? "Cash In & Expense"
          : supportsIn
            ? "Cash In"
            : "Expense";

      return {
        categoryId: catId,
        categoryName: cat?.name ?? catId,
        departmentId: deptId,
        departmentName: dept?.name ?? "Unknown Department",
        classificationLabel,
        isProvisional: Boolean(cat?.isProvisional),
        cashInTotalPaise: cCashIn,
        expenseTotalPaise: cExp,
        cashInCount: cCashInCount,
        expenseCount: cExpCount,
        consolidatedSalesCount: cSalesCount,
      };
    })
    .filter((row) => {
      if (
        transactionType === "cash_in" &&
        row.cashInCount === 0 &&
        !row.classificationLabel.includes("Cash In")
      ) {
        return false;
      }
      if (
        transactionType === "expense" &&
        row.expenseCount === 0 &&
        !row.classificationLabel.includes("Expense")
      ) {
        return false;
      }
      if (
        (transactionType === "handover" || transactionType === "adjustment") &&
        row.cashInCount === 0 &&
        row.expenseCount === 0
      ) {
        return false;
      }
      return (
        row.cashInCount > 0 ||
        row.expenseCount > 0 ||
        !hasActiveFilters ||
        categoryId === row.categoryId
      );
    });

  const staffIds = new Set<string>(
    users
      .filter(
        (u) =>
          u.role === "staff" &&
          (departmentId === "all" || u.departmentId === departmentId) &&
          (actorUserId === "all" || u.id === actorUserId)
      )
      .map((u) => u.id)
  );
  for (const { tx } of filteredEffective) {
    if (tx.type === "cash_in" || tx.type === "expense") {
      if (usersById.get(tx.actorUserId)?.role !== "admin") staffIds.add(tx.actorUserId);
    }
  }

  const staffSummaries: ReportStaffSummary[] = Array.from(staffIds)
    .map((userId) => {
      const staff = usersById.get(userId);
      const postingDepartments = new Set<string>();
      let sCashIn = 0;
      let sExp = 0;
      let sCashInCount = 0;
      let sExpCount = 0;
      for (const { tx } of filteredEffective) {
        if (tx.actorUserId !== userId) continue;
        if (tx.departmentId && (tx.type === "cash_in" || tx.type === "expense")) {
          postingDepartments.add(tx.departmentId);
        }
        if (tx.type === "cash_in") {
          sCashIn += tx.amountPaise;
          sCashInCount += 1;
        } else if (tx.type === "expense") {
          sExp += tx.amountPaise;
          sExpCount += 1;
        }
      }
      const multiple = postingDepartments.size > 1;
      const postedId = multiple ? null : [...postingDepartments][0] ?? staff?.departmentId ?? null;
      return {
        userId,
        staffName: staff?.name ?? userId,
        departmentId: postedId,
        departmentName: multiple ? "Multiple departments" : postedId
          ? departmentsById.get(postedId)?.name ?? "Historical department" : "Unassigned",
        cashInTotalPaise: sCashIn,
        expenseTotalPaise: sExp,
        cashInCount: sCashInCount,
        expenseCount: sExpCount,
        netActivityPaise: sCashIn - sExp,
      };
    })
    .filter(
      (s) =>
        s.cashInCount > 0 ||
        s.expenseCount > 0 ||
        !hasActiveFilters ||
        actorUserId === s.userId
    );

  // 7. Build Daily Closing rows for recorded dates inside [fromDate .. toDate]
  const closingDatesInPeriod = allLedgerDatesSorted.filter(
    (d) => d >= fromDate && d <= toDate && chainByDate.get(d)?.hasRecordedActivity
  );

  // Count total calendar days in [fromDate .. toDate] that lack closing records
  const totalDaysInPeriod = (Date.parse(toDate) - Date.parse(fromDate)) / 86_400_000 + 1;

  const closingRows: ReportClosingRow[] = closingDatesInPeriod.map((d) => {
    const entry = chainByDate.get(d)!;
    const c = entry.closing;
    const submittedByName = c?.submittedByUserId
      ? c.submissionRevisions?.at(-1)?.submittedByName ?? usersById.get(c.submittedByUserId)?.name ?? c.submittedByUserId
      : null;
    const verifiedByName =
      c?.status === "locked" && c.verifiedByUserId
        ? usersById.get(c.verifiedByUserId)?.name ?? c.verifiedByUserId
        : null;

    trackText(submittedByName);
    trackText(verifiedByName);
    const expectedBeforeAdjustmentPaise =
      c?.status === "locked"
        ? c.expectedClosingPaise
        : entry.openingAvailable && entry.openingBalancePaise !== null
          ? entry.openingBalancePaise +
            entry.cashInPaise -
            entry.expensePaise -
            entry.handoverPaise +
            entry.existingAdjustmentsBeforeClosingPaise
          : null;

    const submittedCountPaise =
      c && c.status !== "open" && typeof c.actualCountedPaise === "number"
        ? c.actualCountedPaise
        : null;

    const verifiedCountPaise =
      c?.status === "locked"
        ? c.verifiedCountPaise ?? c.finalClosingBalancePaise ?? null
        : null;

    const closingDifferencePaise =
      c?.status === "locked"
        ? c.verifiedDifferencePaise ?? c.differencePaise ?? null
        : c && c.status !== "open" && typeof c.differencePaise === "number"
          ? c.differencePaise
          : null;

    const finalVerifiedBalancePaise =
      c?.status === "locked"
        ? c.finalClosingBalancePaise ?? c.verifiedCountPaise ?? null
        : null;

    return {
      businessDate: d,
      openingBalanceAvailable: entry.openingAvailable,
      openingBalancePaise: entry.openingBalancePaise,
      cashInPaise: entry.cashInPaise,
      expensePaise: entry.expensePaise,
      handoverPaise: entry.handoverPaise,
      existingAdjustmentsBeforeClosingPaise:
        entry.existingAdjustmentsBeforeClosingPaise,
      expectedBeforeAdjustmentPaise,
      submittedCountPaise,
      verifiedCountPaise,
      closingDifferencePaise,
      closingAdjustmentPaise: entry.closingAdjustmentPaise,
      finalVerifiedBalancePaise,
      endingLedgerBalancePaise: entry.endingBalancePaise,
      lifecycle: entry.lifecycle,
      statusLabel: getClosingStatusLabel(entry.lifecycle),
      isProvisional: entry.isProvisional || entry.lifecycle !== "locked",
      submittedByName,
      verifiedByName,
      lockedAt: c?.status === "locked" ? c.verifiedAt : null,
      hasRecordedActivity: entry.hasRecordedActivity,
    };
  });

  const recordedClosingDatesCount = closingRows.filter(
    (r) => r.lifecycle !== "no_record"
  ).length;
  const missingClosingDatesCount = Math.max(
    0,
    totalDaysInPeriod - recordedClosingDatesCount
  );

  // 8. Build Correction Summary & Audit Rows inside [fromDate .. toDate]
  const opsInRange = snapshot.correctionOperations.filter((op) => {
    if (op.businessDate < fromDate || op.businessDate > toDate) return false;
    const origTx = transactionsById.get(op.originalTransactionId);
    if (!origTx) return false;
    if (categoryId !== "all" && origTx.categoryId !== categoryId) return false;
    if (configuration.reportType === "staff" && usersById.get(op.originalActorUserId)?.role === "admin") return false;
    if (transactionType !== "all" && origTx.type !== transactionType) return false;
    if (departmentId !== "all" && origTx.departmentId !== departmentId) return false;
    if (actorUserId !== "all" && op.originalActorUserId !== actorUserId) return false;
    return true;
  });

  const correctionRows: ReportCorrectionRow[] = [...opsInRange]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((op) => {
      const origTx = transactionsById.get(op.originalTransactionId);
      const replTx = op.replacementTransactionId
        ? transactionsById.get(op.replacementTransactionId)
        : undefined;
      const origActor = usersById.get(op.originalActorUserId);
      trackText(op.reason);
      trackText(op.correctedByName);
      return {
        operationId: op.id,
        referenceCode: op.referenceCode,
        kind: op.kind,
        originalTransactionId: op.originalTransactionId,
        originalTransactionRef: op.originalTransactionRef,
        originalBusinessDate: op.businessDate,
        correctionTimestamp: op.createdAt,
        originalAmountPaise: origTx?.amountPaise ?? 0,
        correctedAmountPaise: replTx ? replTx.amountPaise : null,
        netBalanceDeltaPaise: op.netBalanceDeltaPaise,
        originalActorName: origTx?.actorNameSnapshot ?? origActor?.name ?? op.originalActorUserId,
        correctingAdminName: op.correctedByName,
        reason: op.reason,
        reversalTransactionRef: op.reversalTransactionRef,
        replacementTransactionRef: op.replacementTransactionRef,
      };
    });

  const reqsInRange = snapshot.correctionRequests.filter((req) => {
    if (req.businessDate < fromDate || req.businessDate > toDate) return false;
    if (transactionType !== "all" && req.transactionType !== transactionType)
      return false;
    if (categoryId !== "all" && transactionsById.get(req.originalTransactionId)?.categoryId !== categoryId) return false;
    if (departmentId !== "all" && req.departmentId !== departmentId) return false;
    if (actorUserId !== "all" && req.requestedByUserId !== actorUserId)
      return false;
    return true;
  });

  const uncommittedCorrectionRequests: ReportCorrectionRequestSummaryRow[] =
    reqsInRange
      .filter((r) => r.status === "pending" || r.status === "rejected")
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
      .map((r) => {
        trackText(r.reason);
        trackText(r.resolutionReason);
        return {
          requestId: r.id,
          referenceCode: r.referenceCode,
          originalTransactionRef: r.originalTransactionRef,
          businessDate: r.businessDate,
          requestedByName: r.requestedByName,
          kind: r.kind,
          status: r.status,
          requestedAt: r.requestedAt,
          reason: r.reason,
          resolutionReason: r.resolutionReason,
        };
      });

  const correctionSummary: ReportCorrectionSummary = {
    committedOperationCount: correctionRows.length,
    reversalAndReplacementCount: correctionRows.filter(
      (r) => r.kind === "reversal_and_replacement"
    ).length,
    reversalOnlyCount: correctionRows.filter(
      (r) => r.kind === "reversal_only"
    ).length,
    pendingRequestCount: reqsInRange.filter((r) => r.status === "pending")
      .length,
    rejectedRequestCount: reqsInRange.filter((r) => r.status === "rejected")
      .length,
    totalNetBalanceDeltaPaise: correctionRows.reduce(
      (sum, r) => sum + r.netBalanceDeltaPaise,
      0
    ),
  };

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

  trackText(generatedByAdmin.name);
  for (const row of staffSummaries) trackText(row.staffName);
  for (const row of categorySummaries) trackText(row.categoryName);
  if (hasUnsupportedPdfCharacters) {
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
    (selectedSectionsSet.has("cash_in_details") ? cashInRows.length : 0) +
    (selectedSectionsSet.has("expense_details") ? expenseRows.length : 0) +
    (selectedSectionsSet.has("handover_details") ? handoverRows.length : 0) +
    (selectedSectionsSet.has("signed_adjustments") ? adjustmentRows.length : 0) +
    (selectedSectionsSet.has("correction_audit_details")
      ? correctionRows.length
      : 0);

  const reportId = `rpt_${snapshot.snapshotRevisionId.length}_${fromDate}_${toDate}`;

  return {
    report: {
      reportId,
      snapshotRevisionId: snapshot.snapshotRevisionId,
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
      hasUnsupportedPdfCharacters,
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

export function buildReportFilterOptions(params: {
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly User[];
  transactions: readonly CashTransaction[];
}): {
  departments: ReportFilterOptionItem[];
  categories: ReportFilterOptionItem[];
  staffMembers: ReportFilterOptionItem[];
} {
  const { departments, categories, users, transactions } = params;

  const deptMap = new Map<string, ReportFilterOptionItem>();
  for (const d of departments) {
    if (d.active || transactions.some((t) => t.departmentId === d.id)) {
      deptMap.set(d.id, {
        id: d.id,
        label: d.active ? d.name : `${d.name} (Inactive)`,
        active: d.active,
      });
    }
  }

  const catMap = new Map<string, ReportFilterOptionItem>();
  for (const c of categories) {
    if (c.active || transactions.some((t) => t.categoryId === c.id)) {
      catMap.set(c.id, {
        id: c.id,
        label: c.isProvisional
          ? `${c.name} (Provisional)`
          : c.active
            ? c.name
            : `${c.name} (Inactive)`,
        departmentId: c.departmentId,
        active: c.active,
        isProvisional: Boolean(c.isProvisional),
        allowedTransactionTypes: c.allowedTransactionTypes,
      });
    }
  }

  const staffMap = new Map<string, ReportFilterOptionItem>();
  for (const u of users) {
    if (u.role !== "staff") continue;
    if (u.active || transactions.some((t) => t.actorUserId === u.id)) {
      staffMap.set(u.id, {
        id: u.id,
        label: u.active ? u.name : `${u.name} (Inactive)`,
        departmentId: u.departmentId,
        historicalDepartmentIds: Array.from(new Set(transactions.flatMap(tx =>
          tx.actorUserId === u.id && tx.departmentId ? [tx.departmentId] : []
        ))),
        active: u.active,
      });
    }
  }
  // Include any historical staff actor IDs missing from current user directory
  for (const tx of transactions) {
    if (
      tx.categoryId &&
      (tx.type === "cash_in" || tx.type === "expense") &&
      !catMap.has(tx.categoryId)
    ) {
      catMap.set(tx.categoryId, {
        id: tx.categoryId,
        label: tx.categoryNameSnapshot
          ? `${tx.categoryNameSnapshot} (Historical)`
          : `Historical Category (${tx.categoryId})`,
        departmentId: tx.departmentId,
        active: false,
      });
    }
    if (
      (tx.type === "cash_in" || tx.type === "expense") &&
      !users.some(u => u.id === tx.actorUserId && u.role === "admin") &&
      !staffMap.has(tx.actorUserId)
    ) {
      staffMap.set(tx.actorUserId, {
        id: tx.actorUserId,
        label: tx.actorNameSnapshot
          ? `${tx.actorNameSnapshot} (Historical)`
          : `Historical Staff (${tx.actorUserId})`,
        departmentId: tx.departmentId,
        active: false,
      });
    }
  }

  return {
    departments: Array.from(deptMap.values()),
    categories: Array.from(catMap.values()),
    staffMembers: Array.from(staffMap.values()),
  };
}


/** The adjacent date is the business date. Show the recording date when it differs. */
export function reportRecordingTime(tx: ReportTransactionRow): string {
  return getCurrentBusinessDateIST(new Date(tx.createdAt)) === tx.businessDate
    ? formatTimeIST(tx.createdAt)
    : "Recorded " + formatDateTimeIST(tx.createdAt);
}
