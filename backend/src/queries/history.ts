import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { HistoryTransactionsRequest, HistoryAuditRequest } from "@shared/contracts/history";
import type { AuditEventType } from "@shared/types/audit";
import type { UserRole } from "@shared/types/auth";
import type { AdminHistoryEffectiveSummary } from "@shared/types/history";
import type { Transaction } from "../db/client";
import { isUuid } from "../core/ids";
import { categoryIdOf, departmentIdOf, userIdOf } from "./internal-ids";
import { toIso } from "./values";

export interface DateRange {
  fromDate: string;
  toDate: string;
}

const hasPendingRequest = sql`exists (select 1 from correction_requests q where q.transaction_id = t.id and q.status = 'pending')`;
const correctionLinked = sql`(t.entry_role <> 'standard' or t.is_superseded or ${hasPendingRequest})`;
const effective = sql`(t.entry_role <> 'reversal' and not t.is_superseded)`;

const STATUS: Record<Exclude<HistoryTransactionsRequest["correctionStatus"], "all">, SQL> = {
  effective,
  corrected: sql`(t.entry_role = 'replacement' or (t.is_superseded and t.entry_role <> 'reversal'))`,
  reversed: sql`t.entry_role = 'reversal'`,
  superseded: sql`(t.is_superseded and t.entry_role <> 'reversal')`,
  pending_request: hasPendingRequest,
};

/** Everything a row shows as text. Handovers and adjustments are searchable by the names the screen gives them. */
const searchText = sql`concat_ws(E'\n', t.reference_code, t.actor_name,
  coalesce(t.department_name, case when t.transaction_type in ('handover', 'adjustment') then 'Shared Counter' end),
  coalesce(t.category_name, case t.transaction_type when 'handover' then 'Cash Handover' when 'adjustment' then 'Signed Adjustment' end),
  t.customer_name, t.consolidated_reference, t.purpose, t.recipient, t.handover_source_name, t.remarks,
  (select u.full_name from users u where u.id = t.received_by_user_id),
  (select o.reference_code from cash_transactions o where o.id = t.corrects_transaction_id),
  (select d.adjustment_reason from daily_closings d where t.transaction_type = 'adjustment' and d.business_date = t.business_date))`;

/** The filter as SQL over `cash_transactions t`. A value that names nothing matches nothing. */
export function transactionFilter(filters: HistoryTransactionsRequest, range: DateRange): SQL {
  const parts: SQL[] = [sql`t.business_date between ${range.fromDate} and ${range.toDate}`];
  const byId = (value: string, match: (id: string) => SQL) => {
    if (value !== "all") parts.push(isUuid(value) ? match(value) : sql`false`);
  };
  if (filters.typeFilter === "correction_related") parts.push(correctionLinked);
  else if (filters.typeFilter !== "all") parts.push(sql`t.transaction_type = ${filters.typeFilter}`);
  byId(filters.departmentId, (id) => sql`t.department_id = ${departmentIdOf(id)}`);
  byId(filters.categoryId, (id) => sql`t.category_id = ${categoryIdOf(id)}`);
  byId(filters.actorUserId, (id) => sql`(t.actor_user_id = ${userIdOf(id)} or t.handover_source_user_id = ${userIdOf(id)})`);
  if (filters.correctionStatus !== "all") parts.push(STATUS[filters.correctionStatus]);
  // strpos rather than LIKE, so % and _ are ordinary characters.
  if (filters.searchQuery) parts.push(sql`strpos(lower(${searchText}), lower(${filters.searchQuery}::text)) > 0`);
  return sql.join(parts, sql` and `);
}

export async function summariseTransactions(tx: Transaction, where: SQL): Promise<AdminHistoryEffectiveSummary> {
  const total = (type: string) => sql`coalesce(sum(t.amount_paise) filter (where ${effective} and t.transaction_type = ${type}), 0)::bigint`;
  const { rows } = await tx.execute<AdminHistoryEffectiveSummary & Record<string, unknown>>(sql`
    select count(*)::int as "rawAuditCount", (count(*) filter (where ${effective}))::int as "effectiveCount",
      (count(*) filter (where ${correctionLinked}))::int as "correctionLinkedCount",
      ${total("cash_in")} as "effectiveCashInPaise", ${total("expense")} as "effectiveExpensePaise",
      ${total("handover")} as "effectiveHandoverPaise", ${total("adjustment")} as "effectiveAdjustmentPaise"
    from cash_transactions t where ${where}`);
  return rows[0];
}

export function auditFilter(filters: HistoryAuditRequest, range: DateRange, actionsByLabel: readonly string[]): SQL {
  const parts: SQL[] = [sql`l.business_date between ${range.fromDate} and ${range.toDate}`];
  if (filters.actorUserId !== "all") {
    parts.push(isUuid(filters.actorUserId) ? sql`l.actor_user_id = ${userIdOf(filters.actorUserId)}` : sql`false`);
  }
  if (filters.eventType !== "all") parts.push(sql`l.action = ${filters.eventType}`);
  if (filters.searchQuery) {
    parts.push(sql`(strpos(lower(concat_ws(E'\n', l.entity_label, l.entity_public_id::text, l.actor_name, l.reason, l.action)), lower(${filters.searchQuery}::text)) > 0
      or l.action = any(${sql.param([...actionsByLabel])}::text[]))`);
  }
  return sql.join(parts, sql` and `);
}

export interface AuditRow {
  id: string;
  action: AuditEventType;
  entityType: string;
  entityId: string | null;
  entityLabel: string | null;
  businessDate: string;
  actorId: string | null;
  actorName: string;
  actorRole: UserRole | null;
  occurredAt: string;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  correlationId: string | null;
}

export async function countAuditRows(tx: Transaction, where: SQL): Promise<number> {
  const { rows } = await tx.execute<{ n: number }>(sql`select count(*)::int as n from audit_logs l where ${where}`);
  return rows[0].n;
}

export async function selectAuditRows(tx: Transaction, where: SQL, page: { limit: number; offset: number }): Promise<AuditRow[]> {
  const { rows } = await tx.execute<AuditRow & Record<string, unknown>>(sql`
    select l.public_id as id, l.action, l.entity_type as "entityType", l.entity_public_id as "entityId", l.entity_label as "entityLabel",
      l.business_date as "businessDate", u.public_id as "actorId", l.actor_name as "actorName", u.role as "actorRole", l.occurred_at as "occurredAt",
      l.reason, l.before_values as before, l.after_values as after, l.correlation_id as "correlationId"
    from audit_logs l left join users u on u.id = l.actor_user_id
    where ${where} order by l.occurred_at desc, l.id desc limit ${page.limit} offset ${page.offset}`);
  return rows.map((row) => ({ ...row, occurredAt: toIso(row.occurredAt) }));
}
