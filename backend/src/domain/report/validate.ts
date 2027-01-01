import type { UserRecord } from "@backend/types/catalog";
import type { Category } from "@shared/types/catalog";
import type { ReportConfiguration, ReportValidationResult } from "@shared/types/report";
import { resolveIstDateRange } from "@shared/utils/dates";
import { DETAIL_CAPABLE_SECTION_SET, DETAIL_ONLY_SECTION_SET, REPORT_PRESETS, VALID_SECTION_ID_SET } from "@shared/utils/report-options";
import type { ReportEntry } from "../../types/report";

export function validateReportConfigurationPure(params: {
  config: ReportConfiguration;
  currentBusinessDate: string;
  categories: readonly Category[];
  users: readonly UserRecord[];
  transactions?: readonly ReportEntry[];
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
