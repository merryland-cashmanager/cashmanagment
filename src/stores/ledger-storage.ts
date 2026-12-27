import { isValidBusinessDate } from "@/lib/dates";

// Reject broken provenance before normalization, including orphaned financial legs.
function validateLedgerLinks(state: PersistedLedgerState) {
  const tx = new Map(state.transactions.map(entry=>[entry.id,entry]));
  const ops = new Map<string,CorrectionOperation>();
  const closingIds = new Set<string>();
  function invalid(): never {
    throw new Error("Inconsistent closing or correction history. Original storage preserved.");
  }
  for (const c of Object.values(state.closingsByDate)) {
    if (!c.id || closingIds.has(c.id) || !Number.isSafeInteger(c.version) || c.version<1 ||
        !Number.isSafeInteger(c.expectedClosingPaise)) invalid();
    closingIds.add(c.id);
    const revisions = c.submissionRevisions ?? [];
    if (revisions.length && (c.currentRevisionNumber !== revisions.length ||
        revisions.at(-1)?.actualCountedPaise !== c.actualCountedPaise)) invalid();
    for (const [index,r] of revisions.entries()) {
      if (r.revisionNumber !== index+1 || !Number.isSafeInteger(r.actualCountedPaise) ||
          r.actualCountedPaise<0 || !Number.isSafeInteger(r.expectedBalanceSnapshotPaise) ||
          r.differencePaise !== r.actualCountedPaise-r.expectedBalanceSnapshotPaise) invalid();
    }
    if (c.adjustmentTransactionId || c.adjustmentPaise) {
      const adjustment = tx.get(c.adjustmentTransactionId ?? "");
      if (c.status !== "locked" || adjustment?.type !== "adjustment" ||
          adjustment.linkedClosingId !== c.id || adjustment.businessDate !== c.businessDate ||
          adjustment.amountPaise !== c.adjustmentPaise) invalid();
    }
    if (c.finalClosingBalancePaise != null && (c.status!=="locked" ||
        !Number.isSafeInteger(c.finalClosingBalancePaise) || c.finalClosingBalancePaise<0 ||
        c.expectedClosingPaise+(c.adjustmentPaise??0)!==c.finalClosingBalancePaise)) invalid();
  }
  for (const op of state.correctionOperations ?? []) {
    if (!op.id || ops.has(op.id)) invalid();
    ops.set(op.id,op);
    const original = tx.get(op.originalTransactionId);
    const reversal = tx.get(op.reversalTransactionId);
    if (!original || original.supersededByCorrectionId !== op.id ||
        original.businessDate!==op.businessDate || original.actorUserId!==op.originalActorUserId ||
        !reversal || reversal.entryRole!=="reversal" || reversal.reversesTransactionId!==original.id ||
        reversal.correctionOperationId!==op.id || reversal.type!==original.type ||
        reversal.businessDate!==op.businessDate || reversal.amountPaise!==-original.amountPaise) invalid();
    if (op.kind==="reversal_and_replacement") {
      const replacement=tx.get(op.replacementTransactionId??"");
      if (!replacement || replacement.entryRole!=="replacement" || replacement.correctionOperationId!==op.id ||
          replacement.replacesTransactionId!==original.id || replacement.type!==original.type ||
          replacement.actorUserId!==original.actorUserId || replacement.businessDate!==op.businessDate) invalid();
    } else if (op.kind!=="reversal_only" || op.replacementTransactionId) invalid();
  }
  for (const entry of tx.values()) {
    const op=ops.get(entry.correctionOperationId??"");
    if ((entry.type==="adjustment" && state.closingsByDate[entry.businessDate]?.adjustmentTransactionId!==entry.id) ||
        (entry.entryRole==="replacement" && op?.replacementTransactionId!==entry.id) ||
        (entry.entryRole==="reversal" && op?.reversalTransactionId!==entry.id) ||
        (entry.supersededByCorrectionId && ops.get(entry.supersededByCorrectionId)?.originalTransactionId!==entry.id)) invalid();
  }
}

function validateAmounts(state: PersistedLedgerState) {
  validateLedgerLinks(state);
  const ids = new Set<string>();
  let bound = 0;
  for (const entry of state.transactions) {
    if (typeof entry.id !== "string" || !entry.id.trim() || ids.has(entry.id) ||
        !(entry.businessDate in state.openingBalanceByDate) ||
        (entry.amountPaise < 0 && entry.type !== "adjustment" &&
          !(entry.entryRole === "reversal" && entry.reversesTransactionId)) || !Number.isSafeInteger(entry.amountPaise) ||
        !entry.amountPaise || !isValidBusinessDate(entry.businessDate) ||
        !["cash_in","expense","handover","adjustment"].includes(entry.type)) {
      throw new Error("Invalid ledger transaction. Original storage preserved.");
    }
    bound += Math.abs(entry.amountPaise);
    ids.add(entry.id);
  }
  if (!Object.keys(state.openingBalanceByDate).length || Array.isArray(state.idempotencyReceipts) ||
      Object.keys(state.closingsByDate).some(day=>!(day in state.openingBalanceByDate))) {
    throw new Error("Incomplete opening or submission records. Storage preserved.");
  }
  for (const [key,token] of Object.entries(state.idempotencyReceipts)) {
    if (!key.trim() || typeof token !== "string" || (!ids.has(token) &&
        !state.correctionRequests?.some(request=>request.id===token) &&
        !/^(cls_sub|cls_recount|cls_lock|corr_rej|corr_op):.+/.test(token))) {
      throw new Error("Invalid submission record. Storage preserved.");
    }
  }
  for (const [day,opening] of Object.entries(state.openingBalanceByDate)) {
    const closing = state.closingsByDate[day];
    if (!closing || closing.businessDate !== day || closing.openingBalancePaise !== opening ||
        !["open","submitted","locked"].includes(closing.status) || !isValidBusinessDate(day) || !Number.isSafeInteger(opening) || opening < 0 ||
        !Number.isSafeInteger(opening + bound)) throw new Error("Unsafe ledger opening or aggregate.");
  }
}

import {
  buildMockLedgerFixture,
  DEMO_CATEGORIES,
  DEMO_CATEGORY_PERMISSIONS,
  DEMO_USERS,
} from "@/mocks/seed";
import type {
  AuditEvent,
  CashTransaction,
  Category,
  CategoryPermission,
  CorrectionOperation,
  CorrectionRequest,
  DailyClosing,
  MoneyAmount,
  Notification,
  User,
} from "@/types";

export const DEMO_LEDGER_STORAGE_KEY = "cashtrack:demo:ledger:v1";
export const DEMO_LEDGER_EVENT = "cashtrack:ledger-updated";
export const LEDGER_MUTATION_LOCK_NAME = "cashtrack:ledger:mutation:v1";

export interface PersistedLedgerState {
  version: 1;
  seededBusinessDate: string;
  openingBalanceByDate: Record<string, MoneyAmount>;
  closingsByDate: Record<string, DailyClosing>;
  transactions: CashTransaction[];
  notifications: Notification[];
  correctionRequests: CorrectionRequest[];
  correctionOperations: CorrectionOperation[];
  auditEvents: AuditEvent[];
  idempotencyReceipts: Record<string, string>;
  catalogRevision: number;
  catalogUsers: User[];
  catalogCategories: Category[];
  catalogPermissions: CategoryPermission[];
}

/**
 * Serializes local ledger mutations across tabs via Web Locks API where supported.
 * Reject writes when no shared coordinator is available.
 */
export async function withLedgerMutationLock<T>(
  operation: () => Promise<T>
): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    "locks" in navigator &&
    navigator.locks &&
    typeof navigator.locks.request === "function"
  ) {
    return navigator.locks.request(LEDGER_MUTATION_LOCK_NAME, operation);
  }
  throw new Error("Saving requires Web Locks. Use a supported browser on localhost or HTTPS.");
}

export interface LedgerPersistenceAdapter {
  loadOrSeed(todayBusinessDate: string, options?: { recordedOnly?: boolean }): PersistedLedgerState;
  saveState(state: PersistedLedgerState): void;

}

function isValidPersistedLedger(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  // Legacy ledgers predate all four fields. Partial current catalogs must
  // never fall through to the seed-user or seed-permission migration.
  const catalogKeys = ["catalogRevision", "catalogUsers", "catalogCategories", "catalogPermissions"];
  if (catalogKeys.some(key => key in candidate)) {
    if (!Number.isSafeInteger(candidate.catalogRevision) || Number(candidate.catalogRevision) < 1 ||
        !Array.isArray(candidate.catalogUsers) || !Array.isArray(candidate.catalogCategories) ||
        !Array.isArray(candidate.catalogPermissions)) return false;
    const users = candidate.catalogUsers;
    if (users.some(user => !user || typeof user.id !== "string" ||
        typeof user.username !== "string" || typeof user.active !== "boolean" ||
        !["staff", "admin"].includes(user.role) ||
        (user.sessionVersion !== undefined &&
          (!Number.isSafeInteger(user.sessionVersion) || user.sessionVersion < 1))) ||
        users.filter(user => user.role === "admin").length !== 1 ||
        new Set(users.map(user => user.id)).size !== users.length) return false;
    if (candidate.catalogPermissions.some(grant => !grant ||
        typeof grant.canCashIn !== "boolean" || typeof grant.canExpense !== "boolean") ||
        candidate.catalogCategories.some(category => !category ||
        typeof category.active !== "boolean" || !Array.isArray(category.allowedTransactionTypes))) return false;
  }
  return (
    candidate.version === 1 &&
    typeof candidate.seededBusinessDate === "string" &&
    typeof candidate.openingBalanceByDate === "object" &&
    candidate.openingBalanceByDate !== null &&
    typeof candidate.closingsByDate === "object" &&
    candidate.closingsByDate !== null &&
    Array.isArray(candidate.transactions) &&
    (candidate.notifications === undefined || Array.isArray(candidate.notifications)) &&
    (candidate.correctionRequests === undefined ||
      Array.isArray(candidate.correctionRequests)) &&
    (candidate.correctionOperations === undefined ||
      Array.isArray(candidate.correctionOperations)) &&
    (candidate.auditEvents === undefined ||
      Array.isArray(candidate.auditEvents)) &&
    typeof candidate.idempotencyReceipts === "object" &&
    candidate.idempotencyReceipts !== null
  );
}

function cloneDailyClosingRecord(closing: DailyClosing): DailyClosing {
  return {
    ...closing,
    ...(closing.recountRequest
      ? { recountRequest: { ...closing.recountRequest } }
      : {}),
    ...(closing.submissionRevisions
      ? {
          submissionRevisions: closing.submissionRevisions.map((rev) => ({
            ...rev,
          })),
        }
      : {}),
    ...(closing.snapshotTotals
      ? { snapshotTotals: { ...closing.snapshotTotals } }
      : {}),
    ...(closing.openingReconciliation
      ? { openingReconciliation: { ...closing.openingReconciliation } }
      : {}),
  };
}

function cloneClosingsRecord(
  closingsByDate: Readonly<Record<string, DailyClosing>>
): Record<string, DailyClosing> {
  const copy: Record<string, DailyClosing> = {};
  for (const [dateKey, value] of Object.entries(closingsByDate)) {
    copy[dateKey] = cloneDailyClosingRecord(value);
  }
  return copy;
}

function cloneCorrectionRequest(req: CorrectionRequest): CorrectionRequest {
  return {
    ...req,
    originalSnapshot: { ...req.originalSnapshot },
    proposedChanges: { ...req.proposedChanges },
  };
}

function cloneAuditEvent(evt: AuditEvent): AuditEvent {
  return {
    ...evt,
    ...(evt.beforeValues ? { beforeValues: { ...evt.beforeValues } } : {}),
    ...(evt.afterValues ? { afterValues: { ...evt.afterValues } } : {}),
    ...(evt.relatedTransactionIds
      ? { relatedTransactionIds: [...evt.relatedTransactionIds] }
      : {}),
    ...(evt.relatedTransactionRefs
      ? { relatedTransactionRefs: [...evt.relatedTransactionRefs] }
      : {}),
  };
}

function cloneCatalogUser(user: User): User {
  return { ...user };
}

function cloneCatalogCategory(category: Category): Category {
  return {
    ...category,
    allowedTransactionTypes: [...category.allowedTransactionTypes],
  };
}

function cloneCatalogPermission(permission: CategoryPermission): CategoryPermission {
  return { ...permission };
}

/**
 * Non-destructive state normalization preserving all existing transactions,
 * closing revisions, consolidated references, and idempotency records.
 * Migrates missing Phase 11 catalog fields from initial seed records without altering existing data.
 */
function normalizePersistedLedger(
  raw: Record<string, unknown>
): PersistedLedgerState {
  const state = raw as unknown as Partial<PersistedLedgerState>;
  return {
    version: 1,
    seededBusinessDate: state.seededBusinessDate ?? "",
    openingBalanceByDate: { ...(state.openingBalanceByDate ?? {}) },
    closingsByDate: cloneClosingsRecord(state.closingsByDate ?? {}),
    transactions: (state.transactions ?? []).map((tx) => ({
      ...tx,
      ...(tx.receiptAttachment
        ? { receiptAttachment: { ...tx.receiptAttachment } }
        : {}),
    })),
    notifications: Array.isArray(state.notifications)
      ? state.notifications.map((item) => ({ ...item }))
      : [],
    correctionRequests: Array.isArray(state.correctionRequests)
      ? state.correctionRequests.map(cloneCorrectionRequest)
      : [],
    correctionOperations: Array.isArray(state.correctionOperations)
      ? state.correctionOperations.map((op) => ({ ...op }))
      : [],
    auditEvents: Array.isArray(state.auditEvents)
      ? state.auditEvents.map(cloneAuditEvent)
      : [],
    idempotencyReceipts: { ...(state.idempotencyReceipts ?? {}) },
    catalogRevision:
      typeof state.catalogRevision === "number" &&
      Number.isInteger(state.catalogRevision) &&
      state.catalogRevision >= 1
        ? state.catalogRevision
        : 1,
    catalogUsers: Array.isArray(state.catalogUsers)
      ? state.catalogUsers.map((user) =>
          cloneCatalogUser({
            ...user,
            sessionVersion:
              typeof user.sessionVersion === "number" &&
              Number.isInteger(user.sessionVersion) &&
              user.sessionVersion >= 1
                ? user.sessionVersion
                : 1,
          })
        )
      : DEMO_USERS.map((user) =>
          cloneCatalogUser({ ...user, sessionVersion: 1 })
        ),
    catalogCategories: Array.isArray(state.catalogCategories)
      ? state.catalogCategories.map(cloneCatalogCategory)
      : DEMO_CATEGORIES.map(cloneCatalogCategory),
    catalogPermissions: Array.isArray(state.catalogPermissions)
      ? state.catalogPermissions.map(cloneCatalogPermission)
      : DEMO_CATEGORY_PERMISSIONS.map(cloneCatalogPermission),
  };
}

function createInitialState(todayBusinessDate: string): PersistedLedgerState {
  const fixture = buildMockLedgerFixture(todayBusinessDate);
  return {
    version: 1,
    seededBusinessDate: todayBusinessDate,
    openingBalanceByDate: { ...fixture.openingBalanceByDate },
    closingsByDate: cloneClosingsRecord(fixture.closingsByDate),
    transactions: [...fixture.transactions],
    notifications: [],
    correctionRequests: [],
    correctionOperations: [],
    auditEvents: [],
    idempotencyReceipts: {},
    catalogRevision: 1,
    catalogUsers: DEMO_USERS.map((user) =>
      cloneCatalogUser({ ...user, sessionVersion: 1 })
    ),
    catalogCategories: DEMO_CATEGORIES.map(cloneCatalogCategory),
    catalogPermissions: DEMO_CATEGORY_PERMISSIONS.map(cloneCatalogPermission),
  };
}

function cloneLedgerState(state: PersistedLedgerState): PersistedLedgerState {
  return {
    version: 1,
    seededBusinessDate: state.seededBusinessDate,
    openingBalanceByDate: { ...state.openingBalanceByDate },
    closingsByDate: cloneClosingsRecord(state.closingsByDate),
    transactions: state.transactions.map((tx) => ({
      ...tx,
      ...(tx.receiptAttachment
        ? { receiptAttachment: { ...tx.receiptAttachment } }
        : {}),
    })),
    notifications: state.notifications.map((item) => ({ ...item })),
    correctionRequests: state.correctionRequests.map(cloneCorrectionRequest),
    correctionOperations: state.correctionOperations.map((op) => ({ ...op })),
    auditEvents: state.auditEvents.map(cloneAuditEvent),
    idempotencyReceipts: { ...state.idempotencyReceipts },
    catalogRevision: state.catalogRevision,
    catalogUsers: state.catalogUsers.map(cloneCatalogUser),
    catalogCategories: state.catalogCategories.map(cloneCatalogCategory),
    catalogPermissions: state.catalogPermissions.map(cloneCatalogPermission),
  };
}

/**
 * Computes derived balance up to (but not including) targetDate if today isn't initialized yet,
 * preserving all previously saved transactions without recreating seed records.
 */
function ensureDateInitialized(
  state: PersistedLedgerState,
  todayBusinessDate: string
): { state: PersistedLedgerState; changed: boolean } {
  if (
    todayBusinessDate in state.openingBalanceByDate &&
    todayBusinessDate in state.closingsByDate
  ) {
    return { state, changed: false };
  }

  const next = cloneLedgerState(state);
  if (!(todayBusinessDate in next.openingBalanceByDate)) {
    // Carry forward from the latest earlier date strictly < todayBusinessDate without fabricating intermediate closings.
    const priorDates = Object.keys(next.openingBalanceByDate)
      .filter((d) => d < todayBusinessDate)
      .sort();
    const latestDate = priorDates[priorDates.length - 1];
    let carryForward = 0;
    if (latestDate) {
      const latestClosing = next.closingsByDate[latestDate];
      if (
        latestClosing?.status === "locked" &&
        typeof latestClosing.finalClosingBalancePaise === "number"
      ) {
        carryForward = latestClosing.finalClosingBalancePaise;
      } else {
        carryForward = next.openingBalanceByDate[latestDate] ?? 0;
        for (const tx of next.transactions) {
          if (tx.businessDate !== latestDate) continue;
          if (tx.type === "cash_in") carryForward += tx.amountPaise;
          else if (tx.type === "expense" || tx.type === "handover") {
            carryForward -= tx.amountPaise;
          } else if (tx.type === "adjustment") {
            carryForward += tx.amountPaise;
          }
        }
      }
    }
    next.openingBalanceByDate[todayBusinessDate] = carryForward;
  }

  if (!(todayBusinessDate in next.closingsByDate)) {
    const opening = next.openingBalanceByDate[todayBusinessDate] ?? 0;
    next.closingsByDate[todayBusinessDate] = {
      id: `cls_${todayBusinessDate}`,
      businessDate: todayBusinessDate,
      version: 1,
      status: "open",
      openingBalancePaise: opening,
      expectedClosingPaise: opening,
      actualCountedPaise: null,
      differencePaise: null,
      adjustmentPaise: null,
      submittedByUserId: null,
      submittedAt: null,
      verifiedByUserId: null,
      verifiedAt: null,
    };
  }

  return { state: next, changed: true };
}

export class BrowserLedgerStorageAdapter implements LedgerPersistenceAdapter {
  private ssrFallbackState: PersistedLedgerState | null = null;

  loadOrSeed(todayBusinessDate: string, options?: { recordedOnly?: boolean }): PersistedLedgerState {
    if (typeof window === "undefined") {
      if (!this.ssrFallbackState) {
        this.ssrFallbackState = createInitialState(todayBusinessDate);
      }
      if (options?.recordedOnly) return cloneLedgerState(this.ssrFallbackState);
      const { state } = ensureDateInitialized(
        this.ssrFallbackState,
        todayBusinessDate
      );
      this.ssrFallbackState = state;
      return cloneLedgerState(state);
    }

    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(DEMO_LEDGER_STORAGE_KEY);
    } catch {
      throw new Error(
        "Unable to read local demo ledger storage. Check browser storage permissions."
      );
    }

    if (raw === null) {
      const initial = createInitialState(todayBusinessDate);
      // Persist seed and rollover only with the next coordinated mutation.
      return cloneLedgerState(initial);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(
        "Saved local demo ledger data is corrupted and was preserved without overwriting."
      );
    }

    if (!isValidPersistedLedger(parsed)) {
      throw new Error(
        "Saved local demo ledger version is incompatible and was preserved without overwriting."
      );
    }

    validateAmounts(parsed as unknown as PersistedLedgerState);
    const normalized = normalizePersistedLedger(parsed);
    if (options?.recordedOnly) return cloneLedgerState(normalized);
    const { state } = ensureDateInitialized(
      normalized,
      todayBusinessDate
    );
    validateAmounts(state);
    return cloneLedgerState(state);
  }

  saveState(state: PersistedLedgerState): void {
    validateAmounts(state);
    if (typeof window === "undefined") {
      this.ssrFallbackState = cloneLedgerState(state);
      return;
    }
    try {
      window.localStorage.setItem(
        DEMO_LEDGER_STORAGE_KEY,
        JSON.stringify(state)
      );
    } catch {
      throw new Error(
        "Unable to persist transaction to local demo storage. Storage may be full or restricted."
      );
    }

    if (
      typeof window.dispatchEvent === "function" &&
      typeof CustomEvent === "function"
    ) {
      window.dispatchEvent(new CustomEvent(DEMO_LEDGER_EVENT));
    }
  }


}

export const ledgerStorageAdapter = new BrowserLedgerStorageAdapter();
