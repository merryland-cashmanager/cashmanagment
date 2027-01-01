import type { AuditEvent } from "@shared/types/audit";
import type { ClosingLifecycleStage, DailyClosing } from "@shared/types/closing";
import type { CorrectionOperation, CorrectionRequest } from "@shared/types/correction";
import type { HistoryDatePreset } from "@shared/types/history";
import type { MoneyAmount } from "@shared/types/money";
import type { CashTransaction, CollectionMode, CorrectionKind, CorrectionRequestStatus, HandoverSourceType, TransactionEntryRole, TransactionType } from "@shared/types/transaction";

export interface ReportLedgerSnapshot {
  snapshotRevisionId: string;
  capturedAt: string;
  seededBusinessDate: string;
  openingBalanceByDate: Readonly<Record<string, MoneyAmount>>;
  closingsByDate: Readonly<Record<string, DailyClosing>>;
  transactions: readonly CashTransaction[];
  correctionRequests: readonly CorrectionRequest[];
  correctionOperations: readonly CorrectionOperation[];
  auditEvents: readonly AuditEvent[];
}

export type ReportType =
  | "complete_financial"
  | "cash_collection"
  | "expense"
  | "balance_on_hand"
  | "handover"
  | "department"
  | "category"
  | "staff"
  | "daily_closing"
  | "custom";

export type ReportSectionId =
  | "global_financial_summary"
  | "cash_in_summary"
  | "cash_in_details"
  | "expense_summary"
  | "expense_details"
  | "handover_summary"
  | "handover_details"
  | "signed_adjustments"
  | "department_breakdown"
  | "category_breakdown"
  | "staff_breakdown"
  | "daily_closing_details"
  | "correction_summary"
  | "correction_audit_details";

export type ReportDetailLevel =
  | "summary_only"
  | "detailed_only"
  | "summary_and_details";

export interface ReportDateRange {
  preset: HistoryDatePreset;
  fromDate?: string;
  toDate?: string;
}

export type ReportTransactionTypeFilter = "all" | TransactionType;

export interface ReportFilters {
  departmentId: string;
  categoryId: string;
  actorUserId: string;
  transactionType: ReportTransactionTypeFilter;
}

export interface ReportConfiguration {
  reportType: ReportType;
  dateRange: ReportDateRange;
  filters: ReportFilters;
  detailLevel: ReportDetailLevel;
  selectedSections: readonly ReportSectionId[];
}

export interface ReportPreset {
  id: ReportType;
  label: string;
  shortLabel: string;
  description: string;
  defaultDetailLevel: ReportDetailLevel;
  defaultTransactionType: ReportTransactionTypeFilter;
  defaultSummarySections: readonly ReportSectionId[];
  defaultDetailSections: readonly ReportSectionId[];
}

export interface ReportFilterOptionItem {
  historicalDepartmentIds?: readonly string[];
  id: string;
  label: string;
  departmentId?: string | null;
  active?: boolean;
  isProvisional?: boolean;
  allowedTransactionTypes?: readonly ("cash_in" | "expense")[];
}

export interface ReportBuilderOptions {
  currentBusinessDate: string;
  currentLedgerRevisionId: string;
  presets: readonly ReportPreset[];
  departments: readonly ReportFilterOptionItem[];
  categories: readonly ReportFilterOptionItem[];
  staffMembers: readonly ReportFilterOptionItem[];
  earliestCoveredDate: string | null;
}

export interface ReportWarning {
  code:
    | "provisional_opening"
    | "unresolved_closing"
    | "coverage_unavailable"
    | "filtered_scope"
    | "empty_results"
    | "unsupported_characters"
    | "policy_note";
  severity: "info" | "warning";
  title: string;
  message: string;
}

export interface ReportFinancialSummary {
  periodOpeningAvailable: boolean;
  periodOpeningBalancePaise: MoneyAmount | null;
  earliestCoveredDate: string | null;
  globalCashInPaise: MoneyAmount;
  globalCashInCount: number;
  globalConsolidatedSalesCount: number;
  globalExpensePaise: MoneyAmount;
  globalExpenseCount: number;
  globalHandoverPaise: MoneyAmount;
  globalHandoverCount: number;
  globalSignedAdjustmentsPaise: MoneyAmount;
  globalAdjustmentCount: number;
  periodEndingAvailable: boolean;
  periodEndingBalancePaise: MoneyAmount | null;
  periodEndingLabel: string;
  isEndingVerified: boolean;
  isProvisionalOpening: boolean;
  isProvisionalChain: boolean;
  verifiedToDateClosingBalancePaise: MoneyAmount | null;
  toDateClosingLifecycle: ClosingLifecycleStage | "no_record";
}

export interface ReportFilteredActivitySummary {
  hasActiveFilters: boolean;
  effectiveTransactionCount: number;
  cashInTotalPaise: MoneyAmount;
  cashInCount: number;
  cashInIndividualTotalPaise: MoneyAmount;
  cashInIndividualCount: number;
  cashInConsolidatedTotalPaise: MoneyAmount;
  cashInConsolidatedCount: number;
  consolidatedSalesCount: number;
  expenseTotalPaise: MoneyAmount;
  expenseCount: number;
  expenseReceiptCount: number;
  handoverTotalPaise: MoneyAmount;
  handoverCount: number;
  signedAdjustmentsTotalPaise: MoneyAmount;
  adjustmentCount: number;
  netActivityPaise: MoneyAmount;
}

export interface ReportTransactionRow {
  id: string;
  referenceCode: string;
  businessDate: string;
  createdAt: string;
  type: TransactionType;
  amountPaise: MoneyAmount;
  actorUserId: string;
  actorName: string;
  departmentId: string | null;
  departmentName: string;
  categoryId: string | null;
  categoryName: string;
  isProvisionalCategory: boolean;
  collectionMode?: CollectionMode;
  customerName?: string;
  consolidatedReference?: string;
  salesCount?: number;
  purpose?: string;
  recipient?: string;
  hasReceipt: boolean;
  sourceReference?: string;
  handoverSourceType?: HandoverSourceType;
  handoverSourceUserId?: string;
  handoverTransferLabel?: string;
  receivedByName?: string;
  adjustmentReason?: string;
  linkedClosingId?: string;
  remarks?: string;
  entryRole: TransactionEntryRole;
  replacesReferenceCode?: string;
  correctedByAdminName?: string;
}

export interface ReportDepartmentSummary {
  departmentId: string;
  departmentName: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  netActivityPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  totalCount: number;
}

export interface ReportCategorySummary {
  categoryId: string;
  categoryName: string;
  departmentId: string;
  departmentName: string;
  classificationLabel: string;
  isProvisional: boolean;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  consolidatedSalesCount: number;
}

export interface ReportStaffSummary {
  userId: string;
  staffName: string;
  departmentId: string | null;
  departmentName: string;
  cashInTotalPaise: MoneyAmount;
  expenseTotalPaise: MoneyAmount;
  cashInCount: number;
  expenseCount: number;
  netActivityPaise: MoneyAmount;
}

export interface ReportClosingRow {
  businessDate: string;
  openingBalanceAvailable: boolean;
  openingBalancePaise: MoneyAmount | null;
  cashInPaise: MoneyAmount;
  expensePaise: MoneyAmount;
  handoverPaise: MoneyAmount;
  existingAdjustmentsBeforeClosingPaise: MoneyAmount;
  expectedBeforeAdjustmentPaise: MoneyAmount | null;
  submittedCountPaise: MoneyAmount | null;
  verifiedCountPaise: MoneyAmount | null;
  closingDifferencePaise: MoneyAmount | null;
  closingAdjustmentPaise: MoneyAmount | null;
  finalVerifiedBalancePaise: MoneyAmount | null;
  endingLedgerBalancePaise: MoneyAmount | null;
  lifecycle: ClosingLifecycleStage | "no_record";
  statusLabel: string;
  isProvisional: boolean;
  submittedByName: string | null;
  verifiedByName: string | null;
  lockedAt: string | null;
  hasRecordedActivity: boolean;
}

export interface ReportCorrectionSummary {
  committedOperationCount: number;
  reversalAndReplacementCount: number;
  reversalOnlyCount: number;
  pendingRequestCount: number;
  rejectedRequestCount: number;
  totalNetBalanceDeltaPaise: MoneyAmount;
}

export interface ReportCorrectionRow {
  operationId: string;
  referenceCode: string;
  kind: CorrectionKind;
  originalTransactionId: string;
  originalTransactionRef: string;
  originalBusinessDate: string;
  correctionTimestamp: string;
  originalAmountPaise: MoneyAmount;
  correctedAmountPaise: MoneyAmount | null;
  netBalanceDeltaPaise: MoneyAmount;
  originalActorName: string;
  correctingAdminName: string;
  reason: string;
  reversalTransactionRef: string;
  replacementTransactionRef: string | null;
}

export interface ReportCorrectionRequestSummaryRow {
  requestId: string;
  referenceCode: string;
  originalTransactionRef: string;
  businessDate: string;
  requestedByName: string;
  kind: CorrectionKind;
  status: CorrectionRequestStatus;
  requestedAt: string;
  reason: string;
  resolutionReason?: string;
}

export interface ReportData {
  reportId: string;
  snapshotRevisionId: string;
  generatedAt: string;
  generatedByAdminId: string;
  generatedByAdminName: string;
  currentBusinessDate: string;
  configuration: ReportConfiguration;
  presetLabel: string;
  reportTitle: string;
  resolvedFromDate: string;
  resolvedToDate: string;
  appliedFilterLabels: {
    department: string;
    category: string;
    staff: string;
    transactionType: string;
  };
  warnings: readonly ReportWarning[];
  globalSummary: ReportFinancialSummary;
  filteredSummary: ReportFilteredActivitySummary;
  cashInRows: readonly ReportTransactionRow[];
  expenseRows: readonly ReportTransactionRow[];
  handoverRows: readonly ReportTransactionRow[];
  adjustmentRows: readonly ReportTransactionRow[];
  departmentSummaries: readonly ReportDepartmentSummary[];
  categorySummaries: readonly ReportCategorySummary[];
  staffSummaries: readonly ReportStaffSummary[];
  closingRows: readonly ReportClosingRow[];
  missingClosingDatesCount: number;
  correctionSummary: ReportCorrectionSummary;
  correctionRows: readonly ReportCorrectionRow[];
  uncommittedCorrectionRequests: readonly ReportCorrectionRequestSummaryRow[];
  hasUnsupportedPdfCharacters: boolean;
  totalDetailRowsCount: number;
  suggestedFileName: string;
}

export interface ReportGenerationResult {
  report: ReportData;
  isEmptyActivity: boolean;
}

export interface ReportValidationResult {
  ok: boolean;
  message?: string;
  resolvedFromDate?: string;
  resolvedToDate?: string;
}
