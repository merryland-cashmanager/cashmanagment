import type {
  AdminCategorySummary,
  AdminDepartmentSummary,
  AdminOperationalStatusSnapshot,
  AdminSafeTransaction,
  AdminStaffSummary,
  AssignedCategorySummary,
  CashTransaction,
  Category,
  CategoryPermission,
  ClosingLifecycleStage,
  CorrectionOperation,
  CorrectionRequest,
  DailyCashFlow,
  DailyClosing,
  Department,
  EffectiveTransactionStatus,
  MoneyAmount,
  OperationalAlert,
  OperationalStatusSnapshot,
  SharedCounterSnapshot,
  StaffCorrectionRequestStatusSummary,
  StaffPersonalSummary,
  StaffSafeTransaction,
  User,
} from "@/types";
import { addDaysToBusinessDate, formatBusinessDate } from "./dates";

/**
 * Computes a stable fingerprint over an immutable transaction's key fields + correction state
 * so concurrent corrections or stale requests cannot commit against a modified version.
 */
export function computeTransactionFingerprint(tx: CashTransaction): string {
  return [
    tx.id,
    tx.type,
    tx.businessDate,
    String(tx.amountPaise),
    tx.departmentId ?? "",
    tx.categoryId ?? "",
    tx.collectionMode ?? "",
    tx.customerName ?? "",
    tx.consolidatedReference ?? "",
    typeof tx.salesCount === "number" ? String(tx.salesCount) : "",
    tx.purpose ?? "",
    tx.recipient ?? "",
    tx.handoverSourceType ?? "",
    tx.handoverSourceUserId ?? "",
    tx.sourceReference ?? "",
    tx.remarks ?? "",
    tx.entryRole ?? "standard",
    tx.supersededByCorrectionId ?? "",
  ].join("|");
}

/**
 * Derives whether a ledger entry is currently effective, superseded by a replacement/reversal,
 * or itself a linked accounting reversal.
 */
export function getEffectiveTransactionStatus(
  tx: CashTransaction,
  operationsById?: ReadonlyMap<string, CorrectionOperation>
): EffectiveTransactionStatus {
  if (tx.entryRole === "reversal") {
    return "reversed";
  }
  if (tx.supersededByCorrectionId) {
    return "superseded";
  }
  if (operationsById) {
    for (const op of operationsById.values()) {
      if (op.originalTransactionId === tx.id) {
        return "superseded";
      }
    }
  }
  return "effective";
}

export function isTransactionEligibleForOrdinaryCorrection(
  tx: CashTransaction,
  operationsById?: ReadonlyMap<string, CorrectionOperation>
): { eligible: boolean; reason: string | null } {
  if (tx.type === "adjustment") {
    return {
      eligible: false,
      reason:
        "Signed closing adjustments are linked to verified physical cash reconciliation and cannot be corrected via ordinary transaction correction.",
    };
  }
  if (tx.entryRole === "reversal") {
    return {
      eligible: false,
      reason: "Reversal entries are audit-only and cannot be corrected directly.",
    };
  }
  if (getEffectiveTransactionStatus(tx, operationsById) !== "effective") {
    return {
      eligible: false,
      reason: "This transaction version has already been superseded by a newer correction.",
    };
  }
  return { eligible: true, reason: null };
}

/**
 * Collects all transaction IDs belonging to the same correction lineage so consolidated
 * reference uniqueness skips superseded ancestor versions during edits/corrections.
 */
export function collectTransactionLineageIds(
  transactionId: string,
  transactions: readonly CashTransaction[]
): Set<string> {
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const lineage = new Set<string>([transactionId]);
  const queue = [transactionId];

  while (queue.length > 0) {
    const curId = queue.pop()!;
    const cur = byId.get(curId);
    if (cur?.replacesTransactionId && !lineage.has(cur.replacesTransactionId)) {
      lineage.add(cur.replacesTransactionId);
      queue.push(cur.replacesTransactionId);
    }
    if (cur?.reversesTransactionId && !lineage.has(cur.reversesTransactionId)) {
      lineage.add(cur.reversesTransactionId);
      queue.push(cur.reversesTransactionId);
    }
    for (const candidate of transactions) {
      if (
        (candidate.replacesTransactionId === curId ||
          candidate.reversesTransactionId === curId) &&
        !lineage.has(candidate.id)
      ) {
        lineage.add(candidate.id);
        queue.push(candidate.id);
      }
    }
  }

  return lineage;
}

/**
 * Computes the authoritative shared counter snapshot for a business date:
 * Shared Cash Balance = Opening Balance + Cash In - Expenses - Handover + Signed Adjustments
 */
export function computeSharedCounterSnapshot(params: {
  businessDate: string;
  openingBalancePaise: MoneyAmount;
  transactions: readonly CashTransaction[];
  isProvisionalOpening: boolean;
}): SharedCounterSnapshot {
  const { businessDate, openingBalancePaise, transactions, isProvisionalOpening } =
    params;

  function checked(n: number) {
    if (!Number.isSafeInteger(n)) throw new RangeError("Unsafe ledger aggregate in paise.");
    return n;
  }
  let totalCashInPaise = 0;
  let totalExpensesPaise = 0;
  let totalHandoversPaise = 0;
  let totalSignedAdjustmentsPaise = 0;
  let lastUpdatedAt: string | null = null;

  for (const tx of transactions) {
    if (tx.businessDate !== businessDate) continue;

    switch (tx.type) {
      case "cash_in":
        totalCashInPaise = checked(totalCashInPaise + checked(tx.amountPaise));
        break;
      case "expense":
        totalExpensesPaise = checked(totalExpensesPaise + checked(tx.amountPaise));
        break;
      case "handover":
        totalHandoversPaise = checked(totalHandoversPaise + checked(tx.amountPaise));
        break;
      case "adjustment":
        totalSignedAdjustmentsPaise = checked(totalSignedAdjustmentsPaise + checked(tx.amountPaise));
        break;
    }

    if (!lastUpdatedAt || tx.createdAt > lastUpdatedAt) {
      lastUpdatedAt = tx.createdAt;
    }
  }

  const gross = checked(checked(openingBalancePaise) + totalCashInPaise);
  const net = checked(checked(gross - totalExpensesPaise) - totalHandoversPaise);
  const sharedCashBalancePaise = checked(net + totalSignedAdjustmentsPaise);

  return {
    businessDate,
    openingBalancePaise,
    totalCashInPaise,
    totalExpensesPaise,
    totalHandoversPaise,
    totalSignedAdjustmentsPaise,
    sharedCashBalancePaise,
    lastUpdatedAt,
    isProvisionalOpening,
  };
}

/**
 * Resolves a Staff user's assigned categories with explicit Cash In / Expense capabilities.
 */
export function getAssignedCategorySummaries(
  user: User,
  categories: readonly Category[],
  permissions: readonly CategoryPermission[]
): AssignedCategorySummary[] {
  const permissionMap = new Map<string, CategoryPermission>();
  for (const perm of permissions) {
    if (perm.userId === user.id) {
      permissionMap.set(perm.categoryId, perm);
    }
  }

  return categories
    .filter((category) => {
      if (!category.active) return false;
      if (user.role === "admin") return true;
      const perm = permissionMap.get(category.id);
      return (
        category.departmentId === user.departmentId &&
        Boolean(perm && (perm.canCashIn || perm.canExpense))
      );
    })
    .map((category) => {
      const perm = permissionMap.get(category.id);
      return {
        ...category,
        canCashIn:
          user.role === "admin"
            ? category.allowedTransactionTypes.includes("cash_in")
            : Boolean(
                perm?.canCashIn &&
                  category.allowedTransactionTypes.includes("cash_in")
              ),
        canExpense:
          user.role === "admin"
            ? category.allowedTransactionTypes.includes("expense")
            : Boolean(
                perm?.canExpense &&
                  category.allowedTransactionTypes.includes("expense")
              ),
      };
    });
}

/**
 * Projects a transaction to StaffSafeTransaction only if the Staff user is authorized
 * to view it (own entry, current IST business date, assigned department & category, cash_in/expense only).
 */
export function toAuthorizedStaffTransaction(params: {
  transaction: CashTransaction;
  user: User;
  businessDate: string;
  categoriesById: ReadonlyMap<string, Category>;
  departmentsById: ReadonlyMap<string, Department>;
  permissions: readonly CategoryPermission[];
  correctionRequests?: readonly CorrectionRequest[];
  correctionOperations?: readonly CorrectionOperation[];
  closingStatus?: "open" | "submitted" | "locked";
}): StaffSafeTransaction | null {
  if (params.user.role !== "staff") return null;
  return projectOwnEntry(params);
}

export function projectOwnEntry(params: Parameters<typeof toAuthorizedStaffTransaction>[0]): StaffSafeTransaction | null {
  const {
    transaction,
    user,
    businessDate,
    categoriesById,
    departmentsById,
    permissions,
    correctionRequests = [],
    correctionOperations = [],
    closingStatus = "open",
  } = params;

  if (!user.active) {
    return null;
  }
  if (transaction.actorUserId !== user.id) {
    return null;
  }
  if (transaction.businessDate !== businessDate) {
    return null;
  }
  // Never expose raw reversals or already-superseded versions in Staff personal view
  if (transaction.entryRole === "reversal") {
    return null;
  }
  if (transaction.supersededByCorrectionId) {
    return null;
  }
  if (transaction.type !== "cash_in" && transaction.type !== "expense") {
    return null;
  }
  if (!transaction.categoryId || !transaction.departmentId) {
    return null;
  }
  if (user.role === "staff" && transaction.departmentId !== user.departmentId) {
    return null;
  }

  const category = categoriesById.get(transaction.categoryId);
  const department = departmentsById.get(transaction.departmentId);
  if (!category || !department) {
    return null;
  }

  const hasPermission = permissions.some(
    (perm) =>
      perm.userId === user.id &&
      perm.categoryId === category.id &&
      (transaction.type === "cash_in" ? perm.canCashIn : perm.canExpense)
  );
  if (user.role === "staff" && !hasPermission) {
    return null;
  }

  // Locate latest correction request targeting this effective tx OR resolved via operation creating this replacement
  const matchingReq = correctionRequests
    .filter(
      (req) =>
        req.requestedByUserId === user.id &&
        (req.originalTransactionId === transaction.id ||
          (transaction.correctionOperationId &&
            req.correctionOperationId === transaction.correctionOperationId))
    )
    .sort((a, b) => (a.requestedAt > b.requestedAt ? -1 : 1))[0];

  const hasPendingReq = matchingReq?.status === "pending";
  const opsById = new Map(correctionOperations.map((o) => [o.id, o]));
  const opTriggeredByThis = Array.from(opsById.values()).some(
    (o) => o.originalTransactionId === transaction.id
  );
  if (opTriggeredByThis) {
    return null;
  }

  const latestCorrectionRequest: StaffCorrectionRequestStatusSummary | null =
    matchingReq
      ? {
          requestId: matchingReq.id,
          referenceCode: matchingReq.referenceCode,
          status: matchingReq.status,
          requestedAt: matchingReq.requestedAt,
          resolvedAt: matchingReq.resolvedAt ?? null,
          reason: matchingReq.reason,
          ...(matchingReq.status === "rejected" && matchingReq.resolutionReason
            ? { resolutionReason: matchingReq.resolutionReason }
            : {}),
        }
      : null;

  return {
    id: transaction.id,
    referenceCode: transaction.referenceCode,
    businessDate: transaction.businessDate,
    createdAt: transaction.createdAt,
    type: transaction.type,
    amountPaise: transaction.amountPaise,
    departmentId: department.id,
    departmentName: transaction.departmentNameSnapshot ?? department.name,
    categoryId: category.id,
    categoryName: transaction.categoryNameSnapshot ?? category.name,
    isProvisionalCategory: Boolean(category.isProvisional),
    collectionMode: transaction.collectionMode,
    customerName: transaction.customerName,
    consolidatedReference: transaction.consolidatedReference,
    salesCount: transaction.salesCount,
    purpose: transaction.purpose,
    recipient: transaction.recipient,
    ...(transaction.receiptAttachment
      ? {
          receiptAttachment: {
            id: transaction.receiptAttachment.id,
            transactionId: transaction.receiptAttachment.transactionId,
            fileName: transaction.receiptAttachment.fileName,
            mimeType: transaction.receiptAttachment.mimeType,
            sizeBytes: transaction.receiptAttachment.sizeBytes,
            createdAt: transaction.receiptAttachment.createdAt,
          },
        }
      : {}),
    remarks: transaction.remarks,
    isCorrectedReplacement: transaction.entryRole === "replacement",
    isEligibleForCorrectionRequest:
      user.role === "staff" && closingStatus === "open" && !hasPendingReq,
    latestCorrectionRequest,
  };
}

/**
 * Filters and chronologically sorts (newest first) authorized current-day transactions for a Staff user.
 */
export function selectAuthorizedStaffTodayTransactions(params: {
  transactions: readonly CashTransaction[];
  user: User;
  businessDate: string;
  categories: readonly Category[];
  departments: readonly Department[];
  permissions: readonly CategoryPermission[];
  correctionRequests?: readonly CorrectionRequest[];
  correctionOperations?: readonly CorrectionOperation[];
  closingStatus?: "open" | "submitted" | "locked";
}): StaffSafeTransaction[] {
  const categoriesById = new Map(params.categories.map((c) => [c.id, c]));
  const departmentsById = new Map(params.departments.map((d) => [d.id, d]));

  const projected: StaffSafeTransaction[] = [];
  for (const tx of params.transactions) {
    const safeTx = toAuthorizedStaffTransaction({
      transaction: tx,
      user: params.user,
      businessDate: params.businessDate,
      categoriesById,
      departmentsById,
      permissions: params.permissions,
      correctionRequests: params.correctionRequests,
      correctionOperations: params.correctionOperations,
      closingStatus: params.closingStatus,
    });
    if (safeTx) {
      projected.push(safeTx);
    }
  }

  return projected.sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt > b.createdAt ? -1 : 1;
    }
    return a.id > b.id ? -1 : 1;
  });
}

/**
 * Computes personal current-day Cash In and Expense totals strictly from authorized personal records.
 */
export function computeStaffPersonalSummary(
  authorizedTodayTransactions: readonly StaffSafeTransaction[],
  businessDate: string
): StaffPersonalSummary {
  let cashInTotalPaise = 0;
  let expenseTotalPaise = 0;
  let cashInCount = 0;
  let expenseCount = 0;

  for (const tx of authorizedTodayTransactions) {
    if (tx.businessDate !== businessDate) continue;
    if (tx.type === "cash_in") {
      cashInTotalPaise += tx.amountPaise;
      cashInCount += 1;
    } else if (tx.type === "expense") {
      expenseTotalPaise += tx.amountPaise;
      expenseCount += 1;
    }
  }

  return {
    businessDate,
    cashInTotalPaise,
    expenseTotalPaise,
    transactionCount: cashInCount + expenseCount,
    cashInCount,
    expenseCount,
  };
}

/**
 * Derives the effective daily closing lifecycle stage without breaking legacy status contracts.
 */
export function getClosingLifecycleStage(
  closing: DailyClosing | null | undefined
): ClosingLifecycleStage {
  if (!closing || closing.status === "open") {
    return "open";
  }
  if (closing.status === "locked") {
    return "locked";
  }
  return closing.recountRequested ? "recount_required" : "submitted";
}

/**
 * Lists unresolved closing records strictly earlier than the given business date in ascending chronological order.
 */
export function listOutstandingClosings(
  closings: readonly DailyClosing[],
  currentBusinessDate: string
): DailyClosing[] {
  return closings
    .filter(
      (closing) =>
        closing.businessDate < currentBusinessDate &&
        closing.status !== "locked"
    )
    .sort((a, b) => a.businessDate.localeCompare(b.businessDate));
}

/**
 * Builds safe operational alerts and daily closing status without leaking restricted history or other staff details.
 */
export function buildSafeOperationalStatus(params: {
  businessDate: string;
  currentClosing: DailyClosing | null;
  previousDayClosing: DailyClosing | null;
  allClosings?: readonly DailyClosing[];
  expectedBalancePaise?: MoneyAmount;
}): OperationalStatusSnapshot {
  const {
    businessDate,
    currentClosing,
    previousDayClosing,
    allClosings,
    expectedBalancePaise,
  } = params;
  const previousDayBusinessDate = addDaysToBusinessDate(businessDate, -1);
  const closingStatus = currentClosing?.status ?? "open";
  const closingLifecycle = getClosingLifecycleStage(currentClosing);
  const outstandingEarlier = allClosings
    ? listOutstandingClosings(allClosings, businessDate)
    : previousDayClosing && previousDayClosing.status !== "locked"
      ? [previousDayClosing]
      : [];
  const previousDayUnresolved = outstandingEarlier.length > 0;
  const isProvisionalOpening = previousDayUnresolved;
  const negativeExpectedBalance =
    typeof expectedBalancePaise === "number" && expectedBalancePaise < 0;
  const recountReason = currentClosing?.recountRequest?.reason ?? null;
  const isSubmittedStale = Boolean(currentClosing?.staleExpectedBalanceFlag);
  const staleReason = currentClosing?.staleReason ?? null;

  const safeAlerts: OperationalAlert[] = [];

  if (negativeExpectedBalance) {
    safeAlerts.push({
      id: `alert_negative_expected_${businessDate}`,
      severity: "warning",
      title: "Negative expected cash balance",
      message:
        "Expected shared counter balance is below ₹0.00. Admin review is required before finalizing closing.",
    });
  }

  if (previousDayUnresolved) {
    const earliestPendingDate = outstandingEarlier[0]?.businessDate ?? previousDayBusinessDate;
    safeAlerts.push({
      id: `alert_prev_unresolved_${earliestPendingDate}`,
      severity: "warning",
      title: "Provisional opening balance",
      message: `Previous business day (${formatBusinessDate(earliestPendingDate)}) closing is pending Admin verification. Today's opening balance is provisional.`,
    });
  }

  if (isSubmittedStale && staleReason) {
    safeAlerts.push({
      id: `alert_closing_stale_${businessDate}`,
      severity: "warning",
      title: "Submitted count marked stale",
      message: staleReason,
    });
  }

  if (closingLifecycle === "open") {
    safeAlerts.push({
      id: `alert_closing_pending_${businessDate}`,
      severity: "info",
      title: "Daily closing pending",
      message: `Counter reconciliation for ${formatBusinessDate(businessDate)} is open. Submit physical cash count at end of day.`,
    });
  } else if (closingLifecycle === "recount_required") {
    safeAlerts.push({
      id: `alert_closing_recount_${businessDate}`,
      severity: "warning",
      title: "Physical cash recount requested",
      message: recountReason
        ? `Admin requested a recount: ${recountReason}`
        : "Admin requested a fresh physical cash count for today's closing.",
    });
  } else if (closingLifecycle === "submitted") {
    safeAlerts.push({
      id: `alert_closing_submitted_${businessDate}`,
      severity: "warning",
      title: "Closing awaiting Admin verification",
      message: `Today's physical cash count has been submitted and is awaiting Admin verification and lock.`,
    });
  } else if (closingLifecycle === "locked") {
    safeAlerts.push({
      id: `alert_closing_locked_${businessDate}`,
      severity: "info",
      title: "Current business day closed",
      message: `Daily closing for ${formatBusinessDate(businessDate)} has been verified and locked by Admin.`,
    });
  }

  const statusSummary =
    closingLifecycle === "locked"
      ? "Verified and locked for today."
      : closingLifecycle === "recount_required"
        ? "Recount requested by Admin."
        : closingLifecycle === "submitted"
          ? "Submitted count awaiting Admin verification."
          : "Counter open for today's entries.";

  return {
    businessDate,
    closingStatus,
    closingLifecycle,
    recountReason,
    isSubmittedStale,
    staleReason,
    negativeExpectedBalance,
    previousDayBusinessDate,
    previousDayUnresolved,
    isProvisionalOpening,
    statusSummary,
    safeAlerts,
  };
}

/**
 * Projects any transaction into an Admin-authorized read-only shape (no raw storageKey).
 */
export function toAdminSafeTransaction(params: {
  transaction: CashTransaction;
  usersById: ReadonlyMap<string, User>;
  categoriesById: ReadonlyMap<string, Category>;
  departmentsById: ReadonlyMap<string, Department>;
  transactionsById?: ReadonlyMap<string, CashTransaction>;
  correctionOperationsById?: ReadonlyMap<string, CorrectionOperation>;
  pendingRequestByTxId?: ReadonlyMap<string, CorrectionRequest>;
}): AdminSafeTransaction {
  const {
    transaction,
    usersById,
    categoriesById,
    departmentsById,
    transactionsById,
    correctionOperationsById,
    pendingRequestByTxId,
  } = params;
  const actor = usersById.get(transaction.actorUserId);
  const category = transaction.categoryId
    ? categoriesById.get(transaction.categoryId)
    : undefined;
  const department = transaction.departmentId
    ? departmentsById.get(transaction.departmentId)
    : undefined;

  const fallbackDepartmentName =
    transaction.type === "handover" || transaction.type === "adjustment"
      ? "Shared Counter"
      : "Unknown Department";
  const fallbackCategoryName =
    transaction.type === "handover"
      ? "Cash Handover"
      : transaction.type === "adjustment"
        ? "Signed Adjustment"
        : "Uncategorized";

  const receivedByUser = transaction.receivedByUserId
    ? usersById.get(transaction.receivedByUserId)
    : undefined;
  const correctedByAdmin = transaction.correctedByAdminUserId
    ? usersById.get(transaction.correctedByAdminUserId)
    : undefined;

  const effectiveStatus = getEffectiveTransactionStatus(
    transaction,
    correctionOperationsById
  );

  // Locate linked correction operation if this tx was superseded or is part of an operation
  let linkedOp: CorrectionOperation | undefined = transaction.correctionOperationId
    ? correctionOperationsById?.get(transaction.correctionOperationId)
    : undefined;
  if (!linkedOp && correctionOperationsById) {
    for (const op of correctionOperationsById.values()) {
      if (op.originalTransactionId === transaction.id) {
        linkedOp = op;
        break;
      }
    }
  }

  const reversesTx = transaction.reversesTransactionId
    ? transactionsById?.get(transaction.reversesTransactionId)
    : undefined;
  const replacesTx = transaction.replacesTransactionId
    ? transactionsById?.get(transaction.replacesTransactionId)
    : undefined;
  const pendingReq = pendingRequestByTxId?.get(transaction.id);
  const elig = isTransactionEligibleForOrdinaryCorrection(
    transaction,
    correctionOperationsById
  );

  return {
    id: transaction.id,
    referenceCode: transaction.referenceCode,
    businessDate: transaction.businessDate,
    createdAt: transaction.createdAt,
    type: transaction.type,
    amountPaise: transaction.amountPaise,
    actorUserId: transaction.actorUserId,
    actorName: transaction.actorNameSnapshot ?? actor?.name ?? "Unknown User",
    departmentId: transaction.departmentId,
    departmentName:
      transaction.departmentNameSnapshot ??
      department?.name ??
      fallbackDepartmentName,
    categoryId: transaction.categoryId,
    categoryName:
      transaction.categoryNameSnapshot ?? category?.name ?? fallbackCategoryName,
    ...(category &&
    transaction.categoryNameSnapshot &&
    category.name !== transaction.categoryNameSnapshot
      ? { currentCategoryName: category.name }
      : {}),
    isProvisionalCategory: Boolean(category?.isProvisional),
    collectionMode: transaction.collectionMode,
    customerName: transaction.customerName,
    consolidatedReference: transaction.consolidatedReference,
    salesCount: transaction.salesCount,
    purpose: transaction.purpose,
    recipient: transaction.recipient,
    sourceReference: transaction.sourceReference,
    handoverSourceType: transaction.handoverSourceType,
    handoverSourceUserId: transaction.handoverSourceUserId,
    receivedByUserId: transaction.receivedByUserId,
    receivedByName: receivedByUser?.name,
    physicalReceiptConfirmed: transaction.physicalReceiptConfirmed,
    physicalReceiptConfirmedAt: transaction.physicalReceiptConfirmedAt,
    linkedClosingId: transaction.linkedClosingId,
    adjustmentReason: transaction.adjustmentReason,
    remarks: transaction.remarks,
    backdateReason: transaction.backdateReason,
    ...(transaction.receiptAttachment
      ? {
          receiptAttachment: {
            id: transaction.receiptAttachment.id,
            transactionId: transaction.receiptAttachment.transactionId,
            fileName: transaction.receiptAttachment.fileName,
            mimeType: transaction.receiptAttachment.mimeType,
            sizeBytes: transaction.receiptAttachment.sizeBytes,
            createdAt: transaction.receiptAttachment.createdAt,
          },
        }
      : {}),
    entryRole: transaction.entryRole ?? "standard",
    effectiveStatus,
    correctionOperationId:
      transaction.correctionOperationId ?? linkedOp?.id,
    reversesTransactionId: transaction.reversesTransactionId,
    reversesReferenceCode: reversesTx?.referenceCode,
    replacesTransactionId: transaction.replacesTransactionId,
    replacesReferenceCode: replacesTx?.referenceCode,
    supersededByCorrectionId: transaction.supersededByCorrectionId,
    reversedByTransactionId:
      effectiveStatus === "superseded" ? linkedOp?.reversalTransactionId : undefined,
    reversedByReferenceCode:
      effectiveStatus === "superseded" ? linkedOp?.reversalTransactionRef : undefined,
    replacedByTransactionId:
      effectiveStatus === "superseded"
        ? linkedOp?.replacementTransactionId ?? undefined
        : undefined,
    replacedByReferenceCode:
      effectiveStatus === "superseded"
        ? linkedOp?.replacementTransactionRef ?? undefined
        : undefined,
    correctedByAdminName: correctedByAdmin?.name,
    pendingCorrectionRequestId: pendingReq?.id,
    pendingCorrectionRequestRef: pendingReq?.referenceCode,
    canAdminCorrect: elig.eligible,
  };
}

/**
 * Selects and deterministically sorts all current-day ledger records (newest first) for Admin view.
 */
export function selectAdminTodayTransactions(params: {
  transactions: readonly CashTransaction[];
  businessDate: string;
  users: readonly User[];
  categories: readonly Category[];
  departments: readonly Department[];
  correctionOperations?: readonly CorrectionOperation[];
  correctionRequests?: readonly CorrectionRequest[];
}): AdminSafeTransaction[] {
  const usersById = new Map(params.users.map((u) => [u.id, u]));
  const categoriesById = new Map(params.categories.map((c) => [c.id, c]));
  const departmentsById = new Map(params.departments.map((d) => [d.id, d]));
  const transactionsById = new Map(params.transactions.map((t) => [t.id, t]));
  const correctionOperationsById = new Map(
    (params.correctionOperations ?? []).map((o) => [o.id, o])
  );
  const pendingRequestByTxId = new Map(
    (params.correctionRequests ?? [])
      .filter((r) => r.status === "pending")
      .map((r) => [r.originalTransactionId, r])
  );

  return params.transactions
    .filter((tx) => tx.businessDate === params.businessDate)
    .map((tx, index) => ({
      index,
      item: toAdminSafeTransaction({
        transaction: tx,
        usersById,
        categoriesById,
        departmentsById,
        transactionsById,
        correctionOperationsById,
        pendingRequestByTxId,
      }),
    }))
    .sort((a, b) => {
      if (a.item.createdAt !== b.item.createdAt) {
        return a.item.createdAt > b.item.createdAt ? -1 : 1;
      }
      if (a.index !== b.index) {
        return b.index - a.index;
      }
      return a.item.id > b.item.id ? -1 : 1;
    })
    .map(({ item }) => item);
}

/** Cash In and Expense totals per business day, for the dashboard trend. */
export function computeDailyCashFlow(params: {
  transactions: readonly CashTransaction[];
  businessDates: readonly string[];
}): DailyCashFlow[] {
  return params.businessDates.map((businessDate) => {
    const rows = params.transactions.filter((tx) => tx.businessDate === businessDate);
    // Reversals carry negative amounts, so a plain sum stays correct after corrections.
    const total = (type: CashTransaction["type"]) =>
      rows.reduce((sum, tx) => (tx.type === type ? sum + tx.amountPaise : sum), 0);
    return {
      businessDate,
      cashInPaise: total("cash_in"),
      expensePaise: total("expense"),
      hasRecords: rows.length > 0,
    };
  });
}

/**
 * Computes department-wise Cash In, Expense, counts, and Net Cash Activity (NOT cash balances).
 * Monetary sums naturally net reversals (-original) with replacements; counts reflect effective transactions only.
 */
export function computeAdminDepartmentSummaries(params: {
  departments: readonly Department[];
  transactions: readonly CashTransaction[];
  businessDate: string;
}): AdminDepartmentSummary[] {
  const { departments, transactions, businessDate } = params;
  return departments
    .filter((d) => d.active)
    .map((department) => {
      let cashInTotalPaise = 0;
      let expenseTotalPaise = 0;
      let cashInCount = 0;
      let expenseCount = 0;

      for (const tx of transactions) {
        if (
          tx.businessDate !== businessDate ||
          tx.departmentId !== department.id
        ) {
          continue;
        }
        const isEffectiveVersion =
          tx.entryRole !== "reversal" && !tx.supersededByCorrectionId;
        if (tx.type === "cash_in") {
          cashInTotalPaise += tx.amountPaise;
          if (isEffectiveVersion) cashInCount += 1;
        } else if (tx.type === "expense") {
          expenseTotalPaise += tx.amountPaise;
          if (isEffectiveVersion) expenseCount += 1;
        }
      }

      return {
        departmentId: department.id,
        departmentCode: department.code,
        departmentName: department.name,
        cashInTotalPaise,
        expenseTotalPaise,
        netActivityPaise: cashInTotalPaise - expenseTotalPaise,
        cashInCount,
        expenseCount,
      };
    });
}

/**
 * Computes Staff-wise current-day Cash In & Expense totals dynamically from catalog & ledger.
 */
export function computeAdminStaffSummaries(params: {
  users: readonly User[];
  departments: readonly Department[];
  transactions: readonly CashTransaction[];
  businessDate: string;
}): AdminStaffSummary[] {
  const departmentsById = new Map(params.departments.map((d) => [d.id, d]));
  return params.users
    .filter((u) => u.role === "staff")
    .map((user) => {
      let cashInTotalPaise = 0;
      let expenseTotalPaise = 0;
      let cashInCount = 0;
      let expenseCount = 0;
      let lastTransactionAt: string | null = null;

      for (const tx of params.transactions) {
        if (
          tx.businessDate !== params.businessDate ||
          tx.actorUserId !== user.id
        ) {
          continue;
        }
        const isEffectiveVersion =
          tx.entryRole !== "reversal" && !tx.supersededByCorrectionId;
        if (tx.type === "cash_in") {
          cashInTotalPaise += tx.amountPaise;
          if (isEffectiveVersion) cashInCount += 1;
        } else if (tx.type === "expense") {
          expenseTotalPaise += tx.amountPaise;
          if (isEffectiveVersion) expenseCount += 1;
        }
        if (isEffectiveVersion && (!lastTransactionAt || tx.createdAt > lastTransactionAt)) {
          lastTransactionAt = tx.createdAt;
        }
      }

      const dept = user.departmentId
        ? departmentsById.get(user.departmentId)
        : undefined;

      return {
        userId: user.id,
        name: user.name,
        displayLabel: user.displayLabel,
        avatarInitials: user.avatarInitials,
        departmentId: user.departmentId,
        departmentName: dept?.name ?? "Unassigned",
        active: user.active,
        cashInTotalPaise,
        expenseTotalPaise,
        cashInCount,
        expenseCount,
        lastTransactionAt,
      };
    });
}

/**
 * Computes category-wise current-day Cash In and Expense breakdowns without double-counting
 * consolidated collections or superseded/reversed correction versions.
 */
export function computeAdminCategorySummaries(params: {
  categories: readonly Category[];
  departments: readonly Department[];
  transactions: readonly CashTransaction[];
  businessDate: string;
}): AdminCategorySummary[] {
  const departmentsById = new Map(params.departments.map((d) => [d.id, d]));

  return params.categories
    .filter((c) => c.active)
    .map((category) => {
      let cashInTotalPaise = 0;
      let expenseTotalPaise = 0;
      let cashInCount = 0;
      let expenseCount = 0;
      let consolidatedSalesCount = 0;

      for (const tx of params.transactions) {
        if (
          tx.businessDate !== params.businessDate ||
          tx.categoryId !== category.id
        ) {
          continue;
        }
        const isEffectiveVersion =
          tx.entryRole !== "reversal" && !tx.supersededByCorrectionId;
        if (tx.type === "cash_in") {
          cashInTotalPaise += tx.amountPaise;
          if (isEffectiveVersion) {
            cashInCount += 1;
            if (
              tx.collectionMode === "consolidated" &&
              typeof tx.salesCount === "number"
            ) {
              consolidatedSalesCount += tx.salesCount;
            }
          }
        } else if (tx.type === "expense") {
          expenseTotalPaise += tx.amountPaise;
          if (isEffectiveVersion) expenseCount += 1;
        }
      }

      const department = departmentsById.get(category.departmentId);
      return {
        categoryId: category.id,
        categoryName: category.name,
        departmentId: category.departmentId,
        departmentName: department?.name ?? "Unknown Department",
        isProvisional: Boolean(category.isProvisional),
        supportsCashIn: category.allowedTransactionTypes.includes("cash_in"),
        supportsExpense: category.allowedTransactionTypes.includes("expense"),
        cashInTotalPaise,
        expenseTotalPaise,
        cashInCount,
        expenseCount,
        consolidatedSalesCount,
      };
    });
}

export function buildAdminOperationalStatus(params: {
  businessDate: string;
  currentClosing: DailyClosing | null;
  previousDayClosing: DailyClosing | null;
  usersById: ReadonlyMap<string, User>;
  allClosings?: readonly DailyClosing[];
  expectedBalancePaise?: MoneyAmount;
}): AdminOperationalStatusSnapshot {
  const base = buildSafeOperationalStatus({
    businessDate: params.businessDate,
    currentClosing: params.currentClosing,
    previousDayClosing: params.previousDayClosing,
    allClosings: params.allClosings,
    expectedBalancePaise: params.expectedBalancePaise,
  });
  const submitter = params.currentClosing?.submittedByUserId
    ? params.usersById.get(params.currentClosing.submittedByUserId)
    : undefined;
  const verifier = params.currentClosing?.verifiedByUserId
    ? params.usersById.get(params.currentClosing.verifiedByUserId)
    : undefined;
  const outstandingEarlier = params.allClosings
    ? listOutstandingClosings(params.allClosings, params.businessDate)
    : params.previousDayClosing && params.previousDayClosing.status !== "locked"
      ? [params.previousDayClosing]
      : [];

  return {
    ...base,
    previousDayExpectedPaise:
      params.previousDayClosing?.expectedClosingPaise ?? null,
    previousDayCountedPaise:
      params.previousDayClosing?.actualCountedPaise ?? null,
    todaySubmittedByName: submitter?.name ?? null,
    todaySubmittedAt: params.currentClosing?.submittedAt ?? null,
    todayVerifiedByName: verifier?.name ?? null,
    todayVerifiedAt: params.currentClosing?.verifiedAt ?? null,
    outstandingClosingCount: outstandingEarlier.length,
    outstandingClosingDates: outstandingEarlier.map((c) => c.businessDate),
  };
}
