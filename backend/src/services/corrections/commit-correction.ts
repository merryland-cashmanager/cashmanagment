import "server-only";
import type { CommitCorrectionRequest } from "@shared/contracts/correction";
import type { CommitCorrectionResult, CorrectionOperation } from "@shared/types/correction";
import type { TransactionCorrectionFields } from "@shared/types/transaction";
import { appError, notFound } from "@backend/core/errors";
import type { Transaction } from "@backend/db/client";
import { requireEnoughCash, requireOpenDay } from "@backend/domain/balance";
import { toAdminTransaction } from "@backend/domain/transaction-view";
import { writeAudit } from "@backend/queries/audit";
import { findPendingRequest, findRequest, insertCorrection, resolveRequest, selectCorrections } from "@backend/queries/correction";
import { findTransaction, insertTransaction, nextReferenceCode, supersedeTransaction } from "@backend/queries/transaction";
import { auditMovedOpenings } from "@backend/services/ledger/prepare-entry";
import { readCounterSnapshot } from "@backend/services/ledger/read-counter-snapshot";
import { runLedgerWrite } from "@backend/services/ledger/run-ledger-write";
import type { ActionContext, AuditEntry, WriteContext } from "@backend/types/context";
import type { NewTransaction, TransactionRecord } from "@backend/types/ledger";
import { sql } from "drizzle-orm";
import { assessCorrection } from "./assess-correction";
import { netDeltaOf, type CorrectionCatalog } from "@backend/domain/correction-rules";

/** The original's facts, carried onto the reversal or replacement. */
function copyOf(original: TransactionRecord): Omit<NewTransaction, "referenceCode" | "recordedAt" | "amountPaise" | "recordedById"> {
  return {
    businessDate: original.businessDate, type: original.type, correctsTransactionId: original.id,
    actorId: original.actorId, actorName: original.actorName,
    departmentId: original.departmentId, departmentName: original.departmentName, categoryId: original.categoryId, categoryName: original.categoryName,
    collectionMode: original.collectionMode, customerName: original.customerName, consolidatedReference: original.consolidatedReference,
    salesCount: original.salesCount, purpose: original.purpose, recipient: original.recipient, receiptId: original.receipt?.id ?? null,
    handoverSourceType: original.handoverSourceType, handoverSourceUserId: original.handoverSourceUserId, handoverSourceName: original.handoverSourceName,
    receivedById: original.receivedById,
    physicalReceiptConfirmedAt: original.physicalReceiptConfirmedAt ? new Date(original.physicalReceiptConfirmedAt) : null,
    remarks: original.remarks, backdateReason: original.backdateReason,
  };
}

function replacementOf(original: TransactionRecord, fields: TransactionCorrectionFields, catalog: CorrectionCatalog) {
  const changedCategory = fields.categoryId && fields.categoryId !== original.categoryId;
  const source = fields.handoverSourceType;
  return {
    ...copyOf(original),
    categoryId: fields.categoryId ?? original.categoryId,
    categoryName: changedCategory ? (catalog.categories.find((item) => item.id === fields.categoryId)?.name ?? null) : original.categoryName,
    customerName: fields.customerName ?? original.customerName,
    consolidatedReference: fields.consolidatedReference ?? original.consolidatedReference,
    salesCount: original.collectionMode === "consolidated" ? (fields.salesCount ?? null) : original.salesCount,
    purpose: fields.purpose ?? original.purpose,
    recipient: fields.recipient === undefined ? original.recipient : fields.recipient || null,
    remarks: fields.remarks === undefined ? original.remarks : fields.remarks || null,
    handoverSourceType: source ?? original.handoverSourceType,
    handoverSourceUserId: source ? (fields.handoverSourceUserId ?? null) : original.handoverSourceUserId,
    handoverSourceName: fields.sourceReference ?? original.handoverSourceName,
  };
}

interface Written {
  reversal: { id: string; referenceCode: string };
  replacement: { id: string; referenceCode: string } | null;
}

/** Marks the original, then adds the reversal and, unless only reversing, the replacement. The order is what the database expects. */
async function writeEntries(write: WriteContext, original: TransactionRecord, replacement: ReturnType<typeof replacementOf> | null, amountPaise: number, reason: string): Promise<Written> {
  const { tx, actor, now } = write;
  if (!(await supersedeTransaction(tx, original.id))) throw appError("conflict", "This entry was just corrected by someone else.");
  const reversal = await insertTransaction(tx, {
    ...copyOf(original), referenceCode: await nextReferenceCode(tx, "CT-REV"), recordedAt: now, recordedById: actor.id,
    entryRole: "reversal", amountPaise: -original.amountPaise, remarks: `Reversal of ${original.referenceCode} (${reason})`.slice(0, 300),
  });
  if (!replacement) return { reversal, replacement: null };
  const added = await insertTransaction(tx, {
    ...replacement, referenceCode: await nextReferenceCode(tx, "CT-RP"), recordedAt: now, recordedById: actor.id, entryRole: "replacement", amountPaise,
  });
  return { reversal, replacement: added };
}

async function loadCommitted(tx: Transaction, correctionId: string): Promise<Omit<CommitCorrectionResult, "wasIdempotentReplay">> {
  const [correction] = await selectCorrections(tx, sql`c.public_id = ${correctionId}`);
  if (!correction) throw notFound("Correction");
  const original = await findTransaction(tx, correction.originalTransactionId);
  if (!original?.reversal) throw notFound("Correction");
  const reversal = await findTransaction(tx, original.reversal.id);
  const replacement = original.replacement ? await findTransaction(tx, original.replacement.id) : null;
  if (!reversal) throw notFound("Correction");
  const operation: CorrectionOperation = {
    id: correction.id, referenceCode: correction.referenceCode, kind: correction.kind, businessDate: original.businessDate,
    originalTransactionId: original.id, originalTransactionRef: original.referenceCode,
    reversalTransactionId: reversal.id, reversalTransactionRef: reversal.referenceCode,
    replacementTransactionId: replacement?.id ?? null, replacementTransactionRef: replacement?.referenceCode ?? null,
    correctionRequestId: correction.requestId, originalActorUserId: original.actorId,
    correctedByUserId: correction.correctedById, correctedByName: correction.correctedByName, reason: correction.reason,
    netBalanceDeltaPaise: netDeltaOf(original.type, original.amountPaise, replacement?.amountPaise ?? 0),
    createdAt: correction.correctedAt,
  };
  return {
    operation,
    originalTransaction: toAdminTransaction(original),
    reversalTransaction: toAdminTransaction(reversal),
    replacementTransaction: replacement ? toAdminTransaction(replacement) : null,
    sharedCounter: await readCounterSnapshot(tx, original.businessDate),
    resolvedRequestId: correction.requestId,
  };
}

export function commitCorrection(ctx: ActionContext, input: CommitCorrectionRequest, idempotencyKey: string | null): Promise<CommitCorrectionResult> {
  const { reviewRevision, openedBusinessDate, ...payload } = input;
  return runLedgerWrite(ctx, {
    action: "correction_commit",
    idempotencyKey,
    payload,
    openedBusinessDate,
    write: async (write) => {
      const { tx, actor, now, today } = write;
      const { original, fields, catalog, days, day, deltas, revision } = await assessCorrection(tx, input.originalTransactionId, input, today, write.ledgerRevision);
      if (!day) throw appError("policy_blocked", "This day is locked. Entries on locked days can't be corrected yet.");
      requireOpenDay(days, original.businessDate);
      if (input.requestId) {
        const request = await findRequest(tx, input.requestId);
        if (!request || request.transactionId !== original.id) throw appError("conflict", "That request doesn't belong to this entry.");
        if (request.status !== "pending") throw appError("conflict", `This request was already ${request.status}.`);
      }
      if (reviewRevision !== revision) throw appError("conflict", "Something changed since you reviewed this. Review the correction again.");
      requireEnoughCash(days, original.businessDate, deltas.netBalanceDeltaPaise);

      const replacement = input.kind === "reversal_only" ? null : replacementOf(original, fields, catalog);
      const written = await writeEntries(write, original, replacement, fields.amountPaise ?? original.amountPaise, input.reason);
      const request = await findPendingRequest(tx, original.id);
      const referenceCode = await nextReferenceCode(tx, "CT-COR");
      const id = await insertCorrection(tx, {
        referenceCode, originalTransactionId: original.id, requestId: request?.id ?? null, kind: input.kind, reason: input.reason, byId: actor.id, now,
      });
      if (request) await resolveRequest(tx, request.id, { status: "corrected", byId: actor.id, at: now, reason: input.reason });

      const refs = [original.referenceCode, written.reversal.referenceCode, ...(written.replacement ? [written.replacement.referenceCode] : [])];
      const entry = (action: AuditEntry["action"], entityId: string, label: string, after: Record<string, unknown>): AuditEntry => ({
        action, entityType: action === "correction_committed" ? "correction_operation" : "transaction", entityId, entityLabel: label,
        businessDate: original.businessDate, after: { ...after, relatedReferences: refs }, reason: input.reason,
      });
      await writeAudit(write, [
        { ...entry("correction_committed", id, referenceCode, { netBalanceDeltaPaise: deltas.netBalanceDeltaPaise }), before: { amountPaise: original.amountPaise, categoryName: original.categoryName } },
        entry("reversal_created", written.reversal.id, written.reversal.referenceCode, { amountPaise: -original.amountPaise }),
        ...(written.replacement ? [entry("replacement_created", written.replacement.id, written.replacement.referenceCode, { amountPaise: fields.amountPaise })] : []),
      ]);
      await auditMovedOpenings(write, {
        days, fromDate: original.businessDate, deltaPaise: deltas.netBalanceDeltaPaise, reason: input.reason, sourceReference: referenceCode,
      });
      return { resultId: id };
    },
    load: loadCommitted,
  });
}
