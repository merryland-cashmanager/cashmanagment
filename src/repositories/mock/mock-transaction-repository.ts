import { correctionRevision, downstreamBlock } from "@/lib/correction-review";
import { reconcileEntry } from "@/lib/entry-impact";
import { requireCurrentActor } from "@/stores/demo-storage";
import {
  DEMO_CATEGORIES,
  DEMO_CATEGORY_PERMISSIONS,
  DEMO_DEPARTMENTS,
  DEMO_USERS,
} from "@/mocks/seed";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@/lib/dates";
import {
  collectTransactionLineageIds,
  computeSharedCounterSnapshot,
  computeTransactionFingerprint,
  isTransactionEligibleForOrdinaryCorrection,
} from "@/lib/ledger";
import { formatINR } from "@/lib/money";
import type {
  ExpenseIdempotencyCheckInput,
  ExpenseIdempotencyCheckResult,
  HandoverIdempotencyCheckInput,
  HandoverIdempotencyCheckResult,
  TransactionRepository,
} from "@/repositories/contracts";
import {
  ledgerStorageAdapter,
  withLedgerMutationLock,
  type LedgerPersistenceAdapter,
  type PersistedLedgerState,
} from "@/stores/ledger-storage";
import type {
  AuditEvent,
  AuditEventType,
  CashTransaction,
  ClosingRecountRequest,
  ClosingSubmissionRevision,
  CommitCorrectionRecordPayload,
  CorrectionOperation,
  CorrectionRequest,
  CreateCashInRecordPayload,
  CreateCorrectionRequestPayload,
  CreateExpenseRecordPayload,
  CreateHandoverRecordPayload,
  DailyClosing,
  MoneyAmount,
  Notification,
  RejectCorrectionRequestPayload,
  ReportLedgerSnapshot,
  RequestClosingRecountPayload,
  SubmitClosingRecordPayload,
  UserRole,
  VerifyAndLockClosingPayload,
} from "@/types";

export class DuplicateConsolidatedReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuplicateConsolidatedReferenceError";
  }
}

export class IdempotencyConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IdempotencyConflictError";
  }
}

export class InsufficientCashBalanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InsufficientCashBalanceError";
  }
}

export class CatalogAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogAuthorizationError";
  }
}

function assertEntryAuthorization(
  state: PersistedLedgerState,
  params: {
    actorUserId: string;
    departmentId: string;
    categoryId: string;
    type: "cash_in" | "expense";
  }
): {
  actorName: string;
  departmentName: string;
  categoryName: string;
} {
  const actor = state.catalogUsers.find((u) => u.id === params.actorUserId);
  if (!actor || !actor.active) {
    throw new CatalogAuthorizationError(
      "Your Staff account is deactivated or unavailable. Contact your Owner / Admin."
    );
  }
  if (actor.role !== "admin" && (actor.role !== "staff" || actor.departmentId !== params.departmentId)) {
    throw new CatalogAuthorizationError(
      "Your department assignment changed. Refresh your workspace before recording entries."
    );
  }

  const department = DEMO_DEPARTMENTS.find(
    (d) => d.id === params.departmentId && d.active
  );
  if (!department) {
    throw new CatalogAuthorizationError(
      "Assigned department is not currently active."
    );
  }

  const category = state.catalogCategories.find(
    (c) => c.id === params.categoryId
  );
  if (!category || !category.active) {
    throw new CatalogAuthorizationError(
      "Selected category was deactivated by Admin and can no longer be used for new transactions."
    );
  }
  if (
    category.departmentId !== params.departmentId ||
    !category.allowedTransactionTypes.includes(params.type)
  ) {
    throw new CatalogAuthorizationError(
      `Category "${category.name}" is not enabled for ${
        params.type === "cash_in" ? "Cash In" : "Expense"
      } in ${department.name}.`
    );
  }

  const perm = state.catalogPermissions.find(
    (p) => p.userId === params.actorUserId && p.categoryId === params.categoryId
  );
  const allowed =
    params.type === "cash_in" ? Boolean(perm?.canCashIn) : Boolean(perm?.canExpense);
  if (actor.role !== "admin" && !allowed) {
    throw new CatalogAuthorizationError(
      `Your access to "${category.name}" has been updated or revoked by Admin.`
    );
  }

  return {
    actorName: actor.name,
    departmentName: department.name,
    categoryName: category.name,
  };
}

function legacySubmitter(state: PersistedLedgerState, userId: string) {
  const actor = state.catalogUsers.find(user => user.id === userId);
  if (!actor) throw new ClosingConflictError("Cannot establish the original closing submitter.");
  return { submittedByName: actor.name, submittedByRole: actor.role };
}

function assertActiveCatalogUserInState(
  state: PersistedLedgerState,
  userId: string
) {
  const user = state.catalogUsers.find((u) => u.id === userId);
  if (!user || !user.active) {
    throw new CatalogAuthorizationError(
      "Account is inactive or unavailable. Sign in again."
    );
  }
  return user;
}

export class ClosedDayMutationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClosedDayMutationError";
  }
}

export class StaleClosingSnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StaleClosingSnapshotError";
  }
}

export class ClosingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClosingConflictError";
  }
}

export class HistoricalPolicyBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HistoricalPolicyBlockedError";
  }
}

function nextUniqueSuffix(): string {
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function buildAuditEvent(params: {
  eventType: AuditEventType;
  entityType: AuditEvent["entityType"];
  entityId: string;
  entityReferenceCode?: string;
  businessDate: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  occurredAt?: string;
  action: string;
  summary: string;
  reason?: string;
  beforeValues?: Record<string, unknown>;
  afterValues?: Record<string, unknown>;
  relatedTransactionIds?: readonly string[];
  relatedTransactionRefs?: readonly string[];
  correctionRequestId?: string;
  correctionOperationId?: string;
  closingId?: string;
  correlationId?: string;
}): AuditEvent {
  return {
    id: `aud_${Date.now()}_${nextUniqueSuffix()}`,
    eventType: params.eventType,
    entityType: params.entityType,
    entityId: params.entityId,
    ...(params.entityReferenceCode
      ? { entityReferenceCode: params.entityReferenceCode }
      : {}),
    businessDate: params.businessDate,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    occurredAt: params.occurredAt ?? new Date().toISOString(),
    action: params.action,
    summary: params.summary,
    ...(params.reason ? { reason: params.reason } : {}),
    ...(params.beforeValues ? { beforeValues: params.beforeValues } : {}),
    ...(params.afterValues ? { afterValues: params.afterValues } : {}),
    ...(params.relatedTransactionIds
      ? { relatedTransactionIds: params.relatedTransactionIds }
      : {}),
    ...(params.relatedTransactionRefs
      ? { relatedTransactionRefs: params.relatedTransactionRefs }
      : {}),
    ...(params.correctionRequestId
      ? { correctionRequestId: params.correctionRequestId }
      : {}),
    ...(params.correctionOperationId
      ? { correctionOperationId: params.correctionOperationId }
      : {}),
    ...(params.closingId ? { closingId: params.closingId } : {}),
    ...(params.correlationId ? { correlationId: params.correlationId } : {}),
  };
}

export function normalizeConsolidatedReference(reference: string): string {
  return reference.trim().toUpperCase();
}

function isSameCashInPayload(
  existing: CashTransaction,
  payload: CreateCashInRecordPayload
): boolean {
  return (
    existing.type === "cash_in" &&
    existing.backdateReason === payload.backdateReason &&
    existing.actorUserId === payload.actorUserId &&
    existing.departmentId === payload.departmentId &&
    existing.categoryId === payload.categoryId &&
    existing.businessDate === payload.businessDate &&
    existing.amountPaise === payload.amountPaise &&
    existing.collectionMode === payload.collectionMode &&
    (existing.customerName ?? undefined) === (payload.customerName ?? undefined) &&
    (existing.consolidatedReference ?? undefined) ===
      (payload.consolidatedReference ?? undefined) &&
    (existing.salesCount ?? undefined) === (payload.salesCount ?? undefined) &&
    (existing.remarks ?? undefined) === (payload.remarks ?? undefined)
  );
}

function isSameExpensePayload(
  existing: CashTransaction,
  payload: ExpenseIdempotencyCheckInput
): boolean {
  const existingFileName = existing.receiptAttachment?.fileName ?? undefined;
  const existingSizeBytes = existing.receiptAttachment?.sizeBytes ?? undefined;
  return (
    existing.type === "expense" &&
    existing.backdateReason === payload.backdateReason &&
    existing.actorUserId === payload.actorUserId &&
    existing.departmentId === payload.departmentId &&
    existing.categoryId === payload.categoryId &&
    existing.businessDate === payload.businessDate &&
    existing.amountPaise === payload.amountPaise &&
    (existing.purpose ?? undefined) === payload.purpose &&
    (existing.recipient ?? undefined) === (payload.recipient ?? undefined) &&
    (existing.remarks ?? undefined) === (payload.remarks ?? undefined) &&
    existingFileName === (payload.receiptFileName ?? undefined) &&
    existingSizeBytes === (payload.receiptSizeBytes ?? undefined)
  );
}

function isSameHandoverPayload(
  existing: CashTransaction,
  payload: HandoverIdempotencyCheckInput
): boolean {
  return (
    existing.type === "handover" &&
    existing.actorUserId === payload.actorUserId &&
    (existing.receivedByUserId ?? undefined) === payload.receivedByUserId &&
    existing.businessDate === payload.businessDate &&
    existing.amountPaise === payload.amountPaise &&
    (existing.handoverSourceType ?? undefined) === payload.handoverSourceType &&
    (existing.handoverSourceUserId ?? undefined) ===
      (payload.handoverSourceUserId ?? undefined) &&
    (existing.sourceReference ?? undefined) === payload.sourceReference &&
    (existing.remarks ?? undefined) === (payload.remarks ?? undefined)
  );
}

export class MockTransactionRepository implements TransactionRepository {
  private readonly adapter: LedgerPersistenceAdapter;
  private readonly dateProvider: () => string;

  constructor(options?: {
    adapter?: LedgerPersistenceAdapter;
    dateProvider?: () => string;
  }) {
    this.adapter = options?.adapter ?? ledgerStorageAdapter;
    this.dateProvider = options?.dateProvider ?? getCurrentBusinessDateIST;
  }

  private loadState(): PersistedLedgerState {
    const raw = this.adapter.loadOrSeed(this.dateProvider());
    return {
      ...raw,
      catalogRevision:
        typeof raw.catalogRevision === "number" ? raw.catalogRevision : 1,
      catalogUsers: Array.isArray(raw.catalogUsers)
        ? raw.catalogUsers
        : DEMO_USERS.map((u) => ({ ...u, sessionVersion: 1 })),
      catalogCategories: Array.isArray(raw.catalogCategories)
        ? raw.catalogCategories
        : DEMO_CATEGORIES.map((c) => ({
            ...c,
            allowedTransactionTypes: [...c.allowedTransactionTypes],
          })),
      catalogPermissions: Array.isArray(raw.catalogPermissions)
        ? raw.catalogPermissions
        : DEMO_CATEGORY_PERMISSIONS.map((p) => ({ ...p })),
    };
  }

  async listTransactionsByDate(
    businessDate: string
  ): Promise<readonly CashTransaction[]> {
    const state = this.loadState();
    return state.transactions.filter(
      (transaction) => transaction.businessDate === businessDate
    );
  }

  async listAllTransactions(): Promise<readonly CashTransaction[]> {
    const state = this.loadState();
    return [...state.transactions];
  }

  async listCorrectionRequests(): Promise<readonly CorrectionRequest[]> {
    const state = this.loadState();
    return [...state.correctionRequests];
  }

  async listCorrectionOperations(): Promise<readonly CorrectionOperation[]> {
    const state = this.loadState();
    return [...state.correctionOperations];
  }

  async listAuditEvents(): Promise<readonly AuditEvent[]> {
    const state = this.loadState();
    return [...state.auditEvents];
  }

  async getReportLedgerSnapshot(): Promise<ReportLedgerSnapshot> {
    // Report reads must not project a synthetic open closing at IST rollover.
    const state = this.adapter.loadOrSeed(this.dateProvider(), { recordedOnly: true });
    const closingSig = Object.keys(state.closingsByDate)
      .sort()
      .map((d) => {
        const c = state.closingsByDate[d];
        return `${d}:${c.status}:${c.version}:${c.recountRequested ? 1 : 0}:${c.finalClosingBalancePaise ?? ""}`;
      })
      .join(",");
    const openingSig = Object.keys(state.openingBalanceByDate)
      .sort()
      .map((d) => `${d}:${state.openingBalanceByDate[d]}`)
      .join(",");
    const lastTxId =
      state.transactions.length > 0
        ? state.transactions[state.transactions.length - 1]?.id ?? ""
        : "";
    const snapshotRevisionId = [
      state.seededBusinessDate,
      `cat:${state.catalogRevision}`,
      state.transactions.length,
      lastTxId,
      state.correctionOperations.length,
      state.correctionRequests.length,
      state.auditEvents.length,
      openingSig,
      closingSig,
    ].join("|");

    return {
      snapshotRevisionId,
      capturedAt: new Date().toISOString(),
      seededBusinessDate: state.seededBusinessDate,
      openingBalanceByDate: { ...state.openingBalanceByDate },
      closingsByDate: { ...state.closingsByDate },
      transactions: [...state.transactions],
      correctionRequests: [...state.correctionRequests],
      correctionOperations: [...state.correctionOperations],
      auditEvents: [...state.auditEvents],
    };
  }

  async getTransactionById(
    transactionId: string
  ): Promise<CashTransaction | null> {
    const state = this.loadState();
    return (
      state.transactions.find(
        (transaction) => transaction.id === transactionId
      ) ?? null
    );
  }

  async getOpeningBalanceForDate(businessDate: string): Promise<MoneyAmount> {
    const state = this.loadState();
    if (businessDate in state.openingBalanceByDate) {
      return state.openingBalanceByDate[businessDate];
    }
    const priorDates = Object.keys(state.openingBalanceByDate)
      .filter((d) => d < businessDate)
      .sort();
    const latestDate = priorDates[priorDates.length - 1];
    if (!latestDate) return 0;

    const latestClosing = state.closingsByDate[latestDate];
    if (
      latestClosing?.status === "locked" &&
      typeof latestClosing.finalClosingBalancePaise === "number"
    ) {
      return latestClosing.finalClosingBalancePaise;
    }
    const baseOpening = state.openingBalanceByDate[latestDate] ?? 0;
    const snap = computeSharedCounterSnapshot({
      businessDate: latestDate,
      openingBalancePaise: baseOpening,
      transactions: state.transactions,
      isProvisionalOpening: false,
    });
    return snap.sharedCashBalancePaise;
  }

  async getDailyClosing(businessDate: string): Promise<DailyClosing | null> {
    const state = this.loadState();
    return state.closingsByDate[businessDate] ?? null;
  }

  async listClosings(): Promise<readonly DailyClosing[]> {
    const state = this.loadState();
    return Object.values(state.closingsByDate).sort((a, b) =>
      a.businessDate.localeCompare(b.businessDate)
    );
  }

  async listKnownBusinessDates(): Promise<readonly string[]> {
    const state = this.loadState();
    const dates = new Set<string>([
      ...Object.keys(state.openingBalanceByDate),
      ...Object.keys(state.closingsByDate),
    ]);
    return Array.from(dates).sort();
  }

  async createCashInTransaction(
    payload: CreateCashInRecordPayload
  ): Promise<{ transaction: CashTransaction; wasIdempotentReplay: boolean }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actor = assertActiveCatalogUserInState(state, payload.actorUserId);
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.actorUserId, actor.role, payload.actorSignedInAt);
      }

      // 1. Idempotency check (prevents duplicate commits from double-clicks / retries)
      const existingTxId = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingTxId) {
        const existingTx = state.transactions.find(
          (tx) => tx.id === existingTxId
        );
        if (existingTx && isSameCashInPayload(existingTx, payload)) {
          return { transaction: existingTx, wasIdempotentReplay: true };
        }
        throw new IdempotencyConflictError(
          "This submission key was already used for a different transaction."
        );
      }

      // 1b. Enforce closing & active catalog authorization inside commit lock
      const currentClosing = state.closingsByDate[payload.businessDate] ?? null;
      if (currentClosing?.status === "locked") {
        throw new ClosedDayMutationError(
          "Daily closing is locked for today. New Cash In entries are not permitted."
        );
      }
      if (currentClosing?.status === "submitted") {
        throw new ClosedDayMutationError(
          "Daily closing has been submitted for Admin verification. New entries are paused unless returned to open."
        );
      }

      const authSnapshots = assertEntryAuthorization(state, {
        actorUserId: payload.actorUserId,
        departmentId: payload.departmentId,
        categoryId: payload.categoryId,
        type: "cash_in",
      });

      if (payload.collectionMode === "consolidated" &&
          !state.catalogCategories.find(c => c.id === payload.categoryId)?.supportsConsolidatedCollection) {
        throw new CatalogAuthorizationError("Consolidated collection unavailable.");
      }
      // 2. Provisional consolidated reference uniqueness per department + IST business date
      if (
        payload.collectionMode === "consolidated" &&
        payload.consolidatedReference
      ) {
        const normalizedNewRef = normalizeConsolidatedReference(
          payload.consolidatedReference
        );
        const duplicateRef = state.transactions.some(
          (tx) =>
            tx.type === "cash_in" &&
            tx.entryRole !== "reversal" &&
            !tx.supersededByCorrectionId &&
            tx.collectionMode === "consolidated" &&
            tx.departmentId === payload.departmentId &&
            tx.businessDate === payload.businessDate &&
            typeof tx.consolidatedReference === "string" &&
            normalizeConsolidatedReference(tx.consolidatedReference) ===
              normalizedNewRef
        );
        if (duplicateRef) {
          throw new DuplicateConsolidatedReferenceError(
            "This consolidated collection reference has already been recorded for this department and date."
          );
        }
      }

      // 3. Construct immutable Cash In record
      const cashInCount =
        state.transactions.filter((tx) => tx.type === "cash_in").length + 1;
      const sequenceStr = String(100 + cashInCount).padStart(3, "0");
      const uniqueSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
      const newTx: CashTransaction = {
        id: `tx_in_${Date.now()}_${uniqueSuffix}`,
        referenceCode: `CT-IN-${sequenceStr}`,
        businessDate: payload.businessDate,
        createdAt: new Date().toISOString(),
        type: "cash_in",
        amountPaise: payload.amountPaise,
        actorUserId: payload.actorUserId,
        departmentId: payload.departmentId,
        categoryId: payload.categoryId,
        ...(payload.backdateReason ? {backdateReason:payload.backdateReason} : {}),
        actorNameSnapshot: authSnapshots.actorName,
        departmentNameSnapshot: authSnapshots.departmentName,
        categoryNameSnapshot: authSnapshots.categoryName,
        collectionMode: payload.collectionMode,
        ...(payload.collectionMode === "individual"
          ? { customerName: payload.customerName }
          : {
              consolidatedReference: payload.consolidatedReference,
              ...(typeof payload.salesCount === "number"
                ? { salesCount: payload.salesCount }
                : {}),
            }),
        ...(payload.remarks ? { remarks: payload.remarks } : {}),
      };

      const auditEvt = buildAuditEvent({
        eventType: "cash_in_created",
        entityType: "transaction",
        entityId: newTx.id,
        entityReferenceCode: newTx.referenceCode,
        businessDate: newTx.businessDate,
        actorUserId: newTx.actorUserId,
        actorName: authSnapshots.actorName,
        actorRole: actor.role,
        reason: payload.backdateReason,
        occurredAt: newTx.createdAt,
        action: "Cash In Recorded",
        summary: `Recorded Cash In ${newTx.referenceCode} for ${formatINR(
          newTx.amountPaise
        )}${newTx.consolidatedReference ? ` (${newTx.consolidatedReference})` : ""}`,
        afterValues: {
          amountPaise: newTx.amountPaise,
          categoryId: newTx.categoryId,
          collectionMode: newTx.collectionMode,
        },
        relatedTransactionIds: [newTx.id],
        relatedTransactionRefs: [newTx.referenceCode],
        correlationId: payload.idempotencyKey,
      });

      const nextState: PersistedLedgerState = {
        ...state,
        transactions: [...state.transactions, newTx],
        auditEvents: [auditEvt, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: newTx.id,
        },
      };

      // 4. Persist before returning success; throws on storage failure without returning success
      // Apply the reviewed delta to the pre-entry ledger, then publish all
      // affected maps alongside the new transaction in one storage write.
      reconcileEntry(state, payload, "cash_in", this.dateProvider(), actor);
      this.adapter.saveState(nextState);

      return { transaction: newTx, wasIdempotentReplay: false };
    });
  }

  async checkExpenseIdempotency(
    idempotencyKey: string,
    payload: ExpenseIdempotencyCheckInput
  ): Promise<ExpenseIdempotencyCheckResult> {
    const state = this.loadState();
    const existingTxId = state.idempotencyReceipts[idempotencyKey];
    if (!existingTxId) {
      return { status: "none" };
    }
    const existingTx = state.transactions.find((tx) => tx.id === existingTxId);
    if (existingTx && isSameExpensePayload(existingTx, payload)) {
      const existingNotif = state.notifications.find(
        (n) => n.relatedTransactionId === existingTx.id
      );
      return {
        status: "replay",
        transaction: existingTx,
        notificationId: existingNotif?.id ?? null,
      };
    }
    return { status: "conflict" };
  }

  async createExpenseTransaction(payload: CreateExpenseRecordPayload): Promise<{
    transaction: CashTransaction;
    notificationCreated: boolean;
    notificationId: string | null;
    wasIdempotentReplay: boolean;
  }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const actor = assertActiveCatalogUserInState(state, payload.actorUserId);
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.actorUserId, actor.role, payload.actorSignedInAt);
      }

      // 1. Idempotency check inside lock
      const existingTxId = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingTxId) {
        const existingTx = state.transactions.find(
          (tx) => tx.id === existingTxId
        );
        const samePayload =
          existingTx &&
          isSameExpensePayload(existingTx, {
            actorUserId: payload.actorUserId,
            departmentId: payload.departmentId,
            categoryId: payload.categoryId,
            businessDate: payload.businessDate,
            amountPaise: payload.amountPaise,
            purpose: payload.purpose,
            recipient: payload.recipient,
            remarks: payload.remarks,
            backdateReason: payload.backdateReason,
            receiptFileName: payload.receiptAttachment?.fileName,
            receiptSizeBytes: payload.receiptAttachment?.sizeBytes,
          });
        if (samePayload && existingTx) {
          const existingNotif = state.notifications.find(
            (n) => n.relatedTransactionId === existingTx.id
          );
          return {
            transaction: existingTx,
            notificationCreated: false,
            notificationId: existingNotif?.id ?? null,
            wasIdempotentReplay: true,
          };
        }
        throw new IdempotencyConflictError(
          "This submission key was already used for a different expense."
        );
      }

      // 2. Enforce closing status restrictions inside commit lock
      const currentClosing = state.closingsByDate[payload.businessDate] ?? null;
      if (currentClosing?.status === "locked") {
        throw new ClosedDayMutationError(
          "Daily closing is locked for today. New expenses are not permitted."
        );
      }
      if (currentClosing?.status === "submitted") {
        throw new ClosedDayMutationError(
          "Daily closing has been submitted for Admin verification. New entries are paused unless returned to open."
        );
      }

      const authSnapshots = assertEntryAuthorization(state, {
        actorUserId: payload.actorUserId,
        departmentId: payload.departmentId,
        categoryId: payload.categoryId,
        type: "expense",
      });

      if (!state.catalogUsers.some(u => u.id === payload.recipientAdminUserId && u.active && u.role === "admin")) {
        throw new CatalogAuthorizationError("Expense recipient unavailable.");
      }
      // 3. Authoritative available shared balance validation inside commit lock
      const openingBalancePaise =
        state.openingBalanceByDate[payload.businessDate] ?? 0;
      const snapshotBefore = computeSharedCounterSnapshot({
        businessDate: payload.businessDate,
        openingBalancePaise,
        transactions: state.transactions,
        isProvisionalOpening: false,
      });

      if (
        !Number.isSafeInteger(payload.amountPaise) ||
        payload.amountPaise <= 0
      ) {
        throw new Error("Expense amount must be a positive integer paise value.");
      }
      if (payload.amountPaise > snapshotBefore.sharedCashBalancePaise) {
        throw new InsufficientCashBalanceError(
          "Expense amount exceeds the available shared cash balance."
        );
      }

      // 4. Construct immutable Expense transaction & paired Admin notification
      const expenseCount =
        state.transactions.filter((tx) => tx.type === "expense").length + 1;
      const sequenceStr = String(100 + expenseCount).padStart(3, "0");
      const nowIso = new Date().toISOString();

      const newTx: CashTransaction = {
        id: payload.transactionId,
        referenceCode: `CT-EX-${sequenceStr}`,
        businessDate: payload.businessDate,
        createdAt: nowIso,
        type: "expense",
        amountPaise: payload.amountPaise,
        actorUserId: payload.actorUserId,
        departmentId: payload.departmentId,
        categoryId: payload.categoryId,
        ...(payload.backdateReason ? {backdateReason:payload.backdateReason} : {}),
        actorNameSnapshot: authSnapshots.actorName,
        departmentNameSnapshot: authSnapshots.departmentName,
        categoryNameSnapshot: authSnapshots.categoryName,
        purpose: payload.purpose,
        ...(payload.recipient ? { recipient: payload.recipient } : {}),
        ...(payload.receiptAttachment
          ? { receiptAttachment: { ...payload.receiptAttachment } }
          : {}),
        ...(payload.remarks ? { remarks: payload.remarks } : {}),
      };

      const uniqueNotifSuffix = Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase();
      const newNotification: Notification = {
        id: `ntf_exp_${Date.now()}_${uniqueNotifSuffix}`,
        recipientUserId: payload.recipientAdminUserId,
        eventId: `evt_exp_${newTx.id}`,
        type: "expense_recorded",
        title: `${authSnapshots.categoryName} Expense · ${formatINR(
          payload.amountPaise
        )}`,
        message: `${authSnapshots.actorName} (${authSnapshots.departmentName}) recorded ${formatINR(
          payload.amountPaise
        )} for ${payload.purpose} (${newTx.referenceCode}).`,
        actorName: authSnapshots.actorName,
        actorUserId: payload.actorUserId,
        departmentId: payload.departmentId,
        departmentName: authSnapshots.departmentName,
        categoryId: payload.categoryId,
        categoryName: authSnapshots.categoryName,
        amountPaise: payload.amountPaise,
        purpose: payload.purpose,
        relatedTransactionId: newTx.id,
        transactionRef: newTx.referenceCode,
        businessDate: payload.businessDate,
        hasReceipt: Boolean(payload.receiptAttachment),
        balanceSnapshotAtEventPaise:
          snapshotBefore.sharedCashBalancePaise - payload.amountPaise,
        createdAt: nowIso,
        readAt: null,
      };

      const expenseAudit = buildAuditEvent({
        eventType: "expense_created",
        entityType: "transaction",
        entityId: newTx.id,
        entityReferenceCode: newTx.referenceCode,
        businessDate: newTx.businessDate,
        actorUserId: newTx.actorUserId,
        actorName: authSnapshots.actorName,
        actorRole: actor.role,
        reason: payload.backdateReason,
        occurredAt: nowIso,
        action: "Expense Recorded",
        summary: `${authSnapshots.actorName} recorded ${authSnapshots.categoryName} expense ${newTx.referenceCode} (${formatINR(
          newTx.amountPaise
        )}) — ${payload.purpose}`,
        afterValues: {
          amountPaise: newTx.amountPaise,
          categoryId: newTx.categoryId,
          purpose: payload.purpose,
          hasReceipt: Boolean(payload.receiptAttachment),
        },
        relatedTransactionIds: [newTx.id],
        relatedTransactionRefs: [newTx.referenceCode],
        correlationId: payload.idempotencyKey,
      });

      const nextState: PersistedLedgerState = {
        ...state,
        transactions: [...state.transactions, newTx],
        notifications: [newNotification, ...state.notifications],
        auditEvents: [expenseAudit, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: newTx.id,
        },
      };

      // 5. Commit ledger record + Admin notification atomically in local ledger store
      // Apply the reviewed delta to the pre-entry ledger, then publish all
      // affected maps alongside the new transaction in one storage write.
      reconcileEntry(state, payload, "expense", this.dateProvider(), actor);
      this.adapter.saveState(nextState);

      return {
        transaction: newTx,
        notificationCreated: true,
        notificationId: newNotification.id,
        wasIdempotentReplay: false,
      };
    });
  }

  async checkHandoverIdempotency(
    idempotencyKey: string,
    payload: HandoverIdempotencyCheckInput
  ): Promise<HandoverIdempotencyCheckResult> {
    const state = this.loadState();
    const existingTxId = state.idempotencyReceipts[idempotencyKey];
    if (!existingTxId) {
      return { status: "none" };
    }
    const existingTx = state.transactions.find((tx) => tx.id === existingTxId);
    if (existingTx && isSameHandoverPayload(existingTx, payload)) {
      return {
        status: "replay",
        transaction: existingTx,
      };
    }
    return { status: "conflict" };
  }

  async createHandoverTransaction(
    payload: CreateHandoverRecordPayload
  ): Promise<{ transaction: CashTransaction; wasIdempotentReplay: boolean }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.actorUserId, "admin");
      }

      if (payload.businessDate !== this.dateProvider() || !payload.physicalReceiptConfirmed ||
          payload.receivedByUserId !== payload.actorUserId || !state.catalogUsers.some(
            u => u.active && u.id === payload.actorUserId && u.role === "admin")) {
        throw new CatalogAuthorizationError("Recheck date, Admin identity and physical receipt.");
      }
      // 1. Idempotency check inside lock (survives zero remaining balance)
      const existingTxId = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingTxId) {
        const existingTx = state.transactions.find(
          (tx) => tx.id === existingTxId
        );
        const samePayload =
          existingTx &&
          isSameHandoverPayload(existingTx, {
            actorUserId: payload.actorUserId,
            receivedByUserId: payload.receivedByUserId,
            businessDate: payload.businessDate,
            amountPaise: payload.amountPaise,
            handoverSourceType: payload.handoverSourceType,
            handoverSourceUserId: payload.handoverSourceUserId,
            sourceReference: payload.sourceReference,
            remarks: payload.remarks,
          });
        if (samePayload && existingTx) {
          return {
            transaction: existingTx,
            wasIdempotentReplay: true,
          };
        }
        throw new IdempotencyConflictError(
          "This submission key was already used for a different handover."
        );
      }

      // 2. Enforce closing status restrictions inside commit lock
      const currentClosing = state.closingsByDate[payload.businessDate] ?? null;
      if (currentClosing?.status === "locked") {
        throw new ClosedDayMutationError(
          "Daily closing is locked for today. New cash handovers are not permitted."
        );
      }
      if (currentClosing?.status === "submitted") {
        throw new ClosedDayMutationError(
          "Daily closing has been submitted for Admin verification. New handovers are paused unless returned to open."
        );
      }

      // 3. Authoritative available shared balance validation inside commit lock
      const openingBalancePaise =
        state.openingBalanceByDate[payload.businessDate] ?? 0;
      const snapshotBefore = computeSharedCounterSnapshot({
        businessDate: payload.businessDate,
        openingBalancePaise,
        transactions: state.transactions,
        isProvisionalOpening: false,
      });

      if (
        !Number.isSafeInteger(payload.amountPaise) ||
        payload.amountPaise <= 0
      ) {
        throw new Error(
          "Handover amount must be a positive integer paise value."
        );
      }
      if (payload.amountPaise > snapshotBefore.sharedCashBalancePaise) {
        throw new InsufficientCashBalanceError(
          "Handover amount exceeds the available shared cash balance."
        );
      }

      if (!currentClosing || currentClosing.recountRequested ||
          (payload.reviewedBalancePaise !== undefined && payload.reviewedBalancePaise !== snapshotBefore.sharedCashBalancePaise) ||
          (payload.handoverSourceType === "staff" && !state.catalogUsers.some(user =>
            user.id === payload.handoverSourceUserId && user.active && user.role === "staff"))) {
        throw new Error("The balance, closing or source changed. Review the handover again.");
      }

      // 4. Construct immutable Handover transaction (never emits notifications)
      const existingCodes = new Set(
        state.transactions.map((tx) => tx.referenceCode)
      );
      let nextSeq =
        state.transactions.filter((tx) => tx.type === "handover").length + 1;
      let referenceCode = `CT-HO-${String(nextSeq).padStart(3, "0")}`;
      while (existingCodes.has(referenceCode)) {
        nextSeq += 1;
        referenceCode = `CT-HO-${String(nextSeq).padStart(3, "0")}`;
      }

      const nowIso = new Date().toISOString();
      const adminActor = assertActiveCatalogUserInState(state, payload.actorUserId);
      const handoverSourceUser = payload.handoverSourceUserId
        ? state.catalogUsers.find((u) => u.id === payload.handoverSourceUserId)
        : undefined;
      if (payload.handoverSourceType === "staff" &&
          (!handoverSourceUser?.active || handoverSourceUser.role !== "staff")) {
        throw new CatalogAuthorizationError("Handover source changed. Review again.");
      }
      const newTx: CashTransaction = {
        id: payload.transactionId,
        referenceCode,
        businessDate: payload.businessDate,
        createdAt: nowIso,
        type: "handover",
        amountPaise: payload.amountPaise,
        actorUserId: payload.actorUserId,
        actorNameSnapshot: adminActor.name,
        departmentId: null,
        categoryId: null,
        sourceReference: payload.sourceReference,
        handoverSourceType: payload.handoverSourceType,
        ...(payload.handoverSourceUserId
          ? { handoverSourceUserId: payload.handoverSourceUserId }
          : {}),
        ...(handoverSourceUser
          ? { handoverSourceNameSnapshot: handoverSourceUser.name }
          : {}),
        receivedByUserId: payload.receivedByUserId,
        physicalReceiptConfirmed: payload.physicalReceiptConfirmed,
        physicalReceiptConfirmedAt: payload.physicalReceiptConfirmedAt,
        ...(payload.remarks ? { remarks: payload.remarks } : {}),
      };

      const handoverAudit = buildAuditEvent({
        eventType: "handover_created",
        entityType: "transaction",
        entityId: newTx.id,
        entityReferenceCode: newTx.referenceCode,
        businessDate: newTx.businessDate,
        actorUserId: newTx.actorUserId,
        actorName: "Owner / Admin",
        actorRole: "admin",
        occurredAt: nowIso,
        action: "Cash Handover Recorded",
        summary: `Recorded handover ${newTx.referenceCode} of ${formatINR(
          newTx.amountPaise
        )} (${payload.sourceReference})`,
        afterValues: {
          amountPaise: newTx.amountPaise,
          sourceReference: payload.sourceReference,
        },
        relatedTransactionIds: [newTx.id],
        relatedTransactionRefs: [newTx.referenceCode],
        correlationId: payload.idempotencyKey,
      });

      const nextState: PersistedLedgerState = {
        ...state,
        transactions: [...state.transactions, newTx],
        auditEvents: [handoverAudit, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: newTx.id,
        },
      };

      this.adapter.saveState(nextState);

      return {
        transaction: newTx,
        wasIdempotentReplay: false,
      };
    });
  }

  async submitClosingRecord(payload: SubmitClosingRecordPayload): Promise<{
    closing: DailyClosing;
    notificationCreated: boolean;
    wasIdempotentReplay: boolean;
  }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.actorUserId, payload.actorRole);
      }

      // 1. Check submission idempotency key inside lock
      const existingReceipt = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingReceipt) {
        if (existingReceipt.startsWith(`cls_sub:${payload.businessDate}:`)) {
          const revNum = Number(existingReceipt.split(":")[2]);
          const existingClosing = state.closingsByDate[payload.businessDate];
          const matchedRev = existingClosing?.submissionRevisions?.find(
            (r) => r.revisionNumber === revNum
          );
          if (
            existingClosing &&
            matchedRev &&
            matchedRev.submittedByUserId === payload.actorUserId &&
            matchedRev.actualCountedPaise === payload.actualCountedPaise &&
            matchedRev.expectedBalanceSnapshotPaise ===
              payload.expectedBalanceSnapshotPaise &&
            (matchedRev.remarks ?? undefined) === (payload.remarks ?? undefined)
          ) {
            return {
              closing: existingClosing,
              notificationCreated: false,
              wasIdempotentReplay: true,
            };
          }
        }
        throw new IdempotencyConflictError(
          "This submission key was already used for a different daily closing submission."
        );
      }

      // 2. Validate existing closing status & lifecycle + active actor
      assertActiveCatalogUserInState(state, payload.actorUserId);
      const existingClosing = state.closingsByDate[payload.businessDate] ?? null;
      const today = this.dateProvider();
      if (!existingClosing || payload.openedBusinessDate !== today || payload.businessDate > today ||
          (payload.actorRole === "staff" && payload.businessDate !== today)) {
        throw new ClosingConflictError("Select an existing eligible day and review the count again.");
      }
      if (existingClosing.status === "locked") {
        throw new ClosingConflictError(
          `Daily closing for ${formatBusinessDate(
            payload.businessDate
          )} is already locked.`
        );
      }
      if (
        existingClosing?.status === "submitted" &&
        existingClosing.recountRequested !== true
      ) {
        throw new ClosingConflictError(
          `Daily closing for ${formatBusinessDate(
            payload.businessDate
          )} has already been submitted and is awaiting Admin verification.`
        );
      }

      // 3. Recompute authoritative expected balance from latest persisted ledger
      const openingBalancePaise =
        state.openingBalanceByDate[payload.businessDate] ??
        existingClosing?.openingBalancePaise ??
        0;
      const snapshotNow = computeSharedCounterSnapshot({
        businessDate: payload.businessDate,
        openingBalancePaise,
        transactions: state.transactions,
        isProvisionalOpening: false,
      });

      if (
        snapshotNow.sharedCashBalancePaise !==
        payload.expectedBalanceSnapshotPaise
      ) {
        throw new StaleClosingSnapshotError(
          `Expected shared balance updated to ${formatINR(
            snapshotNow.sharedCashBalancePaise
          )} before closing submission completed. Review the updated balance and submit again.`
        );
      }

      if (
        !Number.isSafeInteger(payload.actualCountedPaise) ||
        payload.actualCountedPaise < 0
      ) {
        throw new Error(
          "Actual counted physical cash must be a non-negative integer paise value."
        );
      }

      const nowIso = new Date().toISOString();
      const differencePaise =
        payload.actualCountedPaise - snapshotNow.sharedCashBalancePaise;

      if (differencePaise !== 0 && !payload.remarks?.trim()) {
        throw new ClosingConflictError("Explain the discrepancy before submitting.");
      }

      // Preserve prior revisions cleanly (including any legacy submitted count before a recount)
      const baseRevisions: ClosingSubmissionRevision[] = existingClosing
        ?.submissionRevisions
        ? [...existingClosing.submissionRevisions]
        : existingClosing &&
            existingClosing.status === "submitted" &&
            typeof existingClosing.actualCountedPaise === "number" &&
            existingClosing.submittedByUserId
          ? [
              {
                revisionNumber: 1,
                submittedByUserId: existingClosing.submittedByUserId,
                ...legacySubmitter(state, existingClosing.submittedByUserId),
                submittedAt: existingClosing.submittedAt ?? nowIso,
                expectedBalanceSnapshotPaise:
                  existingClosing.expectedClosingPaise,
                actualCountedPaise: existingClosing.actualCountedPaise,
                differencePaise:
                  existingClosing.differencePaise ??
                  existingClosing.actualCountedPaise -
                    existingClosing.expectedClosingPaise,
                ...(existingClosing.remarks
                  ? { remarks: existingClosing.remarks }
                  : {}),
              },
            ]
          : [];

      const nextRevNumber = baseRevisions.length + 1;
      const newRevision: ClosingSubmissionRevision = {
        revisionNumber: nextRevNumber,
        submittedByUserId: payload.actorUserId,
        submittedByName: payload.actorName,
        submittedByRole: payload.actorRole,
        submittedAt: nowIso,
        expectedBalanceSnapshotPaise: snapshotNow.sharedCashBalancePaise,
        actualCountedPaise: payload.actualCountedPaise,
        differencePaise,
        ...(payload.remarks ? { remarks: payload.remarks } : {}),
        ...(existingClosing?.recountRequested &&
        existingClosing.recountRequest?.reason
          ? { recountReasonRequested: existingClosing.recountRequest.reason }
          : {}),
      };

      const nextClosing: DailyClosing = {
        id: existingClosing?.id ?? payload.closingId,
        businessDate: payload.businessDate,
        version: (existingClosing?.version ?? 0) + 1,
        status: "submitted",
        openingBalancePaise,
        expectedClosingPaise: snapshotNow.sharedCashBalancePaise,
        actualCountedPaise: payload.actualCountedPaise,
        differencePaise,
        adjustmentPaise: null,
        submittedByUserId: payload.actorUserId,
        submittedAt: nowIso,
        verifiedByUserId: null,
        verifiedAt: null,
        ...(payload.remarks ? { remarks: payload.remarks } : {}),
        recountRequested: false,
        recountRequest: existingClosing?.recountRequest ?? null,
        submissionRevisions: [...baseRevisions, newRevision],
        currentRevisionNumber: nextRevNumber,
        staleExpectedBalanceFlag: false,
        snapshotTotals: {
          openingBalancePaise: snapshotNow.openingBalancePaise,
          totalCashInPaise: snapshotNow.totalCashInPaise,
          totalExpensesPaise: snapshotNow.totalExpensesPaise,
          totalHandoversPaise: snapshotNow.totalHandoversPaise,
          totalSignedAdjustmentsPaise: snapshotNow.totalSignedAdjustmentsPaise,
        },
        ...(existingClosing?.openingReconciliation
          ? { openingReconciliation: existingClosing.openingReconciliation }
          : {}),
        submissionIdempotencyKey: payload.idempotencyKey,
      };

      // Deduplicate closing_submitted notification per date & revision
      let nextNotifications = [...state.notifications];
      let notificationCreated = false;
      const eventId = `evt_closing_submitted_${payload.businessDate}_rev_${nextRevNumber}`;
      if (
        payload.recipientAdminUserId &&
        !nextNotifications.some((n) => n.eventId === eventId)
      ) {
        const diffLabel =
          differencePaise === 0
            ? "Exact match"
            : differencePaise < 0
              ? `Shortage ${formatINR(Math.abs(differencePaise))}`
              : `Excess ${formatINR(differencePaise)}`;
        const closingNotification: Notification = {
          id: payload.notificationId,
          recipientUserId: payload.recipientAdminUserId,
          eventId,
          type: "closing_submitted",
          title:
            nextRevNumber > 1
              ? `Recount Submitted · ${formatBusinessDate(payload.businessDate)}`
              : `Daily Closing Submitted · ${formatBusinessDate(
                  payload.businessDate
                )}`,
          message: `${payload.actorName} submitted physical count ${formatINR(
            payload.actualCountedPaise
          )} (${diffLabel}) against expected ${formatINR(
            snapshotNow.sharedCashBalancePaise
          )}.`,
          actorName: payload.actorName,
          actorUserId: payload.actorUserId,
          amountPaise: payload.actualCountedPaise,
          purpose:
            payload.remarks ??
            `Physical cash count revision #${nextRevNumber} awaiting Admin verification`,
          businessDate: payload.businessDate,
          balanceSnapshotAtEventPaise: snapshotNow.sharedCashBalancePaise,
          createdAt: nowIso,
          readAt: null,
        };
        nextNotifications = [closingNotification, ...nextNotifications];
        notificationCreated = true;
      }

      const closingSubAudit = buildAuditEvent({
        eventType: nextRevNumber > 1 ? "closing_resubmitted" : "closing_submitted",
        entityType: "closing",
        entityId: nextClosing.id,
        businessDate: payload.businessDate,
        actorUserId: payload.actorUserId,
        actorName: payload.actorName,
        actorRole: payload.actorRole,
        occurredAt: nowIso,
        action:
          nextRevNumber > 1
            ? `Daily Closing Resubmitted (Rev #${nextRevNumber})`
            : "Daily Closing Submitted",
        summary: `${payload.actorName} submitted physical cash count ${formatINR(
          payload.actualCountedPaise
        )} vs expected ${formatINR(snapshotNow.sharedCashBalancePaise)}`,
        ...(payload.remarks ? { reason: payload.remarks } : {}),
        afterValues: {
          revisionNumber: nextRevNumber,
          actualCountedPaise: payload.actualCountedPaise,
          expectedClosingPaise: snapshotNow.sharedCashBalancePaise,
          differencePaise,
        },
        closingId: nextClosing.id,
        correlationId: payload.idempotencyKey,
      });

      const nextState: PersistedLedgerState = {
        ...state,
        openingBalanceByDate: {
          ...state.openingBalanceByDate,
          [payload.businessDate]: openingBalancePaise,
        },
        closingsByDate: {
          ...state.closingsByDate,
          [payload.businessDate]: nextClosing,
        },
        notifications: nextNotifications,
        auditEvents: [closingSubAudit, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: `cls_sub:${payload.businessDate}:${nextRevNumber}`,
        },
      };

      this.adapter.saveState(nextState);

      return {
        closing: nextClosing,
        notificationCreated,
        wasIdempotentReplay: false,
      };
    });
  }

  async requestClosingRecountRecord(
    payload: RequestClosingRecountPayload
  ): Promise<{
    closing: DailyClosing;
    wasIdempotentReplay: boolean;
  }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.adminUserId, "admin");
      }

      if (!payload.reason.trim()) throw new ClosingConflictError("Enter a recount reason.");
      const existingReceipt = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingReceipt) {
        const expectedToken = `cls_recount:${payload.businessDate}:${payload.expectedRevisionNumber}`;
        const existingClosing = state.closingsByDate[payload.businessDate];
        if (
          existingReceipt === expectedToken &&
          existingClosing?.recountRequested &&
          existingClosing.recountRequest?.requestedByUserId ===
            payload.adminUserId &&
          existingClosing.recountRequest?.reason === payload.reason
        ) {
          return {
            closing: existingClosing,
            wasIdempotentReplay: true,
          };
        }
        throw new IdempotencyConflictError(
          "This recount key was already used for a different request."
        );
      }

      const existingClosing = state.closingsByDate[payload.businessDate] ?? null;
      if (!existingClosing || existingClosing.status !== "submitted") {
        throw new ClosingConflictError(
          "Recount can only be requested on a submitted closing awaiting verification."
        );
      }
      if (existingClosing.recountRequested) {
        throw new ClosingConflictError(
          "A recount request is already pending for this submission."
        );
      }
      const currentRev = existingClosing.currentRevisionNumber ?? 1;
      if (currentRev !== payload.expectedRevisionNumber) {
        throw new StaleClosingSnapshotError(
          "Closing submission revision changed while requesting recount. Refresh and review again."
        );
      }

      const nowIso = new Date().toISOString();
      const preservedRevisions: ClosingSubmissionRevision[] = existingClosing
        .submissionRevisions
        ? [...existingClosing.submissionRevisions]
        : typeof existingClosing.actualCountedPaise === "number" &&
            existingClosing.submittedByUserId
          ? [
              {
                revisionNumber: 1,
                submittedByUserId: existingClosing.submittedByUserId,
                ...legacySubmitter(state, existingClosing.submittedByUserId),
                submittedAt: existingClosing.submittedAt ?? nowIso,
                expectedBalanceSnapshotPaise:
                  existingClosing.expectedClosingPaise,
                actualCountedPaise: existingClosing.actualCountedPaise,
                differencePaise:
                  existingClosing.differencePaise ??
                  existingClosing.actualCountedPaise -
                    existingClosing.expectedClosingPaise,
                ...(existingClosing.remarks
                  ? { remarks: existingClosing.remarks }
                  : {}),
              },
            ]
          : [];

      const recountRequest: ClosingRecountRequest = {
        requestedByUserId: payload.adminUserId,
        requestedByName: payload.adminName,
        requestedAt: nowIso,
        reason: payload.reason,
      };

      const nextClosing: DailyClosing = {
        ...existingClosing,
        version: existingClosing.version + 1,
        recountRequested: true,
        recountRequest,
        submissionRevisions: preservedRevisions,
        currentRevisionNumber: preservedRevisions.length || currentRev,
      };

      const recountAudit = buildAuditEvent({
        eventType: "closing_recount_requested",
        entityType: "closing",
        entityId: nextClosing.id,
        businessDate: payload.businessDate,
        actorUserId: payload.adminUserId,
        actorName: payload.adminName,
        actorRole: "admin",
        occurredAt: nowIso,
        action: "Closing Recount Requested",
        summary: `${payload.adminName} requested physical cash recount for ${formatBusinessDate(
          payload.businessDate
        )}`,
        reason: payload.reason,
        closingId: nextClosing.id,
        correlationId: payload.idempotencyKey,
      });

      this.adapter.saveState({
        ...state,
        closingsByDate: {
          ...state.closingsByDate,
          [payload.businessDate]: nextClosing,
        },
        auditEvents: [recountAudit, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: `cls_recount:${payload.businessDate}:${payload.expectedRevisionNumber}`,
        },
      });

      return {
        closing: nextClosing,
        wasIdempotentReplay: false,
      };
    });
  }

  async verifyAndLockClosingRecord(
    payload: VerifyAndLockClosingPayload
  ): Promise<{
    closing: DailyClosing;
    adjustmentTransaction: CashTransaction | null;
    affectedCarryForwardDates: readonly string[];
    wasIdempotentReplay: boolean;
  }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.adminUserId, "admin");
      }

      // 1. Check finalization idempotency key inside lock
      const existingReceipt = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingReceipt) {
        const existingClosing = state.closingsByDate[payload.businessDate];
        if (
          existingReceipt === `cls_lock:${payload.businessDate}` &&
          existingClosing?.status === "locked" &&
          existingClosing.verifiedByUserId === payload.adminUserId &&
          existingClosing.verifiedCountPaise === payload.verifiedCountPaise &&
          existingClosing.expectedClosingPaise ===
            payload.reviewedExpectedPaise &&
          (existingClosing.currentRevisionNumber ?? 1) ===
            payload.reviewedRevisionNumber &&
          (existingClosing.verifiedCountOverrideReason ?? undefined) ===
            (payload.verifiedDiffersReason ?? undefined) &&
          (existingClosing.adjustmentReason ?? undefined) ===
            (payload.adjustmentReason ?? undefined)
        ) {
          const adjTx = existingClosing.adjustmentTransactionId
            ? state.transactions.find(
                (t) => t.id === existingClosing.adjustmentTransactionId
              ) ?? null
            : null;
          return {
            closing: existingClosing,
            adjustmentTransaction: adjTx,
            affectedCarryForwardDates: [],
            wasIdempotentReplay: true,
          };
        }
        throw new IdempotencyConflictError(
          "This finalization key was already used for a different closing confirmation."
        );
      }

      // 2. Validate closing state & revision
      const existingClosing = state.closingsByDate[payload.businessDate] ?? null;
      if (!existingClosing || existingClosing.status === "open") {
        throw new ClosingConflictError(
          "Submit a physical cash count before verifying and locking this business date."
        );
      }
      if (existingClosing.status === "locked") {
        throw new ClosingConflictError(
          `Daily closing for ${formatBusinessDate(
            payload.businessDate
          )} is already verified and locked.`
        );
      }
      if (existingClosing.recountRequested) {
        throw new ClosingConflictError(
          "A physical cash recount is currently pending. Complete the recount submission before locking."
        );
      }
      if (existingClosing.staleExpectedBalanceFlag) {
        throw new StaleClosingSnapshotError(
          "This pending closing submission was marked stale after an earlier day was reconciled. Review or request a fresh count before locking."
        );
      }
      if (
        (existingClosing.currentRevisionNumber ?? 1) !==
        payload.reviewedRevisionNumber
      ) {
        throw new StaleClosingSnapshotError(
          "Submission revision changed while reviewing. Refresh and review again before locking."
        );
      }

      // 3. Enforce chronological closing order (no unresolved earlier dates)
      const allKnownDates = Array.from(
        new Set([
          ...Object.keys(state.openingBalanceByDate),
          ...Object.keys(state.closingsByDate),
        ])
      ).sort();
      const blockingEarlier = allKnownDates.filter(
        (d) =>
          d < payload.businessDate &&
          state.closingsByDate[d]?.status !== "locked"
      );
      if (blockingEarlier.length > 0) {
        throw new ClosingConflictError(
          `Earlier business date(s) must be verified and locked in chronological order first: ${blockingEarlier
            .map((d) => formatBusinessDate(d))
            .join(", ")}.`
        );
      }

      // 4. Recompute authoritative expected balance before final adjustment
      const openingBalancePaise =
        state.openingBalanceByDate[payload.businessDate] ??
        existingClosing.openingBalancePaise ??
        0;
      const snapshotBeforeAdj = computeSharedCounterSnapshot({
        businessDate: payload.businessDate,
        openingBalancePaise,
        transactions: state.transactions,
        isProvisionalOpening: false,
      });

      if (snapshotBeforeAdj.sharedCashBalancePaise < 0) {
        throw new ClosingConflictError(
          `Expected shared cash balance is negative (${formatINR(
            snapshotBeforeAdj.sharedCashBalancePaise
          )}). Resolve the ledger integrity issue before locking this closing.`
        );
      }

      if (
        snapshotBeforeAdj.sharedCashBalancePaise !==
        payload.reviewedExpectedPaise
      ) {
        throw new StaleClosingSnapshotError(
          `Expected balance changed to ${formatINR(
            snapshotBeforeAdj.sharedCashBalancePaise
          )} before lock completed. Refresh and review again.`
        );
      }

      if (
        !Number.isSafeInteger(payload.verifiedCountPaise) ||
        payload.verifiedCountPaise < 0
      ) {
        throw new Error(
          "Verified physical cash must be a non-negative integer paise value."
        );
      }

      if ((payload.verifiedCountPaise !== existingClosing.actualCountedPaise && !payload.verifiedDiffersReason?.trim()) ||
          (payload.verifiedCountPaise !== payload.reviewedExpectedPaise && !payload.adjustmentReason?.trim())) {
        throw new ClosingConflictError("Explain the override or adjustment before verification.");
      }
      const adjustmentPaise =
        payload.verifiedCountPaise - snapshotBeforeAdj.sharedCashBalancePaise;
      const nowIso = new Date().toISOString();

      // 5. Build single linked adjustment transaction ONLY if non-zero
      let adjTx: CashTransaction | null = null;
      if (adjustmentPaise !== 0) {
        const existingCodes = new Set(
          state.transactions.map((tx) => tx.referenceCode)
        );
        let nextSeq =
          state.transactions.filter((tx) => tx.type === "adjustment").length +
          1;
        let referenceCode = `CT-ADJ-${String(nextSeq).padStart(3, "0")}`;
        while (existingCodes.has(referenceCode)) {
          nextSeq += 1;
          referenceCode = `CT-ADJ-${String(nextSeq).padStart(3, "0")}`;
        }

        adjTx = {
          id: payload.adjustmentTransactionId,
          referenceCode,
          businessDate: payload.businessDate,
          createdAt: nowIso,
          type: "adjustment",
          amountPaise: adjustmentPaise,
          actorUserId: payload.adminUserId,
          departmentId: null,
          categoryId: null,
          linkedClosingId: existingClosing.id,
          adjustmentReason: payload.adjustmentReason,
          remarks: `Linked closing reconciliation (${existingClosing.id})`,
        };
      }

      const nextTransactions = adjTx
        ? [...state.transactions, adjTx]
        : [...state.transactions];

      // 6. Forward chronological carry-forward chain check & propagation for any later already-opened dates
      const nextOpeningMap = { ...state.openingBalanceByDate };
      const nextClosingsMap: Record<string, DailyClosing> = {
        ...state.closingsByDate,
      };
      const laterDates = allKnownDates.filter((d) => d > payload.businessDate);
      const affectedCarryForwardDates: string[] = [];

      let runningCarryForwardPaise = payload.verifiedCountPaise;
      for (const laterDate of laterDates) {
        const oldOpening = nextOpeningMap[laterDate] ?? 0;
        const laterClosing = nextClosingsMap[laterDate] ?? null;

        if (
          oldOpening !== runningCarryForwardPaise &&
          laterClosing?.status === "locked"
        ) {
          throw new ClosingConflictError(
            `Finalizing this date would change the opening balance of already locked business day ${formatBusinessDate(
              laterDate
            )}. Audited Phase 09 historical correction is required.`
          );
        }

        if (oldOpening !== runningCarryForwardPaise) {
          nextOpeningMap[laterDate] = runningCarryForwardPaise;
          affectedCarryForwardDates.push(laterDate);

          const laterSnap = computeSharedCounterSnapshot({
            businessDate: laterDate,
            openingBalancePaise: runningCarryForwardPaise,
            transactions: nextTransactions,
            isProvisionalOpening: false,
          });

          if (laterSnap.sharedCashBalancePaise < 0) {
            throw new InsufficientCashBalanceError("Verification would overdraw " + laterDate);
          }
          if (laterClosing) {
            const wasSubmitted = laterClosing.status === "submitted";
            nextClosingsMap[laterDate] = {
              ...laterClosing,
              openingBalancePaise: runningCarryForwardPaise,
              expectedClosingPaise: laterSnap.sharedCashBalancePaise,
              openingReconciliation: {
                reconciledAt: nowIso,
                sourceClosingDate: payload.businessDate,
                sourceClosingId: existingClosing.id,
                previousOpeningPaise: oldOpening,
                reconciledOpeningPaise: runningCarryForwardPaise,
                deltaPaise: runningCarryForwardPaise - oldOpening,
                reason:
                  payload.adjustmentReason ||
                  `Verified closing for ${formatBusinessDate(
                    payload.businessDate
                  )} carried forward`,
                staleLaterSubmissionFlagged: wasSubmitted,
              },
              ...(wasSubmitted
                ? {
                    staleExpectedBalanceFlag: true,
                    staleReason: `Prior closing verification (${formatBusinessDate(
                      payload.businessDate
                    )}) updated opening balance from ${formatINR(
                      oldOpening
                    )} to ${formatINR(
                      runningCarryForwardPaise
                    )}. Review and resubmit physical count.`,
                    recountRequested: true,
                    recountRequest: {
                      requestedByUserId: payload.adminUserId,
                      requestedByName: payload.adminName,
                      requestedAt: nowIso,
                      reason: `Opening balance reconciled to ${formatINR(
                        runningCarryForwardPaise
                      )} after earlier closing verification. Re-confirm count.`,
                    },
                  }
                : {}),
            };
          }
          runningCarryForwardPaise = laterSnap.sharedCashBalancePaise;
        } else {
          const laterSnap = computeSharedCounterSnapshot({
            businessDate: laterDate,
            openingBalancePaise: oldOpening,
            transactions: nextTransactions,
            isProvisionalOpening: false,
          });
          runningCarryForwardPaise =
            laterClosing?.status === "locked" &&
            typeof laterClosing.finalClosingBalancePaise === "number"
              ? laterClosing.finalClosingBalancePaise
              : laterSnap.sharedCashBalancePaise;
        }
      }

      const lockedClosing: DailyClosing = {
        ...existingClosing,
        version: existingClosing.version + 1,
        status: "locked",
        openingBalancePaise,
        expectedClosingPaise: snapshotBeforeAdj.sharedCashBalancePaise,
        adjustmentPaise,
        ...(payload.adjustmentReason
          ? { adjustmentReason: payload.adjustmentReason }
          : {}),
        verifiedByUserId: payload.adminUserId,
        verifiedAt: nowIso,
        recountRequested: false,
        staleExpectedBalanceFlag: false,
        staleReason: undefined,
        verifiedCountPaise: payload.verifiedCountPaise,
        verifiedDifferencePaise: adjustmentPaise,
        verifiedPhysicalCashConfirmed: true,
        ...(payload.verifiedDiffersReason
          ? { verifiedCountOverrideReason: payload.verifiedDiffersReason }
          : {}),
        adjustmentTransactionId: adjTx?.id ?? null,
        adjustmentReferenceCode: adjTx?.referenceCode ?? null,
        finalClosingBalancePaise: payload.verifiedCountPaise,
        snapshotTotals: {
          openingBalancePaise: snapshotBeforeAdj.openingBalancePaise,
          totalCashInPaise: snapshotBeforeAdj.totalCashInPaise,
          totalExpensesPaise: snapshotBeforeAdj.totalExpensesPaise,
          totalHandoversPaise: snapshotBeforeAdj.totalHandoversPaise,
          totalSignedAdjustmentsPaise:
            snapshotBeforeAdj.totalSignedAdjustmentsPaise,
        },
        finalizationIdempotencyKey: payload.idempotencyKey,
      };

      nextOpeningMap[payload.businessDate] = openingBalancePaise;
      nextClosingsMap[payload.businessDate] = lockedClosing;

      const closingAuditEvents: AuditEvent[] = [
        buildAuditEvent({
          eventType: "closing_verified_locked",
          entityType: "closing",
          entityId: lockedClosing.id,
          businessDate: payload.businessDate,
          actorUserId: payload.adminUserId,
          actorName: payload.adminName,
          actorRole: "admin",
          occurredAt: nowIso,
          action: "Daily Closing Verified & Locked",
          summary: `${payload.adminName} locked ${formatBusinessDate(
            payload.businessDate
          )} at final closing balance ${formatINR(payload.verifiedCountPaise)}`,
          ...(payload.verifiedDiffersReason || payload.adjustmentReason
            ? {
                reason:
                  payload.verifiedDiffersReason ?? payload.adjustmentReason,
              }
            : {}),
          afterValues: {
            verifiedCountPaise: payload.verifiedCountPaise,
            adjustmentPaise,
            finalClosingBalancePaise: payload.verifiedCountPaise,
          },
          ...(adjTx
            ? {
                relatedTransactionIds: [adjTx.id],
                relatedTransactionRefs: [adjTx.referenceCode],
              }
            : {}),
          closingId: lockedClosing.id,
          correlationId: payload.idempotencyKey,
        }),
      ];
      if (adjTx) {
        closingAuditEvents.unshift(
          buildAuditEvent({
            eventType: "closing_adjustment_created",
            entityType: "transaction",
            entityId: adjTx.id,
            entityReferenceCode: adjTx.referenceCode,
            businessDate: payload.businessDate,
            actorUserId: payload.adminUserId,
            actorName: payload.adminName,
            actorRole: "admin",
            occurredAt: nowIso,
            action: "Closing Adjustment Created",
            summary: `Created closing adjustment ${adjTx.referenceCode} (${formatINR(
              adjTx.amountPaise
            )}) linked to ${lockedClosing.id}`,
            reason: payload.adjustmentReason,
            relatedTransactionIds: [adjTx.id],
            relatedTransactionRefs: [adjTx.referenceCode],
            closingId: lockedClosing.id,
            correlationId: payload.idempotencyKey,
          })
        );
      }
      if (affectedCarryForwardDates.length > 0) {
        closingAuditEvents.unshift(
          buildAuditEvent({
            eventType: "opening_balance_reconciled",
            entityType: "closing",
            entityId: lockedClosing.id,
            businessDate: payload.businessDate,
            actorUserId: payload.adminUserId,
            actorName: payload.adminName,
            actorRole: "admin",
            occurredAt: nowIso,
            action: "Opening Balance Propagated",
            summary: `Propagated verified closing balance to later date(s): ${affectedCarryForwardDates.join(
              ", "
            )}`,
            closingId: lockedClosing.id,
            correlationId: payload.idempotencyKey,
          })
        );
      }

      const nextState: PersistedLedgerState = {
        ...state,
        openingBalanceByDate: nextOpeningMap,
        closingsByDate: nextClosingsMap,
        transactions: nextTransactions,
        auditEvents: [...closingAuditEvents, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: `cls_lock:${payload.businessDate}`,
        },
      };

      this.adapter.saveState(nextState);

      return {
        closing: lockedClosing,
        adjustmentTransaction: adjTx,
        affectedCarryForwardDates,
        wasIdempotentReplay: false,
      };
    });
  }

  async createCorrectionRequestRecord(
    payload: CreateCorrectionRequestPayload
  ): Promise<{
    request: CorrectionRequest;
    notificationCreated: boolean;
    wasIdempotentReplay: boolean;
  }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.requestedByUserId, "staff");
      }

      const existingReqId = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingReqId) {
        const existingReq = state.correctionRequests.find(
          (r) => r.id === existingReqId
        );
        if (
          existingReq &&
          existingReq.originalTransactionId === payload.originalTransactionId &&
          existingReq.requestedByUserId === payload.requestedByUserId &&
          existingReq.kind === payload.kind &&
          existingReq.reason === payload.reason &&
          JSON.stringify(existingReq.proposedChanges) ===
            JSON.stringify(payload.proposedChanges)
        ) {
          return {
            request: existingReq,
            notificationCreated: false,
            wasIdempotentReplay: true,
          };
        }
        throw new IdempotencyConflictError(
          "This correction request key was already used with different details."
        );
      }

      assertActiveCatalogUserInState(state, payload.requestedByUserId);
      const originalTx = state.transactions.find(
        (tx) => tx.id === payload.originalTransactionId
      );
      if (!originalTx) {
        throw new ClosingConflictError("Target transaction could not be found.");
      }

      const opsById = new Map(state.correctionOperations.map((o) => [o.id, o]));
      const eligibility = isTransactionEligibleForOrdinaryCorrection(
        originalTx,
        opsById
      );
      if (!eligibility.eligible) {
        throw new ClosingConflictError(
          eligibility.reason ?? "This transaction cannot be corrected."
        );
      }

      if (originalTx.actorUserId !== payload.requestedByUserId ||
          originalTx.businessDate !== this.dateProvider() || payload.businessDate !== originalTx.businessDate ||
          originalTx.departmentId !== payload.departmentId || originalTx.type !== payload.transactionType ||
          !originalTx.departmentId || !originalTx.categoryId ||
          (originalTx.type !== "cash_in" && originalTx.type !== "expense")) {
        throw new CatalogAuthorizationError("Only your own current-day entries may be requested.");
      }
      for (const categoryId of new Set([originalTx.categoryId,payload.proposedChanges.categoryId ?? originalTx.categoryId])) {
        assertEntryAuthorization(state,{actorUserId:payload.requestedByUserId,
          departmentId:originalTx.departmentId,categoryId,type:originalTx.type});
      }
      const closing = state.closingsByDate[originalTx.businessDate] ?? null;
      if (closing?.status === "locked") {
        throw new HistoricalPolicyBlockedError(
          "This business day is locked. Correction requests on locked days require approved historical policy."
        );
      }
      if (closing?.status === "submitted") {
        throw new ClosedDayMutationError(
          closing.recountRequested
            ? "A physical cash recount is currently required for this business date. Correction requests remain paused until closing verification completes."
            : "Daily closing is currently submitted for Admin verification. Wait until verification or recount completes."
        );
      }

      const duplicatePending = state.correctionRequests.some(
        (r) =>
          r.originalTransactionId === originalTx.id && r.status === "pending"
      );
      if (duplicatePending) {
        throw new ClosingConflictError(
          "A pending correction request already exists for this transaction."
        );
      }

      const nextSeq = state.correctionRequests.length + 1;
      const referenceCode = `CT-CR-${String(nextSeq).padStart(3, "0")}`;
      const nowIso = new Date().toISOString();

      const request: CorrectionRequest = {
        id: payload.requestId,
        referenceCode,
        originalTransactionId: originalTx.id,
        originalTransactionRef: originalTx.referenceCode,
        originalFingerprint: computeTransactionFingerprint(originalTx),
        requestedByUserId: payload.requestedByUserId,
        requestedByName: payload.requestedByName,
        departmentId: payload.departmentId,
        businessDate: payload.businessDate,
        transactionType: payload.transactionType,
        kind: payload.kind,
        originalSnapshot: {
          amountPaise: originalTx.amountPaise,
          categoryId: originalTx.categoryId ?? undefined,
          categoryName:
            payload.proposedCategoryName &&
            payload.proposedChanges.categoryId === originalTx.categoryId
              ? payload.proposedCategoryName
              : originalTx.categoryId ?? "Category",
          collectionMode: originalTx.collectionMode,
          ...(originalTx.customerName
            ? { customerName: originalTx.customerName }
            : {}),
          ...(originalTx.consolidatedReference
            ? { consolidatedReference: originalTx.consolidatedReference }
            : {}),
          ...(typeof originalTx.salesCount === "number"
            ? { salesCount: originalTx.salesCount }
            : {}),
          ...(originalTx.purpose ? { purpose: originalTx.purpose } : {}),
          ...(originalTx.recipient ? { recipient: originalTx.recipient } : {}),
          ...(originalTx.remarks ? { remarks: originalTx.remarks } : {}),
        },
        proposedChanges: { ...payload.proposedChanges },
        ...(payload.proposedCategoryName
          ? { proposedCategoryName: payload.proposedCategoryName }
          : {}),
        reason: payload.reason,
        status: "pending",
        requestedAt: nowIso,
        idempotencyKey: payload.idempotencyKey,
      };

      const nextNotifications = [...state.notifications];
      let notificationCreated = false;
      const eventId = `evt_corr_req_${request.id}`;
      if (
        payload.recipientAdminUserId &&
        !nextNotifications.some((n) => n.eventId === eventId)
      ) {
        const proposedAmount =
          payload.kind === "reversal_only"
            ? 0
            : payload.proposedChanges.amountPaise ?? originalTx.amountPaise;
        const notif: Notification = {
          id: payload.notificationId,
          recipientUserId: payload.recipientAdminUserId,
          eventId,
          type: "correction_requested",
          title: `Correction Requested · ${originalTx.referenceCode}`,
          message:
            payload.kind === "reversal_only"
              ? `${payload.requestedByName} requested a duplicate/erroneous entry reversal for ${originalTx.referenceCode} (${formatINR(
                  originalTx.amountPaise
                )}).`
              : `${payload.requestedByName} requested correction on ${originalTx.referenceCode}: ${formatINR(
                  originalTx.amountPaise
                )} → ${formatINR(proposedAmount)}.`,
          actorName: payload.requestedByName,
          actorUserId: payload.requestedByUserId,
          departmentId: payload.departmentId ?? undefined,
          amountPaise:
            payload.kind === "reversal_only"
              ? originalTx.amountPaise
              : proposedAmount,
          purpose: payload.reason,
          relatedTransactionId: originalTx.id,
          transactionRef: originalTx.referenceCode,
          correctionRequestId: request.id,
          businessDate: payload.businessDate,
          createdAt: nowIso,
          readAt: null,
        };
        nextNotifications.unshift(notif);
        notificationCreated = true;
        request.notificationId = notif.id;
      }

      const reqAudit = buildAuditEvent({
        eventType: "correction_requested",
        entityType: "correction_request",
        entityId: request.id,
        entityReferenceCode: request.referenceCode,
        businessDate: payload.businessDate,
        actorUserId: payload.requestedByUserId,
        actorName: payload.requestedByName,
        actorRole: "staff",
        occurredAt: nowIso,
        action: "Correction Requested",
        summary: `${payload.requestedByName} requested correction (${request.referenceCode}) for ${originalTx.referenceCode}`,
        reason: payload.reason,
        beforeValues: {
          amountPaise: originalTx.amountPaise,
          categoryId: originalTx.categoryId,
        },
        afterValues: {
          kind: payload.kind,
          ...payload.proposedChanges,
        },
        relatedTransactionIds: [originalTx.id],
        relatedTransactionRefs: [originalTx.referenceCode],
        correctionRequestId: request.id,
        correlationId: payload.idempotencyKey,
      });

      this.adapter.saveState({
        ...state,
        correctionRequests: [request, ...state.correctionRequests],
        notifications: nextNotifications,
        auditEvents: [reqAudit, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: request.id,
        },
      });

      return {
        request,
        notificationCreated,
        wasIdempotentReplay: false,
      };
    });
  }

  async rejectCorrectionRequestRecord(
    payload: RejectCorrectionRequestPayload
  ): Promise<{
    request: CorrectionRequest;
    wasIdempotentReplay: boolean;
  }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.adminUserId, "admin");
      }

      const existingReceipt = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingReceipt) {
        const existingReq = state.correctionRequests.find(
          (r) => r.id === payload.requestId
        );
        if (
          existingReceipt === `corr_rej:${payload.requestId}` &&
          existingReq?.status === "rejected" &&
          existingReq.resolvedByUserId === payload.adminUserId &&
          existingReq.resolutionReason === payload.reason
        ) {
          return { request: existingReq, wasIdempotentReplay: true };
        }
        throw new IdempotencyConflictError(
          "This rejection key was already used for a different request."
        );
      }

      const idx = state.correctionRequests.findIndex(
        (r) => r.id === payload.requestId
      );
      if (idx === -1) {
        throw new ClosingConflictError("Correction request could not be found.");
      }
      const existingReq = state.correctionRequests[idx];
      if (existingReq.status !== "pending") {
        throw new ClosingConflictError(
          `Correction request ${existingReq.referenceCode} has already been resolved (${existingReq.status}).`
        );
      }

      const nowIso = new Date().toISOString();
      const updatedReq: CorrectionRequest = {
        ...existingReq,
        status: "rejected",
        resolvedByUserId: payload.adminUserId,
        resolvedByName: payload.adminName,
        resolvedAt: nowIso,
        resolutionReason: payload.reason,
      };

      const nextRequests = [...state.correctionRequests];
      nextRequests[idx] = updatedReq;

      const rejectAudit = buildAuditEvent({
        eventType: "correction_request_rejected",
        entityType: "correction_request",
        entityId: updatedReq.id,
        entityReferenceCode: updatedReq.referenceCode,
        businessDate: updatedReq.businessDate,
        actorUserId: payload.adminUserId,
        actorName: payload.adminName,
        actorRole: "admin",
        occurredAt: nowIso,
        action: "Correction Request Rejected",
        summary: `${payload.adminName} rejected correction request ${updatedReq.referenceCode} for ${updatedReq.originalTransactionRef}`,
        reason: payload.reason,
        relatedTransactionIds: [updatedReq.originalTransactionId],
        relatedTransactionRefs: [updatedReq.originalTransactionRef],
        correctionRequestId: updatedReq.id,
        correlationId: payload.idempotencyKey,
      });

      this.adapter.saveState({
        ...state,
        correctionRequests: nextRequests,
        auditEvents: [rejectAudit, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: `corr_rej:${payload.requestId}`,
        },
      });

      return { request: updatedReq, wasIdempotentReplay: false };
    });
  }

  async commitCorrectionRecord(
    payload: CommitCorrectionRecordPayload
  ): Promise<{
    operation: CorrectionOperation;
    originalTransaction: CashTransaction;
    reversalTransaction: CashTransaction;
    replacementTransaction: CashTransaction | null;
    resolvedRequestId: string | null;
    wasIdempotentReplay: boolean;
  }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, payload.adminUserId, "admin");
      }

      const existingReceipt = state.idempotencyReceipts[payload.idempotencyKey];
      if (existingReceipt) {
        if (existingReceipt.startsWith("corr_op:")) {
          const opId = existingReceipt.slice("corr_op:".length);
          const op = state.correctionOperations.find((o) => o.id === opId);
          if (
            op &&
            op.originalTransactionId === payload.originalTransactionId &&
            op.kind === payload.kind &&
            op.correctedByUserId === payload.adminUserId &&
            JSON.stringify(op.appliedFields) === JSON.stringify(payload.correctedFields) &&
            (!payload.requestId || payload.requestId === op.correctionRequestId) &&
            op.reason === payload.reason
          ) {
            const origTx = state.transactions.find(
              (t) => t.id === op.originalTransactionId
            );
            const revTx = state.transactions.find(
              (t) => t.id === op.reversalTransactionId
            );
            const replTx = op.replacementTransactionId
              ? state.transactions.find(
                  (t) => t.id === op.replacementTransactionId
                ) ?? null
              : null;
            if (origTx && revTx) {
              return {
                operation: op,
                originalTransaction: origTx,
                reversalTransaction: revTx,
                replacementTransaction: replTx,
                resolvedRequestId: op.correctionRequestId,
                wasIdempotentReplay: true,
              };
            }
          }
        }
        throw new IdempotencyConflictError(
          "This correction submission key was already used for a different operation."
        );
      }

      const origIndex = state.transactions.findIndex(
        (t) => t.id === payload.originalTransactionId
      );
      if (origIndex === -1) {
        throw new ClosingConflictError("Original transaction not found.");
      }
      const originalTx = state.transactions[origIndex];

      const opsById = new Map(state.correctionOperations.map((o) => [o.id, o]));
      const eligibility = isTransactionEligibleForOrdinaryCorrection(
        originalTx,
        opsById
      );
      if (!eligibility.eligible) {
        throw new ClosingConflictError(
          eligibility.reason ?? "This transaction cannot be corrected."
        );
      }

      if (
        computeTransactionFingerprint(originalTx) !== payload.expectedFingerprint
      ) {
        throw new StaleClosingSnapshotError(
          "This transaction was updated or corrected concurrently. Reload and review before confirming."
        );
      }

      const closing = state.closingsByDate[originalTx.businessDate] ?? null;
      if (closing?.status === "locked") {
        throw new HistoricalPolicyBlockedError(
          "Locked historical business-day transactions cannot be committed until the historical correction & closing revision policy is confirmed by the Owner."
        );
      }
      if (closing?.status === "submitted") {
        throw new ClosedDayMutationError(
          closing.recountRequested
            ? "A physical cash recount is currently required for this business date. Direct correction remains paused until closing verification completes."
            : "Daily closing is awaiting Admin verification. Direct correction is paused so the submitted cash count snapshot is not silently altered."
        );
      }

      if (payload.requestId) {
        const targetReq = state.correctionRequests.find(
          (r) => r.id === payload.requestId
        );
        if (!targetReq || targetReq.originalTransactionId !== originalTx.id) {
          throw new ClosingConflictError("Referenced correction request not found.");
        }
        if (targetReq.status !== "pending") {
          throw new ClosingConflictError(
            `Correction request ${targetReq.referenceCode} has already been resolved (${targetReq.status}).`
          );
        }
      }

      const days = Object.values(state.closingsByDate);
      if (!state.closingsByDate[originalTx.businessDate] || !payload.reason.trim() ||
          (payload.kind !== "reversal_only" && payload.kind !== "reversal_and_replacement") ||
          payload.reviewRevision !== correctionRevision(state.transactions,days,this.dateProvider(),
            originalTx.id,payload.kind,payload.correctedFields)) {
        throw new StaleClosingSnapshotError("Correction impact changed. Review the transaction again.");
      }
      if (payload.kind === "reversal_and_replacement") {
        if (!payload.replacementTransactionId) throw new ClosingConflictError("Missing replacement.");
        const categoryId = payload.correctedFields.categoryId;
        if (categoryId && categoryId !== originalTx.categoryId &&
            (originalTx.type === "expense" || originalTx.type === "cash_in")) {
          const type = originalTx.type;
          if (!state.catalogCategories.some(c=>c.active && c.id===categoryId &&
              c.departmentId===originalTx.departmentId && c.allowedTransactionTypes.includes(type))) {
            throw new CatalogAuthorizationError("Category changed. Review the proposed replacement.");
          }
        }
        const nextMode =
          payload.correctedFields.collectionMode ?? originalTx.collectionMode;
        const nextDept = originalTx.departmentId;
        const nextConsolidatedRef =
          payload.correctedFields.consolidatedReference ??
          originalTx.consolidatedReference;

        if (
          originalTx.type === "cash_in" &&
          nextMode === "consolidated" &&
          nextConsolidatedRef
        ) {
          const normalizedRef =
            normalizeConsolidatedReference(nextConsolidatedRef);
          const lineageIds = collectTransactionLineageIds(
            originalTx.id,
            state.transactions
          );
          const duplicateRef = state.transactions.some(
            (tx) =>
              !lineageIds.has(tx.id) &&
              tx.type === "cash_in" &&
              tx.entryRole !== "reversal" &&
              !tx.supersededByCorrectionId &&
              tx.collectionMode === "consolidated" &&
              tx.departmentId === nextDept &&
              tx.businessDate === originalTx.businessDate &&
              typeof tx.consolidatedReference === "string" &&
              normalizeConsolidatedReference(tx.consolidatedReference) ===
                normalizedRef
          );
          if (duplicateRef) {
            throw new DuplicateConsolidatedReferenceError(
              "This consolidated collection reference already exists for another effective entry today."
            );
          }
        }
      }

      const nowIso = new Date().toISOString();
      const existingCodes = new Set(
        state.transactions.map((t) => t.referenceCode)
      );
      const nextCode = (prefix: string, countBase: number): string => {
        let seq = countBase + 1;
        let code = `${prefix}-${String(seq).padStart(3, "0")}`;
        while (existingCodes.has(code)) {
          seq += 1;
          code = `${prefix}-${String(seq).padStart(3, "0")}`;
        }
        existingCodes.add(code);
        return code;
      };

      const reversalRef = nextCode(
        "CT-REV",
        state.transactions.filter((t) => t.entryRole === "reversal").length
      );
      const opRef = `CT-COR-${String(
        state.correctionOperations.length + 1
      ).padStart(3, "0")}`;

      const origActor = state.catalogUsers.find(
        (u) => u.id === originalTx.actorUserId
      );
      const origDept = originalTx.departmentId
        ? DEMO_DEPARTMENTS.find((d) => d.id === originalTx.departmentId)
        : undefined;
      const origCat = originalTx.categoryId
        ? state.catalogCategories.find((c) => c.id === originalTx.categoryId)
        : undefined;

      const reversalTx: CashTransaction = {
        id: payload.reversalTransactionId,
        referenceCode: reversalRef,
        businessDate: originalTx.businessDate,
        createdAt: nowIso,
        type: originalTx.type,
        amountPaise: -originalTx.amountPaise,
        actorUserId: originalTx.actorUserId,
        departmentId: originalTx.departmentId,
        categoryId: originalTx.categoryId,
        ...(originalTx.actorNameSnapshot ?? origActor?.name
          ? { actorNameSnapshot: originalTx.actorNameSnapshot ?? origActor?.name }
          : {}),
        ...(originalTx.departmentNameSnapshot ?? origDept?.name
          ? {
              departmentNameSnapshot:
                originalTx.departmentNameSnapshot ?? origDept?.name,
            }
          : {}),
        ...(originalTx.categoryNameSnapshot ?? origCat?.name
          ? {
              categoryNameSnapshot:
                originalTx.categoryNameSnapshot ?? origCat?.name,
            }
          : {}),
        ...(originalTx.handoverSourceNameSnapshot
          ? { handoverSourceNameSnapshot: originalTx.handoverSourceNameSnapshot }
          : {}),
        ...(originalTx.collectionMode
          ? { collectionMode: originalTx.collectionMode }
          : {}),
        ...(originalTx.customerName
          ? { customerName: originalTx.customerName }
          : {}),
        ...(originalTx.consolidatedReference
          ? { consolidatedReference: originalTx.consolidatedReference }
          : {}),
        ...(typeof originalTx.salesCount === "number"
          ? { salesCount: originalTx.salesCount }
          : {}),
        ...(originalTx.purpose ? { purpose: originalTx.purpose } : {}),
        ...(originalTx.recipient ? { recipient: originalTx.recipient } : {}),
        ...(originalTx.sourceReference
          ? { sourceReference: originalTx.sourceReference }
          : {}),
        ...(originalTx.handoverSourceType
          ? { handoverSourceType: originalTx.handoverSourceType }
          : {}),
        ...(originalTx.handoverSourceUserId
          ? { handoverSourceUserId: originalTx.handoverSourceUserId }
          : {}),
        ...(originalTx.receivedByUserId
          ? { receivedByUserId: originalTx.receivedByUserId }
          : {}),
        remarks: `Reversal of ${originalTx.referenceCode} (${payload.reason})`,
        entryRole: "reversal",
        correctionOperationId: payload.operationId,
        reversesTransactionId: originalTx.id,
        correctedByAdminUserId: payload.adminUserId,
      };

      let replacementTx: CashTransaction | null = null;
      if (
        payload.kind === "reversal_and_replacement" &&
        payload.replacementTransactionId
      ) {
        const replacementRef = nextCode(
          "CT-RP",
          state.transactions.filter((t) => t.entryRole === "replacement").length
        );
        const f = payload.correctedFields;
        const nextAmount = f.amountPaise ?? originalTx.amountPaise;
        if (!Number.isSafeInteger(nextAmount) || nextAmount <= 0) {
          throw new Error(
            "Replacement amount must be a positive integer paise value."
          );
        }

        const nextMode = f.collectionMode ?? originalTx.collectionMode;
        const nextCategoryId = f.categoryId ?? originalTx.categoryId;
        const categoryWasChanged =
          Boolean(f.categoryId) && f.categoryId !== originalTx.categoryId;
        const resolvedNextCategory = nextCategoryId
          ? state.catalogCategories.find((c) => c.id === nextCategoryId)
          : undefined;
        const replacementCategorySnapshot = categoryWasChanged
          ? resolvedNextCategory?.name
          : originalTx.categoryNameSnapshot ?? resolvedNextCategory?.name;
        const nextCustomer =
          originalTx.type === "cash_in" && nextMode === "individual"
            ? f.customerName ?? originalTx.customerName
            : undefined;
        const nextConsRef =
          originalTx.type === "cash_in" && nextMode === "consolidated"
            ? f.consolidatedReference ?? originalTx.consolidatedReference
            : undefined;
        const nextSalesCount =
          originalTx.type === "cash_in" && nextMode === "consolidated"
            ? f.salesCount !== undefined
              ? f.salesCount
              : originalTx.salesCount
            : undefined;

        replacementTx = {
          id: payload.replacementTransactionId,
          referenceCode: replacementRef,
          businessDate: originalTx.businessDate,
          createdAt: nowIso,
          type: originalTx.type,
          amountPaise: nextAmount,
          actorUserId: originalTx.actorUserId,
          departmentId: originalTx.departmentId,
          categoryId: nextCategoryId,
          ...(originalTx.actorNameSnapshot ?? origActor?.name
            ? { actorNameSnapshot: originalTx.actorNameSnapshot ?? origActor?.name }
            : {}),
          ...(originalTx.departmentNameSnapshot ?? origDept?.name
            ? {
                departmentNameSnapshot:
                  originalTx.departmentNameSnapshot ?? origDept?.name,
              }
            : {}),
          ...(replacementCategorySnapshot
            ? { categoryNameSnapshot: replacementCategorySnapshot }
            : {}),
          ...(nextMode ? { collectionMode: nextMode } : {}),
          ...(nextCustomer ? { customerName: nextCustomer } : {}),
          ...(nextConsRef ? { consolidatedReference: nextConsRef } : {}),
          ...(typeof nextSalesCount === "number"
            ? { salesCount: nextSalesCount }
            : {}),
          ...(originalTx.type === "expense"
            ? {
                purpose: f.purpose ?? originalTx.purpose,
                ...(f.recipient !== undefined
                  ? f.recipient
                    ? { recipient: f.recipient }
                    : {}
                  : originalTx.recipient
                    ? { recipient: originalTx.recipient }
                    : {}),
                ...(originalTx.receiptAttachment
                  ? {
                      receiptAttachment: {
                        ...originalTx.receiptAttachment,
                        transactionId: payload.replacementTransactionId,
                      },
                    }
                  : {}),
              }
            : {}),
          ...(originalTx.type === "handover"
            ? {
                handoverSourceType:
                  f.handoverSourceType ?? originalTx.handoverSourceType,
                ...(f.handoverSourceType === "staff" ||
                (!f.handoverSourceType &&
                  originalTx.handoverSourceType === "staff")
                  ? {
                      handoverSourceUserId:
                        f.handoverSourceUserId ??
                        originalTx.handoverSourceUserId,
                    }
                  : {}),
                sourceReference: f.sourceReference ?? originalTx.sourceReference,
                receivedByUserId:
                  originalTx.receivedByUserId ?? payload.adminUserId,
                physicalReceiptConfirmed: true,
                physicalReceiptConfirmedAt:
                  originalTx.physicalReceiptConfirmedAt ?? nowIso,
              }
            : {}),
          ...(f.remarks !== undefined
            ? f.remarks
              ? { remarks: f.remarks }
              : {}
            : originalTx.remarks
              ? { remarks: originalTx.remarks }
              : {}),
          entryRole: "replacement",
          correctionOperationId: payload.operationId,
          replacesTransactionId: originalTx.id,
          correctedByAdminUserId: payload.adminUserId,
        };
      }

      const updatedOriginal: CashTransaction = {
        ...originalTx,
        supersededByCorrectionId: payload.operationId,
        supersededAt: nowIso,
      };

      const updatedTransactions = [...state.transactions];
      updatedTransactions[origIndex] = updatedOriginal;
      updatedTransactions.push(reversalTx);
      if (replacementTx) {
        updatedTransactions.push(replacementTx);
      }

      const openingPaise =
        state.openingBalanceByDate[originalTx.businessDate] ?? 0;
      const snapBefore = computeSharedCounterSnapshot({
        businessDate: originalTx.businessDate,
        openingBalancePaise: openingPaise,
        transactions: state.transactions,
        isProvisionalOpening: false,
      });
      const snapAfter = computeSharedCounterSnapshot({
        businessDate: originalTx.businessDate,
        openingBalancePaise: openingPaise,
        transactions: updatedTransactions,
        isProvisionalOpening: false,
      });

      const netBalanceDeltaPaise =
        snapAfter.sharedCashBalancePaise - snapBefore.sharedCashBalancePaise;

      if (snapAfter.sharedCashBalancePaise < 0) {
        if (snapBefore.sharedCashBalancePaise >= 0) {
          throw new InsufficientCashBalanceError(
            `This correction would bring shared cash below ₹0.00 (projected ${formatINR(
              snapAfter.sharedCashBalancePaise
            )}).`
          );
        }
        if (
          snapAfter.sharedCashBalancePaise <= snapBefore.sharedCashBalancePaise
        ) {
          throw new InsufficientCashBalanceError(
            "Existing negative balance cannot be worsened by a correction."
          );
        }
      }

      const fingerprint = computeTransactionFingerprint(originalTx);
      if (state.correctionRequests.some(request =>
          request.status === "pending" && request.originalTransactionId === originalTx.id &&
          request.originalFingerprint !== fingerprint)) {
        throw new ClosingConflictError("The transaction changed after the request. Review the original again.");
      }
      let resolvedRequestId: string | null = payload.requestId ?? null;
      const nextRequests = state.correctionRequests.map((req) => {
        if (
          req.status === "pending" &&
          req.originalTransactionId === originalTx.id
        ) {
          if (!resolvedRequestId) resolvedRequestId = req.id;
          return {
            ...req,
            status: "corrected" as const,
            resolvedByUserId: payload.adminUserId,
            resolvedByName: payload.adminName,
            resolvedAt: nowIso,
            resolutionReason: payload.reason,
            correctionOperationId: payload.operationId,
          };
        }
        return req;
      });

      const operation: CorrectionOperation = {
        appliedFields: payload.correctedFields,
        id: payload.operationId,
        referenceCode: opRef,
        kind: payload.kind,
        businessDate: originalTx.businessDate,
        originalTransactionId: originalTx.id,
        originalTransactionRef: originalTx.referenceCode,
        reversalTransactionId: reversalTx.id,
        reversalTransactionRef: reversalTx.referenceCode,
        replacementTransactionId: replacementTx?.id ?? null,
        replacementTransactionRef: replacementTx?.referenceCode ?? null,
        correctionRequestId: resolvedRequestId,
        originalActorUserId: originalTx.actorUserId,
        correctedByUserId: payload.adminUserId,
        correctedByName: payload.adminName,
        reason: payload.reason,
        netBalanceDeltaPaise,
        createdAt: nowIso,
        idempotencyKey: payload.idempotencyKey,
      };

      const relatedIds = [
        originalTx.id,
        reversalTx.id,
        ...(replacementTx ? [replacementTx.id] : []),
      ];
      const relatedRefs = [
        originalTx.referenceCode,
        reversalTx.referenceCode,
        ...(replacementTx ? [replacementTx.referenceCode] : []),
      ];

      const corrEvents: AuditEvent[] = [
        buildAuditEvent({
          eventType: "reversal_created",
          entityType: "transaction",
          entityId: reversalTx.id,
          entityReferenceCode: reversalTx.referenceCode,
          businessDate: originalTx.businessDate,
          actorUserId: payload.adminUserId,
          actorName: payload.adminName,
          actorRole: "admin",
          occurredAt: nowIso,
          action: "Reversal Entry Created",
          summary: `Created linked reversal ${reversalTx.referenceCode} (${formatINR(
            reversalTx.amountPaise
          )}) for ${originalTx.referenceCode}`,
          reason: payload.reason,
          relatedTransactionIds: relatedIds,
          relatedTransactionRefs: relatedRefs,
          correctionOperationId: operation.id,
          ...(resolvedRequestId ? { correctionRequestId: resolvedRequestId } : {}),
          correlationId: payload.idempotencyKey,
        }),
        buildAuditEvent({
          eventType: "correction_committed",
          entityType: "correction_operation",
          entityId: operation.id,
          entityReferenceCode: operation.referenceCode,
          businessDate: originalTx.businessDate,
          actorUserId: payload.adminUserId,
          actorName: payload.adminName,
          actorRole: "admin",
          occurredAt: nowIso,
          action:
            payload.kind === "reversal_only"
              ? "Transaction Reversed (Reversal-Only)"
              : "Transaction Corrected (Reversal & Replacement)",
          summary:
            payload.kind === "reversal_only"
              ? `${payload.adminName} neutralized ${originalTx.referenceCode} via ${reversalTx.referenceCode} (net ${formatINR(
                  netBalanceDeltaPaise
                )})`
              : `${payload.adminName} corrected ${originalTx.referenceCode} → ${replacementTx?.referenceCode} (net ${formatINR(
                  netBalanceDeltaPaise
                )})`,
          reason: payload.reason,
          beforeValues: {
            referenceCode: originalTx.referenceCode,
            amountPaise: originalTx.amountPaise,
            categoryId: originalTx.categoryId,
            purpose: originalTx.purpose,
            customerName: originalTx.customerName,
          },
          afterValues: replacementTx
            ? {
                referenceCode: replacementTx.referenceCode,
                amountPaise: replacementTx.amountPaise,
                categoryId: replacementTx.categoryId,
                purpose: replacementTx.purpose,
                customerName: replacementTx.customerName,
                netBalanceDeltaPaise,
              }
            : {
                reversalReferenceCode: reversalTx.referenceCode,
                netBalanceDeltaPaise,
              },
          relatedTransactionIds: relatedIds,
          relatedTransactionRefs: relatedRefs,
          correctionOperationId: operation.id,
          ...(resolvedRequestId ? { correctionRequestId: resolvedRequestId } : {}),
          correlationId: payload.idempotencyKey,
        }),
      ];

      if (replacementTx) {
        corrEvents.splice(
          1,
          0,
          buildAuditEvent({
            eventType: "replacement_created",
            entityType: "transaction",
            entityId: replacementTx.id,
            entityReferenceCode: replacementTx.referenceCode,
            businessDate: originalTx.businessDate,
            actorUserId: payload.adminUserId,
            actorName: payload.adminName,
            actorRole: "admin",
            occurredAt: nowIso,
            action: "Replacement Entry Created",
            summary: `Created replacement ${replacementTx.referenceCode} (${formatINR(
              replacementTx.amountPaise
            )}) superseding ${originalTx.referenceCode}`,
            reason: payload.reason,
            relatedTransactionIds: relatedIds,
            relatedTransactionRefs: relatedRefs,
            correctionOperationId: operation.id,
            ...(resolvedRequestId
              ? { correctionRequestId: resolvedRequestId }
              : {}),
            correlationId: payload.idempotencyKey,
          })
        );
      }

      const nextOpeningMap = { ...state.openingBalanceByDate };
      const blocked = downstreamBlock(state.transactions,days,originalTx.businessDate,netBalanceDeltaPaise);
      if (blocked) throw new ClosingConflictError(blocked);
      const laterDates = Object.keys(nextOpeningMap)
        .filter((d) => d > originalTx.businessDate)
        .sort();
      let runningCarry = snapAfter.sharedCashBalancePaise;
      const nextClosingsMap = { ...state.closingsByDate };
      const source = nextClosingsMap[originalTx.businessDate];
      nextClosingsMap[originalTx.businessDate] = {...source,expectedClosingPaise:runningCarry};
      for (const laterDate of laterDates) {
        if (!netBalanceDeltaPaise) break;
        const laterClosing = nextClosingsMap[laterDate];
        if (
          laterClosing?.status === "locked" &&
          nextOpeningMap[laterDate] !== runningCarry
        ) {
          throw new ClosingConflictError(
            `Correction would alter opening balance of already locked date ${formatBusinessDate(
              laterDate
            )}.`
          );
        }
        if (nextOpeningMap[laterDate] + netBalanceDeltaPaise !== runningCarry) {
          throw new ClosingConflictError("Opening chain is inconsistent. Reconcile earlier dates first.");
        }
        nextOpeningMap[laterDate] = runningCarry;
        if (laterClosing && laterClosing.status !== "locked") {
          const laterSnap = computeSharedCounterSnapshot({
            businessDate: laterDate,
            openingBalancePaise: runningCarry,
            transactions: updatedTransactions,
            isProvisionalOpening: false,
          });
          nextClosingsMap[laterDate] = {
            ...laterClosing,
            openingBalancePaise: runningCarry,
            openingReconciliation: {
              sourceClosingId:source.id, sourceClosingDate:originalTx.businessDate,
              previousOpeningPaise:laterClosing.openingBalancePaise, reconciledOpeningPaise:runningCarry,
              deltaPaise:netBalanceDeltaPaise, reason:payload.reason, reconciledAt:nowIso,
              staleLaterSubmissionFlagged:laterClosing.status==="submitted",
            },
            ...(laterClosing.status==="submitted" ? {
              staleExpectedBalanceFlag:true, recountRequested:true,
              staleReason:"An earlier correction changed the opening.",
              recountRequest:{requestedAt:nowIso,requestedByUserId:payload.adminUserId,
                requestedByName:payload.adminName,reason:"Recount after earlier correction."},
            }:{}),
            expectedClosingPaise: laterSnap.sharedCashBalancePaise,
          };
          runningCarry = laterSnap.sharedCashBalancePaise;
        }
      }

      this.adapter.saveState({
        ...state,
        openingBalanceByDate: nextOpeningMap,
        closingsByDate: nextClosingsMap,
        transactions: updatedTransactions,
        correctionRequests: nextRequests,
        correctionOperations: [operation, ...state.correctionOperations],
        auditEvents: [...corrEvents, ...state.auditEvents],
        idempotencyReceipts: {
          ...state.idempotencyReceipts,
          [payload.idempotencyKey]: `corr_op:${operation.id}`,
        },
      });

      return {
        operation,
        originalTransaction: updatedOriginal,
        reversalTransaction: reversalTx,
        replacementTransaction: replacementTx,
        resolvedRequestId,
        wasIdempotentReplay: false,
      };
    });
  }
}
