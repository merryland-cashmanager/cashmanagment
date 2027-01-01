import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { CorrectionKind, CorrectionRequestStatus, TransactionCorrectionFields } from "@shared/types/transaction";
import { newPublicId } from "../core/ids";
import type { Transaction } from "../db/client";
import { requestIdOf, transactionIdOf, userIdOf } from "./internal-ids";
import { toIso, toIsoOrNull } from "./values";

/** Requests nobody has answered yet, for one day's entries when a date is given. */
export async function countPendingRequests(tx: Transaction, businessDate?: string): Promise<number> {
  const { rows } = await tx.execute<{ n: number }>(sql`
    select count(*) as n from correction_requests q join cash_transactions t on t.id = q.transaction_id
    where q.status = 'pending' ${businessDate ? sql`and t.business_date = ${businessDate}` : sql``}`);
  return rows[0].n;
}

/** A person's own requests from earlier days that nobody has answered yet. */
export async function countOwnWaitingRequests(tx: Transaction, actorId: string, beforeDate: string): Promise<number> {
  const { rows } = await tx.execute<{ n: number }>(sql`
    select count(*) as n from correction_requests q join cash_transactions t on t.id = q.transaction_id
    where q.requested_by_user_id = ${userIdOf(actorId)} and q.status = 'pending' and t.business_date < ${beforeDate}`);
  return rows[0].n;
}

export interface RequestRecord {
  id: string;
  referenceCode: string;
  transactionId: string;
  requestedById: string;
  requestedByName: string;
  kind: CorrectionKind;
  proposedChanges: TransactionCorrectionFields;
  reason: string;
  status: CorrectionRequestStatus;
  requestedAt: string;
  resolvedById: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  resolutionReason: string | null;
  correctionId: string | null;
}

type RequestRow = Omit<RequestRecord, "requestedAt" | "resolvedAt"> & { requestedAt: string; resolvedAt: string | null } & Record<string, unknown>;

/** Newest first. `where` may use the alias `q`. */
export async function selectRequests(tx: Transaction, where: SQL, limit: number | null = null): Promise<RequestRecord[]> {
  const { rows } = await tx.execute<RequestRow>(sql`
    select q.public_id as id, q.reference_code as "referenceCode", t.public_id as "transactionId", u.public_id as "requestedById",
      u.full_name as "requestedByName", q.kind, q.proposed_changes as "proposedChanges", q.reason, q.status, q.requested_at as "requestedAt",
      r.public_id as "resolvedById", r.full_name as "resolvedByName", q.resolved_at as "resolvedAt", q.resolution_reason as "resolutionReason",
      c.public_id as "correctionId"
    from correction_requests q join cash_transactions t on t.id = q.transaction_id join users u on u.id = q.requested_by_user_id
      left join users r on r.id = q.resolved_by_user_id left join corrections c on c.correction_request_id = q.id
    where ${where} order by q.requested_at desc, q.id desc limit ${limit}`);
  return rows.map((row) => ({ ...row, requestedAt: toIso(row.requestedAt), resolvedAt: toIsoOrNull(row.resolvedAt) }));
}

export const findRequest = async (tx: Transaction, requestId: string) => (await selectRequests(tx, sql`q.public_id = ${requestId}`))[0] ?? null;

export const findPendingRequest = async (tx: Transaction, transactionId: string) =>
  (await selectRequests(tx, sql`t.public_id = ${transactionId} and q.status = 'pending'`))[0] ?? null;

export async function insertRequest(
  tx: Transaction,
  request: { referenceCode: string; transactionId: string; requestedById: string; kind: CorrectionKind; changes: TransactionCorrectionFields; reason: string; now: Date },
): Promise<string> {
  const id = newPublicId();
  await tx.execute(sql`
    insert into correction_requests (public_id, reference_code, transaction_id, requested_by_user_id, kind, proposed_changes, reason, requested_at)
    values (${id}, ${request.referenceCode}, ${transactionIdOf(request.transactionId)}, ${userIdOf(request.requestedById)}, ${request.kind},
      ${JSON.stringify(request.changes)}::jsonb, ${request.reason}, ${request.now})`);
  return id;
}

export async function resolveRequest(
  tx: Transaction,
  requestId: string,
  resolution: { status: "corrected" | "rejected"; byId: string; at: Date; reason: string },
): Promise<void> {
  await tx.execute(sql`
    update correction_requests set status = ${resolution.status}, resolved_by_user_id = ${userIdOf(resolution.byId)}, resolved_at = ${resolution.at},
      resolution_reason = ${resolution.reason} where public_id = ${requestId} and status = 'pending'`);
}

export interface CorrectionRecord {
  id: string;
  referenceCode: string;
  originalTransactionId: string;
  requestId: string | null;
  kind: CorrectionKind;
  reason: string;
  correctedById: string;
  correctedByName: string;
  correctedAt: string;
}

export async function insertCorrection(
  tx: Transaction,
  correction: { referenceCode: string; originalTransactionId: string; requestId: string | null; kind: CorrectionKind; reason: string; byId: string; now: Date },
): Promise<string> {
  const id = newPublicId();
  await tx.execute(sql`
    insert into corrections (public_id, reference_code, original_transaction_id, correction_request_id, kind, reason, corrected_by_user_id, corrected_at)
    values (${id}, ${correction.referenceCode}, ${transactionIdOf(correction.originalTransactionId)},
      ${correction.requestId ? requestIdOf(correction.requestId) : sql`null`}, ${correction.kind}, ${correction.reason}, ${userIdOf(correction.byId)}, ${correction.now})`);
  return id;
}

/** `where` may use the alias `c`. */
export async function selectCorrections(tx: Transaction, where: SQL): Promise<CorrectionRecord[]> {
  const { rows } = await tx.execute<CorrectionRecord & Record<string, unknown>>(sql`
    select c.public_id as id, c.reference_code as "referenceCode", t.public_id as "originalTransactionId", q.public_id as "requestId", c.kind, c.reason,
      u.public_id as "correctedById", u.full_name as "correctedByName", c.corrected_at as "correctedAt"
    from corrections c join cash_transactions t on t.id = c.original_transaction_id join users u on u.id = c.corrected_by_user_id
      left join correction_requests q on q.id = c.correction_request_id
    where ${where} order by c.corrected_at desc, c.id desc`);
  return rows.map((row) => ({ ...row, correctedAt: toIso(row.correctedAt) }));
}
