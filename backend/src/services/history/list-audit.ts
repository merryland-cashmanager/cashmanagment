import "server-only";
import type { HistoryAuditRequest } from "@shared/contracts/history";
import type { AdminAuditTrailResult, AuditEvent } from "@shared/types/audit";
import { AUDIT_LABELS } from "@shared/utils/audit-labels";
import { getCurrentBusinessDateIST } from "@shared/utils/dates";
import { readSnapshot } from "@backend/db/transaction";
import { actionsMatching, auditSummary } from "@backend/domain/audit-text";
import { auditFilter, countAuditRows, selectAuditRows, type AuditRow } from "@backend/queries/history";
import { listUsers } from "@backend/queries/staff";
import type { ActionContext } from "@backend/types/context";
import { paginate, resolveRange } from "./resolve-range";

const toEvent = (row: AuditRow): AuditEvent => ({
  id: row.id,
  eventType: row.action,
  entityType: row.entityType as AuditEvent["entityType"],
  entityId: row.entityId ?? "",
  entityReferenceCode: row.entityLabel ?? undefined,
  businessDate: row.businessDate,
  actorUserId: row.actorId ?? "",
  actorName: row.actorName,
  // Rows written by the daily job have no person behind them.
  actorRole: row.actorRole ?? "admin",
  occurredAt: row.occurredAt,
  action: AUDIT_LABELS[row.action] ?? row.action,
  summary: auditSummary(row.action, row.entityLabel, row.after),
  reason: row.reason ?? undefined,
  beforeValues: row.before ?? undefined,
  afterValues: row.after ?? undefined,
  correlationId: row.correlationId ?? undefined,
});

export function listHistoryAudit({ db, clock }: ActionContext, filters: HistoryAuditRequest): Promise<AdminAuditTrailResult> {
  const today = getCurrentBusinessDateIST(clock());
  const range = resolveRange(filters, today);
  const where = auditFilter(filters, range, filters.searchQuery ? actionsMatching(filters.searchQuery) : []);
  return readSnapshot(db, async (tx) => {
    const totalMatchedCount = await countAuditRows(tx, where);
    const { page, pageSize, totalPages, offset } = paginate(totalMatchedCount, filters.page, filters.pageSize);
    return {
      currentBusinessDate: today,
      resolvedFromDate: range.fromDate,
      resolvedToDate: range.toDate,
      events: (await selectAuditRows(tx, where, { limit: pageSize, offset })).map(toEvent),
      totalMatchedCount,
      page,
      pageSize,
      totalPages,
      actors: (await listUsers(tx)).map(({ id, name, role }) => ({ id, name, role })),
    };
  });
}
