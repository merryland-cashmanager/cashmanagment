import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { newPublicId } from "../core/ids";
import type { Transaction } from "../db/client";
import type { EntrySource, NewTransaction, ReferencePrefix, TransactionRecord } from "../types/ledger";
import { categoryIdOf, departmentIdOf, receiptIdOf, transactionIdOf, userIdOf } from "./internal-ids";
import { toIso, toIsoOrNull } from "./values";

/** The next number for this kind of record. A save that fails gives its number back, so there are no gaps. */
export async function nextReferenceCode(tx: Transaction, prefix: ReferencePrefix): Promise<string> {
  const { rows } = await tx.execute<{ number: number }>(sql`
    update document_sequences set next_number = next_number + 1 where prefix = ${prefix} returning next_number - 1 as number`);
  if (!rows[0]) throw new Error(`No number sequence for ${prefix}.`);
  return `${prefix}-${String(rows[0].number).padStart(3, "0")}`;
}

const idOrNull = (id: string | null | undefined, lookup: (id: string) => SQL) => (id ? lookup(id) : sql`null`);

export async function insertTransaction(tx: Transaction, entry: NewTransaction): Promise<{ id: string; referenceCode: string }> {
  const id = newPublicId();
  await tx.execute(sql`
    insert into cash_transactions (public_id, reference_code, business_date, recorded_at, transaction_type, entry_role, amount_paise,
      corrects_transaction_id, actor_user_id, recorded_by_user_id, actor_name, department_id, department_name, category_id, category_name,
      collection_mode, customer_name, consolidated_reference, sales_count, purpose, recipient, receipt_id, handover_source_type,
      handover_source_user_id, handover_source_name, received_by_user_id, physical_receipt_confirmed_at, remarks, backdate_reason)
    values (${id}, ${entry.referenceCode}, ${entry.businessDate}, ${entry.recordedAt}, ${entry.type}, ${entry.entryRole ?? "standard"}, ${entry.amountPaise},
      ${idOrNull(entry.correctsTransactionId, transactionIdOf)}, ${userIdOf(entry.actorId)}, ${userIdOf(entry.recordedById)}, ${entry.actorName},
      ${idOrNull(entry.departmentId, departmentIdOf)}, ${entry.departmentName ?? null}, ${idOrNull(entry.categoryId, categoryIdOf)}, ${entry.categoryName ?? null},
      ${entry.collectionMode ?? null}, ${entry.customerName ?? null}, ${entry.consolidatedReference ?? null}, ${entry.salesCount ?? null},
      ${entry.purpose ?? null}, ${entry.recipient ?? null}, ${idOrNull(entry.receiptId, receiptIdOf)}, ${entry.handoverSourceType ?? null},
      ${idOrNull(entry.handoverSourceUserId, userIdOf)}, ${entry.handoverSourceName ?? null}, ${idOrNull(entry.receivedById, userIdOf)},
      ${entry.physicalReceiptConfirmedAt ?? null}, ${entry.remarks ?? null}, ${entry.backdateReason ?? null})`);
  return { id, referenceCode: entry.referenceCode };
}

/** Marks an entry as corrected. False when someone else corrected it first. */
export async function supersedeTransaction(tx: Transaction, transactionId: string): Promise<boolean> {
  const { rowCount } = await tx.execute(sql`update cash_transactions set is_superseded = true where public_id = ${transactionId} and not is_superseded`);
  return rowCount === 1;
}

type Row = Record<string, unknown> & {
  id: string; reference_code: string; business_date: string; recorded_at: string; type: TransactionRecord["type"]; entry_role: TransactionRecord["entryRole"];
  amount_paise: number; is_superseded: boolean; actor_id: string; actor_name: string; department_id: string | null; department_name: string | null;
  category_id: string | null; category_name: string | null; current_category_name: string | null; is_provisional: boolean | null;
  collection_mode: TransactionRecord["collectionMode"]; customer_name: string | null; consolidated_reference: string | null; sales_count: number | null;
  purpose: string | null; recipient: string | null; handover_source_type: TransactionRecord["handoverSourceType"]; source_user_id: string | null;
  handover_source_name: string | null; received_by_id: string | null; received_by_name: string | null; confirmed_at: string | null; remarks: string | null;
  backdate_reason: string | null; receipt_id: string | null; file_name: string; mime_type: NonNullable<TransactionRecord["receipt"]>["mimeType"];
  size_bytes: number; receipt_created_at: string; closing_id: string | null; adjustment_reason: string | null; original_id: string | null;
  original_ref: string; made_by_id: string | null; made_by_name: string; superseded_id: string | null; superseded_name: string; reversal_id: string | null;
  reversal_ref: string; replacement_id: string | null; replacement_ref: string; pending_id: string | null; pending_ref: string; request: LatestRequest | null;
};
type LatestRequest = { id: string; ref: string; status: "pending" | "corrected" | "rejected"; requested: string; resolved: string | null; reason: string; answer: string | null };

const pair = (id: string | null, referenceCode: string) => (id ? { id, referenceCode } : null);
const correction = (id: string | null, correctedByName: string) => (id ? { id, correctedByName } : null);

function toRecord(row: Row): TransactionRecord {
  const { request } = row;
  return {
    id: row.id, referenceCode: row.reference_code, businessDate: row.business_date, recordedAt: toIso(row.recorded_at), type: row.type,
    entryRole: row.entry_role, amountPaise: row.amount_paise, isSuperseded: row.is_superseded, actorId: row.actor_id, actorName: row.actor_name,
    departmentId: row.department_id, departmentName: row.department_name, categoryId: row.category_id, categoryName: row.category_name,
    currentCategoryName: row.current_category_name, isProvisionalCategory: Boolean(row.is_provisional), collectionMode: row.collection_mode,
    customerName: row.customer_name, consolidatedReference: row.consolidated_reference, salesCount: row.sales_count, purpose: row.purpose,
    recipient: row.recipient, handoverSourceType: row.handover_source_type, handoverSourceUserId: row.source_user_id,
    handoverSourceName: row.handover_source_name, receivedById: row.received_by_id, receivedByName: row.received_by_name,
    physicalReceiptConfirmedAt: toIsoOrNull(row.confirmed_at), remarks: row.remarks, backdateReason: row.backdate_reason,
    receipt: row.receipt_id
      ? { id: row.receipt_id, fileName: row.file_name, mimeType: row.mime_type, sizeBytes: row.size_bytes, createdAt: toIso(row.receipt_created_at) }
      : null,
    closing: row.closing_id ? { id: row.closing_id, adjustmentReason: row.adjustment_reason } : null,
    original: pair(row.original_id, row.original_ref),
    createdByCorrection: correction(row.made_by_id, row.made_by_name),
    supersededBy: correction(row.superseded_id, row.superseded_name),
    reversal: pair(row.reversal_id, row.reversal_ref),
    replacement: pair(row.replacement_id, row.replacement_ref),
    pendingRequest: pair(row.pending_id, row.pending_ref),
    latestRequest: request && {
      id: request.id, referenceCode: request.ref, status: request.status, requestedAt: toIso(request.requested),
      resolvedAt: toIsoOrNull(request.resolved), reason: request.reason, resolutionReason: request.answer,
    },
  };
}

/**
 * Entries with everything the screens show, newest first. `where` may use the alias `t`. Each join finds at most one
 * row through an index, so the cost depends only on how many entries are listed.
 */
export async function selectTransactions(tx: Transaction, where: SQL, page: { limit?: number; offset?: number } = {}): Promise<TransactionRecord[]> {
  const { rows } = await tx.execute<Row>(sql`
    with t as materialized (
      select t.* from cash_transactions t where ${where}
      order by t.business_date desc, t.recorded_at desc, t.id desc limit ${page.limit ?? null} offset ${page.offset ?? 0})
    select t.public_id as id, t.reference_code, t.business_date, t.recorded_at, t.transaction_type as type, t.entry_role, t.amount_paise, t.is_superseded,
      a.public_id as actor_id, t.actor_name, d.public_id as department_id, t.department_name, c.public_id as category_id, t.category_name,
      c.name as current_category_name, c.is_provisional, t.collection_mode, t.customer_name, t.consolidated_reference, t.sales_count, t.purpose, t.recipient,
      t.handover_source_type, su.public_id as source_user_id, t.handover_source_name, rb.public_id as received_by_id, rb.full_name as received_by_name,
      t.physical_receipt_confirmed_at as confirmed_at, t.remarks, t.backdate_reason,
      r.public_id as receipt_id, r.file_name, r.mime_type, r.size_bytes, r.created_at as receipt_created_at,
      dc.public_id as closing_id, dc.adjustment_reason,
      o.public_id as original_id, o.reference_code as original_ref, mk.public_id as made_by_id, mu.full_name as made_by_name,
      sk.public_id as superseded_id, sku.full_name as superseded_name,
      rv.public_id as reversal_id, rv.reference_code as reversal_ref, rp.public_id as replacement_id, rp.reference_code as replacement_ref,
      q.public_id as pending_id, q.reference_code as pending_ref, lr.request
    from t
    join users a on a.id = t.actor_user_id
    left join departments d on d.id = t.department_id
    left join categories c on c.id = t.category_id
    left join users su on su.id = t.handover_source_user_id
    left join users rb on rb.id = t.received_by_user_id
    left join receipts r on r.id = t.receipt_id
    left join daily_closings dc on t.transaction_type = 'adjustment' and dc.business_date = t.business_date
    left join cash_transactions o on o.id = t.corrects_transaction_id
    left join corrections mk on mk.original_transaction_id = t.corrects_transaction_id
    left join users mu on mu.id = mk.corrected_by_user_id
    left join corrections sk on t.is_superseded and sk.original_transaction_id = t.id
    left join users sku on sku.id = sk.corrected_by_user_id
    left join cash_transactions rv on t.is_superseded and rv.corrects_transaction_id = t.id and rv.entry_role = 'reversal'
    left join cash_transactions rp on t.is_superseded and rp.corrects_transaction_id = t.id and rp.entry_role = 'replacement'
    left join correction_requests q on q.transaction_id = t.id and q.status = 'pending'
    left join lateral (
      select json_build_object('id', x.public_id, 'ref', x.reference_code, 'status', x.status, 'requested', x.requested_at, 'resolved', x.resolved_at,
        'reason', x.reason, 'answer', x.resolution_reason) as request
      from correction_requests x
      where x.requested_by_user_id = t.actor_user_id and (x.transaction_id = t.id or x.id = mk.correction_request_id)
      order by x.requested_at desc, x.id desc limit 1) lr on true
    order by t.business_date desc, t.recorded_at desc, t.id desc`);
  return rows.map(toRecord);
}

export async function findTransaction(tx: Transaction, transactionId: string): Promise<TransactionRecord | null> {
  return (await selectTransactions(tx, sql`t.public_id = ${transactionId}`))[0] ?? null;
}

export const listDayTransactions = (tx: Transaction, businessDate: string) => selectTransactions(tx, sql`t.business_date = ${businessDate}`);

export async function findLastEntryTime(tx: Transaction, businessDate: string): Promise<string | null> {
  const { rows } = await tx.execute<{ at: string | null }>(sql`select max(recorded_at) as at from cash_transactions where business_date = ${businessDate}`);
  return toIsoOrNull(rows[0]?.at ?? null);
}

/** What a staff member may see: their own standing entries for the day, in categories they can still use that way. */
const ownVisible = (actorId: string, businessDate: string) => sql`
  t.business_date = ${businessDate} and t.actor_user_id = ${userIdOf(actorId)} and t.transaction_type in ('cash_in', 'expense')
  and t.entry_role <> 'reversal' and not t.is_superseded and exists (
    select 1 from user_category_permissions p where p.user_id = t.actor_user_id and p.category_id = t.category_id
      and case t.transaction_type when 'cash_in' then p.can_cash_in else p.can_expense end)`;

export const listOwnEntries = (tx: Transaction, actorId: string, businessDate: string) => selectTransactions(tx, ownVisible(actorId, businessDate));

export async function findOwnEntry(tx: Transaction, transactionId: string, actorId: string, businessDate: string): Promise<TransactionRecord | null> {
  return (await selectTransactions(tx, sql`t.public_id = ${transactionId} and ${ownVisible(actorId, businessDate)}`))[0] ?? null;
}

/** Cash in and expenses per day. Reversals are negative, so a plain sum stays right after corrections. */
export async function sumByDay(tx: Transaction, fromDate: string, toDate: string): Promise<Map<string, { cashInPaise: number; expensePaise: number }>> {
  const { rows } = await tx.execute<{ day: string; cash_in: number; expense: number }>(sql`
    select business_date as day, coalesce(sum(amount_paise) filter (where transaction_type = 'cash_in'), 0)::bigint as cash_in,
      coalesce(sum(amount_paise) filter (where transaction_type = 'expense'), 0)::bigint as expense
    from cash_transactions where business_date between ${fromDate} and ${toDate} group by business_date`);
  return new Map(rows.map((row) => [row.day, { cashInPaise: row.cash_in, expensePaise: row.expense }]));
}

/** True when another standing batch entry of this department and day already uses the reference. */
export async function isBatchReferenceUsed(
  tx: Transaction,
  entry: { businessDate: string; departmentId: string; reference: string; exceptTransactionId: string },
): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    select 1 from cash_transactions t where t.business_date = ${entry.businessDate} and t.department_id = ${departmentIdOf(entry.departmentId)}
      and upper(btrim(t.consolidated_reference)) = upper(btrim(${entry.reference}::text)) and t.entry_role <> 'reversal' and not t.is_superseded
      and t.public_id <> ${entry.exceptTransactionId}`);
  return rows.length > 0;
}

/** When each day's last entry was recorded. */
export async function listLastEntryTimes(tx: Transaction, range: { fromDate: string; toDate: string }): Promise<Map<string, string>> {
  const { rows } = await tx.execute<{ day: string; at: string }>(sql`
    select business_date as day, max(recorded_at) as at from cash_transactions
    where business_date between ${range.fromDate} and ${range.toDate} group by business_date`);
  return new Map(rows.map((row) => [row.day, toIso(row.at)]));
}

/** Who has recorded what, where: one row per combination, for filter lists. */
export async function listEntrySources(tx: Transaction): Promise<EntrySource[]> {
  const { rows } = await tx.execute<EntrySource & Record<string, unknown>>(sql`
    select distinct u.public_id as "actorId", t.actor_name as "actorName", d.public_id as "departmentId", c.public_id as "categoryId",
      t.category_name as "categoryName", t.transaction_type as type
    from cash_transactions t join users u on u.id = t.actor_user_id
      left join departments d on d.id = t.department_id left join categories c on c.id = t.category_id`);
  return rows;
}
