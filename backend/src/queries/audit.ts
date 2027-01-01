import "server-only";
import { sql } from "drizzle-orm";
import { assertAuditSafe } from "../core/audit";
import { newPublicId } from "../core/ids";
import type { Transaction } from "../db/client";
import { auditLogs } from "../db/schema";
import type { AuditEntry, AuditSource } from "../types/context";
import { userIdOf } from "./internal-ids";
import { toIso } from "./values";

/** Adds audit rows inside the caller's transaction, so a change and its record are saved together or not at all. */
export async function writeAudit(source: AuditSource, entries: readonly AuditEntry[]): Promise<void> {
  if (entries.length === 0) return;
  for (const entry of entries) {
    assertAuditSafe(entry.before);
    assertAuditSafe(entry.after);
  }
  await source.tx.insert(auditLogs).values(
    entries.map((entry) => ({
      publicId: newPublicId(),
      occurredAt: source.now,
      businessDate: entry.businessDate ?? source.today,
      actorUserId: source.actor ? userIdOf(source.actor.id) : sql`null`,
      actorName: source.actor?.name ?? "CashTrack",
      action: entry.action,
      entityType: entry.entityType,
      entityPublicId: entry.entityId,
      entityLabel: entry.entityLabel ?? null,
      beforeValues: entry.before ?? null,
      afterValues: entry.after ?? null,
      reason: entry.reason ?? null,
      correlationId: source.correlationId,
      ipAddress: source.ip,
    })),
  );
}

export interface OpeningMove {
  businessDate: string;
  at: string;
  beforePaise: number;
  afterPaise: number;
  sourceDate: string;
  reason: string;
}

/** The latest time each of these days had its opening cash changed by an earlier day. */
export async function listOpeningMoves(tx: Transaction, businessDates: readonly string[]): Promise<Map<string, OpeningMove>> {
  const { rows } = await tx.execute<{ day: string; at: string; before: { openingPaise: number }; after: { openingPaise: number; sourceDate: string }; reason: string | null }>(sql`
    select distinct on (business_date) business_date as day, occurred_at as at, before_values as before, after_values as after, reason
    from audit_logs where business_date = any(${sql.param([...businessDates])}::date[]) and action = 'opening_balance_reconciled'
    order by business_date, id desc`);
  return new Map(
    rows.map((row) => [
      row.day,
      { businessDate: row.day, at: toIso(row.at), beforePaise: row.before.openingPaise, afterPaise: row.after.openingPaise, sourceDate: row.after.sourceDate, reason: row.reason ?? "" },
    ]),
  );
}
